import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  confirmRiskBaseline,
  fetchOverloadPreview,
  fetchRiskBaseline,
  fetchRiskHistory,
  fetchRiskScore,
  runManualAnalysis,
  requestRiskAnalysis,
  runSimulation,
  type SimulationChange,
} from "@/features/risk/api/riskScoreApi";
import { compareScenarios, downloadRiskReport, fetchRecommendations, fetchScenarios, requestExplanations, requestRiskResponse, saveScenario } from "@/features/risk/api/riskActionApi";
import { fetchProjects } from "@/features/project/api/projectApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 AI 리스크 점수 API(Confluence 10·10-1). 데모 기준일 2026-12-17(목) → 분석 기준일은 전날 12/16(수).
 * p1 PM u1, 멤버 u2, 경영진 u11(전사 공개라 볼 수 있다), 볼 수 없는 사람 u13.
 * 권한(10 v2): 총점·요약은 볼 수 있는 사람 전원, 리스크 상세는 공개 범위 안 내부 사용자, 기준 계획·수동 분석·시나리오 저장은 PM.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;
const P1 = 1;
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : ((result.failure as { status?: number }).status ?? null));
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-17T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("점수 조회 (GET risk-score)", () => {
  it("PM은 점수·세부 점수·과부하 인원·업무별 판정을 받는다", async () => {
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(score?.baseDate).toBe("2026-12-16");
    expect(score?.riskScore).toBeGreaterThan(0);
    expect(score?.scoreBasis?.delayPoints).not.toBeNull();
    expect(score?.summary?.overloadedCount).not.toBeNull();
    expect(score?.tasks.length).toBeGreaterThan(0);
  });
  it("PM이 아닌 내부 멤버도 세부 점수·과부하 인원·업무 상세를 받는다", async () => {
    as("u2");
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(score?.scoreBasis?.delayPoints).not.toBeNull();
    expect(score?.summary?.overloadedCount).not.toBeNull();
    expect(score?.tasks.length).toBeGreaterThan(0);
  });
  it("경영진은 총점만 보고 세부 점수·과부하 인원은 null(0이 아니다), 업무 상세는 없다", async () => {
    as("u11");
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(score?.riskScore).not.toBeNull();
    expect(score?.scoreBasis?.delayPoints).toBeNull();
    expect(score?.scoreBasis?.planVersion).toBe("V1");
    expect(score?.summary?.overloadedCount).toBeNull();
    expect(score?.tasks).toEqual([]);
  });
  it("볼 수 없는 프로젝트와 없는 스냅샷은 404", async () => {
    expect(statusOf(await fetchRiskScore({ projectId: P1, snapshotId: 999999 }))).toBe(404);
    as("u13");
    expect(statusOf(await fetchRiskScore({ projectId: P1 }))).toBe(404);
  });
  it("이력은 최신순 4회이고, 이력의 스냅샷으로 과거 점수를 다시 볼 수 있다", async () => {
    const history = must(await fetchRiskHistory({ projectId: P1 }));
    expect(history).toHaveLength(4);
    expect(history.map((row) => row.analysisVersion)).toEqual([4, 3, 2, 1]);
    expect(must(await fetchRiskHistory({ projectId: P1, size: 2 })).map((row) => row.analysisVersion)).toEqual([4, 3]);
    expect(history[0].baseDate > history[3].baseDate).toBe(true);
    const past = must(await fetchRiskScore({ projectId: P1, snapshotId: history[3].snapshotId }));
    expect(past?.baseDate).toBe(history[3].baseDate);
  });
});

describe("기준 계획 (risk-baseline)", () => {
  it("버전이 맞으면 확정해 버전이 오르고, 이전 버전으로 다시 확정하면 409", async () => {
    expect(must(await fetchRiskBaseline({ projectId: P1 })).version).toBe(1);
    expect(must(await confirmRiskBaseline({ projectId: P1, expectedVersion: 1 })).version).toBe(2);
    expect(statusOf(await confirmRiskBaseline({ projectId: P1, expectedVersion: 1 }))).toBe(409);
  });
  it("공식 분석 요청은 최신 스냅샷·이력을 추가하되 기준 계획 버전을 바꾸지 않는다", async () => {
    const before = must(await fetchRiskScore({ projectId: P1 }));
    const request = must(await requestRiskAnalysis({ projectId: P1 }));
    const after = must(await fetchRiskScore({ projectId: P1 }));
    expect(request.baselineVersion).toBe(1);
    expect(after?.snapshotId).not.toBe(before?.snapshotId);
    expect(after?.calculatedAt).toBe(request.requestedAt);
    const history = must(await fetchRiskHistory({ projectId: P1 }));
    expect(history[0].snapshotId).toBe(after?.snapshotId);
    expect(history.map((row) => row.analysisVersion)).toEqual([5, 4, 3, 2, 1]);
    expect(must(await fetchRiskBaseline({ projectId: P1 })).version).toBe(1);
    as("u2");
    expect(statusOf(await requestRiskAnalysis({ projectId: P1 }))).toBe(403);
  });
  it("PM이 아니면 403", async () => {
    as("u2");
    expect(statusOf(await fetchRiskBaseline({ projectId: P1 }))).toBe(403);
  });
});

