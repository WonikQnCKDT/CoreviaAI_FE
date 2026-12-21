import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  changeAdminUserExternalAccount,
  createAdminUser,
  fetchAdminProjectOptions,
  fetchAdminUser,
  fetchAdminUsers,
  fetchAllAdminProjectOptions,
  fetchUserHistories,
} from "@/features/admin/api/adminApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_DIRECTORY_STORAGE_KEY, demoDirectorySeed } from "@/mocks/demoApi/directory";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import type { DemoState } from "@/types";

/**
 * 데모 외부 계정 API(SCRUM-183). 기대값은 BE develop AdminUserService(validateAccountAccess·changeExternalAccount)와
 * GET /api/admin/projects/options(id 오름차순 커서 목록) 기준이다. 서울 날짜 2026-12-10 기준으로 만료일을 확인한다.
 */
let state: DemoState;
let disconnect: (() => void) | null = null;
let saved: Map<string, string>;

const install = ({ initial = [] }: { initial?: [string, string][] } = {}) => {
  saved = new Map<string, string>(initial);
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      // 서울 2026-12-10 오전 9시(UTC 0시)
      now: () => new Date("2026-12-10T00:00:00Z"),
      actor: () => ({ userId: 13, name: "백준호" }),
    }),
  );
};

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
});
afterEach(() => {
  disconnect?.();
  disconnect = null;
  installDemoTransport(null);
});

const valueOf = <T>(result: ApiResult<T>): T => {
  if (result.ok === false) throw new Error(JSON.stringify(result.failure));
  return result.data;
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.message] : null);
/** 일반 사용자 김서연(id 1, 사내) */
const INTERNAL_USER = 1;
/** 시드 외부 협력사 문서경(id 14) */
const SEED_EXTERNAL = 14;
const external = (externalExpiresOn: string | null, externalProjectIds: number[]) => ({ accountType: "EXTERNAL" as const, externalExpiresOn, externalProjectIds });

describe("데모 허용 프로젝트 목록 (GET /admin/projects/options)", () => {
  it("데모 프로젝트를 id 오름차순 커서 목록으로 준다", async () => {
    install();
    const first = valueOf(await fetchAdminProjectOptions({ size: 2 }));
    expect(first.items.map((item) => item.id)).toEqual([1, 2]);
    expect(first.items[0]).toEqual({ id: 1, code: state.projects[0].code, name: state.projects[0].name });
    expect(first.hasNext).toBe(true);

    const all = valueOf(await fetchAllAdminProjectOptions());
    expect(all).toHaveLength(state.projects.length);
    expect(all.map((item) => item.id)).toEqual([...all.map((item) => item.id)].sort((a, b) => a - b));
  });

  it("프로젝트가 없으면 빈 목록, 데모 저장소 연결이 없으면 503", async () => {
    state = { ...createInitialState(), projects: [] };
    install();
    expect(valueOf(await fetchAdminProjectOptions())).toEqual({ items: [], nextCursor: null, hasNext: false });
    disconnect?.();
    disconnect = null;
    expect(failureOf(await fetchAdminProjectOptions())).toEqual([503, DEMO_TEXT.demoStoreUnavailable]);
  });
});

describe("데모 계정 유형 (SCRUM-183)", () => {
  it("시드에는 외부 협력사 1명(문서경, 허용 프로젝트 1·2)이 있고 나머지는 사내다", async () => {
    install();
    const users = valueOf(await fetchAdminUsers({ size: 100 })).items;
    const externals = users.filter((user) => user.accountType === "EXTERNAL");
    expect(externals.map(({ id, name, externalExpiresOn, externalProjectIds }) => ({ id, name, externalExpiresOn, externalProjectIds }))).toEqual([
      { id: SEED_EXTERNAL, name: "문서경", externalExpiresOn: "2027-06-30", externalProjectIds: [1, 2] },
    ]);
    expect(users.filter((user) => user.accountType === "INTERNAL").every((user) => user.externalExpiresOn === null && user.externalProjectIds.length === 0)).toBe(true);
  });

  it("계정 유형 칸이 없던 저장값은 다른 값은 그대로 두고 시드 기본값으로 채운다", async () => {
    const seed = demoDirectorySeed();
    const legacy = {
      ...seed,
      users: seed.users.map(({ accountType: _type, externalExpiresOn: _expiry, externalProjectIds: _projects, ...user }) =>
        user.id === INTERNAL_USER ? { ...user, name: "저장된 이름" } : user,
      ),
    };
    install({ initial: [[DEMO_DIRECTORY_STORAGE_KEY, JSON.stringify(legacy)]] });
    const users = valueOf(await fetchAdminUsers({ size: 100 })).items;
    expect(users.find((user) => user.id === INTERNAL_USER)).toMatchObject({ name: "저장된 이름", accountType: "INTERNAL", externalProjectIds: [] });
    expect(users.find((user) => user.id === SEED_EXTERNAL)).toMatchObject({ accountType: "EXTERNAL", externalProjectIds: [1, 2] });
  });
});

