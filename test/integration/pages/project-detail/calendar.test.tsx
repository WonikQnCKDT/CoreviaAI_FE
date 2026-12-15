// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectCalendarPage from "@/pages/project-detail/calendar";
import { useDemoStore } from "@/stores/DemoStore";
import { TASK_DETAIL_TEXT } from "@/features/board/i18n/ko";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { PROJECT_CALENDAR_TEXT } from "@/features/project/i18n/ko";
import { WBS_FORM_TEXT } from "@/features/wbs/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/**
 * api 모드 프로젝트 캘린더(FR-PRJ-06). 오늘은 2026-12-10(한국), 달력은 11/30(월)~2027-01-10 6주.
 * 조회 범위는 한국 날짜 00:00 기준 [11/30, 1/11).
 */
const FROM = "2026-11-29T15:00:00.000Z";
const TO = "2027-01-10T15:00:00.000Z";
const CALENDAR = "/api/projects/77/calendar";

const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: "itProject", methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["wbs", "kanban", "calendar"], progress: 0, version: 0,
};

/** 화면을 보는 사람(홍길동, 서버 5번)은 PM이라 캘린더 등록 권한(CALENDAR_EDIT ALL)을 가진다 */
const ME = 5;
const MEMBERS = [{ userId: ME, name: "홍길동", actor: "pm" as const, actors: ["pm" as const], assignedTaskCount: 0 }];
const PERMISSIONS = [{ actor: "PM", action: "CALENDAR_EDIT", feature: "CALENDAR", pmRequired: true, pmOnly: false, scope: "ALL" }];

