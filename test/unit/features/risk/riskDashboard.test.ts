import { describe, expect, it } from "vitest";
import type { RiskHistoryItem, RiskTaskDetail } from "@/features/risk/api/riskScoreApi";
import { assigneeOptions, filterRows, joinTasks, leafIdMap, leafTasks, milestoneOutlook, priorityRows, scoreDelta, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";

const wbs = (id: number, patch: Partial<WbsItem> = {}): WbsItem =>
  ({ id, name: `업무${id}`, assignees: [], startDate: "2026-11-01", endDate: "2026-11-10", subtasks: [], ...patch }) as WbsItem;
const detail = (taskId: number, patch: Partial<RiskTaskDetail> = {}): RiskTaskDetail => ({
  taskId,
  delayJudgment: "normal",
  impactStatus: "none",
  impactCause: "noDelay",
  d03: 50,
  d04: 50,
  d05: 0,
  d09: 0,
  d11: 0,
  zeroCapacity: false,
  i02: "2026-11-10",
  i03: 0,
  i05: 0,
  i06: 0,
  i07: 0,
  i12: 0,
  i14: 0,
  ...patch,
});
const row = (taskId: number, patch: Partial<RiskTaskRow> = {}): RiskTaskRow => ({ ...detail(taskId), name: `업무${taskId}`, assignees: [], plannedStart: null, plannedEnd: null, ...patch });
const milestone = (id: number, targetDate: string, taskIds: number[]): Milestone => ({ id, name: `M${id}`, targetDate, tasks: taskIds.map((t) => ({ id: t })) }) as Milestone;

describe("WBS 연결", () => {
  const tree = [wbs(1, { subtasks: [wbs(11), wbs(12, { subtasks: [wbs(121)] })] }), wbs(2)];
  it("말단 업무만 판정 단위로 쓴다", () => {
    expect(leafTasks(tree).map((t) => t.id)).toEqual([11, 121, 2]);
    expect(leafTasks([])).toEqual([]);
  });
  it("상위 업무 ID는 그 아래 말단 업무로 펼친다", () => {
    const map = leafIdMap(tree);
    expect(map.get(1)).toEqual([11, 121]);
    expect(map.get(2)).toEqual([2]);
  });
  it("판정에 이름·담당자를 붙이고, WBS에 없는 업무는 번호로 보인다", () => {
    const rows = joinTasks([detail(2), detail(99)], [wbs(2, { assignees: [{ id: 5, name: "가" }] })]);
    expect(rows[0]).toMatchObject({ name: "업무2", assignees: [{ id: 5, name: "가" }], plannedEnd: "2026-11-10" });
    expect(rows[1]).toMatchObject({ name: "#99", assignees: [], plannedEnd: null });
  });
});

describe("필터", () => {
  const rows = [row(1, { assignees: [{ id: 5, name: "가" }] }), row(2, { assignees: [{ id: 6, name: "나" }, { id: 5, name: "가" }] }), row(3)];
  it("담당자·업무로 거르고, 둘 다 null이면 전체", () => {
    expect(filterRows(rows, null, null)).toHaveLength(3);
    expect(filterRows(rows, 5, null).map((r) => r.taskId)).toEqual([1, 2]);
    expect(filterRows(rows, 5, 2).map((r) => r.taskId)).toEqual([2]);
    expect(filterRows(rows, 7, null)).toEqual([]);
  });
  it("담당자 선택지는 중복 없이 이름순", () => {
    expect(assigneeOptions(rows)).toEqual([
      { id: 5, name: "가" },
      { id: 6, name: "나" },
    ]);
  });
});

describe("대응 우선순위 (10-1 §3)", () => {
  it("지연 발생 → 지연 위험 → 진행 부진, 같으면 종료일 → 마일스톤 → 후행, 그다음 I14 큰 순. 완료·영향 없는 정상은 빠진다", () => {
    const rows = [
      row(1, { delayJudgment: "progressBehind" }),
      row(2, { delayJudgment: "delayRisk", impactStatus: "successor", i03: 1 }),
      row(3, { delayJudgment: "delayRisk", impactStatus: "projectEnd", i03: 1 }),
      row(4, { delayJudgment: "delayOccurred", impactStatus: "milestone", i03: 2, i14: 1 }),
      row(5, { delayJudgment: "delayOccurred", impactStatus: "milestone", i03: 2, i14: 3 }),
      row(6, { delayJudgment: "normal", impactStatus: "successor", impactCause: "predecessorDelay", i03: 2 }),
      row(7, { delayJudgment: "completed" }),
      row(8),
    ];
    expect(priorityRows(rows).map((r) => r.taskId)).toEqual([5, 4, 3, 2, 1, 6]);
    expect(priorityRows([])).toEqual([]);
  });
});

describe("직전 대비 점수 변화", () => {
  const item = (riskScore: number | null): RiskHistoryItem => ({ snapshotId: 1, baseDate: "", calculatedAt: "", riskScore, planVersion: "V1" });
  it("최신 - 직전. 이력이 하나뿐이거나 미산정이 끼면 null(0으로 보지 않는다)", () => {
    expect(scoreDelta([item(40), item(33)])).toBe(7);
    expect(scoreDelta([item(30), item(33)])).toBe(-3);
    expect(scoreDelta([item(40)])).toBeNull();
    expect(scoreDelta([])).toBeNull();
    expect(scoreDelta([item(null), item(33)])).toBeNull();
    expect(scoreDelta([item(40), item(null)])).toBeNull();
  });
});

describe("마일스톤 예상일", () => {
  const rows = [row(11, { i02: "2026-11-20" }), row(12, { i02: "2026-11-12" }), row(2, { i02: "" })];
  const leaves = new Map([
    [1, [11, 12]],
    [2, [2]],
  ]);
  it("연결 업무(상위면 말단으로 펼침) 예상 완료일 중 가장 늦은 날과 목표일을 비교한다", () => {
    const [late, onTime, unknown] = milestoneOutlook([milestone(1, "2026-11-15", [1]), milestone(2, "2026-11-20", [12]), milestone(3, "2026-11-20", [2])], rows, leaves);
    expect(late).toMatchObject({ expectedDate: "2026-11-20", late: true });
    expect(onTime).toMatchObject({ expectedDate: "2026-11-12", late: false });
    expect(unknown).toMatchObject({ expectedDate: null, late: false });
  });
  it("목표일과 같은 날은 지연이 아니다", () => {
    expect(milestoneOutlook([milestone(1, "2026-11-20", [11])], rows, leaves)[0].late).toBe(false);
  });
});