describe("데모 외부 계정 저장 (PATCH /admin/users/{id}/external-account)", () => {
  it("사내 → 외부로 바꾸면 만료일·허용 프로젝트(중복 제거·오름차순)를 저장하고 바뀐 칸만 이력에 남긴다", async () => {
    install();
    const changed = valueOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external("2026-12-10", [3, 1, 3]) }));
    expect(changed).toMatchObject({ accountType: "EXTERNAL", externalExpiresOn: "2026-12-10", externalProjectIds: [1, 3] });
    expect(valueOf(await fetchAdminUser({ userId: INTERNAL_USER }))).toMatchObject({ accountType: "EXTERNAL", externalProjectIds: [1, 3] });

    const [history] = valueOf(await fetchUserHistories({ userId: INTERNAL_USER })).items;
    expect(history.action).toBe("USER_PROFILE_CHANGED");
    expect(history.changes).toEqual([
      { field: "accountType", before: "INTERNAL", after: "EXTERNAL" },
      { field: "externalExpiresOn", before: null, after: "2026-12-10" },
      { field: "externalProjectIds", before: [], after: [1, 3] },
    ]);
  });

  it("외부 → 사내로 바꾸면 만료일·허용 프로젝트를 지운다", async () => {
    install();
    const changed = valueOf(await changeAdminUserExternalAccount({ userId: SEED_EXTERNAL, accountType: "INTERNAL", externalExpiresOn: null, externalProjectIds: [] }));
    expect(changed).toMatchObject({ accountType: "INTERNAL", externalExpiresOn: null, externalProjectIds: [] });
  });

  it("같은 값이면 이력 없이 현재 값을 돌려준다", async () => {
    install();
    valueOf(await changeAdminUserExternalAccount({ userId: SEED_EXTERNAL, ...external("2027-06-30", [2, 1]) }));
    expect(valueOf(await fetchUserHistories({ userId: SEED_EXTERNAL })).items).toEqual([]);
  });

  it("BE와 같은 규칙으로 거절한다: 지난 만료일·만료일 없음·프로젝트 없음·사내인데 값 있음은 400, 없는 프로젝트는 404, 일반 사용자가 아니면 400", async () => {
    install();
    const invalid = [400, DEMO_TEXT.invalidExternalAccount];
    // 서울 기준 어제
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external("2026-12-09", [1]) }))).toEqual(invalid);
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external(null, [1]) }))).toEqual(invalid);
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external("2027-01-01", []) }))).toEqual(invalid);
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, accountType: "INTERNAL", externalExpiresOn: "2027-01-01", externalProjectIds: [] }))).toEqual(invalid);
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external("2027-01-01", [999]) }))).toEqual([404, DEMO_TEXT.projectNotFound]);
    // 백준호(13)는 시스템 관리자
    expect(failureOf(await changeAdminUserExternalAccount({ userId: 13, ...external("2027-01-01", [1]) }))).toEqual(invalid);
    // 형식이 틀린 날짜
    expect(failureOf(await changeAdminUserExternalAccount({ userId: INTERNAL_USER, ...external("2027-02-30", [1]) }))).toEqual([400, DEMO_TEXT.invalidRequest]);
    expect(valueOf(await fetchAdminUser({ userId: INTERNAL_USER })).accountType).toBe("INTERNAL");
  });

  it("없는 사용자는 404", async () => {
    install();
    expect(failureOf(await changeAdminUserExternalAccount({ userId: 999, ...external("2027-01-01", [1]) }))).toEqual([404, DEMO_TEXT.userNotFound]);
  });
});

describe("데모 사용자 추가의 계정 유형", () => {
  const base = { loginId: "partner.kim", name: "김협력", systemRole: "user" as const, departmentId: 4, jobTitle: "외주 개발" };

  it("외부 협력사로 만들면 만료일·허용 프로젝트가 함께 저장된다", async () => {
    install();
    const { user } = valueOf(await createAdminUser({ input: { ...base, ...external("2027-03-31", [2]) } }));
    expect(user).toMatchObject({ accountType: "EXTERNAL", externalExpiresOn: "2027-03-31", externalProjectIds: [2] });
  });

  it("값을 주지 않으면 사내로 만든다", async () => {
    install();
    const { user } = valueOf(await createAdminUser({ input: base }));
    expect(user).toMatchObject({ accountType: "INTERNAL", externalExpiresOn: null, externalProjectIds: [] });
  });

  it("외부 협력사 규칙을 어기면 만들지 않는다", async () => {
    install();
    expect(failureOf(await createAdminUser({ input: { ...base, ...external("2027-03-31", []) } }))).toEqual([400, DEMO_TEXT.invalidExternalAccount]);
    expect(failureOf(await createAdminUser({ input: { ...base, systemRole: "exec", ...external("2027-03-31", [1]) } }))).toEqual([400, DEMO_TEXT.invalidExternalAccount]);
    const users = valueOf(await fetchAdminUsers({ size: 100 })).items;
    expect(users.some((user) => user.loginId === base.loginId)).toBe(false);
  });
});
