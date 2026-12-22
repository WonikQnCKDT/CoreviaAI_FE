// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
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
const historyDto = { items: [{ snapshotId: 300, baseDate: "2026-12-09", calculatedAt: "", riskScore: 40, planVersion: "V1" }, { snapshotId: 299, baseDate: "2026-12-08", calculatedAt: "", riskScore: 33, planVersion: "V1" }], nextCursor: null, hasNext: false };
const wbsDto = { tasks: [task(1, "API 개발", { id: 11, name: "개발자1" }, "2026-12-09"), task(2, "문서 작성", { id: 12, name: "개발자2" }, "2026-12-20")] };
const previewDto = {
  status: "READY", baseDate: "2026-12-09", effectiveStartDate: "2026-12-10", effectiveEndDate: "2026-12-16", workdays: 5, thresholdPercent: 100, overloadedCount: 1,
  assignees: [{ userId: 11, name: "개발자1", requiredMd: 7, availableMd: 5, excessMd: 2, loadPct: 140, judgment: "OVERLOAD_RISK" }], departments: [],
};

const recommendationDto = {
  snapshotId: 300, scoreAvailable: true, evaluatedCount: 1, searchLimited: false,
  recommendations: [{
    priority: 1,
    assessment: {
      candidate: { candidateId: "c-1", title: "API 개발에 개발자2 지원 투입", changes: [{ type: "SUPPORT", taskId: 1, assigneeIds: [12], estimatedMd: 2, startDate: "2026-12-10" }] },
      status: "IMPROVED", displayBeforeScore: 40, displayAfterScore: 28, displayRiskReduction: 12, beforeExpectedEnd: "2026-12-21", afterExpectedEnd: "2026-12-18", beforeDelayDays: 1, afterDelayDays: 0,
    },
  }],
};
const emptyScenarios = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
const simulationDto = { snapshotId: 300, before: { riskScore: 40, projectExpectedEnd: "2026-12-21" }, after: { riskScore: 28, projectExpectedEnd: "2026-12-18" }, displayRiskReduction: 12 };

