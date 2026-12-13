// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import ServerScheduleDialog from "@/features/mywork/components/ServerScheduleDialog";
import { SCHEDULE_TEXT, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { MYWORK_APPROVALTAB_TEXT } from "@/features/mywork/i18n/literal/approvalTab";
import { MYWORK_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

/**
 * api 모드 내 업무를 데모 화면과 맞춘 부분(2026-11-30 결정): 필터 기준 안내, 완료 처리 버튼, 상단 [업무일지 작성],
 * 개인 일정 삭제 버튼(서버 삭제 API가 정책 보류라 api 모드는 끄고 안내, 삭제 함수를 받으면 동작).
 */

const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const todoHandlers = {
  "GET /api/me/todos": () => jsonOk(page([])),
};
/** 진행 중 할 일 1건(완료 목록은 비움). 마감이 먼 미래라 이번 주 마감은 0건이다 */
const oneTodoHandlers = {
  "GET /api/me/todos": ({ url }: { url: URL }) =>
    jsonOk(page(url.searchParams.get("done") === "true" ? [] : [
      { id: 1, source: "PERSONAL", title: "먼 일", dueDate: "2099-01-10", done: false, doneAt: null, projectId: null, taskStatus: null, urgency: 4, overdue: false },
    ])),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드 내 업무 — 데모 화면과 맞춘 상단 버튼", () => {
  it("업무일지 화면에서는 템플릿 작성만 제공하고 자유 작성 진입 버튼은 없다", async () => {
    stubFetch({
      ...oneTodoHandlers,
      "GET /api/me/worklogs": () => jsonOk([]),
      "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
    });
    // 업무일지 날짜 노트·업무 기록은 모든 날짜를 같은 응답으로 받는다
    vi.stubGlobal(
      "fetch",
      ((original: typeof fetch) => async (...[input, init]: Parameters<typeof fetch>) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (/^\/api\/me\/worklogs\/\d{4}-\d{2}-\d{2}$/.test(path)) return jsonFail(404, "업무일지를 찾을 수 없습니다");
        if (/^\/api\/me\/worklogs\/\d{4}-\d{2}-\d{2}\/tasks$/.test(path)) return jsonOk({ items: [], hasNext: false });
        return original(input, init);
      })(globalThis.fetch),
    );
    renderApp({ mode: "api", route: "/?tab=todo", routes: [{ path: "/", element: <MyWorkPage /> }] });
    expect(await screen.findByRole("button", { name: TODO_TEXT.filterGuide })).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(BUTTON_TEXT.writeJournal) })).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(TODO_TEXT.add) })).toBeTruthy();
  });
});