describe("과부하 기간 전망 (risk-overloads/preview)", () => {
  it("기본 1주는 영업일 5일로 계산하고 담당자별 부하율을 준다", async () => {
    const preview = must(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-17", endDate: "2026-12-23" }));
    expect(preview.status).toBe("ready");
    expect(preview.workdays).toBe(5);
    expect(preview.assignees.length).toBeGreaterThan(0);
  });
  it("시작일이 종료일보다 늦거나 90일을 넘으면 400, 90일 딱 맞으면 통과", async () => {
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-23", endDate: "2026-12-17" }))).toBe(400);
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-17", endDate: "2027-03-17" }))).toBe(400);
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-17", endDate: "2027-03-16" }))).toBeNull();
  });
  it("PM이 아닌 내부 멤버도 담당자별로 보고, 경영진은 부서별 인원만 본다", async () => {
    as("u2");
    expect(must(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-17", endDate: "2026-12-23" })).assignees.length).toBeGreaterThan(0);
    as("u11");
    const exec = must(await fetchOverloadPreview({ projectId: P1, startDate: "2026-12-17", endDate: "2026-12-23" }));
    expect(exec.assignees).toEqual([]);
    expect(exec.departments.length).toBeGreaterThan(0);
  });
});

describe("수동 분석과 시뮬레이션 (10-1)", () => {
  const delayed = async () => {
    const analysis = must(await runManualAnalysis({ projectId: P1, startDate: "2026-12-17", endDate: "2026-12-23" }));
    const target = analysis?.result?.tasks.find((t) => t.delayJudgment === "delayOccurred" && t.d05 < 0);
    if (!analysis || !target) throw new Error("지연 업무가 없습니다");
    expect(target.d03).toBe(0);
    expect(target.d04).toBe(100);
    expect(target.d04 + target.d05).toBeLessThan(100);
    return { snapshotId: analysis.snapshotId, target };
  };

  it("지연 업무를 계획 진척률까지 진행했다고 100%로 가정하면 완료로 보아 지연 건수와 점수가 줄고, 실제 업무는 바뀌지 않는다", async () => {
    const before = structuredClone(state.tasks);
    const { snapshotId, target } = await delayed();
    const result = must(await runSimulation({ projectId: P1, snapshotId, changes: [{ type: "PROGRESS", taskId: target.taskId, progressPercent: 100 }] }));
    expect(result.displayRiskReduction).toBeGreaterThan(0);
    expect(result.after.delayedCount).toBe(result.before.delayedCount - 1);
    expect(result.after.riskScore).toBeLessThanOrEqual(result.before.riskScore ?? 100);
    expect(state.tasks).toEqual(before);
  });

  it("변경이 0개·31개이거나, 없는 업무·범위 밖 진척률이면 400", async () => {
    const { snapshotId, target } = await delayed();
    const progress = (taskId: number, progressPercent: number): SimulationChange => ({ type: "PROGRESS", taskId, progressPercent });
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [] }))).toBe(400);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: Array.from({ length: 31 }, () => progress(target.taskId, 50)) }))).toBe(400);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: Array.from({ length: 30 }, () => progress(target.taskId, 50)) }))).toBeNull();
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [progress(toDemoNumber("task", "nope"), 50)] }))).toBe(400);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [progress(target.taskId, 101)] }))).toBe(400);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [progress(target.taskId, -1)] }))).toBe(400);
  });

  it("없는 스냅샷은 404. 수동 분석은 PM만(403), 시뮬레이션은 내부 멤버도 공식 분석에 할 수 있고 경영진은 403", async () => {
    const { snapshotId, target } = await delayed();
    const change: SimulationChange[] = [{ type: "PROGRESS", taskId: target.taskId, progressPercent: 50 }];
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId: 1, changes: change }))).toBe(404);
    as("u2");
    expect(statusOf(await runManualAnalysis({ projectId: P1, startDate: "2026-12-17", endDate: "2026-12-23" }))).toBe(403);
    const official = must(await fetchRiskScore({ projectId: P1 }));
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId: official?.snapshotId ?? 0, changes: change }))).toBeNull();
    as("u11");
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: change }))).toBe(403);
  });

  it("지원 투입(SUPPORT)은 담당자 1명·공수 0 초과만 받는다", async () => {
    const { snapshotId, target } = await delayed();
    const support = (assigneeIds: number[], estimatedMd: number) => ({ type: "SUPPORT", taskId: target.taskId, assigneeIds, estimatedMd, startDate: "2026-12-18" }) as unknown as SimulationChange;
    const helper = toDemoNumber("user", "u5");
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [support([helper], 2)] }))).toBeNull();
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [support([helper], 0)] }))).toBe(400);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [support([helper, toDemoNumber("user", "u6")], 2)] }))).toBe(400);
  });
});

