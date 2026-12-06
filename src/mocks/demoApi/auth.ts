import { readDemoDirectory, demoDirectorySeed } from "@/mocks/demoApi/directory";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, isRecord, ok, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { isPasswordValid } from "@/features/auth/utils/password";

/**
 * 데모 인증 API — 01 인증 명세(POST /auth/login·/auth/logout·/auth/refresh, GET /auth/me, PATCH /users/me/password).
 * 사용자는 시스템 관리 데모 API의 디렉터리(아이디·상태·시스템 역할)를 그대로 쓴다.
 * - 시드 계정은 공통 데모 비밀번호(DEMO_LOGIN_PASSWORD)로 시작한다. 관리자가 만들거나 승인한 계정은 비밀번호가 없어,
 *   관리자 비밀번호 초기화(임시 비밀번호 + 변경 강제)를 받아야 로그인할 수 있다(02-1과 같음).
 * - 5회 연속 실패하면 잠기고(423), 관리자 비밀번호 초기화로만 풀린다(NFR-04, 잠금 해제 버튼 없음).
 * - 세션은 쿠키 대신 이 저장소의 sessionUserId 하나다. 비밀번호를 바꾸면 세션이 끝난다(서버와 같음).
 * 비밀번호는 원문 대신 사용자별 해시(데모용 FNV-1a)로 둔다. 실제 비밀값이 아니라 데모 계정이며 보안 기능이 아니다.
 */

export const DEMO_AUTH_STORAGE_KEY = "coreviaai-demo-api-auth-v1";
/** 시드 데모 계정의 공통 비밀번호. 화면에 안내하지 않는다(README에는 아이디만, 비밀번호는 팀에 따로 전달) */
export const DEMO_LOGIN_PASSWORD = "corevia1234";
const MAX_FAILURES = 5;
const LOGIN_ID_MAX = 50;
const PASSWORD_INPUT_MAX = 128;

interface AuthData {
  /** 디렉터리 사용자 ID → 비밀번호 해시·변경 강제 */
  credentials: Record<string, { hash: string; mustChange: boolean }>;
  /** 연속 실패 횟수 */
  failures: Record<string, number>;
  locked: number[];
  sessionUserId: number | null;
}

const empty = (): AuthData => ({ credentials: {}, failures: {}, locked: [], sessionUserId: null });
const parse = (raw: unknown): AuthData | null => {
  if (!isRecord(raw) || !isRecord(raw.credentials) || !isRecord(raw.failures) || !Array.isArray(raw.locked)) return null;
  const session = raw.sessionUserId;
  return { ...(raw as unknown as AuthData), sessionUserId: Number.isInteger(session) ? (session as number) : null };
};

/** 사용자 ID를 섞은 FNV-1a 32비트 해시(데모 저장소에 비밀번호 원문을 두지 않으려는 것뿐) */
const hashOf = (userId: number, password: string) => {
  let hash = 0x811c9dc5;
  for (const char of `${userId}:${password}`) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
};

export const demoAuthStore = (context: DemoContext) => storedData(context.storage, DEMO_AUTH_STORAGE_KEY, parse, empty);

/** 시드 계정 아이디(공통 데모 비밀번호로 시작). directory.ts와 서로 부르므로 모듈을 읽을 때가 아니라 처음 쓸 때 만든다 */
let seedLoginIds: Set<string> | null = null;
const isSeedLoginId = (loginId: string) => {
  seedLoginIds ??= new Set(demoDirectorySeed().users.map((u) => u.loginId));
  return seedLoginIds.has(loginId);
};

/** 관리자 비밀번호 초기화(02-1 password-reset): 임시 비밀번호로 바꾸고 변경을 강제하며 잠금을 푼다 */
export const issueTemporaryPassword = function (context: DemoContext, userId: number, password: string): boolean {
  const store = demoAuthStore(context);
  const data = store.read();
  data.credentials[userId] = { hash: hashOf(userId, password), mustChange: true };
  data.failures[userId] = 0;
  data.locked = data.locked.filter((id) => id !== userId);
  return store.write(data);
};

/** 지금 로그인한 디렉터리 사용자(활성일 때만). 없으면 null */
export const demoSessionUser = function (context: DemoContext) {
  const { sessionUserId } = demoAuthStore(context).read();
  if (sessionUserId === null) return null;
  const user = readDemoDirectory(context).users.find((u) => u.id === sessionUserId);
  return user && user.status === "ACTIVE" ? user : null;
};

