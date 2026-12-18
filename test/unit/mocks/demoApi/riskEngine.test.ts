import { describe, expect, it } from "vitest";
import { displayScore, runRiskEngine, workdayDiff, workdaysBetween, type EngineInput, type EngineTask } from "@/mocks/demoApi/riskEngine";

/** 데모 리스크 규칙 엔진. 기준일 2026-11-06(금), 분석 기간 11/9~11/13 */
const task = (id: number, patch: Partial<EngineTask>): EngineTask => ({
  id,
  assigneeIds: [1],
  startDate: "2026-11-02",
  endDate: "2026-11-20",
  estimate: 5,
  progress: 0,
  done: false,
  predecessorIds: [],
  ...patch,
});
const input = (tasks: EngineTask[], patch: Partial<EngineInput> = {}): EngineInput => ({
  baseDate: "2026-11-06",
  projectEnd: "2026-11-30",
  periodStart: "2026-11-09",
  periodEnd: "2026-11-13",
  tasks,
  milestones: [],
  ...patch,
});
const judgmentOf = (result: ReturnType<typeof runRiskEngine>, id: number) => result.tasks.find((t) => t.taskId === id)?.delayJudgment;

describe("영업일 계산", () => {
  it("주말을 빼고 양끝을 포함하며, 순서가 거꾸로면 0", () => {
    expect(workdaysBetween("2026-11-06", "2026-11-09")).toBe(2);
    expect(workdaysBetween("2026-11-07", "2026-11-08")).toBe(0);
    expect(workdaysBetween("2026-11-10", "2026-11-09")).toBe(0);
  });
  it("늦어진 영업일은 양수, 당겨지면 음수, 같으면 0", () => {
    expect(workdayDiff("2026-11-06", "2026-11-10")).toBe(2);
    expect(workdayDiff("2026-11-10", "2026-11-06")).toBe(-2);
    expect(workdayDiff("2026-11-06", "2026-11-06")).toBe(0);
  });
  it("표시 점수는 반올림(0.5는 올림)", () => {
    expect(displayScore(35.5)).toBe(36);
    expect(displayScore(35.49)).toBe(35);
    expect(displayScore(0)).toBe(0);
  });
});

describe("업무 판정 순서: 완료 → 지연 발생 → 지연 위험 → 진행 부진 → 정상", () => {
  const result = runRiskEngine(
    input([
      task(1, { done: true, progress: 100, endDate: "2026-11-03" }),
      task(2, { endDate: "2026-11-04", progress: 50 }),
      task(3, { endDate: "2026-11-10", estimate: 10 }),
      task(4, { estimate: 2, progress: 10 }),
      task(5, { startDate: "2026-11-23", endDate: "2026-11-27", estimate: 2 }),
    ]),
  );
  it("판정과 근거 지표", () => {
    expect(judgmentOf(result, 1)).toBe("COMPLETED");
    expect(judgmentOf(result, 2)).toBe("DELAY_OCCURRED");
    expect(result.tasks.find((t) => t.taskId === 2)?.d11).toBe(2);
    expect(judgmentOf(result, 3)).toBe("DELAY_RISK");
    expect(result.tasks.find((t) => t.taskId === 3)?.d09).toBeGreaterThan(0);
    expect(judgmentOf(result, 4)).toBe("PROGRESS_BEHIND");
    expect(judgmentOf(result, 5)).toBe("NORMAL");
  });
  it("점수는 0~100이고 세부 점수 합과 같다", () => {
    const { delayPoints, loadPoints, impactPoints } = result.basis;
    expect(result.exactScore).toBeGreaterThan(0);
    expect(result.exactScore).toBeLessThanOrEqual(100);
    expect(result.exactScore).toBeCloseTo(delayPoints + loadPoints + impactPoints, 5);
    expect(delayPoints).toBeLessThanOrEqual(30);
    expect(loadPoints).toBeLessThanOrEqual(25);
    expect(impactPoints).toBeLessThanOrEqual(45);
  });
});

describe("경계", () => {
  it("업무가 없으면 0점이고 종료일 지연도 없다", () => {
    const result = runRiskEngine(input([]));
    expect(result.exactScore).toBe(0);
    expect(result.projectDelayDays).toBe(0);
    expect(result.tasks).toEqual([]);
  });
  it("선후행이 순환해도 멈추지 않고 모든 업무를 판정한다", () => {
    const result = runRiskEngine(input([task(1, { predecessorIds: [2] }), task(2, { predecessorIds: [1] })]));
    expect(result.tasks).toHaveLength(2);
  });
  it("선행 업무가 늦으면 후행 업무에 전달 지연(I05)이 생긴다", () => {
    const result = runRiskEngine(input([task(1, { endDate: "2026-11-04", estimate: 4 }), task(2, { startDate: "2026-11-05", endDate: "2026-11-30", estimate: 18, predecessorIds: [1] })]));
    const successor = result.tasks.find((t) => t.taskId === 2);
    expect(successor?.impactCause).toBe("PREDECESSOR_DELAY");
    expect(successor?.i05).toBeGreaterThan(0);
  });
});
