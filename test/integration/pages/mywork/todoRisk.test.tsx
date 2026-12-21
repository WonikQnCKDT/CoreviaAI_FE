// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import { MYWORK_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { MY_RISK_TEXT as T, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { RISK_BRIEF_TEXT, RISK_DASHBOARD_TEXT } from "@/features/risk/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 내 할 일의 AI 리스크 판정 배지·진척률 수정·이번 주 내 공수(10. AI 리스크 API v2, SCRUM-89) */

const task = (overrides: Record<string, unknown> = {}) => ({
  id: 11, source: "TASK", title: "API 설계", dueDate: "2026-12-20", done: false, doneAt: null, projectId: 77, taskStatus: "IN_PROGRESS",
  urgency: 3, overdue: false, taskProgress: 40, taskVersion: 5, leafTask: true,
  risk: { snapshotId: 301, baseDate: "2026-12-16", calculatedAt: "2026-12-16T09:05:00Z", ruleVersion: "R1", delayJudgment: "DELAY_RISK" },
  ...overrides,
});
const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const overload = (overrides: Record<string, unknown> = {}) => ({
  baseDate: "2026-12-16", calculatedAt: "2026-12-16T09:05:00Z", startDate: "2026-12-14", endDate: "2026-12-20", effectiveStartDate: "2026-12-17",
  effectiveEndDate: "2026-12-18", workdays: 2, status: "READY", thresholdPercent: 100, requiredMd: 3.5, availableMd: 2, excessMd: 1.5, loadPct: 175,
  judgment: "OVERLOAD_RISK", tasks: [{ projectId: 77, taskId: 11, requiredMd: 3.5 }], hasRestrictedTasks: false, ...overrides,
});

