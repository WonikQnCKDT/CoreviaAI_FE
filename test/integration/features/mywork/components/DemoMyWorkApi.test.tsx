// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import CalendarPage from "@/pages/calendar/page";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import ServerNotificationBell from "@/features/notification/components/ServerNotificationBell";
import { SCHEDULE_TEXT, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { projects } from "@/mocks/projects";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 데모 모드도 api 화면을 쓰고 데모 API가 답한다(2026-11-30 결정, 2단계).
 * 서버로는 요청이 나가지 않고, 데모 전용 동작(개인 일정 삭제)은 데모에서만 켜진다.
 */

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetDemoIds();
  window.scrollTo = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("데모 모드 캘린더 — 개인 일정 삭제(데모 전용)", () => {
  it("수정 창의 [일정 삭제]가 켜져 있고, 확인하면 지우고 목록을 다시 받는다", async () => {
    const { fetchMock } = stubFetch({});
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderApp({ mode: "demo", route: "/calendar?date=2027-01-15&schedule=s9", routes: [{ path: "/calendar", element: <CalendarPage /> }] });
    const dialog = await screen.findByRole("dialog");
    const remove = within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement;
    expect(remove.disabled).toBe(false);
    expect(within(dialog).queryByText(SCHEDULE_TEXT.noDelete)).toBeNull();
    fireEvent.click(remove);
    expect(await screen.findByText(formatLabel(SCHEDULE_TEXT.deleted, { name: "1월 주간회의" }))).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("확인을 취소하면 지우지 않는다", async () => {
    stubFetch({});
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderApp({ mode: "demo", route: "/calendar?date=2027-01-15&schedule=s9", routes: [{ path: "/calendar", element: <CalendarPage /> }] });
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("데모 모드 알림 — api 화면 + 데모 API", () => {
  it("미확인 수 배지를 보이고 모두 읽음으로 0이 된다(서버·SSE 연결 없음)", async () => {
    const { fetchMock } = stubFetch({});
    const eventSource = vi.fn();
    vi.stubGlobal("EventSource", eventSource);
    renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: <ServerNotificationBell /> }] });
    const badge = await screen.findByTestId("notification-badge");
    expect(Number(badge.textContent)).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.notifications }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: BUTTON_TEXT.markAllRead }));
    await waitFor(() => expect(screen.queryByTestId("notification-badge")).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(eventSource).not.toHaveBeenCalled();
  });
});

describe("데모 모드 숫자 프로젝트 링크", () => {
  it("/projects/1처럼 숫자 ID로 들어오면 데모 프로젝트(p1) 화면으로 바꿔 연다", async () => {
    stubFetch({});
    renderApp({
      mode: "demo",
      route: "/projects/1/kanban",
      routes: [{ path: "/projects/:projectId", element: <ProjectDetailLayout />, children: [{ path: "kanban", element: <p>칸반 자리</p> }] }],
    });
    expect(await screen.findByText("칸반 자리")).toBeTruthy();
    // 프로젝트 메뉴 링크가 데모 프로젝트 ID로 바뀌어 있다
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(links.some((href) => href.startsWith(`/projects/${projects[0].id}/`))).toBe(true);
    expect(links.some((href) => href.startsWith("/projects/1/"))).toBe(false);
  });
});

describe("데모 초기화", () => {
  it("데모 API 저장값(coreviaai-demo-api-*)과 ID 대응표를 지우고, 다른 저장값은 남긴다", () => {
    localStorage.setItem("coreviaai-demo-api-mywork-v1", "{}");
    localStorage.setItem("coreviaai-demo-api-directory-v2", "{}");
    localStorage.setItem("coreviaai-demo-ids-v1", "{}");
    localStorage.setItem("corevia.language", "ko");
    resetDemoIds();
    expect(localStorage.getItem("coreviaai-demo-api-mywork-v1")).toBeNull();
    expect(localStorage.getItem("coreviaai-demo-api-directory-v2")).toBeNull();
    expect(localStorage.getItem("coreviaai-demo-ids-v1")).toBeNull();
    expect(localStorage.getItem("corevia.language")).toBe("ko");
  });
});

describe("내 업무 목록 필터 — 주소로 정해 열기(전체 현황 카드에서 이동)", () => {
  const pressed = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`) }).getAttribute("aria-pressed");

  it("?filter=late면 지연 필터로 연다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/?tab=todo&filter=late", routes: [{ path: "/", element: <MyWorkPage /> }] });
    await waitFor(() => expect(pressed(TODO_TEXT.kpiLate)).toBe("true"));
    // 데모 모드도 목록 위 한 줄이 지금 보는 범위를 알린다
    expect(await screen.findByText(new RegExp(`^${TODO_TEXT.kpiLate} \\d+건만 보고 있어요$`))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: TODO_TEXT.filterReset }));
    await waitFor(() => expect(pressed(TODO_TEXT.kpiOpen)).toBe("true"));
  });

  it("모르는 값이면 저장된 필터(기본 진행 중)로 연다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/?tab=todo&filter=bogus", routes: [{ path: "/", element: <MyWorkPage /> }] });
    await waitFor(() => expect(pressed(TODO_TEXT.kpiOpen)).toBe("true"));
  });
});
