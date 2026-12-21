// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import OverviewPage from "@/pages/project-detail/overview";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { PROJECT_COMPLETION_TEXT as C } from "@/features/project/i18n/ko";
import { MISSING_REASON_LABEL } from "@/features/project/i18n/literal/projectDetailMissing";
import { RISK_BRIEF_TEXT as R } from "@/features/risk/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail, ServerProjectPhase } from "@/features/project/api/projectApi";

/**
 * 프로젝트 개요(FR-DSH-01, SCRUM-155, 2026-12-14 개편)
 * ① 지금 상태(판정 + AI 리스크, 2026-12-18) ② 내 할 일 ③ 다가오는 것(단계·마일스톤·캘린더 일정·마감) ④ 막혀 있는 것(지연·누락 의심·담당자 없음·시작 안 됨) + 옆에 이슈
 * - api 모드는 서버 값으로 보인다. 데모 업무로 계산한 0건을 보이지 않는다
 * - 영역마다 따로 불러와 하나가 실패해도 나머지는 보인다
 * 기준일 2026-12-12(한국 날짜), 로그인한 사람은 서버 사용자 5번(홍길동)
 */

const detail: ServerProjectDetail = {
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "inProgress",
  template: 2,
  methodology: "none",
  visibility: "company",
  departments: [],
  pms: [{ id: 1, name: "김피엠" }],
  startDate: "2026-12-01",
  endDate: "2026-12-21",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: 1,
  actors: ["pm", "dev"],
  features: ["wbs", "issue"],
  progress: 20,
  version: 0,
};

/** 서버가 보내는 상세 본문(03 명세). 완료 요청 전에 version을 읽는 데 쓴다 */
const detailDto = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "IN_PROGRESS", templateId: 2, methodology: "NONE", visibility: "COMPANY", departments: [],
  pms: [{ id: 1, name: "김피엠" }], startDate: "2026-12-01", endDate: "2026-12-21", createdAt: "2026-11-26T00:00:00Z", departmentType: "SW", createdBy: 1,
  actors: ["PM", "DEVELOPER"], features: ["WBS", "ISSUE"], progress: 20, version: 0,
};

const phase = (id: number, name: string, stage: ServerProjectPhase["stage"], order: number, progress: number): ServerProjectPhase => ({
  id, name, stage, order, progress, status: "inProgress", gateStatus: "pending", gateApproverActor: null,
});

let seed: { detail: ServerProjectDetail; phases: ServerProjectPhase[] } = { detail, phases: [] };