const ROUTES = [{ path: "/", element: <MyWorkPage /> }];
const renderServer = () => renderApp({ mode: "api", route: "/?tab=todo", routes: ROUTES });
const handlers = (items: unknown[], load: () => Response = () => jsonOk(overload())) => ({
  "GET /api/me/todos": ({ url }: { url: URL }) => jsonOk(page(url.searchParams.get("done") === "true" ? [] : items)),
  "GET /api/me/risk-overloads": load,
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("내 할 일 AI 리스크 판정", () => {
  it("말단 업무의 판정 배지는 AI 리스크 지연 탭의 그 업무·분석으로 연결한다", async () => {
    stubFetch(handlers([task()]));
    renderServer();
    const link = await screen.findByRole("link", { name: formatLabel(T.judgmentLink, { judgment: RISK_DASHBOARD_TEXT.judgeDelayRisk, name: "API 설계" }) });
    expect(link.getAttribute("href")).toBe("/projects/77/risk?tab=delay&taskId=11&snapshotId=301");
    expect(within(link).getByText(RISK_DASHBOARD_TEXT.judgeDelayRisk)).toBeTruthy();
    expect(screen.getByText(formatLabel(T.progressValue, { value: 40 }))).toBeTruthy();
  });

  it("분석 전(risk null)·상위 업무·개인 할 일에는 배지와 진척률 수정이 없다", async () => {
    stubFetch(
      handlers([
        task({ id: 12, title: "분석 전 업무", risk: null }),
        task({ id: 13, title: "상위 업무", leafTask: false }),
        { id: 14, source: "PERSONAL", title: "개인 메모", dueDate: null, done: false, doneAt: null, projectId: null, taskStatus: null, urgency: 4, overdue: false },
      ]),
    );
    renderServer();
    expect(await screen.findByText("분석 전 업무")).toBeTruthy();
    expect(screen.queryByRole("link", { name: new RegExp(RISK_DASHBOARD_TEXT.judgeDelayRisk) })).toBeNull();
    // 분석 전이라도 말단 업무는 진척률을 고칠 수 있다. 상위 업무는 값만 보인다(하위 업무로 계산된 값)
    expect(screen.getByRole("button", { name: formatLabel(T.progressEditLabel, { name: "분석 전 업무" }) })).toBeTruthy();
    expect(screen.queryByRole("button", { name: formatLabel(T.progressEditLabel, { name: "상위 업무" }) })).toBeNull();
    expect(screen.queryByRole("button", { name: formatLabel(T.progressEditLabel, { name: "개인 메모" }) })).toBeNull();
  });

  it("모르는 판정 코드는 배지를 그리지 않는다", async () => {
    stubFetch(handlers([task({ risk: { snapshotId: 301, baseDate: "2026-12-16", delayJudgment: "UNKNOWN" } })]));
    renderServer();
    expect(await screen.findByText("API 설계")).toBeTruthy();
    expect(screen.queryByRole("link", { name: new RegExp(T.judgmentLink.split(" ")[0]) })).toBeNull();
  });
});

describe("내 할 일 진척률 수정", () => {
  const openEditor = async () => {
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(T.progressEditLabel, { name: "API 설계" }) }));
    return screen.getByRole("spinbutton", { name: formatLabel(T.progressInput, { name: "API 설계" }) });
  };

  it("저장하면 version과 함께 PATCH하고 목록과 내 공수를 다시 받는다", async () => {
    let listCalls = 0;
    let loadCalls = 0;
    const { calls } = stubFetch({
      "GET /api/me/todos": ({ url }) => {
        if (url.searchParams.get("done") !== "true") listCalls += 1;
        return jsonOk(page(url.searchParams.get("done") === "true" ? [] : [task()]));
      },
      "GET /api/me/risk-overloads": () => {
        loadCalls += 1;
        return jsonOk(overload());
      },
      "PATCH /api/projects/77/tasks/11/progress": () => jsonOk({ id: 11, progress: 60, status: "IN_PROGRESS", version: 6 }),
    });
    renderServer();
    const input = await openEditor();
    await waitFor(() => expect(loadCalls).toBe(1));
    fireEvent.change(input, { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
    expect(await screen.findByText(formatLabel(T.progressSaved, { name: "API 설계", value: 60 }))).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ progress: 60, version: 5 });
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(loadCalls).toBe(2));
  });

  it("0~100 정수가 아니면 보내지 않는다(101, -1, 1.5, 빈 값)", async () => {
    const { calls } = stubFetch(handlers([task()]));
    renderServer();
    const input = await openEditor();
    for (const value of ["101", "-1", "1.5", ""]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
      expect(await screen.findByText(T.progressInvalid)).toBeTruthy();
    }
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("경계값 0과 100은 보낸다", async () => {
    const { calls } = stubFetch({
      ...handlers([task()]),
      "PATCH /api/projects/77/tasks/11/progress": ({ body }) => jsonOk({ id: 11, progress: (body as { progress: number }).progress, status: "IN_PROGRESS", version: 6 }),
    });
    renderServer();
    const input = await openEditor();
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
    expect(await screen.findByText(formatLabel(T.progressSaved, { name: "API 설계", value: 0 }))).toBeTruthy();
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ progress: 0, version: 5 }]);
  });

  it("409면 충돌 안내를 보이고 목록을 다시 받는다", async () => {
    let listCalls = 0;
    stubFetch({
      ...handlers([task()]),
      "GET /api/me/todos": ({ url }) => {
        if (url.searchParams.get("done") !== "true") listCalls += 1;
        return jsonOk(page(url.searchParams.get("done") === "true" ? [] : [task()]));
      },
      "PATCH /api/projects/77/tasks/11/progress": () => jsonFail(409, "동시 수정"),
    });
    renderServer();
    const input = await openEditor();
    fireEvent.change(input, { target: { value: "70" } });
    fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
    expect(await screen.findByText(T.progressConflict)).toBeTruthy();
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(2));
  });

  describe("100%로 저장하면 상태도 완료로 바꾼다(칸반의 첫 완료 컬럼으로 이동)", () => {
    const column = (id: number, status: string, sortOrder: number) => ({
      id, name: null, labelKey: `code.TASK_STATUS.${status}`, statusCategory: status, sortOrder, wipLimit: null, cardCount: 0, wipExceeded: false, cards: [],
    });
    const saved100 = { "PATCH /api/projects/77/tasks/11/progress": () => jsonOk({ id: 11, progress: 100, status: "IN_PROGRESS", version: 6 }) };
    const save100 = async () => {
      const input = await openEditor();
      fireEvent.change(input, { target: { value: "100" } });
      fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
    };

    it("저장 응답의 version으로 완료 컬럼 중 순서가 가장 앞선 곳에 옮기고 완료 안내를 보인다", async () => {
      let moved: unknown = null;
      stubFetch({
        ...handlers([task()]),
        ...saved100,
        "GET /api/projects/77/board": () => jsonOk({ columns: [column(31, "TODO", 1), column(39, "DONE", 9), column(34, "DONE", 4)] }),
        "PUT /api/projects/77/board/cards/11/column": ({ body }) => {
          moved = body;
          return jsonOk({ card: { id: 11, title: "API 설계", status: "DONE", version: 7 }, wipWarning: false });
        },
      });
      renderServer();
      await save100();
      expect(await screen.findByText(formatLabel(T.progressSavedDone, { name: "API 설계" }))).toBeTruthy();
      expect(moved).toEqual({ columnId: 34, version: 6 });
    });

    it("이미 완료 상태로 돌아오면 칸반을 부르지 않는다", async () => {
      const { calls } = stubFetch({
        ...handlers([task()]),
        "PATCH /api/projects/77/tasks/11/progress": () => jsonOk({ id: 11, progress: 100, status: "DONE", version: 6 }),
      });
      renderServer();
      await save100();
      expect(await screen.findByText(formatLabel(T.progressSaved, { name: "API 설계", value: 100 }))).toBeTruthy();
      expect(calls.some((c) => c.path.includes("/board"))).toBe(false);
    });

    it("99%면 상태를 바꾸지 않는다", async () => {
      const { calls } = stubFetch({
        ...handlers([task()]),
        "PATCH /api/projects/77/tasks/11/progress": () => jsonOk({ id: 11, progress: 99, status: "IN_PROGRESS", version: 6 }),
      });
      renderServer();
      const input = await openEditor();
      fireEvent.change(input, { target: { value: "99" } });
      fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
      expect(await screen.findByText(formatLabel(T.progressSaved, { name: "API 설계", value: 99 }))).toBeTruthy();
      expect(calls.some((c) => c.path.includes("/board"))).toBe(false);
    });

    const failedText = (reason: string) => formatLabel(T.progressSavedStatusFailed, { name: "API 설계", reason });

    it("칸반 기능이 꺼져 있으면(보드 404) 진척률만 저장됐다고 오류로 알린다", async () => {
      const { calls } = stubFetch({ ...handlers([task()]), ...saved100, "GET /api/projects/77/board": () => jsonFail(404, "기능이 꺼져 있습니다") });
      renderServer();
      await save100();
      expect((await screen.findByText(failedText(T.statusKanbanOff))).getAttribute("role")).toBe("alert");
      expect(calls.some((c) => c.method === "PUT")).toBe(false);
    });

    it("완료 컬럼이 없으면 옮기지 않고 알린다", async () => {
      const { calls } = stubFetch({ ...handlers([task()]), ...saved100, "GET /api/projects/77/board": () => jsonOk({ columns: [column(31, "TODO", 1)] }) });
      renderServer();
      await save100();
      expect(await screen.findByText(failedText(T.statusNoColumn))).toBeTruthy();
      expect(calls.some((c) => c.method === "PUT")).toBe(false);
    });

    it("카드 이동이 403이면 권한 안내, 409면 충돌 안내를 붙인다", async () => {
      stubFetch({
        ...handlers([task()]),
        ...saved100,
        "GET /api/projects/77/board": () => jsonOk({ columns: [column(34, "DONE", 4)] }),
        "PUT /api/projects/77/board/cards/11/column": () => jsonFail(403, "권한 없음"),
      });
      renderServer();
      await save100();
      expect(await screen.findByText(failedText(T.statusForbidden))).toBeTruthy();
      cleanup();

      stubFetch({
        ...handlers([task()]),
        ...saved100,
        "GET /api/projects/77/board": () => jsonOk({ columns: [column(34, "DONE", 4)] }),
        "PUT /api/projects/77/board/cards/11/column": () => jsonFail(409, "동시 수정"),
      });
      renderServer();
      await save100();
      expect(await screen.findByText(failedText(T.statusConflict))).toBeTruthy();
    });
  });

  it("403이면 권한 안내를 보이고 편집을 유지한다", async () => {
    stubFetch({ ...handlers([task()]), "PATCH /api/projects/77/tasks/11/progress": () => jsonFail(403, "권한 없음") });
    renderServer();
    const input = await openEditor();
    fireEvent.change(input, { target: { value: "70" } });
    fireEvent.click(screen.getByRole("button", { name: T.progressSave }));
    expect(await screen.findByText(T.progressForbidden)).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: formatLabel(T.progressInput, { name: "API 설계" }) })).toBeTruthy();
  });
});