describe("내 업무 첫 탭(현황·할 일 통합, 2026-12-12)", () => {
  it("처음 들어오면 할 일 탭을 열고 배너·요약 카드·목록·옆 영역을 한 화면에 보인다", async () => {
    sessionStorage.clear();
    stubFetch({ ...oneTodoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const todoTab = await screen.findByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.todo) });
    expect(todoTab.getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("button", { name: TODO_TEXT.filterGuide })).toBeTruthy();
    expect(screen.getByRole("region", { name: MYWORK_DASHBOARD_TEXT.bannerLabel })).toBeTruthy();
    expect(screen.getByRole("region", { name: MYWORK_DASHBOARD_TEXT.statusTitle })).toBeTruthy();
    expect(screen.queryByRole("region", { name: MYWORK_DASHBOARD_TEXT.startTitle })).toBeNull();
    // 이번 주 마감이 0건이면 7칸 대신 한 줄로 알린다
    expect(screen.getByText(MYWORK_DASHBOARD_TEXT.weekEmpty)).toBeTruthy();
    expect(screen.queryAllByRole("listitem", { name: /마감 \d+건$/ })).toHaveLength(0);
  });

  it("할 일이 하나도 없으면(신입·미배정) 0 카드·필터·상태·이번 주 대신 시작하기 안내를 보인다", async () => {
    sessionStorage.clear();
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const start = await screen.findByRole("region", { name: MYWORK_DASHBOARD_TEXT.startTitle });
    expect(screen.getByRole("heading", { name: /아직 할 일이 없어요/ })).toBeTruthy();
    expect(screen.getByText(MYWORK_DASHBOARD_TEXT.bannerEmptyDetail)).toBeTruthy();
    expect(screen.queryByRole("button", { name: TODO_TEXT.filterGuide })).toBeNull();
    expect(screen.queryAllByRole("button", { name: /^지연/ })).toHaveLength(0);
    expect(screen.queryByRole("region", { name: MYWORK_DASHBOARD_TEXT.statusTitle })).toBeNull();
    expect(screen.queryByRole("region", { name: MYWORK_DASHBOARD_TEXT.weekTitle })).toBeNull();
    // 오늘(업무일지)·참여 프로젝트는 남고, 비어 있으면 안내 한 줄
    expect(screen.getByRole("region", { name: MYWORK_DASHBOARD_TEXT.todayTitle })).toBeTruthy();
    expect(screen.getByText(MYWORK_DASHBOARD_TEXT.projectsEmpty)).toBeTruthy();
    // 시작하기: 할 일 추가는 추가 창을, 일지 쓰기는 업무일지 탭을 연다
    expect(within(start).getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(within(start).getByRole("button", { name: MYWORK_DASHBOARD_TEXT.startTodoAction }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("시작하기의 일지 쓰기는 같은 화면의 업무일지 탭을 연다", async () => {
    sessionStorage.clear();
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const start = await screen.findByRole("region", { name: MYWORK_DASHBOARD_TEXT.startTitle });
    fireEvent.click(within(start).getByRole("button", { name: MYWORK_DASHBOARD_TEXT.startWorklogAction }));
    expect(screen.getByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.journal) }).getAttribute("aria-selected")).toBe("true");
  });

  it("탭은 할 일 → 업무일지 → 승인 요청 순서의 셋이고, 예전 현황 저장값도 할 일 탭으로 연다", async () => {
    sessionStorage.setItem("corevia-mywork-tab", "overview");
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const todoTab = await screen.findByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.todo) });
    expect(todoTab.getAttribute("aria-selected")).toBe("true");
    const names = screen.getAllByRole("tab").map((t) => t.textContent?.trim() ?? "");
    expect(names).toHaveLength(3);
    // 2026-12-12: 자주 쓰는 업무일지를 두 번째로 올렸다
    expect(names.map((name) => [MYWORK_TAB_TEXT.todo, MYWORK_TAB_TEXT.journal, MYWORK_TAB_TEXT.approval].findIndex((label) => name.startsWith(label)))).toEqual([0, 1, 2]);
    expect(names.some((name) => name.startsWith("현황") || name.startsWith("캘린더"))).toBe(false);
  });

  it("목록은 지연(오래된 순) → 오늘 → 임박 → 그 밖 순이고, 지연·오늘은 '먼저 할 일'로 묶는다", async () => {
    sessionStorage.clear();
    const row = (id: number, title: string, dueDate: string | null, urgency: number, overdue = false) =>
      ({ id, source: "PERSONAL", title, dueDate, done: false, doneAt: null, projectId: null, taskStatus: null, urgency, overdue });
    stubFetch({
      // 완료 목록(done=true)은 비운다
      "GET /api/me/todos": ({ url }) => jsonOk(page(url.searchParams.get("done") === "true" ? [] : [
        row(1, "나중 일", "2030-01-10", 4),
        row(2, "임박 일", "2029-12-30", 1),
        row(3, "오늘 일", "2029-12-28", 0),
        row(4, "최근 지연", "2029-12-20", 4, true),
        row(5, "오래된 지연", "2029-12-01", 4, true),
      ])),
    });
    renderApp({ mode: "api", route: "/?tab=todo&filter=open", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const first = await screen.findByRole("region", { name: formatLabel(TODO_TEXT.firstGroup, { count: 3 }) });
    const rest = screen.getByRole("region", { name: formatLabel(TODO_TEXT.restGroup, { count: 2 }) });
    const titles = (region: HTMLElement) => within(region).getAllByRole("listitem").map((li) => li.querySelector("p")?.textContent);
    expect(titles(first)).toEqual(["오래된 지연", "최근 지연", "오늘 일"]);
    expect(titles(rest)).toEqual(["임박 일", "나중 일"]);
  });

  it("승인 요청 탭은 데모 모드도 api 모드와 같은 목록(내 TODO의 승인 요청 항목)을 쓴다", async () => {
    sessionStorage.clear();
    renderApp({ mode: "demo", route: "/?tab=approval", routes: [{ path: "/", element: <MyWorkPage /> }] });
    expect(await screen.findByText(MYWORK_APPROVALTAB_TEXT.naegeJijeongdoenSeunginYocheongiEopsseup)).toBeTruthy();
    // 예전 데모 전용 표(요청자·요청일 열)는 없다
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("옆 영역의 업무일지 버튼은 같은 화면의 업무일지 탭을 연다", async () => {
    sessionStorage.clear();
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    fireEvent.click(await screen.findByRole("button", { name: MYWORK_DASHBOARD_TEXT.writeWorklog }));
    expect(screen.getByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.journal) }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("개인 일정 수정 창 — 삭제 버튼", () => {
  const initial = { title: "치과", allDay: false, startDate: "2026-12-01", startTime: "09:00", endDate: "2026-12-01", endTime: "10:00", memo: "" };

  it("삭제 함수를 받으면 버튼이 켜지고 누르면 부른다(데모 API가 삭제를 맡을 때)", () => {
    const onDelete = vi.fn();
    render(<ServerScheduleDialog mode="edit" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} onDelete={onDelete} />);
    const remove = screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement;
    expect(remove.disabled).toBe(false);
    fireEvent.click(remove);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(SCHEDULE_TEXT.noDelete)).toBeNull();
  });

  it("삭제 함수가 없으면(api 모드) 버튼은 보이되 꺼지고 정책 보류 안내와 연결된다, 저장 중에는 삭제도 꺼진다", () => {
    const { rerender } = render(<ServerScheduleDialog mode="edit" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} />);
    const remove = screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement;
    expect(remove.disabled).toBe(true);
    expect(document.getElementById(remove.getAttribute("aria-describedby") ?? "")?.textContent).toBe(SCHEDULE_TEXT.noDelete);
    rerender(<ServerScheduleDialog mode="edit" initial={initial} submitting error="" onClose={vi.fn()} onSubmit={vi.fn()} onDelete={vi.fn()} />);
    expect((screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("새 일정 등록 창에는 삭제 버튼이 없다", () => {
    render(<ServerScheduleDialog mode="create" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) })).toBeNull();
  });
});
