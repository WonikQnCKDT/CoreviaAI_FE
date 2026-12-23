// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { WBS_DRAFT_TEXT } from "@/features/wbs/i18n/ko";
import RiskPage from "@/pages/project-detail/risk";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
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
const SeedServerProject = ({ children, pm, exec = false }: { children: ReactNode; pm: boolean; exec?: boolean }) => {
  const { syncServerProjectDetail, updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { serverUserId: ME, ...(exec ? { systemRole: "exec" as const } : {}) });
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
  taskId, delayJudgment, impactStatus: "NONE", impactCause: "NO_DELAY", d03: 2, d04: 80, d05: -70, d09: 1.5, d11: 2, zeroCapacity: false,
  i02: "2026-12-12", i03: 0, i05: 0, i06: 0, i07: 0, i12: 0, i14: 0, ...patch,
});
const scoreDto = (pm: boolean, overrides: Record<string, unknown> = {}) => ({
  snapshotId: 300, baseDate: "2026-12-09", calculatedAt: "2026-12-09T09:05:00Z", ruleVersion: "R1", riskScore: 40, simulationAvailable: pm,
  scoreBasis: pm ? { scoreVersion: "S1", planVersion: "V1", approvedEnd: "2026-12-18", delayPoints: 9, loadPoints: 7, impactPoints: 24 } : { scoreVersion: "S1", planVersion: "V1", approvedEnd: "2026-12-18" },
  summary: { taskCount: 2, delayOccurred: 1, delayRisk: 0, progressBehind: 0, normal: 1, completed: 0, overloadedCount: pm ? 1 : null, projectEndImpact: 1, milestoneImpact: 0, successorImpact: 0, plannedEnd: "2026-12-18", expectedEnd: "2026-12-21", projectDelayDays: 1 },
  tasks: [taskJudgment(1, "DELAY_OCCURRED", { impactStatus: "PROJECT_END", impactCause: "SELF_DELAY", i03: 1, i12: 1, i14: 1 }), taskJudgment(2, "NORMAL")],
  ...overrides,
});
const historyDto = { items: [{ snapshotId: 300, baseDate: "2026-12-09", calculatedAt: "2026-12-09T09:05:00Z", riskScore: 40, planVersion: "V4", analysisVersion: 22 }, { snapshotId: 299, baseDate: "2026-12-09", calculatedAt: "2026-12-09T08:05:00Z", riskScore: 33, planVersion: "V4", analysisVersion: 21 }], nextCursor: null, hasNext: false };
const wbsDto = { tasks: [task(1, "API 개발", { id: 11, name: "개발자1" }, "2026-12-09"), task(2, "문서 작성", { id: 12, name: "개발자2" }, "2026-12-20")] };
const previewDto = {
  status: "READY", baseDate: "2026-12-09", effectiveStartDate: "2026-12-10", effectiveEndDate: "2026-12-16", workdays: 5, thresholdPercent: 100, overloadedCount: 1,
  assignees: [{ userId: 11, name: "개발자1", requiredMd: 7, availableMd: 5, excessMd: 2, loadPct: 140, judgment: "OVERLOAD_RISK" }], departments: [],
};

const emptyScenarios = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
const simulationDto = { snapshotId: 300, before: { riskScore: 40, projectExpectedEnd: "2026-12-21" }, after: { riskScore: 28, projectExpectedEnd: "2026-12-18" }, displayRiskReduction: 12 };