describe("배너의 AI 리스크 문장", () => {
  const judged = (id: number, title: string, delayJudgment: string) => task({ id, title, risk: { snapshotId: 301, baseDate: "2026-12-16", calculatedAt: "2026-12-16T09:05:00Z", ruleVersion: "R1", delayJudgment } });
  const banner = () => screen.findByRole("region", { name: MYWORK_DASHBOARD_TEXT.bannerLabel });
  const date = monthDayWeekday("2026-12-16");
  const judgedText = [
    formatLabel(T.riskJudgedPart, { judgment: RISK_DASHBOARD_TEXT.judgeDelayOccurred, count: 1 }),
    formatLabel(T.riskJudgedPart, { judgment: RISK_DASHBOARD_TEXT.judgeDelayRisk, count: 1 }),
  ].join(" · ");

  it("판정 위험과 과부하를 배너 안 한 문장으로 알리고, 배너에 버튼은 두지 않는다", async () => {
    stubFetch(handlers([judged(11, "API 설계", "DELAY_RISK"), judged(15, "DB 이관", "DELAY_OCCURRED"), judged(16, "화면 정리", "NORMAL")]));
    renderServer();
    const top = await banner();
    expect(await within(top).findByText(formatLabel(T.riskBoth, { date, judged: judgedText, value: "175" }))).toBeTruthy();
    expect(within(top).queryAllByRole("button")).toHaveLength(0);
  });

  it("마감이 멀어도 AI 위험 판정 업무는 '먼저 할 일'에 들어간다", async () => {
    stubFetch(handlers([judged(11, "API 설계", "DELAY_RISK"), judged(16, "화면 정리", "NORMAL")]));
    renderServer();
    const first = await screen.findByRole("region", { name: formatLabel(TODO_TEXT.firstGroup, { count: 1 }) });
    expect(within(first).getByText("API 설계")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: formatLabel(TODO_TEXT.restGroup, { count: 1 }) })).getByText("화면 정리")).toBeTruthy();
  });

  it("판정 위험 없이 과부하만 있으면 공수만 알린다", async () => {
    stubFetch(handlers([judged(16, "화면 정리", "NORMAL")]));
    renderServer();
    const top = await banner();
    expect(await within(top).findByText(formatLabel(T.riskLoad, { date, value: "175" }))).toBeTruthy();
    expect(within(top).queryByRole("button")).toBeNull();
  });

  it("위험이 없으면 연한 확인 문장, 공수를 못 받으면 그 사실을 함께 알린다", async () => {
    stubFetch(handlers([judged(16, "화면 정리", "NORMAL")], () => jsonOk(overload({ requiredMd: 1, availableMd: 2, excessMd: -1, loadPct: 50, judgment: "NORMAL" }))));
    renderServer();
    expect(await within(await banner()).findByText(formatLabel(T.riskCalmBoth, { date }))).toBeTruthy();
    cleanup();
    vi.unstubAllGlobals();
    stubFetch(handlers([judged(16, "화면 정리", "NORMAL")], () => jsonFail(500, "오류")));
    renderServer();
    expect(await within(await banner()).findByText(formatLabel(T.riskCalmLoadFailed, { date }))).toBeTruthy();
  });

  it("분석 전이면 '위험 없음'으로 보이지 않고 분석 전이라고 알린다", async () => {
    stubFetch(handlers([task({ risk: null })], () => jsonOk(overload({ status: "NO_INPUT", requiredMd: null, availableMd: null, excessMd: null, loadPct: null, judgment: null, tasks: [] }))));
    renderServer();
    const top = await banner();
    expect(await within(top).findByText(T.riskNotAnalyzed)).toBeTruthy();
    expect(within(top).queryByText(/위험 업무가 없/)).toBeNull();
  });
});

