// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

/**
 * 내 업무 옆 영역 '오늘'·'내 업무 상태'(2026-12-17 SCRUM-111 보완).
 * 오늘 일정이 없으면 7일 안의 다음 일정을 보이고, 주말에는 업무일지를 재촉하지 않는다. api 모드 '오늘'은 실제 한국 날짜라 시계를 고정한다.
 */

const SATURDAY = new Date("2026-12-19T01:00:00Z"); // 한국 시각 12-19(토) 10:00
const THURSDAY = new Date("2026-12-17T01:00:00Z"); // 한국 시각 12-17(목) 10:00

const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const schedulePage = (items: unknown[]) => ({ items, page: 0, size: 100, hasNext: false });
const openTodo = (id: number, dueDate: string | null) => ({ id, source: "PERSONAL", title: `할 일 ${id}`, dueDate, done: false, doneAt: null, projectId: null, taskStatus: null, urgency: 4, overdue: false });

const handlers = ({ events = [] as unknown[], worklogDates = [] as string[], todos = [openTodo(1, "2099-01-10")] } = {}) => ({
  "GET /api/me/todos": ({ url }: { url: URL }) => jsonOk(page(url.searchParams.get("done") === "true" ? [] : todos)),
  "GET /api/me/events": () => jsonOk(schedulePage(events)),
  "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/worklogs": () => jsonOk(worklogDates.map((logDate) => ({ logDate }))),
});

const renderAt = async (now: Date, options?: Parameters<typeof handlers>[0]) => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  sessionStorage.clear();
  stubFetch(handlers(options));
  renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
  return screen.findByRole("region", { name: T.todayTitle });
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("내 업무 옆 영역 — 오늘", () => {
  it("주말에 오늘 일정이 없으면 주말 안내와 가장 가까운 다음 일정을 보이고, 업무일지는 재촉하지 않는다", async () => {
    const today = await renderAt(SATURDAY, {
      events: [
        { id: 2, title: "주간 회의", startAt: "2026-12-22T01:00:00Z", endAt: "2026-12-22T02:00:00Z", allDay: false, memo: null },
        { id: 1, title: "설계 검토", startAt: "2026-12-21T01:00:00Z", endAt: "2026-12-21T02:00:00Z", allDay: false, memo: null },
      ],
    });
    expect(await within(today).findByText(T.agendaEmptyWeekend)).toBeTruthy();
    expect(within(today).getByRole("heading", { name: T.agendaTitleNone })).toBeTruthy();
    // 시작 시각이 가장 이른 다음 일정 하나만
    expect(within(today).getByText(T.agendaNext)).toBeTruthy();
    expect(within(today).getByText("설계 검토")).toBeTruthy();
    expect(within(today).getByText(/12\. 21\. \(월\) 10:00/)).toBeTruthy();
    expect(within(today).queryByText("주간 회의")).toBeNull();
    expect(within(today).getByText(T.cardWorklogHintWeekend)).toBeTruthy();
    expect(within(today).queryByText(T.cardWorklogHintTodo)).toBeNull();
  });

  it("오늘 이전에 시작해 오늘까지 이어지는 종일 일정은 오늘 일정으로 센다", async () => {
    const today = await renderAt(THURSDAY, {
      events: [{ id: 3, title: "워크숍", startAt: "2026-12-15T15:00:00Z", endAt: "2026-12-17T15:00:00Z", allDay: true, memo: null }],
    });
    expect(await within(today).findByRole("heading", { name: formatLabel(T.agendaTitle, { count: 1 }) })).toBeTruthy();
    expect(within(today).getByText("워크숍")).toBeTruthy();
    expect(within(today).queryByText(T.agendaNext)).toBeNull();
  });

  it("평일에 7일 안에도 일정이 없으면 안내 한 줄만 보이고, 미작성 업무일지는 작성 버튼(보조)을 보인다", async () => {
    const today = await renderAt(THURSDAY);
    expect(await within(today).findByText(T.agendaEmpty)).toBeTruthy();
    expect(within(today).getByText(formatLabel(T.agendaNoUpcoming, { days: 7 }))).toBeTruthy();
    expect(within(today).getByText(T.cardWorklogHintTodo)).toBeTruthy();
    const button = within(today).getByRole("button", { name: T.writeWorklog });
    expect(button.className).toContain("btn-outline");
  });

  it("오늘 업무일지를 썼으면 '작성함'과 보기 버튼을 보인다", async () => {
    const today = await renderAt(THURSDAY, { worklogDates: ["2026-12-17"] });
    expect(await within(today).findByRole("button", { name: T.viewWorklog })).toBeTruthy();
    expect(within(today).getByText(T.cardWorklogHintDone)).toBeTruthy();
    expect(within(today).queryByRole("button", { name: T.writeWorklog })).toBeNull();
  });
});

describe("내 업무 옆 영역 — 내 업무 상태 문구", () => {
  it("기한 남음에 마감일 없는 할 일이 섞여 있으면 그 수를 따로 알린다", async () => {
    await renderAt(THURSDAY, { todos: [openTodo(1, "2099-01-10"), openTodo(2, null), openTodo(3, null)] });
    const status = await screen.findByRole("region", { name: T.statusTitle });
    expect(within(status).getByText(T.statusOnTime)).toBeTruthy();
    expect(within(status).getByText(formatLabel(T.statusNoDue, { count: 2 }))).toBeTruthy();
    expect(within(status).getByText(formatLabel(T.statusBasis, { count: 3 }))).toBeTruthy();
  });

  it("마감일 없는 할 일이 없으면 안내를 넣지 않는다", async () => {
    await renderAt(THURSDAY);
    const status = await screen.findByRole("region", { name: T.statusTitle });
    expect(within(status).queryByText(/마감일 없는 할 일/)).toBeNull();
  });
});