describe("개선 추천·AI 대응안 (10-1)", () => {
  const officialId = async () => must(await fetchRiskScore({ projectId: P1 }))?.snapshotId ?? 0;

  it("추천은 효과 큰 순이고, 개선이면 감소 점수가 양수이며 바꾸는 업무를 알려 준다", async () => {
    const view = must(await fetchRecommendations({ projectId: P1, snapshotId: await officialId() }));
    expect(view.items.length).toBeGreaterThan(0);
    view.items.forEach((item, i) => expect(item.priority).toBe(i + 1));
    const improved = view.items.filter((i) => i.status === "improved");
    improved.forEach((i) => expect(i.reduction).toBeGreaterThan(0));
    expect(view.items[0].taskIds.length).toBe(1);
  });

  it("추천 근거는 후보마다 하나씩, 규칙 기반 출처로 온다", async () => {
    const id = await officialId();
    const view = must(await fetchRecommendations({ projectId: P1, snapshotId: id }));
    const explained = must(await requestExplanations({ projectId: P1, snapshotId: id }));
    expect(explained.source).toBe("ruleBased");
    expect(explained.items.map((e) => e.candidateId)).toEqual(view.items.map((i) => i.candidateId));
  });

  it("AI 대응안은 snapshotId를 빼면 최신 공식 분석 기준이고, 유형마다 3개까지다", async () => {
    const response = must(await requestRiskResponse({ projectId: P1 }));
    expect(response.snapshotId).toBe(await officialId());
    (["delay", "overload", "impact"] as const).forEach((type) => expect(response.items.filter((i) => i.type === type).length).toBeLessThanOrEqual(3));
    expect(response.items.every((i) => i.evidence && i.action)).toBe(true);
  });

  it("경영진은 추천·근거·대응안이 모두 403, 없는 분석은 404", async () => {
    const id = await officialId();
    expect(statusOf(await fetchRecommendations({ projectId: P1, snapshotId: 999999 }))).toBe(404);
    expect(statusOf(await requestRiskResponse({ projectId: P1, snapshotId: 999999 }))).toBe(404);
    as("u11");
    expect(statusOf(await fetchRecommendations({ projectId: P1, snapshotId: id }))).toBe(403);
    expect(statusOf(await requestExplanations({ projectId: P1, snapshotId: id }))).toBe(403);
    expect(statusOf(await requestRiskResponse({ projectId: P1 }))).toBe(403);
  });
});