const SeedServerProject = ({ children, project = detail }: { children: ReactNode; project?: ServerProjectDetail }) => {
  const { syncServerProjectDetail, updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { serverUserId: ME });
    syncServerProjectDetail({ detail: project, phases: [], members: MEMBERS });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const item = (source: "EVENT" | "TASK", id: number, title: string, startAt: string, endAt: string, allDay = true) => ({ source, id, title, startAt, endAt, allDay });
/** 중간보고(12/10 종일), 업무 'API 설계'(12/1~12/5) */
const ITEMS = [
  item("TASK", 103, "API 설계", "2026-11-30T15:00:00.000Z", "2026-12-05T15:00:00.000Z"),
  item("EVENT", 7, "중간보고 <img src=x onerror=alert(1)>", "2026-12-09T15:00:00.000Z", "2026-12-10T15:00:00.000Z"),
];

const render = (h: Parameters<typeof stubFetch>[0], project: ServerProjectDetail = detail) => {
  const stub = stubFetch({ "GET /api/projects/77/action-permissions": () => jsonOk(PERMISSIONS), ...h });
  renderApp({
    mode: "api",
    route: "/projects/77/calendar",
    routes: [{ path: "/projects/:projectId/calendar", element: <ProjectCalendarPage /> }],
    wrap: (tree) => <SeedServerProject project={project}>{tree}</SeedServerProject>,
  });
  return stub;
};
const day = (date: string) => screen.getByRole("button", { name: `${date} 일정 보기` });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("api 모드 프로젝트 캘린더 (FR-PRJ-06)", () => {
  it("이번 달 6주 범위로 받아, 업무 기간은 걸친 날마다·일정은 그날에 텍스트로만 보인다", async () => {
    const { calls } = render({ [`GET ${CALENDAR}`]: () => jsonOk(ITEMS) });
    expect(await screen.findByText("2026년 12월")).toBeTruthy();
    await waitFor(() => expect(within(day("2026-12-10")).getByText(ITEMS[1].title)).toBeTruthy());
    expect(calls[0].path).toBe(`${CALENDAR}?from=${encodeURIComponent(FROM)}&to=${encodeURIComponent(TO)}`);
    // 12/1~12/5(종료 12/6 00:00은 포함하지 않는다)
    expect(within(day("2026-12-01")).getByText("API 설계")).toBeTruthy();
    expect(within(day("2026-12-05")).getByText("API 설계")).toBeTruthy();
    expect(within(day("2026-12-06")).queryByText("API 설계")).toBeNull();
    expect(within(day("2026-11-30")).queryByText("API 설계")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    // 같은 업무는 걸친 날마다 같은 색, 프로젝트 일정(테두리)과는 다른 모양
    const chipClass = (date: string, text: string) => within(day(date)).getByText(text).className;
    expect(chipClass("2026-12-01", "API 설계")).toBe(chipClass("2026-12-05", "API 설계"));
    expect(chipClass("2026-12-10", ITEMS[1].title)).toContain("border-emerald-500");
    expect(screen.getByRole("tab", { name: PROJECT_MENU_TEXT.calendar }).getAttribute("aria-selected")).toBe("true");
  });

  it("같은 날의 다른 업무는 번호가 8 차이 나도 서로 다른 색으로 보인다", async () => {
    render({
      [`GET ${CALENDAR}`]: () =>
        jsonOk([
          item("TASK", 103, "API 설계", "2026-11-30T15:00:00.000Z", "2026-12-05T15:00:00.000Z"),
          item("TASK", 111, "화면 설계", "2026-11-30T15:00:00.000Z", "2026-12-05T15:00:00.000Z"),
        ]),
    });
    await waitFor(() => expect(within(day("2026-12-02")).getByText("화면 설계")).toBeTruthy());
    expect(within(day("2026-12-02")).getByText("API 설계").className).not.toBe(within(day("2026-12-02")).getByText("화면 설계").className);
  });

  it("다음 달로 가면 그 달 범위로 다시 받는다", async () => {
    const { calls } = render({ [`GET ${CALENDAR}`]: () => jsonOk([]) });
    await screen.findByText("2026년 12월");
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith(CALENDAR))).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: SCHEDULE_TEXT.nextMonth }));
    expect(await screen.findByText("2027년 1월")).toBeTruthy();
    // 2027-01: 2026-12-28(월) ~ 2027-02-07
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith(CALENDAR)).at(-1)?.path).toBe(`${CALENDAR}?from=${encodeURIComponent("2026-12-27T15:00:00.000Z")}&to=${encodeURIComponent("2027-02-07T15:00:00.000Z")}`));
  });

  it("제목을 눌러 왼쪽 메뉴 캘린더와 같은 연·월 선택으로 옮기면 그 달 범위로 다시 받는다", async () => {
    const { calls } = render({ [`GET ${CALENDAR}`]: () => jsonOk([]) });
    await screen.findByText("2026년 12월");
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.monthTitle, { year: 2026, month: 12 }) }));
    // 월 그리드가 먼저, 연도 글자를 누르면 연도 그리드
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerChooseYear, { year: 2026 }) }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerYear, { year: 2025 }) }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerMonth, { month: 3 }) }));
    expect(await screen.findByText("2025년 3월")).toBeTruthy();
    // 2025-03: 2025-02-24(월) ~ 2025-04-06
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith(CALENDAR)).at(-1)?.path).toBe(`${CALENDAR}?from=${encodeURIComponent("2025-02-23T15:00:00.000Z")}&to=${encodeURIComponent("2025-04-06T15:00:00.000Z")}`));
  });

  it("날짜를 누르면 그날 항목이 보이고, 일정을 추가하면 한국 시각을 UTC로 보내고 다시 받는다", async () => {
    let lists = 0;
    const { calls } = render({
      [`GET ${CALENDAR}`]: () => {
        lists += 1;
        return jsonOk(ITEMS);
      },
      [`POST ${CALENDAR}/events`]: ({ body }) => jsonOk(item("EVENT", 8, (body as { title: string }).title, "2026-12-10T00:00:00.000Z", "2026-12-10T01:00:00.000Z", false)),
    });
    await waitFor(() => expect(within(day("2026-12-10")).getByText(ITEMS[1].title)).toBeTruthy());
    fireEvent.click(day("2026-12-10"));
    const dayDialog = await screen.findByRole("dialog", { name: "2026-12-10 일정" });
    expect(within(dayDialog).getByText(ITEMS[1].title)).toBeTruthy();
    expect(within(dayDialog).getByText(PROJECT_CALENDAR_TEXT.noEdit)).toBeTruthy();
    fireEvent.click(within(dayDialog).getByRole("button", { name: PROJECT_CALENDAR_TEXT.add }));

    const form = await screen.findByRole("dialog", { name: PROJECT_CALENDAR_TEXT.addTitle });
    expect(within(form).queryByLabelText(SCHEDULE_TEXT.memo)).toBeNull();
    fireEvent.change(within(form).getByLabelText(SCHEDULE_TEXT.titleLabel), { target: { value: "  킥오프  " } });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(await screen.findByText(PROJECT_CALENDAR_TEXT.created)).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ title: "킥오프", startAt: "2026-12-10T00:00:00.000Z", endAt: "2026-12-10T01:00:00.000Z", allDay: false });
    await waitFor(() => expect(lists).toBe(2));
  });

  it("WBS 없이 캘린더에서 업무를 만들고 선택한 날짜와 함께 저장한다", async () => {
    const { calls } = render({
      [`GET ${CALENDAR}`]: () => jsonOk([]),
      "GET /api/projects/77/members": () => jsonOk({ items: [{ userId: 5, name: "홍길동", actor: "PM", assignedTaskCount: 0 }], nextCursor: null, hasNext: false }),
      "POST /api/projects/77/calendar/tasks": ({ body }) => jsonOk({ taskId: 91, tasks: [{ id: 91, name: (body as { name: string }).name, phaseId: null }] }),
    }, { ...detail, features: ["calendar"] });
    fireEvent.click(await screen.findByRole("button", { name: "2026-12-10 일정 보기" }));
    const dayDialog = await screen.findByRole("dialog", { name: "2026-12-10 일정" });
    fireEvent.click(within(dayDialog).getByRole("button", { name: "업무 추가" }));
    const form = await screen.findByRole("dialog", { name: WBS_FORM_TEXT.createTitle });
    expect((within(form).getByLabelText(WBS_FORM_TEXT.startDate) as HTMLInputElement).value).toBe("2026-12-10");
    expect((within(form).getByLabelText(WBS_FORM_TEXT.endDate) as HTMLInputElement).value).toBe("2026-12-10");
    fireEvent.change(within(form).getByLabelText(WBS_FORM_TEXT.name), { target: { value: "캘린더 업무" } });
    fireEvent.click(within(form).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    await screen.findByText("업무를 추가했습니다.");
    expect(calls.find((call) => call.path === "/api/projects/77/calendar/tasks")?.body).toMatchObject({
      name: "캘린더 업무", phaseId: null, parentTaskId: null, startDate: "2026-12-10", endDate: "2026-12-10",
    });
  });

  it("종료가 시작보다 앞이거나 제목이 비면 보내지 않는다", async () => {
    const { calls } = render({ [`GET ${CALENDAR}`]: () => jsonOk([]) });
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_CALENDAR_TEXT.add }));
    const form = await screen.findByRole("dialog", { name: PROJECT_CALENDAR_TEXT.addTitle });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(within(form).getByRole("alert").textContent).toBe(SCHEDULE_TEXT.titleRequired);
    fireEvent.change(within(form).getByLabelText(SCHEDULE_TEXT.titleLabel), { target: { value: "역순" } });
    fireEvent.change(within(form).getByLabelText(SCHEDULE_TEXT.endTime), { target: { value: "08:00" } });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(within(form).getByRole("alert").textContent).toBe(SCHEDULE_TEXT.periodInvalid);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("보관된 프로젝트(409)면 창에 이유를 보여 주고 닫지 않는다", async () => {
    render({
      [`GET ${CALENDAR}`]: () => jsonOk([]),
      [`POST ${CALENDAR}/events`]: () => jsonFail(409, "보관된 프로젝트는 복원 전까지 읽기 전용입니다", null),
    });
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_CALENDAR_TEXT.add }));
    const form = await screen.findByRole("dialog", { name: PROJECT_CALENDAR_TEXT.addTitle });
    fireEvent.change(within(form).getByLabelText(SCHEDULE_TEXT.titleLabel), { target: { value: "최종보고" } });
    fireEvent.click(within(form).getByRole("button", { name: SCHEDULE_TEXT.save }));
    expect(await within(form).findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: PROJECT_CALENDAR_TEXT.addTitle })).toBeTruthy();
  });

  it("업무를 누르면 멤버·권한을 받아 업무 상세창을 연다", async () => {
    const { calls } = render({
      [`GET ${CALENDAR}`]: () => jsonOk(ITEMS),
      "GET /api/projects/77/members": () => jsonOk({ items: [{ userId: 5, name: "홍길동", actor: "PM", assignedTaskCount: 0 }], nextCursor: null, hasNext: false }),
      "GET /api/projects/77/tasks/103": () =>
        jsonOk({
          id: 103, projectId: 77, phaseId: 1, parentTaskId: null, name: "API 설계", description: null, taskType: "TASK", priority: "MEDIUM",
          completionCriteria: null, assignee: null, startDate: "2026-12-01", endDate: "2026-12-05", scheduleDerived: false,
          estimatedEffort: 2, progress: 0, status: "TODO", source: "MANUAL", completedAt: null, boardColumnId: 31, statusChangedAt: null,
          createdBy: { id: 1, name: "김피엠" }, createdAt: "2026-11-21T01:00:00Z", updatedAt: "2026-11-21T01:00:00Z", version: 2,
        }),
      "GET /api/projects/77/tasks/103/histories": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    await waitFor(() => expect(within(day("2026-12-02")).getByText("API 설계")).toBeTruthy());
    fireEvent.click(day("2026-12-02"));
    const dayDialog = await screen.findByRole("dialog", { name: "2026-12-02 일정" });
    fireEvent.click(within(dayDialog).getByRole("button", { name: `업무 상세 열기: API 설계` }));
    expect(await screen.findByRole("dialog", { name: TASK_DETAIL_TEXT.title })).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/api/projects/77/members"))).toBe(true);
  });

  it("업무 상세에 필요한 멤버를 못 받으면 오류로 안내하고 창을 열지 않는다", async () => {
    render({
      [`GET ${CALENDAR}`]: () => jsonOk(ITEMS),
      "GET /api/projects/77/members": () => jsonFail(500, "서버 오류"),
    });
    await waitFor(() => expect(within(day("2026-12-02")).getByText("API 설계")).toBeTruthy());
    fireEvent.click(day("2026-12-02"));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "2026-12-02 일정" })).getByRole("button", { name: `업무 상세 열기: API 설계` }));
    expect((await screen.findByRole("alert")).textContent).toBe(PROJECT_CALENDAR_TEXT.taskLoadFailed);
    expect(screen.queryByRole("dialog", { name: TASK_DETAIL_TEXT.title })).toBeNull();
  });

  it("기능이 꺼져 있으면(404 FEATURE_DISABLED) 달력 대신 안내만 보인다", async () => {
    render({ [`GET ${CALENDAR}`]: () => new Response(JSON.stringify({ success: false, response: null, error: { code: "FEATURE_DISABLED", message: "x", status: 404 } }), { status: 404 }) });
    expect(await screen.findByText(PROJECT_CALENDAR_TEXT.disabled)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PROJECT_CALENDAR_TEXT.add })).toBeNull();
  });

  it("목록을 못 받으면 다시 시도할 수 있다", async () => {
    let fail = true;
    render({ [`GET ${CALENDAR}`]: () => (fail ? jsonFail(500, "서버 오류") : jsonOk(ITEMS)) });
    const retry = await screen.findByRole("button", { name: SCHEDULE_TEXT.retry });
    expect(screen.getByText(SCHEDULE_TEXT.serverError)).toBeTruthy();
    fail = false;
    fireEvent.click(retry);
    await waitFor(() => expect(within(day("2026-12-10")).getByText(ITEMS[1].title)).toBeTruthy());
  });
});
