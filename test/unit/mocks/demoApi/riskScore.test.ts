import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  confirmRiskBaseline,
  fetchOverloadPreview,
  fetchRiskBaseline,
  fetchRiskHistory,
  fetchRiskScore,
  runManualAnalysis,
  runSimulation,
  type SimulationChange,
} from "@/features/risk/api/riskScoreApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 AI 리스크 점수 API(Confluence 10·10-1). 데모 기준일 2026-11-08 → 분석 기준일은 전날(토)이라 마지막 영업일 11/6.
 * p1 PM u1, 멤버 u2, 볼 수 없는 사람 u13.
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
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("점수 조회 (GET risk-score)", () => {
  it("PM은 점수·세부 점수·과부하 인원·업무별 판정을 받는다", async () => {
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(score?.baseDate).toBe("2026-11-06");
    expect(score?.riskScore).toBeGreaterThan(0);
    expect(score?.scoreBasis?.delayPoints).not.toBeNull();
    expect(score?.summary?.overloadedCount).not.toBeNull();
    expect(score?.tasks.length).toBeGreaterThan(0);
  });
  it("PM이 아닌 멤버는 점수는 보지만 세부 점수·과부하 인원은 null(0이 아니다)", async () => {
    as("u2");
    const score = must(await fetchRiskScore({ projectId: P1 }));
    expect(score?.riskScore).not.toBeNull();
    expect(score?.scoreBasis?.delayPoints).toBeNull();
    expect(score?.scoreBasis?.planVersion).toBe("V1");
    expect(score?.summary?.overloadedCount).toBeNull();
  });
  it("볼 수 없는 프로젝트와 없는 스냅샷은 404", async () => {
    expect(statusOf(await fetchRiskScore({ projectId: P1, snapshotId: 999999 }))).toBe(404);
    as("u13");
    expect(statusOf(await fetchRiskScore({ projectId: P1 }))).toBe(404);
  });
  it("이력은 최신순 4회이고, 이력의 스냅샷으로 과거 점수를 다시 볼 수 있다", async () => {
    const history = must(await fetchRiskHistory({ projectId: P1 }));
    expect(history).toHaveLength(4);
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
  it("PM이 아니면 403", async () => {
    as("u2");
    expect(statusOf(await fetchRiskBaseline({ projectId: P1 }))).toBe(403);
  });
});

describe("과부하 기간 전망 (risk-overloads/preview)", () => {
  it("기본 1주는 영업일 5일로 계산하고 담당자별 부하율을 준다", async () => {
    const preview = must(await fetchOverloadPreview({ projectId: P1, startDate: "2026-11-07", endDate: "2026-11-13" }));
    expect(preview.status).toBe("ready");
    expect(preview.workdays).toBe(5);
    expect(preview.assignees.length).toBeGreaterThan(0);
  });
  it("시작일이 종료일보다 늦거나 90일을 넘으면 400, 90일 딱 맞으면 통과", async () => {
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-11-13", endDate: "2026-11-07" }))).toBe(400);
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-11-07", endDate: "2027-02-05" }))).toBe(400);
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-11-07", endDate: "2027-02-04" }))).toBeNull();
  });
  it("PM이 아니면 403", async () => {
    as("u2");
    expect(statusOf(await fetchOverloadPreview({ projectId: P1, startDate: "2026-11-07", endDate: "2026-11-13" }))).toBe(403);
  });
});

describe("수동 분석과 시뮬레이션 (10-1)", () => {
  const delayed = async () => {
    const analysis = must(await runManualAnalysis({ projectId: P1, startDate: "2026-11-07", endDate: "2026-11-13" }));
    const target = analysis?.result?.tasks.find((t) => t.delayJudgment === "delayOccurred" && t.d03 > t.d04);
    if (!analysis || !target) throw new Error("지연 업무가 없습니다");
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

  it("없는 스냅샷은 404, PM이 아니면 분석·시뮬레이션 모두 403", async () => {
    const { snapshotId, target } = await delayed();
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId: 1, changes: [{ type: "PROGRESS", taskId: target.taskId, progressPercent: 50 }] }))).toBe(404);
    as("u2");
    expect(statusOf(await runManualAnalysis({ projectId: P1, startDate: "2026-11-07", endDate: "2026-11-13" }))).toBe(403);
    expect(statusOf(await runSimulation({ projectId: P1, snapshotId, changes: [{ type: "PROGRESS", taskId: target.taskId, progressPercent: 50 }] }))).toBe(403);
  });
});