const renderServer = (pm: boolean, handlers: Parameters<typeof stubFetch>[0], { exec = false, route = "/projects/77/risk" }: { exec?: boolean; route?: string } = {}) => {
  const stub = stubFetch({
    "GET /api/projects/77/risk-score/history": () => jsonOk(historyDto),
    "GET /api/projects/77/wbs/tasks": () => jsonOk(wbsDto),
    "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
    "GET /api/projects/77/risk-overloads/preview": () => jsonOk(previewDto),
    "GET /api/projects/77/risk-analyses/300/recommendations": () => jsonOk(recommendationDto),
    "GET /api/projects/77/risk-analyses/300/scenarios": () => jsonOk(emptyScenarios),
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

  it("개선 추천: 우선순위에 '−N점 예상'을 붙이고, 근거를 요청하면 출처와 함께 보인다. 추천으로 바로 시뮬레이션한다", async () => {
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-analyses/300/recommendations/explanations": () =>
        jsonOk({ source: "LLM", explanations: [{ candidateId: "c-1", priority: 1, rationale: "남은 공수를 나눕니다", assumption: "개발자2가 2MD를 씁니다" }] }),
      "POST /api/projects/77/risk-analyses/300/simulations": () => jsonOk(simulationDto),
    });
    const reduction = formatLabel(T.expectedReduction, { value: "12" });
    expect((await screen.findAllByText(reduction)).length).toBe(2);
    expect(screen.getByText("API 개발에 개발자2 지원 투입")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.recExplain }));
    expect(await screen.findByText("남은 공수를 나눕니다")).toBeTruthy();
    expect(screen.getByText(T.sourceLlm)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.recSimulate }));
    expect(await screen.findByText(formatLabel(T.reduction, { value: "12" }))).toBeTruthy();
    expect(calls.find((c) => c.path.endsWith("/simulations"))?.body).toEqual({ changes: recommendationDto.recommendations[0].assessment.candidate.changes });
  });

  it("개선 추천 실패는 실패로 알리고 다시 시도할 수 있다", async () => {
    let attempts = 0;
    renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "GET /api/projects/77/risk-analyses/300/recommendations": () => {
        attempts += 1;
        return attempts === 1 ? jsonFail(500, "error") : jsonOk({ ...recommendationDto, recommendations: [] });
      },
    });
    expect(await screen.findByText(T.recFailed)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("region", { name: T.recTitle })).getByRole("button", { name: T.retry }));
    expect(await screen.findByText(T.recEmpty)).toBeTruthy();
  });

  it("AI 대응안과 추천 근거의 지연 응답은 각 영역에 진행 상태를 보이고 중복 요청을 막는다", async () => {
    let resolveResponse: (response: Response) => void = () => undefined;
    let resolveExplanation: (response: Response) => void = () => undefined;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-response": () => new Promise<Response>((resolve) => (resolveResponse = resolve)),
      "POST /api/projects/77/risk-analyses/300/recommendations/explanations": () => new Promise<Response>((resolve) => (resolveExplanation = resolve)),
    });
    const response = await screen.findByRole("region", { name: T.responseTitle });
    const recommendation = await screen.findByRole("region", { name: T.recTitle });
    const responseButton = within(response).getByRole("button", { name: T.responseRequest }) as HTMLButtonElement;
    const explanationButton = await within(recommendation).findByRole("button", { name: T.recExplain }) as HTMLButtonElement;
    fireEvent.click(responseButton);
    fireEvent.click(explanationButton);
    expect(within(response).getByRole("status").textContent).toContain(T.responseRequesting);
    expect(within(recommendation).getByRole("status").textContent).toContain(T.recExplaining);
    expect(responseButton.disabled && explanationButton.disabled).toBe(true);
    expect(responseButton.getAttribute("aria-busy")).toBe("true");
    expect(explanationButton.getAttribute("aria-busy")).toBe("true");
    expect(within(recommendation).getByText("API 개발에 개발자2 지원 투입")).toBeTruthy();
    fireEvent.click(responseButton);
    fireEvent.click(explanationButton);
    expect(calls.filter((c) => c.path.includes("risk-response"))).toHaveLength(1);
    expect(calls.filter((c) => c.path.endsWith("/explanations"))).toHaveLength(1);

    await act(async () => resolveResponse(jsonOk({ snapshotId: 300, source: "RULE_BASED", recommendations: [] })));
    expect(await within(response).findByText(T.responseEmpty)).toBeTruthy();
    expect(within(response).queryByRole("status")).toBeNull();
    expect(within(recommendation).getByRole("status")).toBeTruthy();

    await act(async () => resolveExplanation(jsonOk({ source: "LLM", explanations: [{ candidateId: "c-1", priority: 1, rationale: "테스트 근거", assumption: "테스트 가정" }] })));
    expect(await within(recommendation).findByText("테스트 근거")).toBeTruthy();
    expect(within(recommendation).queryByRole("status")).toBeNull();
    expect(responseButton.disabled || explanationButton.disabled).toBe(false);
  });

  it("AI 대응안은 누를 때만 부르고, 유형별 근거·대응·가정을 보인다. 실패하면 알린다", async () => {
    let attempts = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => jsonOk(scoreDto(true)),
      "POST /api/projects/77/risk-response": () => {
        attempts += 1;
        return attempts === 1
          ? jsonFail(503, "busy")
          : jsonOk({ snapshotId: 300, baseDate: "2026-12-09", source: "MIXED", delayCandidateCount: 1, overloadCandidateCount: 0, impactCandidateCount: 0, recommendations: [{ type: "DELAY", priority: 1, targetId: 1, judgment: "DELAY_OCCURRED", evidence: "API 개발 마감 경과", action: "지원 인력 배정", assumption: "주 5일 근무" }] });
      },
    });
    const button = await screen.findByRole("button", { name: T.responseRequest });
    expect(calls.some((c) => c.path.includes("risk-response"))).toBe(false);
    fireEvent.click(button);
    expect(await screen.findByText(T.responseFailed)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.responseRequest }));
    expect(await screen.findByText("API 개발 마감 경과")).toBeTruthy();
    expect(screen.getByText("지원 인력 배정")).toBeTruthy();
    expect(screen.getByText(T.sourceMixed, { exact: false })).toBeTruthy();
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
    fireEvent.click(await screen.findByRole("button", { name: T.preview }));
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
    fireEvent.click(await screen.findByRole("button", { name: T.preview }));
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
    fireEvent.click(screen.getByRole("button", { name: T.recSimulate }));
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
    expect(posts[1].body).toMatchObject({ name: "지원 투입", changes: recommendationDto.recommendations[0].assessment.candidate.changes });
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
    expect(await screen.findByText(T.recTitle)).toBeTruthy();
    expect(screen.getAllByText(T.analysisInputPending).length).toBeGreaterThan(0);
    expect((screen.getByRole("button", { name: T.simulate }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => /recommendations|scenarios/.test(c.path))).toBe(false);
    expect(screen.getByRole("button", { name: T.responseRequest })).toBeTruthy();
  });

  it("기준 계획 확정 뒤 새 자동 분석을 기다렸다가 화면을 갱신한다", async () => {
    let approved = false;
    let checks = 0;
    const { calls } = renderServer(true, {
      "GET /api/projects/77/risk-score": () => {
        checks += 1;
        return jsonOk(approved && checks >= 2 ? scoreDto(true) : null);
      },
      "GET /api/projects/77/risk-baseline": () => jsonOk({ version: 0 }),
      "POST /api/projects/77/risk-baseline": () => { approved = true; return jsonOk({ version: 1 }); },
    });
    fireEvent.click(await screen.findByRole("button", { name: T.confirmBaseline }));
    expect(await screen.findByText(T.baselineWaiting)).toBeTruthy();
    expect(await screen.findByText(T.scoreTitle, {}, { timeout: 4_000 })).toBeTruthy();
    expect(calls.filter((c) => c.path.startsWith("/api/projects/77/risk-score?")).length).toBeGreaterThanOrEqual(3);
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
