import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMilestone } from "@/features/wbs/api/milestoneApi";
import { decideRiskResponse, fetchDelayDetections, fetchRiskResponses } from "@/features/risk/api/riskApi";
import { apiRequest } from "@/shared/api/client";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 AI 리스크 API — 14-6 제안 형식(ERD 10: 점수, DELAY 감지, 대응 제안·승인). 기준일 2026-11-08.
 * 시드 p1 대응 제안 rs1(t1212 종료일 연장)·rs2·rs3, PM u1.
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
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const setTask = (id: string, patch: Partial<DemoState["tasks"][number]>) => {
  state = { ...state, tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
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

describe("리스크 점수는 없다 (명세 최종안에서 FR-AIR-06 삭제)", () => {
  it("점수 조회는 404이고, 지연 감지는 멤버가 아닌 경영진도 보며 볼 수 없는 사람은 404", async () => {
    expect(statusOf(await apiRequest({ path: `/projects/${P1}/risk-score` }))).toBe(404);
    as("u11");
    expect(statusOf(await fetchDelayDetections({ projectId: P1 }))).toBeNull();
    as("u13");
    expect(statusOf(await fetchDelayDetections({ projectId: P1 }))).toBe(404);
  });
});

describe("지연 감지 (FR-AIR-01, DELAY 4사유)", () => {
  it("마감 경과·진척 부족·선행 지연·마일스톤 지연 예상을 사유·수치와 함께 준다", async () => {
    setTask("t1213", { status: "todo", startDate: "2026-10-01", endDate: "2026-11-05" });
    setTask("t1212", { status: "progress", startDate: "2026-11-01", endDate: "2026-11-10", progress: 10, predecessors: ["t1213"] });
    const { items } = must(await fetchDelayDetections({ projectId: P1 }));
    const of = (reason: string, taskId: string) => items.find((d) => d.reason === reason && d.targetId === toDemoNumber("task", taskId));
    expect(of("overdue", "t1213")?.metricValue).toBe(3);
    // 기간 9일 중 7일 경과(78%)인데 진척 10% → 68%p 부족
    expect(of("progressBehind", "t1212")?.metricValue).toBe(68);
    expect(of("predecessorDelay", "t1212")?.metricValue).toBe(3);
  });

  it("목표일이 7일 이내인데 연결 작업이 미완료인 마일스톤은 지연 예상(남은 일수)", async () => {
    const milestone = must(await createMilestone({ requestId: "test-request-id", projectId: P1, name: "검색 오픈", targetDate: "2026-11-12", taskIds: [toDemoNumber("task", "t1212")] }));
    const { items } = must(await fetchDelayDetections({ projectId: P1 }));
    expect(items.find((d) => d.reason === "milestoneAtRisk" && d.targetId === milestone.id)).toMatchObject({ targetType: "milestone", targetName: "검색 오픈", metricValue: 4 });
  });

  it("완료한 업무는 감지하지 않고, 사유가 없으면 빈 목록", async () => {
    state = { ...state, tasks: state.tasks.map((t) => (t.projectId === "p1" ? { ...t, status: "done", progress: 100 } : t)) };
    expect(must(await fetchDelayDetections({ projectId: P1 })).items).toEqual([]);
  });
});

describe("대응 제안·승인 (FR-AIR-08·09, PM만)", () => {
  it("PM만 우선순위 순 대응 제안을 보고, 승인하면 업무에 반영·이력, 거절하면 업무는 그대로", async () => {
    const list = must(await fetchRiskResponses({ projectId: P1 }));
    expect(list.map((r) => r.priority)).toEqual([1, 2, 3]);
    const [first, second] = list;
    expect(first).toMatchObject({ type: "reschedule", status: "proposed", taskId: toDemoNumber("task", "t1212") });

    const approved = must(await decideRiskResponse({ projectId: P1, responseId: first.id, approve: true }));
    expect(approved).toMatchObject({ status: "approved", decidedByName: "김서연" });
    expect(state.tasks.find((t) => t.id === "t1212")?.endDate).toBe("2026-11-25");
    expect(state.history.some((h) => h.taskId === "t1212" && h.field.includes("종료일"))).toBe(true);

    const before = state.tasks.find((t) => t.id === "t1231")?.assigneeId;
    must(await decideRiskResponse({ projectId: P1, responseId: second.id, approve: false }));
    expect(state.tasks.find((t) => t.id === "t1231")?.assigneeId).toBe(before);
    expect(statusOf(await decideRiskResponse({ projectId: P1, responseId: first.id, approve: false }))).toBe(409);
  });

  it("PM이 아니면 조회·처리 모두 403", async () => {
    as("u2");
    expect(statusOf(await fetchRiskResponses({ projectId: P1 }))).toBe(403);
    expect(statusOf(await decideRiskResponse({ projectId: P1, responseId: toDemoNumber("riskResponse", "rs1"), approve: true }))).toBe(403);
  });
});
