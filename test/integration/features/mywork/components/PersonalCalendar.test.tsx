// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import PersonalCalendar from "@/features/mywork/components/PersonalCalendar";
import CalendarPage from "@/pages/calendar/page";
import MyWorkPage from "@/pages/mywork/page";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { SCHEDULE_TEXT, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 사이드바 캘린더(2026-12-09): 월 보기만, 날짜를 누르면 그날 항목 창(추가·수정·삭제·프로젝트 이동·업무일지) */

const TODAY = "2026-12-01";

const event = (overrides: Record<string, unknown> = {}) => ({
  id: 1, title: "주간 회의", startAt: "2026-12-01T01:00:00Z", endAt: "2026-12-01T02:00:00Z", allDay: false, memo: "회의실 A", createdAt: "", updatedAt: "", ...overrides,
});
const calendarTask = (overrides: Record<string, unknown> = {}) => ({
  id: 7, source: "TASK", title: "API 설계", startAt: kstDayStart("2026-12-01"), endAt: kstDayStart("2026-12-04"), allDay: true,
  projectId: 77, taskStatus: "IN_PROGRESS", progress: 40, spentMinutes: 90, ...overrides,
});
const todo = (overrides: Partial<TodoItem> = {}): TodoItem => ({
  id: 3, source: "personal", key: "personal-3", title: "보고서 제출", dueDate: "2026-12-03", done: false, projectId: null, taskStatus: null, urgency: 3, overdue: false, ...overrides,
});
const eventsPage = (items: unknown[]) => ({ items, page: 0, size: 100, hasNext: false });
const handlers = (overrides: Record<string, Parameters<typeof stubFetch>[0][string]> = {}) => ({
  "GET /api/me/events": () => jsonOk(eventsPage([event()])),
  "GET /api/me/calendar": () => jsonOk({ items: [calendarTask()], hasNext: false }),
  "GET /api/me/worklogs": () => jsonOk([]),
  ...overrides,
});

const renderCalendar = (props: Partial<Parameters<typeof PersonalCalendar>[0]> = {}) => {
  const onOpenWorklog = props.onOpenWorklog ?? vi.fn();
  const reloadTodos = props.reloadTodos ?? vi.fn();
  renderApp({
    mode: "api",
    route: "/calendar",
    routes: [{
      path: "/calendar",
      element: (
        <PersonalCalendar today={TODAY} todos={[todo()]} todosFailed={false} reloadTodos={reloadTodos} projectName={(id) => (id === 77 ? "포털 고도화" : `#${id}`)} onOpenWorklog={onOpenWorklog} {...props} />
      ),
    }],
  });
  return { onOpenWorklog, reloadTodos };
};
const cell = (date: string) => screen.findByRole("button", { name: formatLabel(SCHEDULE_TEXT.openDay, { date }) });
const openDay = async (date: string) => {
  fireEvent.click(await cell(date));
  return screen.findByRole("dialog");
};
const lastParams = (calls: { path: string }[], prefix: string) => {
  const matched = calls.filter((c) => c.path.startsWith(prefix));
  return new URL(matched[matched.length - 1].path, "http://x").searchParams;
};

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

describe("사이드바 캘린더 월 보기", () => {
  it("월 보기만 있고, 달력 격자 전체(앞뒤 달 칸 포함)를 한국 날짜 기준으로 받아 할 일·개인 일정·업무를 칸에 놓는다", async () => {
    const { calls } = stubFetch(handlers());
    renderCalendar();
    const first = await cell(TODAY);
    expect(within(first).getByText("10:00 주간 회의")).toBeTruthy();
    expect(within(first).getByText("API 설계")).toBeTruthy();
    expect(within(await cell("2026-12-03")).getByText("보고서 제출")).toBeTruthy();
    // 업무는 종료일(12-03)까지
    expect(within(await cell("2026-12-04")).queryByText("API 설계")).toBeNull();
    // 월·주·일 전환이 없다
    expect(screen.queryByRole("group", { name: SCHEDULE_TEXT.viewLabel })).toBeNull();
    expect(screen.queryByRole("button", { name: SCHEDULE_TEXT.viewWeek })).toBeNull();
    // 6주 격자 첫 칸(11-30 월요일 한국 0시)부터 마지막 칸(01-10) 다음 날까지
    expect(lastParams(calls, "/api/me/events").get("from")).toBe(kstDayStart("2026-11-30"));
    expect(lastParams(calls, "/api/me/calendar").get("to")).toBe(kstDayStart("2027-01-11"));
    expect(lastParams(calls, "/api/me/worklogs").get("from")).toBe("2026-11-30");
  });

  it("할 일·개인 일정·프로젝트 업무를 범례와 색으로 구분한다", async () => {
    stubFetch(handlers());
    renderCalendar();
    const first = await cell(TODAY);
    const legend = screen.getByRole("list", { name: SCHEDULE_TEXT.legendLabel });
    expect(within(legend).getByText(SCHEDULE_TEXT.todo)).toBeTruthy();
    expect(within(legend).getByText(SCHEDULE_TEXT.personal)).toBeTruthy();
    expect(within(legend).getByText(SCHEDULE_TEXT.legendProject)).toBeTruthy();
    // 프로젝트 색에도 amber·emerald가 있어 개인 항목은 테두리 모양으로도 구분한다(할 일 점선, 개인 일정 실선, 업무는 색 채움)
    expect(within(first).getByText("10:00 주간 회의").className).toContain("border-emerald-500");
    expect(within(await cell("2026-12-03")).getByText("보고서 제출").className).toContain("border-dashed");
    const task = within(first).getByText("API 설계").className;
    expect(task).toContain("border-transparent");
    expect(task).not.toContain("border-dashed");
  });

  it("다음 달로 가면 그 달 격자로 다시 받는다", async () => {
    const { calls } = stubFetch(handlers());
    renderCalendar();
    await cell(TODAY);
    fireEvent.click(screen.getByRole("button", { name: SCHEDULE_TEXT.nextMonth }));
    await waitFor(() => expect(lastParams(calls, "/api/me/events").get("from")).toBe(kstDayStart("2026-12-28")));
  });

  it("창이 다시 활성화되면 다른 화면에서 바뀐 업무 기간을 다시 받는다", async () => {
    const { calls } = stubFetch(handlers());
    renderCalendar();
    await cell(TODAY);
    const before = calls.filter((c) => c.path.startsWith("/api/me/calendar")).length;
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith("/api/me/calendar")).length).toBe(before + 1));
  });

  it("initialDate가 있으면 그 날짜의 달을 연다", async () => {
    stubFetch(handlers());
    renderCalendar({ initialDate: "2026-11-15" });
    expect(await screen.findByText(formatLabel(SCHEDULE_TEXT.monthTitle, { year: 2026, month: 11 }))).toBeTruthy();
  });

  it("할 일을 받지 못하면 일정은 그대로 보이고 안내만 한다", async () => {
    stubFetch(handlers());
    renderCalendar({ todos: null, todosFailed: true });
    expect(within(await cell(TODAY)).getByText("API 설계")).toBeTruthy();
    expect(screen.getByText(SCHEDULE_TEXT.todosFailed)).toBeTruthy();
  });

  it("이번 주 강조: 이번 주 칸을 표시하고 이번 주 마감(할 일 마감일·업무 종료일) 건수를 알린다", async () => {
    stubFetch(handlers());
    renderCalendar({ focusWeek: true, todos: [todo(), todo({ id: 4, key: "personal-4", title: "다음 주 일", dueDate: "2026-12-08" })] });
    await cell(TODAY);
    // 11-30(월)~12-06(일). 할 일 1건(12-03) + 업무 1건(12-03 종료)
    expect(screen.getByText(formatLabel(SCHEDULE_TEXT.weekFocus, { from: "2026.11.30 (월)", to: "2026.12.06 (일)", count: 2 }))).toBeTruthy();
    expect((await cell("2026-11-30")).getAttribute("data-week")).toBe("focus");
    expect((await cell("2026-12-06")).getAttribute("data-week")).toBe("focus");
    expect((await cell("2026-12-07")).getAttribute("data-week")).toBeNull();
  });

  it("이번 주 강조는 이번 주가 보이는 달에서만 보이고, 다른 달로 가면 건수 안내와 칸 강조를 숨긴다", async () => {
    const { calls } = stubFetch(handlers());
    renderCalendar({ focusWeek: true });
    await cell(TODAY);
    expect(screen.getByText(/^이번 주\(/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: SCHEDULE_TEXT.nextMonth }));
    await waitFor(() => expect(lastParams(calls, "/api/me/events").get("from")).toBe(kstDayStart("2026-12-28")));
    await cell("2027-01-15");
    expect(screen.queryByText(/^이번 주\(/)).toBeNull();
    expect(document.querySelector("[data-week='focus']")).toBeNull();
  });
});

