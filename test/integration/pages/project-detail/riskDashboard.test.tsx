// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import RiskPage from "@/pages/project-detail/risk";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** AI 리스크 분석 화면(Confluence 10·10-1, SCRUM-89). api 모드는 서버 응답, 데모 모드는 데모 API */

const ME = 5;
const serverDetail = (pm: boolean): ServerProjectDetail => ({
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "inProgress", template: 2, methodology: "waterfall", visibility: "company",
  departments: [], pms: pm ? [{ id: ME, name: "홍길동" }] : [{ id: 7, name: "김피엠" }], startDate: null, endDate: null, createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw", createdBy: pm ? ME : 7, actors: ["pm", "dev"], features: ["wbs"], progress: 0, version: 0,
});
const SeedServerProject = ({ children, pm }: { children: ReactNode; pm: boolean }) => {
  const { syncServerProjectDetail, updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { serverUserId: ME });
    syncServerProjectDetail({
      detail: serverDetail(pm),
      phases: [],
      members: pm ? [{ userId: ME, name: "홍길동", actor: "pm", actors: ["pm"], assignedTaskCount: 0 }] : [{ userId: 7, name: "김피엠", actor: "pm", actors: ["pm"], assignedTaskCount: 0 }, { userId: ME, name: "홍길동", actor: "dev", actors: ["dev"], assignedTaskCount: 0 }],
    });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const task = (id: number, name: string, assignee: { id: number; name: string }, endDate: string) => ({
  id, phaseId: null, parentTaskId: null, sortOrder: id, name, description: null, assignee, assignees: [assignee], startDate: "2026-12-01", endDate,
  scheduleDerived: false, estimatedEffort: 3, taskType: "TASK", priority: "MEDIUM", progress: 10, status: "IN_PROGRESS", source: "MANUAL", version: 0, predecessorTaskIds: [], subtasks: [],
});
const taskJudgment = (taskId: number, delayJudgment: string, patch: Record<string, unknown> = {}) => ({
  taskId, delayJudgment, impactStatus: "NONE", impactCause: "NO_DELAY", d03: 80, d04: 10, d05: -70, d09: 1.5, d11: 2, zeroCapacity: false,
  i02: "2026-12-12", i03: 0, i05: 0, i06: 0, i07: 0, i12: 0, i14: 0, ...patch,
});
const scoreDto = (pm: boolean, overrides: Record<string, unknown> = {}) => ({
  snapshotId: 300, baseDate: "2026-12-09", calculatedAt: "2026-12-09T09:05:00Z", ruleVersion: "R1", riskScore: 40,
  scoreBasis: pm ? { scoreVersion: "S1", planVersion: "V1", approvedEnd: "2026-12-18", delayPoints: 9, loadPoints: 7, impactPoints: 24 } : { scoreVersion: "S1", planVersion: "V1", approvedEnd: "2026-12-18" },
  summary: { taskCount: 2, delayOccurred: 1, delayRisk: 0, progressBehind: 0, normal: 1, completed: 0, overloadedCount: pm ? 1 : null, projectEndImpact: 1, milestoneImpact: 0, successorImpact: 0, plannedEnd: "2026-12-18", expectedEnd: "2026-12-21", projectDelayDays: 1 },
  tasks: [taskJudgment(1, "DELAY_OCCURRED", { impactStatus: "PROJECT_END", impactCause: "SELF_DELAY", i03: 1, i12: 1, i14: 1 }), taskJudgment(2, "NORMAL")],
  ...overrides,
});
const historyDto = { items: [{ snapshotId: 300, baseDate: "2026-12-09", calculatedAt: "", riskScore: 40, planVersion: "V1" }, { snapshotId: 299, baseDate: "2026-12-08", calculatedAt: "", riskScore: 33, planVersion: "V1" }], nextCursor: null, hasNext: false };
const wbsDto = { tasks: [task(1, "API 개발", { id: 11, name: "개발자1" }, "2026-12-09"), task(2, "문서 작성", { id: 12, name: "개발자2" }, "2026-12-20")] };
const previewDto = {
  status: "READY", baseDate: "2026-12-09", effectiveStartDate: "2026-12-10", effectiveEndDate: "2026-12-16", workdays: 5, thresholdPercent: 100, overloadedCount: 1,
  assignees: [{ userId: 11, name: "개발자1", requiredMd: 7, availableMd: 5, excessMd: 2, loadPct: 140, judgment: "OVERLOAD_RISK" }], departments: [],
};

const renderServer = (pm: boolean, handlers: Parameters<typeof stubFetch>[0]) => {
  const stub = stubFetch({
    "GET /api/projects/77/risk-score/history": () => jsonOk(historyDto),
    "GET /api/projects/77/wbs/tasks": () => jsonOk(wbsDto),
    "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
    "GET /api/projects/77/risk-overloads/preview": () => jsonOk(previewDto),
    ...handlers,
  });
  renderApp({ mode: "api", route: "/projects/77/risk", routes: [{ path: "/projects/:projectId/risk", element: <RiskPage /> }], wrap: (tree) => <SeedServerProject pm={pm}>{tree}</SeedServerProject> });
  return stub;
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드", () => {
  it("PM: 점수·세부 점수·직전 대비·우선순위·종료일 지연 안내를 보이고, 우선순위 상세는 지연 신호 탭으로 간다", async () => {
    const { calls } = renderServer(true, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)) });
    expect(await screen.findByRole("heading", { name: T.title })).toBeTruthy();
    expect(await screen.findByText(formatLabel(T.scoreUp, { value: "7" }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.partValue, { value: "9", max: 30 }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.endDelayNotice, { days: "1" }))).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/risk-score?includeTasks=true")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: formatLabel(T.detailOf, { name: "API 개발" }) }));
    expect(screen.getByRole("tab", { name: new RegExp(T.tabDelay) }).getAttribute("aria-selected")).toBe("true");
    const table = screen.getByRole("table", { name: T.tabDelay });
    expect(within(table).getByText("API 개발")).toBeTruthy();
    expect(within(table).queryByText("문서 작성")).toBeNull();
  });

  it("PM: 과부하 탭은 기간 전망을 부르고, 기간이 거꾸로면 서버를 부르지 않고 안내한다", async () => {
    const { calls } = renderServer(true, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)) });
    fireEvent.click(await screen.findByRole("tab", { name: new RegExp(T.tabOverload) }));
    expect(await screen.findByText(T.loadOver)).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/risk-overloads/preview?startDate=2026-12-10&endDate=2026-12-16")).toBe(true);
    const before = calls.length;
    fireEvent.change(screen.getByLabelText(T.periodStart), { target: { value: "2026-12-20" } });
    expect(await screen.findByText(T.periodInvalid)).toBeTruthy();
    expect(calls.length).toBe(before);
  });

  it("PM이 아니면 세부 점수 대신 제한 안내, 과부하는 PM 전용, 과부하 전망·시뮬레이션은 부르지 않는다", async () => {
    const { calls } = renderServer(false, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(false)) });
    expect(await screen.findByText(T.scoreRestricted)).toBeTruthy();
    expect(screen.queryByText(formatLabel(T.partValue, { value: "0", max: 30 }))).toBeNull();
    expect(screen.getByText(T.effectPmOnly)).toBeTruthy();
    expect((screen.getByRole("button", { name: T.simulate }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(T.tabOverload) }));
    expect(screen.getByText(T.overloadPmOnly)).toBeTruthy();
    expect(calls.some((c) => c.path.includes("risk-overloads"))).toBe(false);
  });

  it("점수가 null이면 0점으로 보이지 않고 미산정 안내와 기준 계획 확정을 보인다. 다른 사람이 먼저 바꿨으면 409 안내", async () => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true, { riskScore: null })),
      "GET /api/projects/77/risk-baseline": () => jsonOk({ version: 0 }),
      "POST /api/projects/77/risk-baseline": () => jsonFail(409, "conflict"),
    });
    expect(await screen.findByText(T.noScoreTitle)).toBeTruthy();
    expect(screen.queryByText(/\/ 100점/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: T.confirmBaseline }));
    expect(await screen.findByText(T.baselineConflict)).toBeTruthy();
  });

  it("스냅샷이 없으면(response null) 미산정 안내", async () => {
    renderServer(false, { "GET /api/projects/77/risk-score": () => jsonOk(null) });
    expect(await screen.findByText(T.noScoreTitle)).toBeTruthy();
    expect(screen.getByText(T.baselinePmOnly)).toBeTruthy();
  });

  it("서버에 API가 없으면(404) 안내하고, 다시 시도하면 다시 부른다", async () => {
    let attempts = 0;
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => {
        attempts += 1;
        return attempts === 1 ? jsonFail(404, "not found") : jsonOk(scoreDto(true));
      },
    });
    expect(await screen.findByText(T.notFoundApi)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(formatLabel(T.partValue, { value: "9", max: 30 }))).toBeTruthy();
  });

  it("이력·마일스톤 조회가 실패하면 빈 목록이 아니라 실패를 알리고, 점수는 그대로 보인다", async () => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-score/history": () => jsonFail(500, "error"),
      "GET /api/projects/77/wbs/milestones": () => jsonFail(500, "error"),
    });
    expect(await screen.findByText(T.trendFailed)).toBeTruthy();
    expect(screen.queryByText(T.trendEmpty)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(T.tabImpact) }));
    expect(screen.getByText(T.milestoneFailed)).toBeTruthy();
    expect(screen.queryByText(T.milestoneEmpty)).toBeNull();
  });

  it("PM 가상 시뮬레이션: 수동 분석 후 시뮬레이션을 부르고 서버 감소 점수를 보인다", async () => {
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses": () => jsonOk({ snapshotId: 501, result: scoreDto(true) }),
      "POST /api/projects/77/risk-analyses/501/simulations": () =>
        jsonOk({ before: { riskScore: 40, projectExpectedEnd: "2026-12-21" }, after: { riskScore: 7, projectExpectedEnd: "2026-12-18" }, displayRiskReduction: 33 }),
    });
    fireEvent.click(await screen.findByRole("button", { name: T.simulate }));
    const dialog = await screen.findByRole("dialog", { name: T.simTitle });
    const run = within(dialog).getByRole("button", { name: T.simRun }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(formatLabel(T.simCatchUp, { value: "80" })));
    fireEvent.click(run);
    expect(await screen.findByText(formatLabel(T.reduction, { value: "33" }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.scoreValue, { value: "7" }))).toBeTruthy();
    const sim = calls.find((c) => c.path.endsWith("/simulations"));
    expect(sim?.body).toEqual({ changes: [{ type: "PROGRESS", taskId: 1, progressPercent: 80 }] });
    expect(calls.find((c) => c.path === "/api/projects/77/risk-analyses")?.body).toEqual({ startDate: "2026-12-10", endDate: "2026-12-16" });
  });
});

describe("데모 모드", () => {
  it("같은 화면을 데모 API로 보이고 서버를 부르지 않는다. 네 탭이 모두 열린다", async () => {
    const { calls } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/risk", routes: [{ path: "/projects/:projectId/risk", element: <RiskPage /> }] });
    expect(await screen.findByRole("heading", { name: T.scoreTitle })).toBeTruthy();
    for (const name of [T.tabDelay, T.tabOverload, T.tabImpact]) {
      fireEvent.click(screen.getByRole("tab", { name: new RegExp(name) }));
      await waitFor(() => expect(screen.getByRole("tab", { name: new RegExp(name) }).getAttribute("aria-selected")).toBe("true"));
    }
    expect(await screen.findByRole("table", { name: T.milestoneTitle })).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});
