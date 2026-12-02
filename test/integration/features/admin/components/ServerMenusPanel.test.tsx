// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerMenusPanel from "@/features/admin/components/ServerMenusPanel";
import { ADMIN_LABEL_TEXT, ADMIN_MENU_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import Sidebar from "@/layouts/Sidebar";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { NAV_TEXT } from "@/shared/i18n/catalog/menu";
import { I18nContext } from "@/shared/i18n/i18nContext";
import { applyLabels, formatLabel, resetLabels } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const menuDto = (overrides: Record<string, unknown> = {}) => ({
  id: 2, menuKey: "projects", labelKey: "menu.nav.projects", urlPath: "/projects", sortOrder: 1, parentId: null,
  requiredRole: null, active: true, textKo: "프로젝트", textEn: "Projects", textZhTw: null, version: 3, ...overrides,
});
const ADMIN_MENU = menuDto({ id: 5, menuKey: "admin", labelKey: "menu.nav.admin", urlPath: "/admin", sortOrder: 4, requiredRole: "SYSTEM_ADMIN", textKo: "시스템 관리", textEn: "Administration", textZhTw: "系統管理", version: 0 });
const labelDto = (overrides: Record<string, unknown> = {}) => ({
  id: 41, labelKey: "menu.nav.projects", textKo: "프로젝트", textEn: "Projects", textZhTw: null, version: 3, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...overrides,
});

const renderPanel = (reloadLabels = vi.fn(async () => undefined)) => {
  render(
    <I18nContext.Provider value={{ language: "ko", canChangeLanguage: true, changeLanguage: vi.fn(async () => ({ ok: true as const })), reloadLabels }}>
      <ServerMenusPanel />
    </I18nContext.Provider>,
  );
  return reloadLabels;
};
const rowOf = (menuKey: string) => screen.getByText(menuKey).closest("tr") as HTMLElement;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const names = (key: string, language: string) => ({ key, language });
/** 문구 칸(버튼 이름 = 문구 + '{key} {언어} 문구 수정')을 눌러 입력칸을 연다 */
const openCell = async (key: string, language: string) => {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${escape(formatLabel(ADMIN_LABEL_TEXT.cellAria, names(key, language)))}$`) }));
  return screen.getByLabelText(formatLabel(ADMIN_LABEL_TEXT.cellInputAria, names(key, language))) as HTMLInputElement;
};
const typeAndEnter = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
};

beforeEach(() => {
  resetLabels();
});
afterEach(() => {
  cleanup();
  resetLabels();
  vi.unstubAllGlobals();
});

describe("ServerMenusPanel 메뉴 관리 (FR-ADM-08, SCRUM-177)", () => {
  it("메뉴마다 세 언어 문구·번역 누락·노출 대상·상태를 보이고, 문구는 글자 그대로 그린다", async () => {
    stubFetch({ "GET /api/admin/menus": () => jsonOk([menuDto({ textKo: "<b>프로젝트</b>" }), ADMIN_MENU]) });
    renderPanel();
    const row = await screen.findByText("projects").then(() => rowOf("projects"));
    expect(within(row).getByText("<b>프로젝트</b>")).toBeTruthy();
    expect(row.querySelector("b")).toBeNull();
    expect(within(row).getByText("Projects")).toBeTruthy();
    expect(within(row).getByText(ADMIN_LABEL_TEXT.missing)).toBeTruthy();
    expect(within(row).getByText(ADMIN_MENU_TEXT.roleAll)).toBeTruthy();
    expect(within(rowOf("admin")).getByText(ADMIN_MENU_TEXT.roleSystemAdmin)).toBeTruthy();
    expect(within(row).getByText(ADMIN_MENU_TEXT.active)).toBeTruthy();
  });

  it("하위 메뉴는 BE 순서와 상관없이 상위 메뉴 바로 아래에 상위 메뉴 키와 함께 보인다(SCRUM-192)", async () => {
    const PROJECT_ADMIN = menuDto({ id: 16, menuKey: "project-admin", labelKey: "menu.nav.projectAdmin", urlPath: "/admin/projects", sortOrder: 12, requiredRole: "SYSTEM_ADMIN", textKo: "프로젝트 관리" });
    const USERS = menuDto({ id: 7, menuKey: "admin-users", labelKey: "menu.admin.users", urlPath: "/admin/users", sortOrder: 5, parentId: 5, parentMenuKey: "admin", requiredRole: "SYSTEM_ADMIN", textKo: "사용자" });
    const PM = menuDto({ id: 18, menuKey: "project-pm", labelKey: "menu.admin.pmReassign", urlPath: "/admin/projects/pm", sortOrder: 14, parentId: 16, parentMenuKey: "project-admin", requiredRole: "SYSTEM_ADMIN", textKo: "PM 재지정" });
    stubFetch({ "GET /api/admin/menus": () => jsonOk([PM, menuDto(), USERS, PROJECT_ADMIN, ADMIN_MENU]) });
    renderPanel();
    await screen.findByText("project-pm");
    const keys = Array.from(document.querySelectorAll("tbody tr td:first-child p.font-mono:first-child")).map((p) => p.textContent);
    expect(keys).toEqual(["projects", "admin", "admin-users", "project-admin", "project-pm"]);
    expect(within(rowOf("admin-users")).getByText(formatLabel(ADMIN_MENU_TEXT.parentMenu, { key: "admin" }))).toBeTruthy();
    expect(within(rowOf("project-pm")).getByText(formatLabel(ADMIN_MENU_TEXT.parentMenu, { key: "project-admin" }))).toBeTruthy();
    expect(within(rowOf("admin")).queryByText(formatLabel(ADMIN_MENU_TEXT.parentMenu, { key: "admin" }))).toBeNull();
  });

  it("들여쓰기는 깊이만큼 늘고, 최상위 메뉴는 들여 쓰지 않는다", async () => {
    const USERS = menuDto({ id: 7, menuKey: "admin-users", urlPath: "/admin/users", sortOrder: 5, parentId: 5, parentMenuKey: "admin" });
    const DEEP = menuDto({ id: 9, menuKey: "admin-users-detail", urlPath: "/admin/users/detail", sortOrder: 6, parentId: 7, parentMenuKey: "admin-users" });
    stubFetch({ "GET /api/admin/menus": () => jsonOk([DEEP, USERS, ADMIN_MENU]) });
    renderPanel();
    await screen.findByText("admin-users-detail");
    const indentOf = (menuKey: string) => (rowOf(menuKey).querySelector("[data-depth]") as HTMLElement).style.paddingLeft;
    expect(indentOf("admin")).toBe("");
    expect(indentOf("admin-users")).toBe("0.75rem");
    expect(indentOf("admin-users-detail")).toBe("1.5rem");
  });

  it("칸을 눌러 고치고 Enter를 누르면 다듬은 값과 version을 PATCH로 보내고, 표를 바꾸며, '지금 화면에 적용'은 라벨 묶음을 다시 받는다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textKo: "사업", version: 4 })),
    });
    const reloadLabels = renderPanel();
    typeAndEnter(await openCell("projects", ADMIN_LABEL_TEXT.textKo), " 사업 ");
    expect(await screen.findByText(formatLabel(ADMIN_MENU_TEXT.saved, { key: "projects" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ textKo: "사업", textEn: "Projects", textZhTw: null, version: 3 });
    expect(within(rowOf("projects")).getByText("사업")).toBeTruthy();
    expect(screen.queryByLabelText(formatLabel(ADMIN_LABEL_TEXT.cellInputAria, names("projects", ADMIN_LABEL_TEXT.textKo)))).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: ADMIN_LABEL_TEXT.applyNow }));
    await waitFor(() => expect(reloadLabels).toHaveBeenCalledTimes(1));
  });

  it("줄마다 [수정]·[변경 이력]이 있고, [수정]은 그 줄의 세 칸을 그 자리에서 열며 [저장]·[취소]로 바뀐다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto(), ADMIN_MENU]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textZhTw: "專案", version: 4 })),
    });
    renderPanel();
    const row = await screen.findByText("projects").then(() => rowOf("projects"));
    const edit = within(row).getByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.editAria, { key: "projects" }) });
    expect(edit.textContent).toBe(BUTTON_TEXT.edit);
    expect(within(row).getByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.historyAria, { key: "projects" }) })).toBeTruthy();

    fireEvent.click(edit);
    const inputs = within(row).getAllByRole("textbox") as HTMLInputElement[];
    expect(inputs.map((input) => input.value)).toEqual(["프로젝트", "Projects", ""]);
    expect(inputs[0].className.split(" ")).not.toContain("field");
    expect(within(rowOf("admin")).queryAllByRole("textbox")).toHaveLength(0);
    expect(within(row).queryByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.historyAria, { key: "projects" }) })).toBeNull();

    fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.cancel }));
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);

    fireEvent.click(within(row).getByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.editAria, { key: "projects" }) }));
    fireEvent.change(within(row).getAllByRole("textbox")[2], { target: { value: "專案" } });
    fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.save }));
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ textKo: "프로젝트", textEn: "Projects", textZhTw: "專案", version: 3 }));
    expect(await within(rowOf("projects")).findByText("專案")).toBeTruthy();
  });

  it("저장 실패(서버 오류)는 편집을 유지하고 줄 아래에 이유를 보인다", async () => {
    stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonFail(500, "Internal Server Error"),
    });
    renderPanel();
    typeAndEnter(await openCell("projects", ADMIN_LABEL_TEXT.textEn), "Work");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByLabelText(formatLabel(ADMIN_LABEL_TEXT.cellInputAria, names("projects", ADMIN_LABEL_TEXT.textEn))) as HTMLInputElement).value).toBe("Work");
  });

  it("Esc를 누르면 저장하지 않고 닫으며, 값을 바꾸지 않고 Enter를 누르면 요청 없이 닫는다", async () => {
    const { calls } = stubFetch({ "GET /api/admin/menus": () => jsonOk([menuDto()]) });
    renderPanel();
    const input = await openCell("projects", ADMIN_LABEL_TEXT.textEn);
    expect(input.value).toBe("Projects");
    fireEvent.change(input, { target: { value: "Other" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(within(rowOf("projects")).getByText("Projects")).toBeTruthy();
    typeAndEnter(await openCell("projects", ADMIN_LABEL_TEXT.textEn), "Projects");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("번역 누락 칸도 눌러 채울 수 있다(빈 입력칸으로 열린다)", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textZhTw: "專案", version: 4 })),
    });
    renderPanel();
    const input = await openCell("projects", ADMIN_LABEL_TEXT.textZhTw);
    expect(input.value).toBe("");
    typeAndEnter(input, "專案");
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ textKo: "프로젝트", textEn: "Projects", textZhTw: "專案", version: 3 }));
  });

  it("한국어가 비었거나 500자를 넘으면 보내지 않고 칸 아래에 이유를 보이며, 500자는 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textKo: "가".repeat(500), version: 4 })),
    });
    renderPanel();
    const ko = await openCell("projects", ADMIN_LABEL_TEXT.textKo);
    typeAndEnter(ko, "   ");
    expect(await screen.findByText(ADMIN_LABEL_TEXT.textKoRequired)).toBeTruthy();
    // 입력칸 maxLength를 넘겨 넣은 경우(프로그램으로 넣은 값)도 막는다
    typeAndEnter(ko, "가".repeat(501));
    expect(await screen.findByText(ADMIN_LABEL_TEXT.textTooLong)).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    typeAndEnter(ko, "가".repeat(500));
    await waitFor(() => expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1));
  });

  it("동시 수정(409)이면 안내하고 목록을 다시 받는다", async () => {
    let lists = 0;
    stubFetch({
      "GET /api/admin/menus": () => {
        lists += 1;
        return jsonOk([menuDto({ version: lists > 1 ? 4 : 3 })]);
      },
      "PATCH /api/admin/menus/2": () => jsonFail(409, "CONCURRENT_MODIFICATION"),
    });
    renderPanel();
    typeAndEnter(await openCell("projects", ADMIN_LABEL_TEXT.textKo), "사업");
    expect(await screen.findByText(ADMIN_LABEL_TEXT.concurrentModification)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("목록 조회 실패(관리자 아님 404 등)는 안내와 다시 시도를 보인다", async () => {
    let fail = true;
    stubFetch({ "GET /api/admin/menus": () => (fail ? jsonFail(404, "Not Found") : jsonOk([menuDto()])) });
    renderPanel();
    expect(await screen.findByText(ADMIN_MENU_TEXT.loadFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.retry }));
    expect(await screen.findByText("projects")).toBeTruthy();
  });

  it("변경 이력: 라벨 키가 정확히 같은 라벨을 찾아 그 이력을 연다(비슷한 키는 고르지 않는다)", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto({ id: 40, labelKey: "menu.nav.projectsOld" }), labelDto()], nextCursor: null, hasNext: false }),
      "GET /api/admin/i18n/labels/41/histories": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.historyAria, { key: "projects" }) }));
    expect(await screen.findByRole("dialog", { name: new RegExp(`${ADMIN_TEXT.history} · menu.nav.projects$`) })).toBeTruthy();
    expect(new URL(calls.find((c) => c.path.startsWith("/api/admin/i18n/labels?"))!.path, "http://x").searchParams.get("keyword")).toBe("menu.nav.projects");
    await waitFor(() => expect(calls.some((c) => c.path.startsWith("/api/admin/i18n/labels/41/histories"))).toBe(true));
  });

  it("변경 이력: 라벨을 찾지 못하면 다국어 라벨 탭에서 찾으라고 안내한다", async () => {
    stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "GET /api/admin/i18n/labels": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.historyAria, { key: "projects" }) }));
    expect(await screen.findByText(formatLabel(ADMIN_MENU_TEXT.historyNotFound, { key: "menu.nav.projects" }))).toBeTruthy();
  });
});

describe("주 메뉴 문구는 BE 메뉴 라벨(menu.nav.*)을 따른다 — 재배포 없이 반영", () => {
  const renderSidebar = () =>
    renderApp({
      mode: "api",
      route: "/",
      routes: [{ path: "/", element: <Sidebar mobileOpen={false} onClose={() => {}} collapsed={false} onToggleCollapse={() => {}} /> }],
    });

  it("라벨 묶음이 없으면 기본 문구, 관리자가 바꾼 문구(menu.nav.projects)가 내려오면 그 문구를 글자 그대로 보인다", () => {
    renderSidebar();
    expect(screen.getByRole("link", { name: NAV_TEXT.projects })).toBeTruthy();
    expect(NAV_TEXT.projects).toBe("프로젝트");
    cleanup();
    applyLabels({ language: "ko", labels: { "menu.nav.projects": "<i>사업 관리</i>" } });
    renderSidebar();
    const link = screen.getByRole("link", { name: "<i>사업 관리</i>" });
    expect(link.getAttribute("href")).toBe("/projects");
    expect(link.querySelector("i:not([class])")).toBeNull();
  });
});