const renderServer = (pm: boolean, handlers: Parameters<typeof stubFetch>[0], { exec = false, route = "/projects/77/risk" }: { exec?: boolean; route?: string } = {}) => {
  const stub = stubFetch({
    "GET /api/projects/77/risk-score/history": () => jsonOk(historyDto),
    "GET /api/projects/77/wbs/tasks": () => jsonOk(wbsDto),
    "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
    "GET /api/projects/77/risk-overloads/preview": () => jsonOk(previewDto),
    "GET /api/projects/77/risk-analyses/300/scenarios": () => jsonOk(emptyScenarios),
    "GET /api/projects/77/risk-analyses/300/recommendations": () => jsonOk({ snapshotId: 300, scoreAvailable: true, recommendations: [] }),
    "GET /api/projects/77/risk-analyses/301/recommendations": () => jsonOk({ snapshotId: 301, scoreAvailable: true, recommendations: [] }),
    ...handlers,
  });
  renderApp({ mode: "api", route, routes: [{ path: "/projects/:projectId/risk", element: <RiskPage /> }], wrap: (tree) => <SeedServerProject pm={pm} exec={exec}>{tree}</SeedServerProject> });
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
    expect(screen.queryByText(/업무 종료 기준 · 승인 계획/)).toBeNull();
    expect(screen.getByText(formatLabel(T.partValue, { value: "9", max: 30 }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.endDelayNotice, { days: "1" }))).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/risk-score?includeTasks=true")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: formatLabel(T.detailOf, { name: "API 개발" }) }));
    expect(screen.getByRole("tab", { name: new RegExp(T.tabDelay) }).getAttribute("aria-selected")).toBe("true");
    const table = screen.getByRole("table", { name: T.tabDelay });
    expect(within(table).getByText("API 개발")).toBeTruthy();
    expect(within(table).getByText("10% / 80%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: T.delayDictionary })).toBeNull();
    expect(screen.queryByRole("button", { name: T.delayProcess })).toBeNull();
    expect(within(table).queryByText("문서 작성")).toBeNull();
    expect(screen.queryByText(/업무 종료 기준 · 승인 계획/)).toBeNull();
  });

  it("실제 진척률은 현재 WBS가 아닌 저장된 계획 진척률과 진척률 차이로 표시한다", async () => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true, {
        tasks: [taskJudgment(1, "DELAY_OCCURRED", { d03: 0, d04: 100, d05: -55 })],
      })),
    });
    fireEvent.click(await screen.findByRole("tab", { name: new RegExp(T.tabDelay) }));
    expect(within(screen.getByRole("table", { name: T.tabDelay })).getByText("45% / 100%")).toBeTruthy();
  });

  it("종합 현황에서 세 유형의 판정 과정과 32개 파생지표를 확인한다", async () => {
    renderServer(true, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)) });
    fireEvent.click(await screen.findByRole("button", { name: T.delayDictionary }));
    let dialog = screen.getByRole("dialog", { name: T.dictionaryTitle });
    expect(within(dialog).getAllByRole("row")).toHaveLength(12);
    expect(within(dialog).getByText("잔여 계획 영업일")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "업무 과부하 감지" }));
    expect(within(dialog).getAllByRole("row")).toHaveLength(8);
    fireEvent.click(within(dialog).getByRole("button", { name: "일정 영향도 분석" }));
    expect(within(dialog).getAllByRole("row")).toHaveLength(15);
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.close }));
    fireEvent.click(screen.getByRole("button", { name: T.delayProcess }));
    dialog = screen.getByRole("dialog", { name: T.processTitle });
    const expectProcessColumns = () => {
      for (const table of within(dialog).getAllByRole("table")) {
        expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["판정", "판단 기준"]);
      }
    };
    expectProcessColumns();
    expect(within(dialog).getByText("D05가 0 미만")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "업무 과부하 감지" }));
    expectProcessColumns();
    expect(within(dialog).getByText("저장된 W03이 0 초과")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "일정 영향도 분석" }));
    expect(within(dialog).getByText("예상 완료 지연 원인 구분", { selector: "h4" })).toBeTruthy();
    expectProcessColumns();
    expect(within(dialog).getByText("I14가 0 초과")).toBeTruthy();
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

  it("경영진: 세부 점수 대신 제한 안내, 과부하·시뮬레이션·추천·리포트는 내부 사용자 전용이라 부르지 않는다", async () => {
    const { calls } = renderServer(false, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(false)) }, { exec: true });
    expect(await screen.findByText(T.scoreRestricted)).toBeTruthy();
    expect(screen.queryByText(formatLabel(T.partValue, { value: "0", max: 30 }))).toBeNull();
    expect(screen.getByText(T.effectPmOnly)).toBeTruthy();
    expect(screen.getByText(T.detailOnly)).toBeTruthy();
    expect((screen.getByRole("button", { name: T.simulate }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: T.preview })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(T.tabOverload) }));
    expect(screen.getByText(T.overloadPmOnly)).toBeTruthy();
    expect(calls.some((c) => c.path.includes("risk-overloads") || c.path.includes("recommendations") || c.path.includes("scenarios"))).toBe(false);
  });

  it("PM이 아닌 내부 사용자: 세부 점수·과부하를 보고, 시뮬레이션은 수동 분석 없이 공식 분석에 바로 하며 시나리오 저장은 PM 전용", async () => {
    const { calls } = renderServer(false, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses/300/simulations": () => jsonOk(simulationDto),
    });
    expect(await screen.findByText(formatLabel(T.partValue, { value: "9", max: 30 }))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.simulate }));
    const dialog = await screen.findByRole("dialog", { name: T.simTitle });
    fireEvent.click(within(dialog).getByLabelText(formatLabel(T.simCatchUp, { value: "80" })));
    fireEvent.click(within(dialog).getByRole("button", { name: T.simRun }));
    expect(await screen.findByText(formatLabel(T.reduction, { value: "12" }))).toBeTruthy();
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/projects/77/risk-analyses")).toBe(false);
    expect(screen.getByText(T.scenarioPmOnly)).toBeTruthy();
    expect(screen.queryByRole("button", { name: T.scenarioSave })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(T.tabOverload) }));
    expect(await screen.findByText(T.loadOver)).toBeTruthy();
  });

  it("분석 이력은 승인 계획과 별개인 전체 회차와 실제 생성 일시를 표시한다", async () => {
    renderServer(true, { "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)) });
    const trend = await screen.findByRole("region", { name: T.trendTitle });
    expect(within(trend).getByText("21회차")).toBeTruthy();
    expect(within(trend).getByText("22회차")).toBeTruthy();
    expect(within(trend).getAllByText("2026.12.09")).toHaveLength(2);
    expect(within(trend).getByText("17:05:00")).toBeTruthy();
    expect(within(trend).getByText("18:05:00")).toBeTruthy();
    expect(within(trend).getByText("+7점")).toBeTruthy();
    expect(within(trend).queryByText("V4")).toBeNull();
    expect(within(trend).queryByText(T.trendNoPrevious)).toBeNull();
  });

  it("정량 대안은 자동 조회하고 AI 대응안만 사용자 요청으로 실행한다", async () => {
    let resolveResponse: (response: Response) => void = () => undefined;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-response": () => new Promise<Response>((resolve) => (resolveResponse = resolve)),
    });
    const response = await screen.findByRole("region", { name: T.responseTitle });
    const effects = await screen.findByRole("region", { name: T.recTitle });
    expect(await within(effects).findByText(T.recEmpty)).toBeTruthy();
    expect(calls.some((c) => c.method === "GET" && c.path.endsWith("/300/recommendations"))).toBe(true);
    expect(calls.some((c) => c.method === "POST" && /recommendations|risk-response/.test(c.path))).toBe(false);
    const button = within(response).getByRole("button", { name: T.responseRequest }) as HTMLButtonElement;
    fireEvent.click(button);
    expect(within(response).getByRole("status").textContent).toContain("AI가 대응 방안을 작성하고 있어요");
    expect(within(response).getByText("AI 대응안 생성").closest("li")?.getAttribute("aria-current")).toBe("step");
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(calls.filter((c) => c.path.includes("risk-response"))).toHaveLength(1);
    await act(async () => resolveResponse(jsonOk({ snapshotId: 300, source: "RULE_BASED", recommendations: [] })));
    expect(await within(response).findByText(T.responseEmpty)).toBeTruthy();
    expect(within(response).queryByRole("status")).toBeNull();
    expect(button.disabled).toBe(false);
    expect(calls.some((c) => c.method === "POST" && c.path.includes("recommendations"))).toBe(false);
  });

  it("AI 대응안은 누를 때만 부르고, 같은 카드에서 유형별 결과를 전환한다. 실패하면 알린다", async () => {
    let attempts = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-response": () => {
        attempts += 1;
        return attempts === 1
          ? jsonFail(503, "busy")
          : jsonOk({ snapshotId: 300, baseDate: "2026-12-09", source: "MIXED", delayCandidateCount: 1, overloadCandidateCount: 1, impactCandidateCount: 0, recommendations: [{ type: "DELAY", priority: 1, targetId: 1, judgment: "DELAY_OCCURRED", evidence: "API 개발 마감 경과", action: "지원 인력 배정", assumption: "주 5일 근무" }, { type: "OVERLOAD", priority: 1, targetId: 11, judgment: "OVERLOAD_RISK", evidence: "필요 공수(W01): 7.13MD, 가용 공수(W02): 5.00MD, 부하율(W04): 142.67%", action: "업무 분담", assumption: "지원 가능 시간 확인" }] });
      },
    });
    const button = await screen.findByRole("button", { name: T.responseRequest });
    expect(calls.some((c) => c.path.includes("risk-response"))).toBe(false);
    fireEvent.click(button);
    expect(await screen.findByText(T.responseFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.responseRequest }));
    const result = screen.getByRole("region", { name: T.responseTitle });
    expect(await within(result).findByText(T.responseReady)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const delay = within(result).getByRole("region", { name: T.responseDelay });
    expect(within(delay).getByText("API 개발")).toBeTruthy();
    expect(within(delay).getByText("지원 인력 배정")).toBeTruthy();
    expect(within(result).queryByRole("region", { name: T.responseOverload })).toBeNull();
    expect(within(result).getByText(T.sourceMixed, { exact: false })).toBeTruthy();
    expect(within(result).getByText(WBS_DRAFT_TEXT.aiBadge)).toBeTruthy();
    const evidence = within(delay).getByText(T.responseEvidenceTitle).closest("details") as HTMLDetailsElement;
    expect(evidence.open).toBe(false);
    expect(within(delay).getByText("API 개발 마감 경과")).toBeTruthy();
    fireEvent.click(within(delay).getByText(T.responseEvidenceTitle));
    const overloadTab = within(result).getByRole("button", { name: formatLabel(T.responseTypeCount, { type: T.responseOverload, count: 1 }) });
    fireEvent.click(overloadTab);
    expect(overloadTab.getAttribute("aria-pressed")).toBe("true");
    const overload = within(result).getByRole("region", { name: T.responseOverload });
    expect(within(overload).getByText("7.13MD", { exact: true })).toBeTruthy();
    expect(within(overload).getByText("업무 분담")).toBeTruthy();
    expect(within(result).queryByRole("region", { name: T.responseDelay })).toBeNull();
    fireEvent.click(within(result).getByRole("button", { name: formatLabel(T.responseTypeCount, { type: T.responseImpact, count: 0 }) }));
    const impact = within(result).getByRole("region", { name: T.responseImpact });
    expect(within(impact).getByText(T.responseNoType)).toBeTruthy();
    fireEvent.click(within(result).getByRole("button", { name: formatLabel(T.responseTypeCount, { type: T.responseDelay, count: 1 }) }));
    expect(within(result).getByText("지원 인력 배정")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.filter((c) => c.path === "/api/projects/77/risk-response?snapshotId=300")).toHaveLength(2);
  });

  it("리포트 미리보기: 서버 PDF를 창에 보이고, 실패하면 다시 시도, 내려받기는 다시 부르지 않고 저장, 닫으면 주소를 푼다", async () => {
    const createObjectURL = vi.fn(() => "blob:report");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    let attempts = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-report": () => {
        attempts += 1;
        return attempts === 1 ? jsonFail(500, "오류") : new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), { status: 200, headers: { "Content-Type": "application/pdf" } });
      },
    });
    await screen.findByRole("region", { name: T.scoreTitle });
    await waitFor(() => {
      expect((screen.getByRole("button", { name: T.preview }) as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole("button", { name: T.preview }));
    const dialog = await screen.findByRole("dialog", { name: T.previewTitle });
    expect(await within(dialog).findByText(T.downloadFailed)).toBeTruthy();
    expect((within(dialog).getByRole("button", { name: T.download }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: T.retry }));
    const frame = await within(dialog).findByTitle(T.previewFrame);
    expect(frame.getAttribute("src")).toBe("blob:report");
    // 보여 줄 주소는 PDF 형식으로 고정해 만든다
    expect((createObjectURL.mock.calls[0] as unknown as [Blob])[0].type).toBe("application/pdf");
    fireEvent.click(within(dialog).getByRole("button", { name: T.download }));
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(calls.filter((c) => c.path === "/api/projects/77/risk-report?snapshotId=300")).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.close }));
    expect(screen.queryByRole("dialog", { name: T.previewTitle })).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:report");
  });

  it("리포트 미리보기: 403이면 내부 사용자 전용 안내만 보이고 다시 시도는 없다", async () => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-report": () => jsonFail(403, "권한 없음"),
    });
    await screen.findByRole("region", { name: T.scoreTitle });
    await waitFor(() => {
      expect((screen.getByRole("button", { name: T.preview }) as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole("button", { name: T.preview }));
    const dialog = await screen.findByRole("dialog", { name: T.previewTitle });
    expect(await within(dialog).findByText(T.detailOnly)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: T.retry })).toBeNull();
  });

  it("PM 시나리오: 시뮬레이션 결과를 이름 붙여 저장하면(같은 requestId로 재시도) 목록을 다시 받고, 2개를 골라 비교한다", async () => {
    let saved = false;
    const summary = (id: number, name: string, reduction: number) => ({ scenarioId: id, name, createdAt: "2026-12-10T01:00:00Z", beforeRiskScore: 40, afterRiskScore: 40 - reduction, displayRiskReduction: reduction, afterExpectedEnd: "2026-12-18", afterDelayDays: 0 });
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses/300/simulations": () => jsonOk(simulationDto),
      "POST /api/projects/77/risk-analyses/300/scenarios": () => {
        if (!saved) {
          saved = true;
          return jsonFail(503, "busy");
        }
        return jsonOk({ scenarioId: 2, name: "지원 투입" });
      },
      "GET /api/projects/77/risk-analyses/300/scenarios": () => jsonOk(saved ? { items: [summary(2, "지원 투입", 12), summary(1, "일정 조정", 5)], page: 0, size: 20, totalElements: 2, totalPages: 1 } : emptyScenarios),
      "POST /api/projects/77/risk-analyses/300/scenarios/compare": () => jsonOk({ maxRiskReduction: 12, bestScenarioIds: [2], scenarios: [summary(2, "지원 투입", 12), summary(1, "일정 조정", 5)] }),
    });
    expect(await screen.findByText(T.scenarioEmpty)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.simulate }));
    const simDialog = await screen.findByRole("dialog", { name: T.simTitle });
    fireEvent.click(within(simDialog).getByLabelText(formatLabel(T.simCatchUp, { value: "80" })));
    fireEvent.click(within(simDialog).getByRole("button", { name: T.simRun }));
    const name = await screen.findByLabelText(T.scenarioName);
    fireEvent.click(screen.getByRole("button", { name: T.scenarioSave }));
    expect(await screen.findByText(T.scenarioNameInvalid)).toBeTruthy();
    fireEvent.change(name, { target: { value: "지원 투입" } });
    fireEvent.click(screen.getByRole("button", { name: T.scenarioSave }));
    expect(await screen.findByText(T.scenarioSaveFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.scenarioSave }));
    expect(await screen.findByText(formatLabel(T.scenarioSaved, { name: "지원 투입" }))).toBeTruthy();
    const posts = calls.filter((c) => c.method === "POST" && c.path === "/api/projects/77/risk-analyses/300/scenarios");
    expect(posts).toHaveLength(2);
    expect((posts[0].body as { requestId: string }).requestId).toBe((posts[1].body as { requestId: string }).requestId);
    expect(posts[1].body).toMatchObject({ name: "지원 투입", changes: (calls.find((c) => c.path.endsWith("/simulations"))?.body as { changes: unknown[] }).changes });
    fireEvent.click(await screen.findByLabelText(formatLabel(T.scenarioSelect, { name: "지원 투입" })));
    const compare = screen.getByRole("button", { name: formatLabel(T.scenarioCompare, { count: 1 }) }) as HTMLButtonElement;
    expect(compare.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(formatLabel(T.scenarioSelect, { name: "일정 조정" })));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(T.scenarioCompare, { count: 2 }) }));
    expect(await screen.findByText(T.scenarioBest)).toBeTruthy();
    expect(calls.find((c) => c.path.endsWith("/scenarios/compare"))?.body).toEqual({ scenarioIds: [2, 1] });
  });

  it("주소의 tab·taskId·snapshotId로 연다. 없는 분석이면 최신 분석으로 대신하고 알린다", async () => {
    const { calls } = renderServer(
      true,
      {
        "GET /api/projects/77/risk-score": ({ url }) => (url.searchParams.get("snapshotId") === "999" ? jsonFail(404, "RISK_SNAPSHOT_NOT_FOUND") : jsonOk(scoreDto(true))),
      },
      { route: "/projects/77/risk?tab=delay&taskId=1&snapshotId=999" },
    );
    expect(await screen.findByText(T.snapshotFallback)).toBeTruthy();
    expect(screen.getByRole("tab", { name: new RegExp(T.tabDelay) }).getAttribute("aria-selected")).toBe("true");
    const table = screen.getByRole("table", { name: T.tabDelay });
    expect(within(table).getByText("API 개발")).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/risk-score?includeTasks=true&snapshotId=999")).toBe(true);
  });

  it("점수가 null이면 0점으로 보이지 않고 실시간 분석 요청 실패를 안내한다", async () => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true, { riskScore: null })),
      "POST /api/projects/77/risk-baseline/analyze": () => jsonFail(503, "busy"),
    });
    expect(await screen.findByText(T.noScoreTitle)).toBeTruthy();
    expect(screen.queryByText(/\/ 100점/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: T.analysisRequest }));
    expect(await screen.findByText(T.loadFailed)).toBeTruthy();
  });

  it("스냅샷이 없으면(response null) 미산정 안내", async () => {
    renderServer(false, { "GET /api/projects/77/risk-score": () => jsonOk(null) });
    expect(await screen.findByText(T.noScoreTitle)).toBeTruthy();
    expect(screen.getByText(T.analysisPmHint)).toBeTruthy();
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

  it("PM 기본 시뮬레이션은 수동 분석 없이 공식 분석 ID를 사용한다", async () => {
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses/300/simulations": () => jsonOk(simulationDto),
    });
    fireEvent.click(await screen.findByRole("button", { name: T.simulate }));
    const dialog = await screen.findByRole("dialog", { name: T.simTitle });
    expect((within(dialog).getByLabelText(T.simManualChoice) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(dialog).getByLabelText(formatLabel(T.simCatchUp, { value: "80" })));
    fireEvent.click(within(dialog).getByRole("button", { name: T.simRun }));
    expect(await screen.findByText(formatLabel(T.reduction, { value: "12" }))).toBeTruthy();
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/projects/77/risk-analyses")).toBe(false);
    expect(calls.some((c) => c.path === "/api/projects/77/risk-analyses/300/simulations")).toBe(true);
  });

  it("원본 없는 자동 분석은 점수를 유지하고 추천·시나리오를 요청하지 않는다", async () => {
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true, { simulationAvailable: false })),
    });
    expect(await screen.findByRole("region", { name: T.responseTitle })).toBeTruthy();
    const effects = screen.getByRole("region", { name: T.recTitle });
    expect(within(effects).getByText(T.analysisUnavailable)).toBeTruthy();
    expect(screen.getAllByText(T.analysisUnavailable).length).toBeGreaterThan(0);
    expect((screen.getByRole("button", { name: T.simulate }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => /recommendations|scenarios/.test(c.path))).toBe(false);
    expect(screen.getByRole("button", { name: T.responseRequest })).toBeTruthy();
  });

  it("최초 분석을 요청한 뒤 저장된 공식 분석을 기다렸다가 화면을 갱신한다", async () => {
    let approved = false;
    let checks = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => {
        checks += 1;
        return jsonOk(approved && checks >= 2 ? scoreDto(true) : null);
      },
      "POST /api/projects/77/risk-baseline/analyze": () => { approved = true; return jsonOk({ baselineVersion: 1, requestedAt: "2026-12-09T09:04:00Z" }); },
    });
    fireEvent.click(await screen.findByRole("button", { name: T.analysisRequest }));
    expect(await screen.findByText(T.analysisQueued)).toBeTruthy();
    expect(await screen.findByText(T.scoreTitle, {}, { timeout: 4_000 })).toBeTruthy();
    expect(calls.filter((c) => c.path.startsWith("/api/projects/77/risk-score?")).length).toBeGreaterThanOrEqual(3);
  });

  it("기존 점수가 있어도 재분석 요청 후 이전 스냅샷을 완료로 처리하지 않는다", async () => {
    let requested = false;
    let checks = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => {
        if (!requested || ++checks < 2) return jsonOk(scoreDto(true));
        return jsonOk(scoreDto(true, { snapshotId: 301, calculatedAt: "2026-12-09T09:11:00Z", riskScore: 46 }));
      },
      "POST /api/projects/77/risk-baseline/analyze": () => {
        requested = true;
        return jsonOk({ baselineVersion: 1, requestedAt: "2026-12-09T09:10:00Z" });
      },
      "GET /api/projects/77/risk-analyses/301/scenarios": () => jsonOk(emptyScenarios),
    });
    fireEvent.click(await screen.findByRole("button", { name: T.analysisRequest }));
    expect(await screen.findByText(T.analysisQueued)).toBeTruthy();
    expect((screen.getByRole("button", { name: T.analysisRunning }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(checks).toBeGreaterThanOrEqual(2), { timeout: 9_000 });
    await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.path === "/api/projects/77/risk-analyses/301/scenarios?page=0&size=20")).toBe(true), { timeout: 2_000 });
    expect(calls.filter((c) => c.path.endsWith("/risk-baseline/analyze"))).toHaveLength(1);
    expect(calls.some((c) => c.path.endsWith("/risk-baseline") || c.path.includes("risk-response"))).toBe(false);
  }, 12_000);

  it("정량 대안 순위와 예상 효과는 서버 값으로 표시하고, 선택한 대안만 상세 시뮬레이션한다", async () => {
    const changes = [{ type: "PROGRESS", taskId: 1, progressPercent: 80 }];
    const candidate = (priority: number, candidateId: string, title: string, after: number) => ({
      priority,
      assessment: {
        candidate: { candidateId, title, changes },
        status: "IMPROVED",
        displayBeforeScore: 40,
        displayAfterScore: after,
        displayRiskReduction: 40 - after,
        beforeExpectedEnd: "2026-12-21",
        afterExpectedEnd: "2026-12-18",
        beforeDelayDays: 1,
        afterDelayDays: 0,
      },
    });
    let attempts = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-analyses/300/recommendations": () => {
        attempts += 1;
        return attempts === 1 ? jsonFail(503, "오류") : jsonOk({
          snapshotId: 300,
          scoreAvailable: true,
          evaluatedCount: 2,
          recommendations: [candidate(2, "b", "대안 B", 34), candidate(1, "a", "대안 A", 28)],
        });
      },
      "POST /api/projects/77/risk-analyses/300/simulations": () => jsonOk(simulationDto),
    });
    const effects = await screen.findByRole("region", { name: T.recTitle });
    expect(await within(effects).findByText(T.recFailed)).toBeTruthy();
    fireEvent.click(within(effects).getByRole("button", { name: T.retry }));
    expect(await within(effects).findByText("대안 A")).toBeTruthy();
    const table = within(effects).getByRole("table", { name: T.recTitle });
    const dataRows = within(table).getAllByRole("row").slice(1);
    expect(within(dataRows[0]).getByText("대안 A")).toBeTruthy();
    expect(within(dataRows[1]).getByText("대안 B")).toBeTruthy();
    expect(within(dataRows[0]).getByText(formatLabel(T.recScore, { before: "40", after: "28" }))).toBeTruthy();
    expect(within(effects).getByText(T.recMaxImprovement)).toBeTruthy();
    expect(within(effects).getByText(formatLabel(T.recEffectDecrease, { value: "12" }))).toBeTruthy();
    expect(within(effects).queryByRole("button", { name: T.recExplain })).toBeNull();
    expect(within(effects).queryByText(T.recExplain)).toBeNull();
    expect(calls.some((c) => c.method === "POST" && /recommendations|risk-response|simulations/.test(c.path))).toBe(false);
    const simulation = screen.getByRole("region", { name: T.effectTitle });
    expect(within(simulation).getByText(T.effectEmpty)).toBeTruthy();
    fireEvent.click(within(dataRows[0]).getByRole("button", { name: T.recSimulate }));
    expect(await within(simulation).findByText(formatLabel(T.reduction, { value: "12" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "POST" && c.path.endsWith("/300/simulations"))?.body).toMatchObject({ changes });
    expect(calls.some((c) => c.method === "POST" && /risk-response|recommendations\/explanations/.test(c.path))).toBe(false);
  });

  it.each([
    { reductions: [0, -2], scoreAvailable: true, label: T.recEffectZero },
    { reductions: [-2, -5], scoreAvailable: true, label: T.recEffectNoDecrease },
    { reductions: [null, null], scoreAvailable: true, label: T.recEffectUnavailable },
    { reductions: [null, null], scoreAvailable: false, label: T.recEffectUnavailable },
    { reductions: [0, null], scoreAvailable: true, label: T.recEffectZero },
  ])("예상 최대 개선 효과를 실제 감소량과 산정 여부로 구분한다: $label", async ({ reductions, scoreAvailable, label }) => {
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-analyses/300/recommendations": () => jsonOk({
        snapshotId: 300,
        scoreAvailable,
        evaluatedCount: reductions.length,
        recommendations: reductions.map((reduction, i) => ({
          priority: i + 1,
          assessment: {
            candidate: { candidateId: String(i + 1), title: `대안 ${i + 1}`, changes: [] },
            status: reduction === null ? "NOT_SCORED" : reduction === 0 ? "NO_CHANGE" : "WORSENED",
            displayBeforeScore: reduction === null ? null : 40,
            displayAfterScore: reduction === null ? null : 40 - reduction,
            displayRiskReduction: reduction,
          },
        })),
      }),
    });
    const effects = await screen.findByRole("region", { name: T.recTitle });
    expect(await within(effects).findByText(label)).toBeTruthy();
    expect(within(effects).getByText(T.recMaxImprovement)).toBeTruthy();
  });

  it("PM이 별도 수동 분석을 선택할 때만 수동 분석 후 시뮬레이션한다", async () => {
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses": () => jsonOk({ snapshotId: 501, result: scoreDto(true) }),
      "POST /api/projects/77/risk-analyses/501/simulations": () =>
        jsonOk({ snapshotId: 501, before: { riskScore: 40, projectExpectedEnd: "2026-12-21" }, after: { riskScore: 7, projectExpectedEnd: "2026-12-18" }, displayRiskReduction: 33 }),
      "GET /api/projects/77/risk-analyses/501/scenarios": () => jsonOk(emptyScenarios),
    });
    fireEvent.click(await screen.findByRole("button", { name: T.simulate }));
    const dialog = await screen.findByRole("dialog", { name: T.simTitle });
    const run = within(dialog).getByRole("button", { name: T.simRun }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText(T.simManualChoice));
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
