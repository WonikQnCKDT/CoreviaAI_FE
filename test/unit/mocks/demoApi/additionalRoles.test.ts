import { afterEach, describe, expect, it } from "vitest";
import { changeAdminUserAdditionalRoles, fetchAdminUser, fetchAdminUsers, fetchUserHistories } from "@/features/admin/api/adminApi";
import { installDemoTransport } from "@/shared/api/client";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_DIRECTORY_STORAGE_KEY, demoDirectorySeed } from "@/mocks/demoApi/directory";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 추가 역할 API(FR-ADM-13, SCRUM-196). 기대값은 BE develop PR #74
 * (PATCH /api/admin/users/{userId}/additional-roles, USER_ADDITIONAL_ROLES_CHANGED 감사 로그) 기준이다.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

/** 작업자는 데모 시스템 관리자(백준호, id 13) */
const install = (storage = memoryStorage()) => {
  const transport = createDemoApi({ storage, now: () => new Date("2026-12-02T03:00:00Z"), actor: () => ({ userId: 13, name: "백준호" }) });
  installDemoTransport(transport);
  return { storage, transport };
};
afterEach(() => installDemoTransport(null));

const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error("요청이 실패했습니다");
  return result.data;
};
const HUB = "KNOWLEDGE_HUB_ADMIN";

describe("데모 추가 역할 API (FR-ADM-13, SCRUM-196)", () => {
  it("시드에서는 백준호(시스템 관리자)만 지식 허브 관리자다", async () => {
    install();
    const users = must(await fetchAdminUsers({ size: 100 })).items;
    expect(users.filter((user) => user.additionalRoles.includes(HUB)).map((user) => user.loginId)).toEqual(["junho.baek"]);
    expect(users.find((user) => user.loginId === "junho.baek")?.systemRole).toBe("admin");
  });

  it("지정·해제는 전체 교체이고, 바뀔 때마다 정렬한 전후 목록으로 이력을 남긴다", async () => {
    install();
    expect(must(await changeAdminUserAdditionalRoles({ userId: 1, roles: [HUB] })).additionalRoles).toEqual([HUB]);
    expect(must(await fetchAdminUser({ userId: 1 })).additionalRoles).toEqual([HUB]);
    expect(must(await changeAdminUserAdditionalRoles({ userId: 1, roles: [] })).additionalRoles).toEqual([]);

    const histories = must(await fetchUserHistories({ userId: 1 })).items;
    expect(histories.map(({ action, actorName, changes }) => ({ action, actorName, changes }))).toEqual([
      { action: "USER_ADDITIONAL_ROLES_CHANGED", actorName: "백준호", changes: [{ field: "additionalRoles", before: [HUB], after: [] }] },
      { action: "USER_ADDITIONAL_ROLES_CHANGED", actorName: "백준호", changes: [{ field: "additionalRoles", before: [], after: [HUB] }] },
    ]);
  });

  it("같은 집합(중복 포함)이면 이력 없이 현재 값을 돌려주고 수정 시각도 그대로다", async () => {
    install();
    const before = must(await fetchAdminUser({ userId: 13 }));
    const same = must(await changeAdminUserAdditionalRoles({ userId: 13, roles: [HUB, HUB] }));
    expect(same).toEqual(before);
    expect(must(await fetchUserHistories({ userId: 13 })).items).toEqual([]);
  });

  it("대상 제한이 없다: 비활성 사용자·경영진·본인(작업자)에게도 지정할 수 있다", async () => {
    install();
    for (const userId of [15, 11, 13]) {
      expect(must(await changeAdminUserAdditionalRoles({ userId, roles: [HUB] })).additionalRoles, String(userId)).toEqual([HUB]);
    }
  });

  it("roles가 없거나 배열이 아니거나 모르는 값·null이 섞이면 400, 없는 사용자는 404이며 값은 그대로다", async () => {
    const { transport } = install();
    for (const body of [{}, { roles: null }, { roles: HUB }, { roles: ["UNKNOWN"] }, { roles: [HUB, null] }, { roles: [1] }]) {
      expect(await transport({ method: "PATCH", path: "/admin/users/1/additional-roles", body }), JSON.stringify(body)).toMatchObject({
        ok: false,
        failure: { status: 400, message: DEMO_TEXT.invalidRequest },
      });
    }
    expect(await transport({ method: "PATCH", path: "/admin/users/999/additional-roles", body: { roles: [] } })).toMatchObject({
      ok: false,
      failure: { status: 404, message: DEMO_TEXT.userNotFound },
    });
    expect(await transport({ method: "GET", path: "/admin/users/1/additional-roles" })).toMatchObject({ ok: false });
    expect(must(await fetchAdminUser({ userId: 1 })).additionalRoles).toEqual([]);
    expect(must(await fetchUserHistories({ userId: 1 })).items).toEqual([]);
  });

  it("SCRUM-196 전에 저장된 데이터(추가 역할 칸 없음)는 다른 변경을 지킨 채 시드 기본값을 채운다", async () => {
    const legacy = demoDirectorySeed();
    const users = legacy.users.map(({ additionalRoles: _roles, ...user }) => (user.id === 1 ? { ...user, name: "이름 바꾼 김서연" } : user));
    const storage = memoryStorage();
    storage.data.set(DEMO_DIRECTORY_STORAGE_KEY, JSON.stringify({ ...legacy, users }));
    install(storage);

    expect(must(await fetchAdminUser({ userId: 1 }))).toMatchObject({ name: "이름 바꾼 김서연", additionalRoles: [] });
    expect(must(await fetchAdminUser({ userId: 13 })).additionalRoles).toEqual([HUB]);
  });

  it("저장된 추가 역할 칸이 깨져 있으면 저장값 전체를 시드로 시작한다", async () => {
    const legacy = demoDirectorySeed();
    const storage = memoryStorage();
    storage.data.set(DEMO_DIRECTORY_STORAGE_KEY, JSON.stringify({ ...legacy, users: legacy.users.map((user) => ({ ...user, name: "바뀐 이름", additionalRoles: ["UNKNOWN"] })) }));
    install(storage);
    expect(must(await fetchAdminUser({ userId: 1 })).name).toBe("김서연");
  });
});
