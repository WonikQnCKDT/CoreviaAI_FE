import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { changeMyPasswordRequest, fetchMyAccount, loginRequest, logoutRequest, resetUserPasswordRequest } from "@/features/auth/api/authApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_LOGIN_PASSWORD } from "@/mocks/demoApi/auth";
import { apiRequest, installDemoTransport } from "@/shared/api/client";

/**
 * 데모 인증 API — 01 인증 명세(로그인·내 계정·로그아웃·비밀번호 변경)와 관리자 비밀번호 초기화 연결, 관리자 API 권한.
 * 시드 계정: 시스템 관리자 junho.baek(13), 대표 PM seoyeon.kim(1), 경영진 minseok.jang(11).
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const login = (loginId: string, password = DEMO_LOGIN_PASSWORD) => loginRequest({ loginId, password });

beforeEach(() => {
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-01T03:00:00Z"), actor: () => ({ userId: null, name: null }) }));
});
afterEach(() => installDemoTransport(null));

describe("01 로그인·내 계정·로그아웃", () => {
  it("시드 계정은 공통 데모 비밀번호로 로그인하고, 세션이 생겨 내 계정을 받는다", async () => {
    expect(statusOf(await fetchMyAccount())).toBe(401);
    const account = must(await login("seoyeon.kim"));
    expect(account).toEqual({ userId: 1, loginId: "seoyeon.kim", name: "김서연", systemRole: "user", mustChangePassword: false, additionalRoles: [] });
    expect(must(await fetchMyAccount()).userId).toBe(1);
    // 지식 허브 관리자(추가 역할)는 로그인·내 계정 응답에 실린다(노트 화면의 지식허브 관리 버튼)
    expect(must(await login("junho.baek"))).toMatchObject({ systemRole: "admin", additionalRoles: ["KNOWLEDGE_HUB_ADMIN"] });
    expect(must(await fetchMyAccount()).additionalRoles).toEqual(["KNOWLEDGE_HUB_ADMIN"]);
    expect(must(await login("minseok.jang")).systemRole).toBe("exec");
  });

  it("로그아웃하면 세션이 끝나고(멱등) 내 계정은 401", async () => {
    must(await login("seoyeon.kim"));
    expect((await logoutRequest()).ok).toBe(true);
    expect((await logoutRequest()).ok).toBe(true);
    expect(statusOf(await fetchMyAccount())).toBe(401);
  });

  it("없는 아이디와 틀린 비밀번호는 같은 400(계정 존재 비노출), 빈 값도 400", async () => {
    const unknown = await login("nobody");
    const wrong = await login("seoyeon.kim", "wrong-pass1!");
    expect([statusOf(unknown), statusOf(wrong)]).toEqual([400, 400]);
    expect(unknown.ok === false && wrong.ok === false && unknown.failure.kind === "http" && wrong.failure.kind === "http" && unknown.failure.message === wrong.failure.message).toBe(true);
    expect(statusOf(await login(" ", "x"))).toBe(400);
  });

  it("5회 연속 실패하면 잠기고(5회째 423) 맞는 비밀번호도 423. 성공하면 실패 횟수가 초기화된다", async () => {
    for (let i = 0; i < 4; i += 1) expect(statusOf(await login("seoyeon.kim", "wrong-pass1!"))).toBe(400);
    must(await login("seoyeon.kim"));
    for (let i = 0; i < 4; i += 1) expect(statusOf(await login("seoyeon.kim", "wrong-pass1!"))).toBe(400);
    expect(statusOf(await login("seoyeon.kim", "wrong-pass1!"))).toBe(423);
    expect(statusOf(await login("seoyeon.kim"))).toBe(423);
  });
});

describe("관리자 비밀번호 초기화 → 임시 비밀번호 로그인 → 변경 강제", () => {
  it("관리자가 초기화하면 잠금이 풀리고, 임시 비밀번호로 로그인하면 변경 강제, 바꾸면 세션이 끝난다", async () => {
    for (let i = 0; i < 5; i += 1) await login("jihoon.park", "wrong-pass1!");
    expect(statusOf(await login("jihoon.park"))).toBe(423);

    must(await login("junho.baek"));
    const { temporaryPassword } = must(await resetUserPasswordRequest({ userId: 2 }));

    const account = must(await login("jihoon.park", temporaryPassword));
    expect(account.mustChangePassword).toBe(true);
    expect(statusOf(await changeMyPasswordRequest({ currentPassword: "wrong", newPassword: "NewPass12!" }))).toBe(400);
    expect(statusOf(await changeMyPasswordRequest({ currentPassword: temporaryPassword, newPassword: "short" }))).toBe(400);
    expect(statusOf(await changeMyPasswordRequest({ currentPassword: temporaryPassword, newPassword: temporaryPassword }))).toBe(400);
    expect((await changeMyPasswordRequest({ currentPassword: temporaryPassword, newPassword: "NewPass12!" })).ok).toBe(true);
    expect(statusOf(await fetchMyAccount())).toBe(401);

    expect(statusOf(await login("jihoon.park", temporaryPassword))).toBe(400);
    expect(must(await login("jihoon.park", "NewPass12!")).mustChangePassword).toBe(false);
  });
});

describe("관리자 API 권한·비활성 계정", () => {
  it("관리자 API(/admin/**)는 시스템 관리자 세션만, 다른 사용자는 403", async () => {
    must(await login("seoyeon.kim"));
    expect(statusOf(await apiRequest({ path: "/admin/users" }))).toBe(403);
    must(await login("junho.baek"));
    expect(statusOf(await apiRequest({ path: "/admin/users" }))).toBeNull();
  });

  it("관리자가 비활성화한 계정은 맞는 비밀번호여도 로그인 403", async () => {
    must(await login("jihoon.park"));
    must(await login("junho.baek"));
    must(await apiRequest({ method: "PATCH", path: "/admin/users/2/status", body: { status: "INACTIVE" } }));
    expect(statusOf(await login("jihoon.park"))).toBe(403);
  });
});