describe("날짜 창", () => {
  it("그날 항목을 보이고, 업무는 프로젝트로 이동만, 할 일·개인 일정은 수정·삭제를 둔다", async () => {
    stubFetch(handlers({ "GET /api/me/calendar": () => jsonOk({ items: [calendarTask({ endAt: kstDayStart("2026-12-02") }), calendarTask({ id: 8, title: "배포 준비", startAt: kstDayStart("2026-12-03"), endAt: kstDayStart("2026-12-04") })], hasNext: false }) }));
    renderCalendar();
    let dialog = await openDay(TODAY);
    expect(within(dialog).getByText("10:00 주간 회의")).toBeTruthy();
    expect(within(dialog).getByText("회의실 A")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: `${SCHEDULE_TEXT.goProject}: API 설계` }).getAttribute("href")).toBe("/projects/77/kanban?task=7");
    expect(within(dialog).getByText("포털 고도화")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: new RegExp(`API 설계`) })).toBeNull();
    const deleteEvent = within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.delete}: 주간 회의` }) as HTMLButtonElement;
    expect(deleteEvent.disabled).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "닫기" }));

    dialog = await openDay("2026-12-03");
    expect(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.editTodo}: 보고서 제출` })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.deleteTodo}: 보고서 제출` })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: `${SCHEDULE_TEXT.goProject}: 배포 준비` })).toBeTruthy();
  });

  it("항목이 없는 날도 창이 열려 없다고 알리고 추가 버튼을 보인다", async () => {
    stubFetch(handlers());
    renderCalendar();
    const dialog = await openDay("2026-12-10");
    expect(within(dialog).getByText(SCHEDULE_TEXT.dayEmpty)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.add) })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.addTodo) })).toBeTruthy();
  });

  it("창의 '할 일 추가'는 고른 날짜를 마감일로 채워 등록하고, 성공하면 할 일 목록을 다시 받게 한다", async () => {
    const { calls } = stubFetch(handlers({ "POST /api/me/todos": ({ body }) => jsonOk({ id: 9, ...(body as object), done: false, doneAt: null, createdAt: "", updatedAt: "" }) }));
    const { reloadTodos } = renderCalendar();
    const dialog = await openDay("2026-12-10");
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.addTodo) }));
    const form = screen.getByRole("dialog", { name: TODO_TEXT.addTitle });
    expect((within(form).getByLabelText(TODO_TEXT.dueLabel) as HTMLInputElement).value).toBe("2026-12-10");
    fireEvent.change(within(form).getByLabelText(TODO_TEXT.titleLabel), { target: { value: "회의 준비" } });
    fireEvent.click(within(form).getByRole("button", { name: TODO_TEXT.save }));
    expect(await screen.findByText(formatLabel(TODO_TEXT.created, { name: "회의 준비" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ title: "회의 준비", dueDate: "2026-12-10" });
    expect(reloadTodos).toHaveBeenCalled();
  });

  it("창의 '일정 추가'는 고른 날짜로 열고, 한국 시각을 UTC로 보낸 뒤 다시 받는다", async () => {
    let eventCalls = 0;
    const { calls } = stubFetch(handlers({
      "GET /api/me/events": () => {
        eventCalls += 1;
        return jsonOk(eventsPage(eventCalls > 1 ? [event({ id: 2, title: "새 일정", startAt: "2026-12-10T00:00:00Z", endAt: "2026-12-10T01:00:00Z", memo: null })] : []));
      },
      "POST /api/me/events": () => jsonOk(event({ id: 2, title: "새 일정" })),
    }));
    renderCalendar();
    const dialog = await openDay("2026-12-10");
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.add) }));
    const form = screen.getByRole("dialog", { name: SCHEDULE_TEXT.addTitle });
    fireEvent.change(within(form).getByRole("textbox", { name: SCHEDULE_TEXT.titleLabel }), { target: { value: "새 일정" } });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(await screen.findByText("'새 일정' 일정을 추가했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ requestId: expect.any(String), title: "새 일정", startAt: "2026-12-10T00:00:00.000Z", endAt: "2026-12-10T01:00:00.000Z", allDay: false, memo: null });
    await waitFor(() => expect(eventCalls).toBe(2));
  });

  it("달력 위 '일정 추가'·'할 일 추가'는 오늘로 연다", async () => {
    stubFetch(handlers());
    renderCalendar();
    await cell(TODAY);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.addTodo) }));
    const form = screen.getByRole("dialog", { name: TODO_TEXT.addTitle });
    expect((within(form).getByLabelText(TODO_TEXT.dueLabel) as HTMLInputElement).value).toBe(TODAY);
  });

  it("개인 일정 수정이 404면 안내하고 다시 받는다", async () => {
    let eventCalls = 0;
    stubFetch(handlers({
      "GET /api/me/events": () => {
        eventCalls += 1;
        return jsonOk(eventsPage([event()]));
      },
      "PATCH /api/me/events/1": () => jsonFail(404, "일정을 찾을 수 없습니다"),
    }));
    renderCalendar();
    const dialog = await openDay(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.edit}: 주간 회의` }));
    const form = screen.getByRole("dialog", { name: SCHEDULE_TEXT.editTitle });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(await screen.findByText(SCHEDULE_TEXT.notFound)).toBeTruthy();
    await waitFor(() => expect(eventCalls).toBe(2));
  });

  it("개인 일정 삭제: 확인하면 DELETE를 보내고 안내 후 목록을 다시 받는다(날짜 창·수정 창 모두)", async () => {
    let eventCalls = 0;
    const { calls } = stubFetch(handlers({
      "GET /api/me/events": () => {
        eventCalls += 1;
        return jsonOk(eventsPage([event(), event({ id: 2, title: "치과", startAt: "2026-12-01T05:00:00Z", endAt: "2026-12-01T06:00:00Z", memo: null })]));
      },
      "DELETE /api/me/events/1": () => new Response(null, { status: 204 }),
      "DELETE /api/me/events/2": () => new Response(null, { status: 204 }),
    }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderCalendar();
    let dialog = await openDay(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.delete}: 주간 회의` }));
    expect(confirm).toHaveBeenCalledWith(formatLabel(SCHEDULE_TEXT.confirmDelete, { name: "주간 회의" }));
    expect(await screen.findByText(formatLabel(SCHEDULE_TEXT.deleted, { name: "주간 회의" }))).toBeTruthy();
    await waitFor(() => expect(eventCalls).toBe(2));

    dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.edit}: 치과` }));
    const form = screen.getByRole("dialog", { name: SCHEDULE_TEXT.editTitle });
    fireEvent.click(within(form).getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }));
    expect(await screen.findByText(formatLabel(SCHEDULE_TEXT.deleted, { name: "치과" }))).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: SCHEDULE_TEXT.editTitle })).toBeNull());
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/api/me/events/1", "/api/me/events/2"]);
  });

  it("개인 일정 삭제를 취소하면 요청을 보내지 않는다", async () => {
    const { calls } = stubFetch(handlers());
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderCalendar();
    const dialog = await openDay(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.delete}: 주간 회의` }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    expect(screen.queryByText(formatLabel(SCHEDULE_TEXT.deleted, { name: "주간 회의" }))).toBeNull();
  });

  it("개인 일정 삭제가 404(이미 지워졌거나 남의 일정)면 안내하고 다시 받는다", async () => {
    let eventCalls = 0;
    stubFetch(handlers({
      "GET /api/me/events": () => {
        eventCalls += 1;
        return jsonOk(eventsPage([event()]));
      },
      "DELETE /api/me/events/1": () => jsonFail(404, "일정을 찾을 수 없습니다"),
    }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderCalendar();
    const dialog = await openDay(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.delete}: 주간 회의` }));
    expect(await screen.findByText(SCHEDULE_TEXT.notFound)).toBeTruthy();
    await waitFor(() => expect(eventCalls).toBe(2));
  });

  it("개인 일정 삭제가 서버 오류면 안내만 하고 다시 받지 않는다", async () => {
    let eventCalls = 0;
    stubFetch(handlers({
      "GET /api/me/events": () => {
        eventCalls += 1;
        return jsonOk(eventsPage([event()]));
      },
      "DELETE /api/me/events/1": () => jsonFail(500, "서버 오류"),
    }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderCalendar();
    const dialog = await openDay(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.delete}: 주간 회의` }));
    expect(await screen.findByText(SCHEDULE_TEXT.serverError)).toBeTruthy();
    expect(screen.queryByText(formatLabel(SCHEDULE_TEXT.deleted, { name: "주간 회의" }))).toBeNull();
    expect(eventCalls).toBe(1);
  });

  it("할 일 수정·삭제는 내 업무와 같은 API로 보내고 목록을 다시 받게 한다", async () => {
    const { calls } = stubFetch(handlers({
      "PATCH /api/me/todos/3": ({ body }) => jsonOk({ id: 3, ...(body as object), doneAt: null, createdAt: "", updatedAt: "" }),
      "DELETE /api/me/todos/3": () => new Response(null, { status: 204 }),
    }));
    const { reloadTodos } = renderCalendar();
    let dialog = await openDay("2026-12-03");
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.editTodo}: 보고서 제출` }));
    const form = screen.getByRole("dialog", { name: TODO_TEXT.editTitle });
    fireEvent.change(within(form).getByLabelText(TODO_TEXT.dueLabel), { target: { value: "2026-12-05" } });
    fireEvent.click(within(form).getByRole("button", { name: TODO_TEXT.save }));
    expect(await screen.findByText(formatLabel(TODO_TEXT.updated, { name: "보고서 제출" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ dueDate: "2026-12-05" });

    vi.spyOn(window, "confirm").mockReturnValue(true);
    dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: `${SCHEDULE_TEXT.deleteTodo}: 보고서 제출` }));
    expect(await screen.findByText(formatLabel(TODO_TEXT.deleted, { name: "보고서 제출" }))).toBeTruthy();
    expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/me/todos/3")).toBe(true);
    expect(reloadTodos).toHaveBeenCalledTimes(2);
  });

  it("업무일지: 쓴 날은 미리보기와 '열기', 안 쓴 날은 '작성하기'로 그 날짜 업무일지를 연다(작성·수정일로 노트를 붙이지 않는다)", async () => {
    stubFetch(handlers({
      "GET /api/me/worklogs": () => jsonOk([{ logDate: TODAY, content: "" }]),
      [`GET /api/me/worklogs/${TODAY}`]: () => jsonOk({ logDate: TODAY, content: "## 오전\n- **API** 설계 검토", projectId: null }),
    }));
    const { onOpenWorklog } = renderCalendar();
    let dialog = await openDay(TODAY);
    const section = within(dialog).getByRole("region", { name: SCHEDULE_TEXT.worklog });
    expect(await within(section).findByText("오전 API 설계 검토")).toBeTruthy();
    fireEvent.click(within(section).getByRole("button", { name: SCHEDULE_TEXT.worklogOpen }));
    expect(onOpenWorklog).toHaveBeenCalledWith(TODAY);
    fireEvent.click(within(dialog).getByRole("button", { name: "닫기" }));

    dialog = await openDay("2026-12-02");
    const empty = within(dialog).getByRole("region", { name: SCHEDULE_TEXT.worklog });
    expect(within(empty).getByText(SCHEDULE_TEXT.worklogEmpty)).toBeTruthy();
    fireEvent.click(within(empty).getByRole("button", { name: SCHEDULE_TEXT.worklogWrite }));
    expect(onOpenWorklog).toHaveBeenLastCalledWith("2026-12-02");
  });

  it("일반 노트 연결은 서버 API가 생길 때까지 비활성 버튼과 안내만 보인다", async () => {
    stubFetch(handlers());
    renderCalendar();
    const dialog = await openDay(TODAY);
    const section = within(dialog).getByRole("region", { name: SCHEDULE_TEXT.noteLinkTitle });
    expect(within(section).getByText(SCHEDULE_TEXT.noteLinkPending)).toBeTruthy();
    expect((within(section).getByRole("button", { name: SCHEDULE_TEXT.noteLinkAdd }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("제목을 눌러 연·월을 고르면 그 달 격자로 다시 받는다", async () => {
    const { calls } = stubFetch(handlers());
    renderCalendar();
    await cell(TODAY);
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.monthTitle, { year: 2026, month: 12 }) }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerChooseYear, { year: 2026 }) }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerYear, { year: 2025 }) }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerMonth, { month: 3 }) }));
    expect(await screen.findByText(formatLabel(SCHEDULE_TEXT.monthTitle, { year: 2025, month: 3 }))).toBeTruthy();
    // 2025년 3월 격자는 2월 24일(월)부터
    await waitFor(() => expect(lastParams(calls, "/api/me/events").get("from")).toBe(kstDayStart("2025-02-24")));
  });
});