describe("요약 카드 = 목록 필터", () => {
  it("전체 할 일 포함 카드 5개가 필터이고, 누르면 화면을 내리지 않고 아래 목록만 바꾼다", async () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
    stubFetch(handlers([task({ id: 12, title: "늦은 업무", overdue: true, dueDate: "2026-12-10" }), task({ id: 13, title: "여유 업무", risk: null })]));
    renderServer();
    const cards = await screen.findByRole("group", { name: TODO_TEXT.kpiGroup });
    expect(within(cards).getAllByRole("button").map((card) => card.getAttribute("aria-pressed"))).toEqual(["true", "false", "false", "false", "false"]);
    expect(within(cards).getByRole("button", { name: new RegExp(`^${TODO_TEXT.kpiOpen}`) }).textContent).toContain("2");
    fireEvent.click(within(cards).getByRole("button", { name: new RegExp(`^${TODO_TEXT.kpiLate}`) }));
    const list = screen.getByRole("region", { name: TODO_TEXT.listLabel });
    expect(within(list).getByText("늦은 업무")).toBeTruthy();
    expect(within(list).queryByText("여유 업무")).toBeNull();
    expect(scroll).not.toHaveBeenCalled();
    // 필터 버튼 줄은 없다
    expect(screen.queryByRole("button", { name: /^진행 중/ })).toBeNull();
    // 다른 테스트에 남지 않게 되돌린다
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  });

  it("목록 위 한 줄이 지금 보는 범위를 알리고, '전체 보기'로 되돌린다. 칸반·새로 고침 안내 줄은 없다", async () => {
    stubFetch(handlers([task({ id: 12, title: "늦은 업무", overdue: true, dueDate: "2026-12-10" }), task({ id: 13, title: "여유 업무", risk: null })]));
    renderServer();
    const cards = await screen.findByRole("group", { name: TODO_TEXT.kpiGroup });
    expect(await screen.findByText(formatLabel(TODO_TEXT.filterAll, { count: 2 }))).toBeTruthy();
    // 전체 할 일에서는 되돌릴 것이 없어 버튼을 두지 않는다
    expect(screen.queryByRole("button", { name: TODO_TEXT.filterReset })).toBeNull();
    expect(screen.queryByText(/칸반에서 바꿉니다|자동으로 새로 고칩니다/)).toBeNull();

    fireEvent.click(within(cards).getByRole("button", { name: new RegExp(`^${TODO_TEXT.kpiLate}`) }));
    expect(screen.getByText(formatLabel(TODO_TEXT.filterShowing, { label: TODO_TEXT.kpiLate, count: 1 }))).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: TODO_TEXT.filterReset }));
    expect(within(cards).getByRole("button", { name: new RegExp(`^${TODO_TEXT.kpiOpen}`) }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(formatLabel(TODO_TEXT.filterAll, { count: 2 }))).toBeTruthy();
    expect(screen.queryByRole("button", { name: TODO_TEXT.filterReset })).toBeNull();
  });

  it("고른 카드에 해당 항목이 없으면 0건이라고 알리고 빈 목록 안내를 보인다", async () => {
    stubFetch(handlers([task({ id: 13, title: "여유 업무", risk: null })]));
    renderServer();
    const cards = await screen.findByRole("group", { name: TODO_TEXT.kpiGroup });
    fireEvent.click(within(cards).getByRole("button", { name: new RegExp(`^${TODO_TEXT.kpiLate}`) }));
    expect(screen.getByText(formatLabel(TODO_TEXT.filterShowing, { label: TODO_TEXT.kpiLate, count: 0 }))).toBeTruthy();
    expect(screen.getByText(TODO_TEXT.empty)).toBeTruthy();
  });
});