const SeedServerProject = ({ children }: { children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail: seed.detail, phases: seed.phases, members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const task = (id: number, name: string, endDate: string, status = "IN_PROGRESS", subtasks: unknown[] = [], assignee: { id: number; name: string } | null = { id: 11, name: "이개발" }) => ({
  id, phaseId: null, parentTaskId: null, sortOrder: id, name, description: null, assignee, startDate: "2026-12-01", endDate,
  scheduleDerived: false, estimatedEffort: 1, taskType: "TASK", priority: "MEDIUM", progress: 0, status, source: "MANUAL", version: 0, subtasks,
});
const milestone = (id: number, name: string, targetDate: string, incomplete: number, delayed = false) => ({
  id, name, targetDate, source: "MANUAL", dDay: 0, delayed, linkedTaskCount: 2, incompleteTaskCount: incomplete, tasks: [], version: 0,
});
const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const issue = (id: number, status: string) => ({ id, projectId: 77, issueType: "BUG", severity: "MAJOR", title: `이슈 ${id}`, status, createdAt: id === 1 ? "2026-12-09T16:00:00Z" : `2026-12-${id === 2 ? "01" : "11"}T10:00:00Z`, version: 0 });

const riskScore = (overrides: Record<string, unknown> = {}, summary: Record<string, unknown> = {}) => ({
  snapshotId: 300, baseDate: "2026-12-11", calculatedAt: "2026-12-11T09:05:00Z", ruleVersion: "R1", riskScore: 64,
  scoreBasis: { scoreVersion: "S1", planVersion: "V1", approvedEnd: "2026-12-21" },
  summary: { taskCount: 6, delayOccurred: 2, delayRisk: 1, progressBehind: 0, normal: 3, completed: 0, overloadedCount: 1, projectEndImpact: 1, milestoneImpact: 0, successorImpact: 0, plannedEnd: "2026-12-21", expectedEnd: "2026-12-23", projectDelayDays: 2, ...summary },
  ...overrides,
});

const handlers = {
  "GET /api/projects/77/wbs/tasks": () =>
    jsonOk({
      tasks: [
        task(101, "요구사항 정리", "2026-12-10"),
        task(102, "화면 설계", "2026-12-20"),
        task(106, "내 검토 업무", "2026-12-11", "IN_PROGRESS", [], { id: 5, name: "홍길동" }),
        task(107, "내 오늘 업무", "2026-12-12", "REVIEW", [], { id: 5, name: "홍길동" }),
        task(108, "내 다음 주 업무", "2026-12-18", "IN_PROGRESS", [], { id: 5, name: "홍길동" }),
        task(103, "상위 작업", "2026-12-05", "IN_PROGRESS", [task(104, "완료된 하위", "2026-12-05", "DONE"), task(105, "늦은 하위", "2026-12-11", "TODO", [], null)]),
      ],
    }),
  "GET /api/projects/77/wbs/milestones": () =>
    jsonOk({ milestones: [milestone(1, "킥오프", "2026-12-02", 0), milestone(2, "설계 완료", "2026-12-09", 1), milestone(3, "오픈", "2026-12-21", 3)] }),
  "GET /api/projects/77/missing-tasks": () =>
    jsonOk(page([{ id: 9, projectId: 77, reason: "MISSING_ASSIGNEE_OR_DUE", targetType: "TASK", targetId: 105, assigneeUserId: null, detectedOn: "2026-12-12", meetingId: null }])),
  "GET /api/projects/77/issues": () => jsonOk(page([issue(1, "REGISTERED"), issue(2, "CLOSED"), issue(3, "RESOLVING")])),
  "GET /api/projects/77/risk-score": () => jsonOk(riskScore()),
};

const ROUTES = [{ path: "/projects/:projectId", element: <OverviewPage /> }];
const renderServer = (overrides: Record<string, Parameters<typeof stubFetch>[0][string]> = {}) => {
  const stub = stubFetch({ ...handlers, ...overrides });
  renderApp({ mode: "api", route: "/projects/77", routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });
  return stub;
};
/** 제목으로 영역을 찾는다. 제목 뒤에 건수·기간 같은 덧붙임이 있어도 앞부분으로 찾는다 */
const section = (name: string) => screen.getByRole("heading", { name: new RegExp(`^${name}`) }).closest("section") as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seed = { detail, phases: [] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T03:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("프로젝트 개요 (api 모드)", () => {
  it("① 판정: 기간보다 20%p 이상 뒤처지면 '위험'과 근거 문장, 지연 업무 수와 종료까지 남은 날을 보인다", async () => {
    renderServer();
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    // 12/01~12/21 중 12/12: 11/20 = 55% 경과, 진척 20% → 35%p 뒤처짐
    await within(header).findByText(formatLabel(T.verdictBehindMain, { elapsed: 55, progress: 20 }), { exact: false });
    expect(within(header).getByText(T.verdictRisk)).toBeTruthy();
    expect(header.textContent).toContain(formatLabel(T.verdictBehindSub, { gap: 35 }));
    // 지연: 요구사항 정리(12/10)·내 검토 업무(12/11)·늦은 하위(12/11) = 3건
    expect(await within(header).findByText(formatLabel(T.countValue, { count: 3 }))).toBeTruthy();
    expect(within(header).getByText(formatLabel(T.remaining, { days: 9 }))).toBeTruthy();
    // 서버 프로젝트는 설명·고정 공지가 없어 빈 칸을 두지 않는다
    expect(screen.queryByText(T.pinnedNotice)).toBeNull();
  });

  it("업무가 하나도 없는 새 프로젝트는 '준비 중'과 시작하기를 보이고, 내 할 일·확인이 필요한 업무는 숨긴다", async () => {
    renderServer({
      "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [] }),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone(3, "오픈", "2026-12-21", 0)] }),
    });
    const start = await screen.findByRole("heading", { name: T.startTitle });
    const card = start.closest("section") as HTMLElement;
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    expect(within(header).getByText(T.verdictPreparing)).toBeTruthy();
    expect(header.textContent).toContain(T.verdictPreparingText);
    // 마일스톤은 이미 있어 완료 표시, 홍길동(5)은 PM이 아니라 버튼 대신 안내
    expect(within(card).getByText(T.stepDone)).toBeTruthy();
    expect(within(card).getByText(T.startMemberHint)).toBeTruthy();
    expect(within(card).queryByRole("link", { name: T.stepTasksAction })).toBeNull();
    expect(screen.queryByRole("heading", { name: new RegExp(`^${T.myTitle}`) })).toBeNull();
    expect(screen.queryByRole("heading", { name: T.attentionTitle })).toBeNull();
    // 2주 안 마일스톤이 있어 다가오는 일정은 보인다
    expect(within(section(T.upcomingTitle)).getByText("오픈")).toBeTruthy();
  });

  it("업무 없이 완료된 프로젝트는 시작하기를 보이지 않는다", async () => {
    seed = { detail: { ...detail, status: "completed" }, phases: [] };
    renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [] }) });
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    expect(await within(header).findByText(T.verdictDoneText)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: T.startTitle })).toBeNull();
  });

  it("새 프로젝트의 PM에게는 시작하기 단계마다 바로 가는 버튼을 둔다", async () => {
    seed = { detail: { ...detail, pms: [{ id: 5, name: "홍길동" }] }, phases: [] };
    renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [] }), "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }) });
    const card = (await screen.findByRole("heading", { name: T.startTitle })).closest("section") as HTMLElement;
    expect(within(card).getByRole("link", { name: T.stepTasksAction }).getAttribute("href")).toBe("/projects/77/wbs");
    expect(within(card).getByRole("link", { name: T.stepTasksAi }).getAttribute("href")).toBe("/projects/77/wbs/draft");
    expect(within(card).getByText(T.startDesc)).toBeTruthy();
    // 마일스톤도 2주 안 일정도 없으면 다가오는 일정 카드는 숨긴다
    expect(screen.queryByRole("heading", { name: new RegExp(`^${T.upcomingTitle}`) })).toBeNull();
  });

  describe("프로젝트 완료 안내 (SCRUM-133, PM에게만)", () => {
    const asPm = (overrides: Partial<ServerProjectDetail> = {}) => {
      seed = { detail: { ...detail, pms: [{ id: 5, name: "홍길동" }], ...overrides }, phases: [] };
    };
    const allDone = { "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(101, "요구사항 정리", "2026-12-10", "DONE"), task(103, "상위 작업", "2026-12-05", "IN_PROGRESS", [task(104, "하위", "2026-12-05", "DONE")])] }) };
    const banner = () => screen.queryByRole("region", { name: C.sectionTitle });

    it("말단 업무가 모두 완료면 완료 버튼을 두고, 확인하면 상세 version으로 완료를 요청한다(상위 업무 상태는 보지 않는다)", async () => {
      asPm({ progress: 100 });
      const { calls } = renderServer({
        ...allDone,
        "GET /api/projects/77": () => jsonOk({ ...detailDto, pms: [{ id: 5, name: "홍길동" }], progress: 100, version: 3 }),
        "POST /api/projects/77/complete": () => jsonOk({ ...detailDto, status: "COMPLETED", version: 4 }),
      });
      expect(await screen.findByText(C.bannerReady)).toBeTruthy();
      fireEvent.click(within(banner() as HTMLElement).getByRole("button", { name: new RegExp(C.completeButton) }));
      fireEvent.click(await screen.findByRole("button", { name: C.completeConfirm }));
      expect(await screen.findByText(C.completed)).toBeTruthy();
      expect(calls.find((call) => call.method === "POST")).toMatchObject({ path: "/api/projects/77/complete", body: { version: 3 } });
    });

    it("진척률은 100%인데 완료가 아닌 업무가 남으면 남은 수와 WBS 링크만 보인다", async () => {
      asPm({ progress: 100 });
      renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(101, "요구사항 정리", "2026-12-10", "DONE"), task(102, "화면 설계", "2026-12-20", "REVIEW")] }) });
      expect(await screen.findByText(formatLabel(C.bannerOpenTasks, { count: 1 }))).toBeTruthy();
      expect(within(banner() as HTMLElement).getByRole("link", { name: C.openWbs }).getAttribute("href")).toBe("/projects/77/wbs");
      expect(screen.queryByRole("button", { name: new RegExp(C.completeButton) })).toBeNull();
    });

    it("진척률 99%이고 업무가 남으면, PM이 아니면, 이미 완료면 안내를 두지 않는다", async () => {
      asPm({ progress: 99 });
      renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(102, "화면 설계", "2026-12-20", "REVIEW")] }) });
      expect(await screen.findByText("화면 설계")).toBeTruthy();
      expect(banner()).toBeNull();
      cleanup();

      seed = { detail: { ...detail, progress: 100 }, phases: [] };
      renderServer(allDone);
      expect(await screen.findByRole("heading", { name: T.attentionTitle })).toBeTruthy();
      expect(banner()).toBeNull();
      cleanup();

      asPm({ progress: 100, status: "completed" });
      renderServer(allDone);
      expect(await screen.findByText(T.verdictDoneText)).toBeTruthy();
      expect(banner()).toBeNull();
    });
  });

  it("② 내 할 일은 내가 맡은 미완료 업무만 지연 → 오늘 → 다가오는 순으로 보인다", async () => {
    renderServer();
    const my = section(T.myTitle);
    expect(await within(my).findByText("내 검토 업무")).toBeTruthy();
    const rows = within(my).getAllByRole("link").filter((link) => link.getAttribute("href")?.includes("kanban?task="));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining(formatLabel(T.myLate, { days: 1 })),
      expect.stringContaining(T.myToday),
      expect.stringContaining(formatLabel(T.myDue, { date: "12/18" })),
    ]);
    expect(within(my).queryByText("요구사항 정리")).toBeNull();
  });

  it("② 맡은 업무가 없으면 안내를 보인다", async () => {
    renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(101, "요구사항 정리", "2026-12-10")] }) });
    expect(await within(section(T.myTitle)).findByText(T.myEmpty)).toBeTruthy();
  });

  it("③ 다가오는 것: 지난 미완료 마일스톤을 맨 앞에, 2주 안의 마일스톤·마감을 날짜순으로. 완료된 지난 마일스톤은 뺀다", async () => {
    renderServer();
    const upcoming = section(T.upcomingTitle);
    const list = await within(upcoming).findByRole("list", { name: T.upcomingTitle });
    const rows = within(list).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("설계 완료"),
      expect.stringContaining("내 오늘 업무"),
      expect.stringContaining("내 다음 주 업무"),
      expect.stringContaining("화면 설계"),
      expect.stringContaining("오픈"),
    ]);
    expect(rows[0]).toContain(T.milestoneLateText);
    expect(rows[1]).toContain(T.upcomingToday);
    expect(within(upcoming).queryByText("킥오프")).toBeNull();
    // 캘린더를 쓰지 않는 프로젝트는 캘린더 API를 부르지 않는다
    expect(within(upcoming).queryByRole("link", { name: T.upcomingOpenCalendar })).toBeNull();
  });

  it("③ 캘린더를 쓰면 2주 범위로 받아 일정도 시각과 함께 넣고, 캘린더만 실패하면 안내와 다시 시도를 둔다", async () => {
    seed = { detail: { ...detail, features: ["wbs", "issue", "calendar"] }, phases: [] };
    let fail = false;
    const { calls } = renderServer({
      "GET /api/projects/77/calendar": () =>
        fail
          ? jsonFail(500, "오류")
          : jsonOk([
              { source: "EVENT", id: 1, title: "주간회의", startAt: "2026-12-14T01:00:00Z", endAt: "2026-12-14T02:00:00Z", allDay: false },
              { source: "TASK", id: 102, title: "화면 설계", startAt: "2026-12-01T00:00:00Z", endAt: "2026-12-20T15:00:00Z", allDay: true },
            ]),
    });
    const upcoming = section(T.upcomingTitle);
    const meeting = await within(upcoming).findByText("주간회의");
    expect(meeting.closest("a")?.textContent).toContain("10:00");
    expect(meeting.closest("a")?.getAttribute("href")).toBe("/projects/77/calendar");
    // 업무 기간(TASK)은 WBS 마감으로만 한 번 보인다
    expect(within(upcoming).getAllByText("화면 설계")).toHaveLength(1);
    const call = calls.find((c) => c.path.startsWith("/api/projects/77/calendar"));
    expect(decodeURIComponent(call?.path ?? "")).toContain("from=2026-12-11T15:00:00.000Z&to=2026-12-25T15:00:00.000Z");

    cleanup();
    fail = true;
    renderServer({ "GET /api/projects/77/calendar": () => jsonFail(500, "오류") });
    const again = section(T.upcomingTitle);
    expect(await within(again).findByText(T.calendarError)).toBeTruthy();
    expect(within(again).getByText("오픈")).toBeTruthy();
  });

  it("③ 단계가 있으면 한 줄 단계 띠에 서버 단계 진척률을 보인다", async () => {
    seed = { detail: { ...detail, methodology: "waterfall" }, phases: [phase(1, "분석", "analysis", 1, 100), phase(2, "설계", "design", 2, 40)] };
    renderServer({ "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }) });
    const analysis = await screen.findByRole("link", { name: formatLabel(T.stageOpen, { stage: "분석" }) });
    expect(analysis.textContent).toContain("100%");
    expect(screen.getByRole("link", { name: formatLabel(T.stageOpen, { stage: "설계" }) }).textContent).toContain("40%");
  });

  it("③ 2주 안에 아무것도 없으면 안내를 보인다", async () => {
    renderServer({
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(101, "요구사항 정리", "2026-12-10")] }),
    });
    expect(await within(section(T.upcomingTitle)).findByText(formatLabel(T.upcomingEmpty, { days: 14 }))).toBeTruthy();
  });

  it("지연은 완료되지 않은 최하위 업무 중 종료일이 지난 것만, 많이 지난 순으로 담당자와 함께 보인다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    expect(await within(attention).findByText("요구사항 정리")).toBeTruthy();
    const rows = within(attention).getAllByRole("link").filter((link) => link.getAttribute("href")?.includes("kanban?task="));
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining("요구사항 정리"), expect.stringContaining("늦은 하위"), expect.stringContaining("내 검토 업무")]);
    expect(rows[0].textContent).toContain("이개발");
    expect(rows[0].textContent).toContain(formatLabel(T.daysLate, { days: 2 }));
    expect(rows[1].textContent).toContain(T.unassigned);
    // 오늘 마감(경계)·미래·완료·상위 작업은 지연이 아니다
    expect(within(attention).queryByText("화면 설계")).toBeNull();
    expect(within(attention).queryByText("완료된 하위")).toBeNull();
    expect(within(attention).queryByText("상위 작업")).toBeNull();
  });

  it("누락 의심 탭은 서버 누락 의심을 업무 이름과 사유로 보인다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    await within(attention).findByText("요구사항 정리");
    fireEvent.click(within(attention).getByRole("tab", { name: new RegExp(T.tabMissing) }));
    expect(await within(attention).findByText("늦은 하위")).toBeTruthy();
    expect(within(attention).getByText(MISSING_REASON_LABEL.MISSING_ASSIGNEE_OR_DUE)).toBeTruthy();
  });

  it("누락 의심을 첫 페이지만 받았는데 더 있으면 탭 숫자와 아래 안내에 '이상'을 붙인다", async () => {
    const finding = (id: number) => ({ id, projectId: 77, reason: "MISSING_ASSIGNEE_OR_DUE", targetType: "TASK", targetId: 105, assigneeUserId: null, detectedOn: "2026-12-12", meetingId: null });
    renderServer({
      "GET /api/projects/77/missing-tasks": () => jsonOk({ items: Array.from({ length: 6 }, (_, index) => finding(index + 1)), nextCursor: "next", hasNext: true }),
    });
    const attention = section(T.attentionTitle);
    const missingTab = await within(attention).findByRole("tab", { name: new RegExp(`${T.tabMissing}\\s*6\\+`) });
    fireEvent.click(missingTab);
    expect(missingTab.getAttribute("aria-selected")).toBe("true");
    expect(await within(attention).findByText("외 1건 이상")).toBeTruthy();
  });

  it("담당자 없음·시작 안 됨 탭은 업무 트리에서 찾아 보인다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    await within(attention).findByText("요구사항 정리");
    fireEvent.click(within(attention).getByRole("tab", { name: new RegExp(T.tabUnassigned) }));
    expect(within(attention).getByText("늦은 하위")).toBeTruthy();
    expect(within(attention).queryByText("요구사항 정리")).toBeNull();
    fireEvent.click(within(attention).getByRole("tab", { name: new RegExp(T.tabNotStarted) }));
    // 늦은 하위: 할 일·0%이고 시작일 12/01이 지났다(11일)
    expect(within(attention).getByText("늦은 하위")).toBeTruthy();
    expect(within(attention).getByText(formatLabel(T.notStartedSince, { days: 11 }))).toBeTruthy();
    expect(within(attention).queryByText("요구사항 정리")).toBeNull();
  });

  it("막혀 있는 것 탭은 좌우 방향키로 옮기고 선택한 탭만 Tab 순서에 둔다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    await within(attention).findByText("요구사항 정리");
    const lateTab = within(attention).getByRole("tab", { name: new RegExp(T.tabLate) });
    const missingTab = within(attention).getByRole("tab", { name: new RegExp(T.tabMissing) });
    expect(lateTab.getAttribute("tabindex")).toBe("0");
    expect(missingTab.getAttribute("tabindex")).toBe("-1");
    fireEvent.keyDown(lateTab, { key: "ArrowRight" });
    expect(missingTab.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(missingTab);
    fireEvent.keyDown(missingTab, { key: "End" });
    expect(within(attention).getByRole("tab", { name: new RegExp(T.tabNotStarted) }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
    expect(lateTab.getAttribute("aria-selected")).toBe("true");
    expect(within(attention).getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(lateTab.id);
  });

  it("이슈는 막혀 있는 것 옆 따로 카드로 미해결 수와 4주 등록 추이를 보이고, 맨 아래 '참고' 영역은 없다", async () => {
    renderServer();
    const issues = section(T.issuesTitle);
    expect(await within(issues).findByText(formatLabel(T.countValue, { count: 2 }))).toBeTruthy();
    expect(within(issues).getByRole("list", { name: T.issuesTrend })).toBeTruthy();
    expect(within(issues).getByText(formatLabel(T.issuesTrendThisWeek, { count: 2 }))).toBeTruthy();
    // 그래프는 주 이름(3주 전~이번 주)을 아래에 둔다. 첫 막대와 마지막 막대
    expect(within(issues).getByText(formatLabel(T.issuesAxisWeek, { weeks: 3 }))).toBeTruthy();
    expect(within(issues).getByText(T.issuesAxisThisWeek)).toBeTruthy();
    expect(within(issues).getByRole("link", { name: new RegExp(T.issuesOpenPage) }).getAttribute("href")).toBe("/projects/77/issues");
    // 막혀 있는 것과 같은 줄(형제)에 두고, 두 카드가 줄 높이를 채운다
    expect(issues.className).toContain("h-full");
    expect(section(T.attentionTitle).className).toContain("h-full");
    expect(section(T.attentionTitle).parentElement?.parentElement).toBe(issues.parentElement);
    expect(screen.queryByRole("heading", { name: /^(AI 리스크|참고)$/ })).toBeNull();
  });

  it("이슈 기능을 끈 프로젝트는 이슈 카드를 두지 않고 이슈 API도 부르지 않는다", async () => {
    seed = { detail: { ...detail, features: ["wbs"] }, phases: [] };
    const { calls } = renderServer();
    expect(await screen.findByRole("heading", { name: T.attentionTitle })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: T.issuesTitle })).toBeNull();
    expect(calls.some((c) => c.path.includes("/issues"))).toBe(false);
  });

  it("AI 리스크는 상태 카드에 합친다: 판정 근거·지연 위험·지연 예상·분석 기준일·점수·과부하를 보이고 AI 리스크 화면으로 잇는다", async () => {
    const { calls } = renderServer();
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    const ai = within(header).getByRole("group", { name: T.aiLineLabel });
    expect(await within(ai).findByText(/위험 64점/)).toBeTruthy();
    expect(ai.textContent).toContain(formatLabel(T.aiLineOverloaded, { count: 1 }));
    expect(ai.textContent).toContain("AI 분석 ");
    expect(within(ai).getByRole("link", { name: new RegExp(T.aiLineOpen) }).getAttribute("href")).toBe("/projects/77/risk");
    // 지연 업무 칸: 오늘 기준 지연 수 + AI 지연 위험
    expect(within(header).getByText(formatLabel(T.aiLateRisk, { count: 1 }))).toBeTruthy();
    // 종료 칸: 늦을 때만 지연 예상
    expect(within(header).getByText(formatLabel(T.aiEndDelay, { days: "2" }))).toBeTruthy();
    // 판정은 더 무거운 이유(35%p 뒤처짐)를 쓰고 근거에 AI 지연 예상을 덧붙인다
    expect(header.textContent).toContain(formatLabel(T.verdictAiDelaySub, { days: "2" }));
    expect(calls.some((c) => c.path === "/api/projects/77/risk-score?includeTasks=false")).toBe(true);
  });

  it("다른 이유가 없어도 AI가 종료 지연을 예상하면 판정을 '주의'로 올린다", async () => {
    seed = { detail: { ...detail, progress: 60 }, phases: [] };
    renderServer({ "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(102, "화면 설계", "2026-12-20")] }) });
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    expect(await within(header).findByText(formatLabel(T.verdictAiDelayMain, { days: "2" }))).toBeTruthy();
    expect(within(header).getByText(T.verdictCaution)).toBeTruthy();
  });

  it("AI가 지연을 예상하지 않으면 판정·종료 칸은 오늘 기준 그대로이고, 지연 위험 0건이면 그 줄을 숨긴다", async () => {
    seed = { detail: { ...detail, progress: 60 }, phases: [] };
    renderServer({
      "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task(102, "화면 설계", "2026-12-20")] }),
      "GET /api/projects/77/risk-score": () => jsonOk(riskScore({ riskScore: 18 }, { delayOccurred: 0, delayRisk: 0, overloadedCount: 0, projectDelayDays: 0, expectedEnd: "2026-12-21" })),
    });
    const header = screen.getByRole("region", { name: "서버 프로젝트" });
    const ai = within(header).getByRole("group", { name: T.aiLineLabel });
    expect(await within(ai).findByText(/위험 18점/)).toBeTruthy();
    expect(ai.textContent).toContain(T.aiLineNoOverload);
    expect(within(header).getByText(T.verdictOk)).toBeTruthy();
    expect(within(header).getByText(T.lateCountSub)).toBeTruthy();
    expect(within(header).queryByText(/지연 예상/)).toBeNull();
  });

  it("AI 리스크: 분석 전·점수 미산정·과부하 조회 제한은 0이나 정상으로 보이지 않고, 실패하면 알리고 다시 시도한다", async () => {
    const aiLine = () => within(screen.getByRole("region", { name: "서버 프로젝트" })).getByRole("group", { name: T.aiLineLabel });
    renderServer({ "GET /api/projects/77/risk-score": () => jsonOk(null) });
    expect(await within(aiLine()).findByText(T.aiLineNotAnalyzed)).toBeTruthy();
    expect(within(aiLine()).getByRole("link", { name: new RegExp(T.aiLineOpenScreen) })).toBeTruthy();
    cleanup();
    renderServer({ "GET /api/projects/77/risk-score": () => jsonOk(riskScore({ riskScore: null }, { overloadedCount: null })) });
    expect(await within(aiLine()).findByText(new RegExp(T.aiLineNotScored))).toBeTruthy();
    expect(aiLine().textContent).not.toMatch(/위험 0점|과부하/);
    cleanup();
    let fail = true;
    renderServer({ "GET /api/projects/77/risk-score": () => (fail ? jsonFail(404, "not found") : jsonOk(riskScore())) });
    expect(await within(aiLine()).findByText(R.cardApiMissing)).toBeTruthy();
    fail = false;
    fireEvent.click(within(aiLine()).getByRole("button", { name: T.retry }));
    expect(await within(aiLine()).findByText(/위험 64점/)).toBeTruthy();
  });

  it("한 영역이 실패해도 다른 영역은 보이고, 다시 시도하면 회복한다", async () => {
    let fail = true;
    renderServer({ "GET /api/projects/77/wbs/milestones": () => (fail ? jsonFail(500, "오류") : jsonOk({ milestones: [milestone(3, "오픈", "2026-12-21", 3)] })) });
    const schedule = section(T.upcomingTitle);
    const retry = await within(schedule).findByRole("button", { name: T.retry });
    expect(await within(section(T.attentionTitle)).findByText("요구사항 정리")).toBeTruthy();
    fail = false;
    fireEvent.click(retry);
    expect(await within(schedule).findByText("오픈")).toBeTruthy();
  });

  it("WBS를 끄고 캘린더만 쓰는 프로젝트도 다가오는 것에 캘린더 일정을 보인다", async () => {
    seed = { detail: { ...detail, features: ["calendar"] }, phases: [] };
    renderServer({
      "GET /api/projects/77/calendar": () => jsonOk([{ source: "EVENT", id: 1, title: "착수 보고", startAt: "2026-12-14T00:00:00Z", endAt: "2026-12-14T01:00:00Z", allDay: false }]),
    });
    expect(await within(section(T.upcomingTitle)).findByText("착수 보고")).toBeTruthy();
  });

  it("WBS를 끈 프로젝트는 업무·마일스톤 API를 부르지 않고 이유를 보인다", async () => {
    seed = { detail: { ...detail, features: ["issue"] }, phases: [] };
    const { calls } = renderServer();
    expect((await screen.findAllByText(T.wbsOff)).length).toBeGreaterThan(0);
    await waitFor(() => expect(within(section(T.issuesTitle)).getByText(formatLabel(T.countValue, { count: 2 }))).toBeTruthy());
    expect(calls.some((c) => c.path.includes("/wbs/"))).toBe(false);
  });

  it("고정 공지: 게시판을 쓰면 게시글 첫 쪽의 고정 글 제목을 맨 위 띠에 보인다", async () => {
    seed = { detail: { ...detail, features: ["wbs", "issue", "board"] }, phases: [] };
    const post = (id: number, title: string, pinned: boolean) => ({ id, title, body: null, pinned, authorUserId: 1, fileIds: [], version: 0 });
    renderServer({ "GET /api/projects/77/posts": () => jsonOk(page([post(3, "  오픈 일정 고정 안내  ", true), post(2, "일반 글", false)])) });
    expect(await screen.findByText("오픈 일정 고정 안내")).toBeTruthy();
    expect(screen.getByText(T.pinnedNotice)).toBeTruthy();
    expect(screen.queryByText("일반 글")).toBeNull();
  });

  it("고정 공지: 고정 글이 없거나 게시글을 볼 수 없으면(403) 띠를 두지 않고 나머지는 그대로 보인다", async () => {
    seed = { detail: { ...detail, features: ["wbs", "issue", "board"] }, phases: [] };
    const { calls } = renderServer({ "GET /api/projects/77/posts": () => jsonFail(403, "FORBIDDEN") });
    await within(section(T.attentionTitle)).findByText("요구사항 정리");
    await waitFor(() => expect(calls.some((c) => c.path.includes("/posts"))).toBe(true));
    expect(screen.queryByText(T.pinnedNotice)).toBeNull();
    cleanup();
    renderServer({ "GET /api/projects/77/posts": () => jsonOk(page([{ id: 2, title: "일반 글", body: null, pinned: false, authorUserId: 1, fileIds: [], version: 0 }])) });
    await within(section(T.attentionTitle)).findByText("요구사항 정리");
    expect(screen.queryByText(T.pinnedNotice)).toBeNull();
  });

  it("게시판을 쓰지 않는 프로젝트는 게시글 API를 부르지 않는다", async () => {
    const { calls } = renderServer();
    await within(section(T.attentionTitle)).findByText("요구사항 정리");
    expect(calls.some((c) => c.path.includes("/posts"))).toBe(false);
  });
});

describe("프로젝트 개요 (데모 모드)", () => {
  it("데모 API로 같은 화면(내 할 일·다가오는 것·캘린더)을 보이고, 이슈 추이는 데모 등록일로 그린다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1", routes: ROUTES });
    expect(await screen.findByRole("heading", { name: T.attentionTitle })).toBeTruthy();
    expect(await screen.findByRole("list", { name: T.issuesTrend })).toBeTruthy();
    expect(screen.getByRole("heading", { name: new RegExp(T.upcomingTitle) })).toBeTruthy();
    expect(screen.getByRole("heading", { name: new RegExp(T.myTitle) })).toBeTruthy();
    // 고정 공지는 데모 API 게시판의 고정 글(시드 b1)을 api 모드와 같은 코드로 보인다
    expect(await screen.findByText("12/22(화) 요구사항 변경 협의회 안내")).toBeTruthy();
    expect(screen.getByText(T.pinnedNotice)).toBeTruthy();
    // 데모 API의 프로젝트 캘린더도 불러와 캘린더 링크를 둔다(일정 표시는 api 모드와 같은 코드)
    expect(await within(section(T.upcomingTitle)).findByRole("link", { name: T.upcomingOpenCalendar })).toBeTruthy();
  });

  it("누락 의심도 데모 API(서버와 같은 사유 코드)로 받아 api 모드와 같은 문구로 보인다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1", routes: ROUTES });
    const attention = await screen.findByRole("heading", { name: T.attentionTitle }).then((h) => h.closest("section") as HTMLElement);
    const tab = await within(attention).findByRole("tab", { name: new RegExp(`${T.tabMissing}\\s*[1-9]`) });
    fireEvent.click(tab);
    const labels = Object.values(MISSING_REASON_LABEL);
    await waitFor(() => expect(labels.some((label) => within(attention).queryAllByText(label).length > 0)).toBe(true));
  });

  it("데모 API의 AI 리스크도 api 모드처럼 상태 카드 안 한 줄로 보인다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1", routes: ROUTES });
    const ai = await screen.findByRole("group", { name: T.aiLineLabel });
    await waitFor(() => expect(ai.textContent).toMatch(/AI 분석 |아직 분석 전/));
    expect(within(ai).getByRole("link").getAttribute("href")).toBe("/projects/p1/risk");
  });
});