describe("안내 문구", () => {
  it("개인 일정 안내 뒤에 할 일을 추가하면 할 일 안내로 바뀐다(마지막 작업 안내만 보인다)", async () => {
    stubFetch(handlers({
      "POST /api/me/events": () => jsonOk(event({ id: 2, title: "새 일정" })),
      "POST /api/me/todos": ({ body }) => jsonOk({ id: 9, ...(body as object), done: false, doneAt: null, createdAt: "", updatedAt: "" }),
    }));
    renderCalendar();
    await cell(TODAY);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${SCHEDULE_TEXT.add}`) }));
    let form = screen.getByRole("dialog", { name: SCHEDULE_TEXT.addTitle });
    fireEvent.change(within(form).getByRole("textbox", { name: SCHEDULE_TEXT.titleLabel }), { target: { value: "새 일정" } });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(await screen.findByText("'새 일정' 일정을 추가했습니다.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.addTodo) }));
    form = screen.getByRole("dialog", { name: TODO_TEXT.addTitle });
    fireEvent.change(within(form).getByLabelText(TODO_TEXT.titleLabel), { target: { value: "회의 준비" } });
    fireEvent.click(within(form).getByRole("button", { name: TODO_TEXT.save }));
    expect(await screen.findByText(formatLabel(TODO_TEXT.created, { name: "회의 준비" }))).toBeTruthy();
    expect(screen.queryByText("'새 일정' 일정을 추가했습니다.")).toBeNull();
  });
});

describe("캘린더 화면 주소", () => {
  const todoDto = { id: 3, source: "PERSONAL", title: "보고서 제출", dueDate: "2026-12-03", done: false, doneAt: null, projectId: null, taskStatus: null, urgency: 3, overdue: false };
  const pageHandlers = () =>
    handlers({ "GET /api/me/todos": ({ url }) => jsonOk({ items: url.searchParams.get("done") === "true" ? [] : [todoDto], nextCursor: null, hasNext: false }) });

  it("?date=로 그 달을 열고 내 개인 할 일을 마감일에 보인다", async () => {
    stubFetch(pageHandlers());
    renderApp({ mode: "api", route: "/calendar?date=2026-12-03", routes: [{ path: "/calendar", element: <CalendarPage /> }] });
    expect(within(await cell("2026-12-03")).getByText("보고서 제출")).toBeTruthy();
  });

  it("예전 내 업무 캘린더 탭 주소(?tab=calendar)는 같은 날짜·일정으로 캘린더 화면을 연다", async () => {
    stubFetch(pageHandlers());
    renderApp({
      mode: "api",
      route: "/?tab=calendar&date=2026-12-01&schedule=1",
      routes: [
        { path: "/", element: <MyWorkPage /> },
        { path: "/calendar", element: <CalendarPage /> },
      ],
    });
    // 일정 연결은 그 일정 수정 창을 연다
    expect(await screen.findByRole("dialog", { name: SCHEDULE_TEXT.editTitle })).toBeTruthy();
  });
});