describe("참여 프로젝트의 AI 위험 점수", () => {
  const listDto = (risk: unknown) => ({
    items: [{ id: 77, code: "PRJ-77", name: "구매 발주", status: "IN_PROGRESS", templateId: 2, methodology: "WATERFALL", visibility: "COMPANY", departments: [], pms: [], startDate: "2026-11-01", endDate: "2027-03-31", createdAt: "2026-11-01T00:00:00Z", risk }],
    nextCursor: null,
    hasNext: false,
  });
  const riskDto = { snapshotId: 301, baseDate: "2026-12-16", riskScore: 72, taskCount: 5, delayOccurred: 1, delayRisk: 1, progressBehind: 0, normal: 3, completed: 0, overloadedCount: 1, projectEndImpact: 1, milestoneImpact: 0, successorImpact: 0, plannedEnd: "2027-03-31", expectedEnd: "2027-04-05", projectDelayDays: 3 };
  const panel = () => screen.findByRole("region", { name: MYWORK_DASHBOARD_TEXT.projectsTitle });

  it("목록 화면에 들르기 전이어도 목록 응답의 이름과 위험 점수·종료 지연을 보인다", async () => {
    stubFetch({ ...handlers([task()]), "GET /api/projects": () => jsonOk(listDto(riskDto)) });
    renderServer();
    const projects = await panel();
    expect(await within(projects).findByRole("link", { name: "구매 발주" })).toBeTruthy();
    expect(within(projects).getByText(RISK_BRIEF_TEXT.colScore)).toBeTruthy();
    expect(within(projects).getByText(formatLabel(RISK_BRIEF_TEXT.scoreValue, { value: "72" }))).toBeTruthy();
    expect(within(projects).getByText(formatLabel(RISK_BRIEF_TEXT.endDelay, { days: "3" }))).toBeTruthy();
  });

  it("분석 전(risk null)은 '미분석'으로, 0점이나 정상으로 보이지 않는다", async () => {
    stubFetch({ ...handlers([task()]), "GET /api/projects": () => jsonOk(listDto(null)) });
    renderServer();
    const projects = await panel();
    expect(await within(projects).findByText(RISK_BRIEF_TEXT.notAnalyzed)).toBeTruthy();
    expect(within(projects).queryByText(formatLabel(RISK_BRIEF_TEXT.scoreValue, { value: "0" }))).toBeNull();
  });

  it("목록을 받지 못하면 '참여 프로젝트 없음'이 아니라 불러오지 못했다고 알린다", async () => {
    stubFetch({ ...handlers([task()]), "GET /api/projects": () => jsonFail(500, "오류") });
    renderServer();
    const projects = await panel();
    expect(await within(projects).findByText(MYWORK_DASHBOARD_TEXT.projectsFailed)).toBeTruthy();
    expect(within(projects).queryByText(MYWORK_DASHBOARD_TEXT.projectsEmpty)).toBeNull();
  });
});