export const createAuthHandler = function (context: DemoContext): DemoHandler {
  const store = demoAuthStore(context);
  const save = (data: AuthData, result: DemoResult) => (store.write(data) ? result : fail(500, DEMO_TEXT.storageFailed));

  const credentialOf = (data: AuthData, user: { id: number; loginId: string }) =>
    data.credentials[user.id] ?? (isSeedLoginId(user.loginId) ? { hash: hashOf(user.id, DEMO_LOGIN_PASSWORD), mustChange: false } : null);

  const accountDto = (user: { id: number; loginId: string; name: string; systemRole: string; additionalRoles: string[] }, mustChange: boolean) => ({
    userId: user.id,
    loginId: user.loginId,
    name: user.name,
    systemRole: user.systemRole,
    mustChangePassword: mustChange,
    additionalRoles: [...user.additionalRoles],
  });

  /**
   * 판정 순서: 형식 400 → 잠금 423 → 없는 아이디·틀린 비밀번호 400(같은 문구, 계정 존재 비노출, 틀리면 실패 횟수 증가·5회째 잠금 423)
   * → 비활성 403 → 성공(실패 횟수 초기화, 세션 시작)
   */
  const login = (body: Record<string, unknown> | null): DemoResult => {
    const loginId = typeof body?.loginId === "string" ? body.loginId.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!loginId || loginId.length > LOGIN_ID_MAX || !password || password.length > PASSWORD_INPUT_MAX) return fail(400, DEMO_TEXT.invalidCredentials);
    const user = readDemoDirectory(context).users.find((u) => u.loginId.toLowerCase() === loginId.toLowerCase());
    const data = store.read();
    if (!user) return fail(400, DEMO_TEXT.invalidCredentials);
    if (data.locked.includes(user.id)) return fail(423, DEMO_TEXT.accountLocked);
    const credential = credentialOf(data, user);
    if (!credential || credential.hash !== hashOf(user.id, password)) {
      const count = (data.failures[user.id] ?? 0) + 1;
      data.failures[user.id] = count;
      if (count >= MAX_FAILURES) {
        data.locked = [...data.locked, user.id];
        return save(data, fail(423, DEMO_TEXT.accountLocked));
      }
      return save(data, fail(400, DEMO_TEXT.invalidCredentials));
    }
    if (user.status !== "ACTIVE") return fail(403, DEMO_TEXT.accountDisabled);
    data.failures[user.id] = 0;
    data.sessionUserId = user.id;
    return save(data, ok(accountDto(user, credential.mustChange)));
  };

  const me = (): DemoResult => {
    const data = store.read();
    const user = demoSessionUser(context);
    if (!user) {
      if (data.sessionUserId !== null) {
        data.sessionUserId = null;
        store.write(data);
      }
      return fail(401, DEMO_TEXT.unauthorized);
    }
    return ok(accountDto(user, credentialOf(data, user)?.mustChange ?? false));
  };

  /** 비밀번호 변경: 현재 비밀번호 불일치·규칙 위반·같은 비밀번호는 400. 성공하면 세션을 끝낸다 */
  const changePassword = (body: Record<string, unknown> | null): DemoResult => {
    const user = demoSessionUser(context);
    if (!user) return fail(401, DEMO_TEXT.unauthorized);
    const current = typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const next = typeof body?.newPassword === "string" ? body.newPassword : "";
    const data = store.read();
    const credential = credentialOf(data, user);
    if (!credential || credential.hash !== hashOf(user.id, current)) return fail(400, DEMO_TEXT.currentPasswordMismatch);
    if (!isPasswordValid(next)) return fail(400, DEMO_TEXT.invalidNewPassword);
    if (next === current) return fail(400, DEMO_TEXT.samePassword);
    data.credentials[user.id] = { hash: hashOf(user.id, next), mustChange: false };
    data.sessionUserId = null;
    return save(data, ok(null));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (path === "/auth/login") return method === "POST" ? login(body) : fail(404, DEMO_TEXT.notFound);
    if (path === "/auth/me") return method === "GET" ? me() : fail(404, DEMO_TEXT.notFound);
    if (path === "/auth/logout") {
      if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
      // 멱등: 세션이 없어도 성공
      const data = store.read();
      data.sessionUserId = null;
      return save(data, ok(null));
    }
    if (path === "/auth/refresh") return method === "POST" ? (demoSessionUser(context) ? ok(null) : fail(401, DEMO_TEXT.unauthorized)) : fail(404, DEMO_TEXT.notFound);
    if (path === "/users/me/password") return method === "PATCH" ? changePassword(body) : fail(404, DEMO_TEXT.notFound);
    return null;
  };
};
