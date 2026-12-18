import type { DelayJudgment, ImpactStatus, RiskHistoryItem, RiskTaskDetail } from "@/features/risk/api/riskScoreApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";

/**
 * AI 리스크 화면용 가공. 서버 판정·점수는 바꾸지 않고, 업무 이름·담당자(WBS)를 붙이고 순서·필터만 정한다.
 * 점수 차이(대응 효과)는 서버 시뮬레이션 값만 쓴다(10-1 명세: FE가 점수를 계산하지 않는다).
 */

export interface RiskTaskRow extends RiskTaskDetail {
  name: string;
  assignees: { id: number; name: string }[];
  plannedStart: string | null;
  plannedEnd: string | null;
}

const JUDGMENT_RANK: Record<DelayJudgment, number> = { delayOccurred: 0, delayRisk: 1, progressBehind: 2, normal: 3, completed: 4 };
const IMPACT_RANK: Record<ImpactStatus, number> = { projectEnd: 0, milestone: 1, successor: 2, none: 3 };

/** 하위작업이 있는 업무는 빼고 말단 업무만(판정 단위) */
export const leafTasks = function (items: WbsItem[]): WbsItem[] {
  return items.flatMap((item) => (item.subtasks.length > 0 ? leafTasks(item.subtasks) : [item]));
};

/** 판정에 WBS 이름·담당자·계획 기간을 붙인다. WBS에 없는 업무(삭제 직후 등)는 번호로 보인다 */
export const joinTasks = function (details: RiskTaskDetail[], leaves: WbsItem[]): RiskTaskRow[] {
  const byId = new Map(leaves.map((t) => [t.id, t]));
  return details.map((d) => {
    const task = byId.get(d.taskId);
    return { ...d, name: task?.name ?? `#${d.taskId}`, assignees: task?.assignees ?? [], plannedStart: task?.startDate || null, plannedEnd: task?.endDate || null };
  });
};

export const filterRows = function (rows: RiskTaskRow[], assigneeId: number | null, taskId: number | null): RiskTaskRow[] {
  return rows.filter((r) => (assigneeId === null || r.assignees.some((a) => a.id === assigneeId)) && (taskId === null || r.taskId === taskId));
};

export const isDelaySignal = (r: RiskTaskRow) => r.delayJudgment === "delayOccurred" || r.delayJudgment === "delayRisk" || r.delayJudgment === "progressBehind";
export const hasImpact = (r: RiskTaskRow) => r.impactStatus !== "none" && r.i03 > 0;

/**
 * 대응 우선순위(10-1 §3): 지연 발생 → 지연 위험 → 진행 부진, 같으면 종료일 → 마일스톤 → 후행 영향, 그다음 추가 지연(I14) 큰 순.
 * 자체 지연 신호가 없어도 선행 업무 때문에 늦어지는 업무는 뒤에 붙인다.
 */
export const priorityRows = function (rows: RiskTaskRow[]): RiskTaskRow[] {
  return rows
    .filter((r) => r.delayJudgment !== "completed" && (isDelaySignal(r) || hasImpact(r)))
    .sort(
      (a, b) =>
        JUDGMENT_RANK[a.delayJudgment] - JUDGMENT_RANK[b.delayJudgment] ||
        IMPACT_RANK[a.impactStatus] - IMPACT_RANK[b.impactStatus] ||
        b.i14 - a.i14 ||
        a.taskId - b.taskId,
    );
};

/** 직전 공식 분석 대비 점수 변화. 둘 중 하나라도 미산정이면 null(0으로 보지 않는다). history는 최신순 */
export const scoreDelta = function (history: RiskHistoryItem[]): number | null {
  const [latest, previous] = history;
  if (!latest || !previous || latest.riskScore === null || previous.riskScore === null) return null;
  return latest.riskScore - previous.riskScore;
};

export interface MilestoneOutlook {
  id: number;
  name: string;
  targetDate: string;
  /** 연결 업무 예상 완료일 중 가장 늦은 날. 판정된 연결 업무가 없으면 null */
  expectedDate: string | null;
  late: boolean;
}

/** 업무마다 그 아래 말단 업무 ID(말단이면 자기 자신). 마일스톤에 상위 업무가 연결된 경우에 쓴다 */
export const leafIdMap = function (items: WbsItem[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  const walk = (item: WbsItem): number[] => {
    const ids = item.subtasks.length > 0 ? item.subtasks.flatMap(walk) : [item.id];
    map.set(item.id, ids);
    return ids;
  };
  items.forEach(walk);
  return map;
};

/** 마일스톤별 예상일: 연결 업무 아래 말단 업무의 서버 예상 완료일(I02) 중 가장 늦은 날 */
export const milestoneOutlook = function (milestones: Milestone[], rows: RiskTaskRow[], leafIds: Map<number, number[]>): MilestoneOutlook[] {
  const expected = new Map(rows.filter((r) => r.i02 !== "").map((r) => [r.taskId, r.i02]));
  return milestones.map((m) => {
    const dates = m.tasks.flatMap((t) => leafIds.get(t.id) ?? [t.id]).map((id) => expected.get(id)).filter((d): d is string => Boolean(d));
    const expectedDate = dates.length > 0 ? dates.reduce((max, d) => (d > max ? d : max)) : null;
    return { id: m.id, name: m.name, targetDate: m.targetDate, expectedDate, late: expectedDate !== null && expectedDate > m.targetDate };
  });
};

/** 필터 선택지: 판정 대상 업무에 나오는 담당자(이름순, 중복 제거) */
export const assigneeOptions = function (rows: RiskTaskRow[]): { id: number; name: string }[] {
  const map = new Map<number, string>();
  rows.forEach((r) => r.assignees.forEach((a) => map.set(a.id, a.name)));
  return [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "ko") || a.id - b.id);
};