describe("이번 주 내 공수", () => {
  it("공수 큰 업무를 3개까지 큰 순서로 보이고, 내 할 일에 없는 업무는 이름 대신 안내한다", async () => {
    const tasks = [
      { projectId: 77, taskId: 15, requiredMd: 1 },
      { projectId: 77, taskId: 11, requiredMd: 3.5 },
      { projectId: 77, taskId: 99, requiredMd: 0.5 },
      { projectId: 77, taskId: 16, requiredMd: 2 },
    ];
    stubFetch(handlers([task(), task({ id: 15, title: "DB 이관" }), task({ id: 16, title: "화면 정리" })], () => jsonOk(overload({ tasks }))));
    renderServer();
    const card = await screen.findByRole("region", { name: T.loadTitle });
    const top = within(await within(card).findByRole("list")).getAllByRole("listitem").map((li) => li.textContent);
    expect(top).toEqual([`API 설계${formatLabel(T.loadMd, { value: "3.5" })}`, `화면 정리${formatLabel(T.loadMd, { value: "2" })}`, `DB 이관${formatLabel(T.loadMd, { value: "1" })}`]);
    cleanup();
    vi.unstubAllGlobals();
    stubFetch(handlers([task()], () => jsonOk(overload({ tasks: [{ projectId: 77, taskId: 99, requiredMd: 2 }] }))));
    renderServer();
    const other = await screen.findByRole("region", { name: T.loadTitle });
    expect(await within(other).findByText(T.loadTaskUnknown)).toBeTruthy();
  });

  it("필요·가용·초과·부하율과 과부하 위험을 보인다", async () => {
    stubFetch(handlers([task()]));
    renderServer();
    const card = await screen.findByRole("region", { name: T.loadTitle });
    expect(await within(card).findByText(T.loadOver)).toBeTruthy();
    expect(within(card).getByText(T.loadExcess)).toBeTruthy();
    expect(within(card).getByText(formatLabel(T.loadMd, { value: "1.5" }))).toBeTruthy();
    expect(within(card).getByText(formatLabel(T.loadPctValue, { value: "175" }))).toBeTruthy();
  });

  it("옆 '이번 주' 패널 안 위쪽에 두고, 요일별 마감은 '마감' 소제목 아래로 내린다", async () => {
    stubFetch(handlers([task()]));
    renderServer();
    const week = await screen.findByRole("region", { name: MYWORK_DASHBOARD_TEXT.weekTitle });
    const card = within(week).getByRole("region", { name: T.loadTitle });
    const due = within(week).getByRole("heading", { name: MYWORK_DASHBOARD_TEXT.weekDueHeading });
    expect(card.compareDocumentPosition(due) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("'공수'가 처음 나오는 제목 옆에 뜻과 과부하 기준을 알려 주는 툴팁이 있다", async () => {
    stubFetch(handlers([task()]));
    renderServer();
    const card = await screen.findByRole("region", { name: T.loadTitle });
    await within(card).findByText(T.loadOver);
    const help = within(card).getByRole("button", { name: T.loadHelpLabel });
    const tip = document.getElementById(help.getAttribute("aria-describedby") ?? "");
    expect(tip?.getAttribute("role")).toBe("tooltip");
    expect(tip?.textContent).toContain(T.loadHelp);
    expect(tip?.textContent).toContain(formatLabel(T.loadThreshold, { value: 100 }));
  });

  it("여유가 있으면 '여유'로, 정상 범위로 보인다", async () => {
    stubFetch(handlers([task()], () => jsonOk(overload({ requiredMd: 1, availableMd: 2, excessMd: -1, loadPct: 50, judgment: "NORMAL", hasRestrictedTasks: true }))));
    renderServer();
    const card = await screen.findByRole("region", { name: T.loadTitle });
    expect(await within(card).findByText(T.loadNormal)).toBeTruthy();
    expect(within(card).getByText(T.loadSpare)).toBeTruthy();
    expect(within(card).getByText(T.loadRestricted)).toBeTruthy();
  });

  it("남은 영업일이 없거나 입력이 없으면 0을 그리지 않고 안내한다", async () => {
    stubFetch(handlers([task()], () => jsonOk(overload({ status: "NO_REMAINING_WORKDAYS", workdays: 0, requiredMd: null, availableMd: null, excessMd: null, loadPct: null, judgment: null, tasks: [] }))));
    renderServer();
    const card = await screen.findByRole("region", { name: T.loadTitle });
    expect(await within(card).findByText(T.loadNoWorkdays)).toBeTruthy();
    expect(within(card).queryByText(T.loadRequired)).toBeNull();
    cleanup();
    vi.unstubAllGlobals();
    stubFetch(handlers([task()], () => jsonOk(overload({ status: "NO_INPUT", requiredMd: null, availableMd: null, excessMd: null, loadPct: null, judgment: null, tasks: [] }))));
    renderServer();
    expect(await screen.findByText(T.loadNoInput)).toBeTruthy();
  });

  it("서버에 기능이 없으면(404) 기능 없음, 그 밖의 실패는 다시 불러오기", async () => {
    stubFetch(handlers([task()], () => jsonFail(404, "없음")));
    renderServer();
    expect(await screen.findByText(T.loadUnavailable)).toBeTruthy();
    expect(screen.queryByRole("button", { name: T.loadRetry })).toBeNull();
    cleanup();
    vi.unstubAllGlobals();
    let calls = 0;
    stubFetch(handlers([task()], () => (++calls === 1 ? jsonFail(500, "오류") : jsonOk(overload()))));
    renderServer();
    fireEvent.click(await screen.findByRole("button", { name: T.loadRetry }));
    expect(await screen.findByText(T.loadOver)).toBeTruthy();
  });
});
