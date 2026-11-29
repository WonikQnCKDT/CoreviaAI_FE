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

  it("문구를 고치면 다듬은 값과 version을 PATCH로 보내고, 표를 바꾸며, '지금 화면에 적용'은 라벨 묶음을 다시 받는다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textKo: "사업", textZhTw: "專案", version: 4 })),
    });
    const reloadLabels = renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.editAria, { key: "projects" }) }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_LABEL_TEXT.textKo), { target: { value: " 사업 " } });
    fireEvent.change(within(dialog).getByLabelText(ADMIN_LABEL_TEXT.textZhTw), { target: { value: "專案" } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));
    expect(await screen.findByText(formatLabel(ADMIN_MENU_TEXT.saved, { key: "projects" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ textKo: "사업", textEn: "Projects", textZhTw: "專案", version: 3 });
    expect(within(rowOf("projects")).getByText("사업")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: ADMIN_LABEL_TEXT.applyNow }));
    await waitFor(() => expect(reloadLabels).toHaveBeenCalledTimes(1));
  });

  it("한국어가 비었거나 500자를 넘으면 보내지 않고, 500자는 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/menus": () => jsonOk([menuDto()]),
      "PATCH /api/admin/menus/2": () => jsonOk(menuDto({ textKo: "가".repeat(500), version: 4 })),
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.editAria, { key: "projects" }) }));
    const dialog = screen.getByRole("dialog");
    const ko = within(dialog).getByLabelText(ADMIN_LABEL_TEXT.textKo);
    fireEvent.change(ko, { target: { value: "   " } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));
    expect(within(dialog).getByText(ADMIN_LABEL_TEXT.textKoRequired)).toBeTruthy();
    // 입력칸 maxLength를 넘겨 붙여 넣은 경우(프로그램으로 넣은 값)도 막는다
    fireEvent.change(ko, { target: { value: "가".repeat(501) } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));
    expect(within(dialog).getByText(ADMIN_LABEL_TEXT.textTooLong)).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    // 경계: 500자는 보낸다
    fireEvent.change(ko, { target: { value: "가".repeat(500) } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));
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
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_MENU_TEXT.editAria, { key: "projects" }) }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_LABEL_TEXT.textKo), { target: { value: "사업" } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));
    expect(await within(dialog).findByText(ADMIN_LABEL_TEXT.concurrentModification)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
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
