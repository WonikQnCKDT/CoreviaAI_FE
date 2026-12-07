// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import ServerCalendarTab from "@/features/mywork/components/ServerCalendarTab";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 캘린더에 직접 추가한 할 일을 마감일에 보이고, 업무·프로젝트·할 일을 누르면 그 화면으로 간다(FR-PSN-02) */

const TODAY = "2026-12-01";

const todo = (overrides: Partial<TodoItem> = {}): TodoItem => ({
  id: 3, source: "personal", key: "personal-3", title: "보고서 제출", dueDate: "2026-12-03", done: false, projectId: null, taskStatus: null, urgency: 3, overdue: false, ...overrides,
});
const calendarTask = { id: 7, source: "TASK", title: "API 설계", startAt: kstDayStart("2026-12-01"), endAt: kstDayStart("2026-12-02"), allDay: true, projectId: 77, taskStatus: "IN_PROGRESS", progress: 40, spentMinutes: 0 };
const baseHandlers = {
  "GET /api/me/events": () => jsonOk({ items: [], page: 0, size: 100, hasNext: false }),
  "GET /api/me/calendar": () => jsonOk({ items: [calendarTask], hasNext: false }),
  "GET /api/me/worklogs": () => jsonOk([]),
};
const renderTab = (element: React.ReactNode) => renderApp({ mode: "api", route: "/", routes: [{ path: "/", element }] });
const dayRegion = (date: string) => screen.findByRole("region", { name: formatLabel(SCHEDULE_TEXT.dayTitle, { date }) });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = () => undefined;
});

afterEach(() => {
  cleanup();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("캘린더 할 일·이동 (컴포넌트)", () => {
  it("할 일을 마감일 칸과 그날 목록에 보이고, 누르면 그 할 일을 연다", async () => {
    stubFetch(baseHandlers);
    const onOpenTodo = vi.fn();
    renderTab(<ServerCalendarTab today={TODAY} todos={[todo(), todo({ id: 4, key: "personal-4", title: "마감 없는 일", dueDate: null })]} onOpenTodo={onOpenTodo} />);
    await dayRegion(TODAY);
    // 월 칸(12-03)에 보인다. 마감일이 없는 할 일은 캘린더에 없다
    expect(within(screen.getByRole("button", { name: "2026-12-03 선택" })).getByText("보고서 제출")).toBeTruthy();
    expect(screen.queryByText("마감 없는 일")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "2026-12-03 선택" }));
    const day = await dayRegion("2026-12-03");
    expect(within(day).getByText(SCHEDULE_TEXT.todo)).toBeTruthy();
    fireEvent.click(within(day).getByRole("button", { name: "보고서 제출" }));
    expect(onOpenTodo).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
    fireEvent.click(within(day).getByRole("button", { name: `${SCHEDULE_TEXT.openTodo}: 보고서 제출` }));
    expect(onOpenTodo).toHaveBeenCalledTimes(2);
  });

  it("보고 있는 달 밖의 마감일(앞뒤 달 칸 포함)은 보이지 않는다", async () => {
    stubFetch(baseHandlers);
    renderTab(<ServerCalendarTab today={TODAY} todos={[todo({ dueDate: "2026-11-30" }), todo({ id: 5, key: "personal-5", title: "새해 할 일", dueDate: "2027-01-01" })]} onOpenTodo={() => undefined} />);
    await dayRegion(TODAY);
    expect(screen.queryByText("보고서 제출")).toBeNull();
    expect(screen.queryByText("새해 할 일")).toBeNull();
  });

  it("업무 제목은 그 업무로, 프로젝트 이름은 프로젝트 화면으로 간다", async () => {
    stubFetch(baseHandlers);
    renderTab(<ServerCalendarTab today={TODAY} projectName={(id) => (id === 77 ? "포털 고도화" : `#${id}`)} />);
    const day = await dayRegion(TODAY);
    expect(within(day).getByRole("link", { name: "API 설계" }).getAttribute("href")).toBe("/projects/77/kanban?task=7");
    expect(within(day).getByRole("link", { name: formatLabel(SCHEDULE_TEXT.openProjectOf, { name: "포털 고도화" }) }).getAttribute("href")).toBe("/projects/77");
  });

  it("할 일을 받지 못하면 일정은 그대로 보이고 안내만 한다", async () => {
    stubFetch(baseHandlers);
    renderTab(<ServerCalendarTab today={TODAY} todos={null} todosFailed />);
    const day = await dayRegion(TODAY);
    expect(within(day).getByText("API 설계")).toBeTruthy();
    expect(screen.getByText(SCHEDULE_TEXT.todosFailed)).toBeTruthy();
  });
});

describe("캘린더 할 일 → 할 일 탭 (api 모드 내 업무)", () => {
  it("캘린더에서 할 일을 고르면 할 일 탭으로 가서 그 항목을 강조한다", async () => {
    const todoDto = { id: 3, source: "PERSONAL", title: "보고서 제출", dueDate: "2026-12-03", done: false, doneAt: null, projectId: null, taskStatus: null, urgency: 3, overdue: false };
    stubFetch({
      ...baseHandlers,
      "GET /api/me/todos": ({ url }) => jsonOk({ items: url.searchParams.get("done") === "true" ? [] : [todoDto], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/?tab=calendar&date=2026-12-03", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const day = await dayRegion("2026-12-03");
    fireEvent.click(await within(day).findByRole("button", { name: "보고서 제출" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: formatLabel(SCHEDULE_TEXT.dayTitle, { date: "2026-12-03" }) })).toBeNull());
    const row = screen.getByText("보고서 제출").closest("li");
    expect(row?.getAttribute("aria-current")).toBe("true");
  });
});
