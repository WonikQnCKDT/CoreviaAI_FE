import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  KNOWLEDGE_HUB_ADMIN,
  changeAdminUserAdditionalRoles,
  fetchAdminUser,
  isKnowledgeHubAdmin,
  withKnowledgeHubAdmin,
} from "@/features/admin/api/adminApi";

/** 02-1 AdminUserResponse + additionalRoles(FR-ADM-13, SCRUM-196) */
const userDto = (overrides: Record<string, unknown> = {}) => ({
  id: 7,
  loginId: "hong.gd",
  name: "홍길동",
  systemRole: "USER",
  status: "ACTIVE",
  departmentId: 3,
  departmentName: "개발팀",
  jobTitle: null,
  lastLoginAt: null,
  additionalRoles: [],
  createdAt: "2026-11-12T03:00:00Z",
  updatedAt: "2026-11-12T03:00:00Z",
  ...overrides,
});

const ok = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });
const fail = (status: number, message: string) => new Response(JSON.stringify({ success: false, response: null, error: { message, status } }), { status });

const fetchMock = vi.fn<typeof fetch>();
const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
  return { path: new URL(String(url), "http://localhost").pathname, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", globalThis);
});
afterEach(() => vi.unstubAllGlobals());

describe("추가 역할 응답 변환 (FR-ADM-13, SCRUM-196)", () => {
  it("추가 역할이 없거나 null·배열이 아니면 빈 목록으로 본다(필드가 생기기 전 서버 응답 포함)", async () => {
    for (const additionalRoles of [undefined, null, "KNOWLEDGE_HUB_ADMIN", {}]) {
      fetchMock.mockResolvedValueOnce(ok(userDto({ additionalRoles })));
      const result = await fetchAdminUser({ userId: 7 });
      expect(result.ok && result.data.additionalRoles, String(additionalRoles)).toEqual([]);
    }
  });

  it("문자열이 아닌 값·빈 값·중복은 버리고, 모르는 역할 값은 지우지 않고 그대로 둔다", async () => {
    fetchMock.mockResolvedValueOnce(ok(userDto({ additionalRoles: ["KNOWLEDGE_HUB_ADMIN", 3, null, "", "KNOWLEDGE_HUB_ADMIN", "FUTURE_ROLE"] })));
    const result = await fetchAdminUser({ userId: 7 });
    expect(result.ok && result.data.additionalRoles).toEqual(["KNOWLEDGE_HUB_ADMIN", "FUTURE_ROLE"]);
    expect(result.ok && isKnowledgeHubAdmin(result.data)).toBe(true);
  });
});

describe("withKnowledgeHubAdmin — 지식 허브 관리자만 켜고 끈 전체 목록", () => {
  it("켜면 한 번만 더하고, 끄면 그것만 빼며, 다른 추가 역할은 그대로 둔다", () => {
    expect(withKnowledgeHubAdmin([], true)).toEqual([KNOWLEDGE_HUB_ADMIN]);
    expect(withKnowledgeHubAdmin([KNOWLEDGE_HUB_ADMIN], true)).toEqual([KNOWLEDGE_HUB_ADMIN]);
    expect(withKnowledgeHubAdmin(["FUTURE_ROLE"], true)).toEqual(["FUTURE_ROLE", KNOWLEDGE_HUB_ADMIN]);
    expect(withKnowledgeHubAdmin([KNOWLEDGE_HUB_ADMIN, "FUTURE_ROLE"], false)).toEqual(["FUTURE_ROLE"]);
    expect(withKnowledgeHubAdmin([], false)).toEqual([]);
  });
});

describe("changeAdminUserAdditionalRoles (PATCH /api/admin/users/{userId}/additional-roles)", () => {
  it("roles 전체를 중복 없이 보내고 응답을 화면 모델로 바꾼다. 빈 목록은 모두 해제다", async () => {
    fetchMock.mockResolvedValueOnce(ok(userDto({ additionalRoles: ["KNOWLEDGE_HUB_ADMIN"] })));
    const granted = await changeAdminUserAdditionalRoles({ userId: 7, roles: ["KNOWLEDGE_HUB_ADMIN", "KNOWLEDGE_HUB_ADMIN"] });
    expect(lastRequest()).toEqual({ path: "/api/admin/users/7/additional-roles", method: "PATCH", body: { roles: ["KNOWLEDGE_HUB_ADMIN"] } });
    expect(granted.ok && granted.data.additionalRoles).toEqual(["KNOWLEDGE_HUB_ADMIN"]);

    fetchMock.mockResolvedValueOnce(ok(userDto()));
    await changeAdminUserAdditionalRoles({ userId: 7, roles: [] });
    expect(lastRequest().body).toEqual({ roles: [] });
  });

  it("404·400은 status와 서버 메시지를 담은 실패로 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(fail(404, "사용자를 찾을 수 없습니다"));
    expect(await changeAdminUserAdditionalRoles({ userId: 99, roles: [] })).toMatchObject({
      ok: false,
      failure: { kind: "http", status: 404, message: "사용자를 찾을 수 없습니다" },
    });
    fetchMock.mockResolvedValueOnce(fail(400, "추가 역할 값을 확인해 주세요"));
    expect(await changeAdminUserAdditionalRoles({ userId: 7, roles: ["X"] })).toMatchObject({ ok: false, failure: { status: 400 } });
  });
});
