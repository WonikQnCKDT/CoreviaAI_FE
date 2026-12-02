import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAdminMenus, toAdminMenu, updateAdminMenuText } from "@/features/admin/api/adminMenuApi";

const ok = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });
const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ success: false, response: null, error: { message, status } }), { status });

/** 02. 관리 (API) 메뉴 절의 AdminMenuResponse */
const menuDto = (overrides: Record<string, unknown> = {}) => ({
  id: 2, menuKey: "projects", labelKey: "menu.nav.projects", urlPath: "/projects", sortOrder: 1, parentId: null,
  requiredRole: null, active: true, textKo: "프로젝트", textEn: "Projects", textZhTw: null, version: 3, ...overrides,
});

const fetchMock = vi.fn<typeof fetch>();
const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
  return { url: new URL(String(url), "http://localhost"), method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("메뉴 관리 API (FR-ADM-08, SCRUM-177)", () => {
  it("GET /api/admin/menus: 화면 모델로 바꾸고, 깨진 항목은 버리며, 모르는 역할은 null(전원)로 본다", async () => {
    fetchMock.mockResolvedValueOnce(
      ok([menuDto(), menuDto({ id: 0 }), menuDto({ id: 5, menuKey: "admin", requiredRole: "SYSTEM_ADMIN", urlPath: null }), menuDto({ id: 6, requiredRole: "ROOT" })]),
    );
    const result = await fetchAdminMenus();
    expect(lastRequest().url.pathname).toBe("/api/admin/menus");
    expect(result.ok).toBe(true);
    if (result.ok !== true) return;
    expect(result.data.map((m) => m.id)).toEqual([2, 5, 6]);
    expect(result.data[0]).toEqual({
      id: 2, menuKey: "projects", labelKey: "menu.nav.projects", urlPath: "/projects", sortOrder: 1, parentId: null,
      parentMenuKey: null, requiredRole: null, active: true, textKo: "프로젝트", textEn: "Projects", textZhTw: null, version: 3,
    });
    expect(result.data[1]).toMatchObject({ requiredRole: "SYSTEM_ADMIN", urlPath: "" });
    expect(result.data[2].requiredRole).toBeNull();
  });

  it("GET: 하위 메뉴는 parentId·parentMenuKey를 받고, 상위 키가 없거나 빈 값·문자열이 아니면 null(SCRUM-192)", async () => {
    fetchMock.mockResolvedValueOnce(
      ok([
        menuDto({ id: 7, menuKey: "admin-users", parentId: 5, parentMenuKey: "admin" }),
        menuDto({ id: 8, parentId: 6, parentMenuKey: "" }),
        menuDto({ id: 9, parentId: 6, parentMenuKey: 6 }),
        menuDto({ id: 10 }),
      ]),
    );
    const result = await fetchAdminMenus();
    expect(result.ok === true && result.data.map(({ parentId, parentMenuKey }) => ({ parentId, parentMenuKey }))).toEqual([
      { parentId: 5, parentMenuKey: "admin" },
      { parentId: 6, parentMenuKey: null },
      { parentId: 6, parentMenuKey: null },
      { parentId: null, parentMenuKey: null },
    ]);
  });

  it("관리자가 아니면(404) 실패를 그대로 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(fail(404, "Not Found"));
    const result = await fetchAdminMenus();
    expect(result.ok).toBe(false);
    if (result.ok === false) expect(result.failure).toMatchObject({ kind: "http", status: 404 });
  });

  it("PATCH: 앞뒤 공백을 지우고 비운 번역은 null(번역 누락)로, version을 함께 보낸다", async () => {
    fetchMock.mockResolvedValueOnce(ok(menuDto({ textKo: "사업", textEn: null, version: 4 })));
    const result = await updateAdminMenuText({ menuId: 2, texts: { textKo: "  사업 ", textEn: "  ", textZhTw: "專案" }, version: 3 });
    expect(lastRequest()).toMatchObject({ method: "PATCH", body: { textKo: "사업", textEn: null, textZhTw: "專案", version: 3 } });
    expect(lastRequest().url.pathname).toBe("/api/admin/menus/2");
    expect(result.ok === true && result.data.version).toBe(4);
  });

  it("PATCH 409(동시 수정)는 실패로, 성공 응답이 깨졌으면 가짜 성공 대신 실패로 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(fail(409, "다른 사용자가 먼저 수정했습니다"));
    const conflict = await updateAdminMenuText({ menuId: 2, texts: { textKo: "a", textEn: "", textZhTw: "" }, version: 0 });
    expect(conflict.ok === false && conflict.failure).toMatchObject({ status: 409 });
    fetchMock.mockResolvedValueOnce(ok({ unexpected: true }));
    const broken = await updateAdminMenuText({ menuId: 2, texts: { textKo: "a", textEn: "", textZhTw: "" }, version: 0 });
    expect(broken.ok).toBe(false);
  });

  it("toAdminMenu: id·menuKey·labelKey가 없으면 버린다", () => {
    expect(toAdminMenu(menuDto({ menuKey: null }) as never)).toBeNull();
    expect(toAdminMenu(menuDto({ labelKey: 1 }) as never)).toBeNull();
    expect(toAdminMenu(null as never)).toBeNull();
  });
});