describe("시나리오 (10-1)", () => {
  const REQ = "11111111-1111-4111-8111-111111111111";
  const setup = async () => {
    const official = must(await fetchRiskScore({ projectId: P1 }));
    const target = official?.tasks.find((t) => t.delayJudgment !== "completed");
    if (!official || !target) throw new Error("업무가 없습니다");
    const change = (progressPercent: number): SimulationChange[] => [{ type: "PROGRESS", taskId: target.taskId, progressPercent }];
    return { snapshotId: official.snapshotId, change };
  };

  it("PM이 저장하면 목록에 나오고, 같은 requestId·같은 내용은 한 번만 저장되며 다른 내용이면 409", async () => {
    const { snapshotId, change } = await setup();
    const first = must(await saveScenario({ projectId: P1, snapshotId, requestId: REQ, name: "  지원 투입 ", changes: change(100) }));
    expect(first?.name).toBe("지원 투입");
    const again = must(await saveScenario({ projectId: P1, snapshotId, requestId: REQ, name: "지원 투입", changes: change(100) }));
    expect(again?.scenarioId).toBe(first?.scenarioId);
    expect(statusOf(await saveScenario({ projectId: P1, snapshotId, requestId: REQ, name: "다른 이름", changes: change(100) }))).toBe(409);
    const page = must(await fetchScenarios({ projectId: P1, snapshotId }));
    expect(page.totalElements).toBe(1);
  });

  it("이름은 1~100자, 변경은 1~30개, requestId는 UUID여야 한다", async () => {
    const { snapshotId, change } = await setup();
    const save = (name: string, requestId = REQ, changes = change(50)) => saveScenario({ projectId: P1, snapshotId, requestId, name, changes });
    expect(statusOf(await save(" "))).toBe(400);
    expect(statusOf(await save("가".repeat(101)))).toBe(400);
    expect(statusOf(await save("가".repeat(100)))).toBeNull();
    expect(statusOf(await save("이름", "not-a-uuid"))).toBe(400);
    expect(statusOf(await save("이름", "22222222-2222-4222-8222-222222222222", []))).toBe(400);
  });

  it("비교는 2~5개만 받고, 효과가 가장 큰 시나리오를 알려 준다. 내부 멤버는 저장만 못 한다", async () => {
    const { snapshotId, change } = await setup();
    const ids: number[] = [];
    for (const [i, progress] of [10, 100, 50].entries()) {
      const saved = must(await saveScenario({ projectId: P1, snapshotId, requestId: `3333333${i}-3333-4333-8333-333333333333`, name: `시나리오${i}`, changes: change(progress) }));
      ids.push(saved?.scenarioId ?? 0);
    }
    expect(statusOf(await compareScenarios({ projectId: P1, snapshotId, scenarioIds: [ids[0]] }))).toBe(400);
    expect(statusOf(await compareScenarios({ projectId: P1, snapshotId, scenarioIds: [ids[0], ids[0]] }))).toBe(400);
    expect(statusOf(await compareScenarios({ projectId: P1, snapshotId, scenarioIds: [ids[0], 999] }))).toBe(404);
    const result = must(await compareScenarios({ projectId: P1, snapshotId, scenarioIds: ids }));
    expect(result.scenarios).toHaveLength(3);
    expect(result.bestScenarioIds).toContain(ids[1]);
    as("u2");
    expect(must(await fetchScenarios({ projectId: P1, snapshotId })).totalElements).toBe(3);
    expect(statusOf(await saveScenario({ projectId: P1, snapshotId, requestId: "44444444-4444-4444-8444-444444444444", name: "멤버", changes: change(10) }))).toBe(403);
  });
});

describe("리포트·프로젝트 목록 risk (10, 10-1)", () => {
  it("리포트는 PDF로 오고, 경영진은 403", async () => {
    const id = must(await fetchRiskScore({ projectId: P1 }))?.snapshotId ?? 0;
    const pdf = must(await downloadRiskReport({ projectId: P1, snapshotId: id }));
    expect(pdf.type).toBe("application/pdf");
    // 데모 리포트는 프로젝트 이름과 종합·지연·과부하·영향·대응 절을 담는다
    const text = await pdf.text();
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(Number(/\/Count (\d+)/.exec(text)?.[1])).toBeGreaterThanOrEqual(1);
    expect(text).toContain("/UniKS-UCS2-H");
    as("u11");
    expect(statusOf(await downloadRiskReport({ projectId: P1, snapshotId: id }))).toBe(403);
  });

  it("목록 항목마다 최신 공식 분석의 risk가 오고, 경영진은 과부하 인원이 null이다", async () => {
    const page = must(await fetchProjects({}));
    const p1 = page.items.find((p) => p.id === P1);
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(p1?.risk?.snapshotId).toBe(score?.snapshotId);
    expect(p1?.risk?.riskScore).toBe(score?.riskScore);
    expect(p1?.risk?.summary.overloadedCount).not.toBeNull();
    as("u11");
    const exec = must(await fetchProjects({})).items.find((p) => p.id === P1);
    expect(exec?.risk?.summary.overloadedCount).toBeNull();
  });

  it("말단 업무가 없는 프로젝트는 분석 전이라 목록 risk가 null(정상이 아니다)", async () => {
    state = { ...state, tasks: state.tasks.filter((t) => t.projectId !== "p1") };
    const p1 = must(await fetchProjects({})).items.find((p) => p.id === P1);
    expect(p1?.risk).toBeNull();
    expect(must(await fetchRiskScore({ projectId: P1 }))).toBeNull();
  });
});
