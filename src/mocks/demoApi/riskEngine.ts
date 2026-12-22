/**
 * 데모 AI 리스크 계산(Confluence 10. AI 리스크 분석 (API)의 응답 모양을 만들기 위한 규칙 계산).
 * 실제 서버 엔진(RiskEngine, PDF01-2 규칙)의 산식을 그대로 옮긴 것이 아니라, 데모 화면이 같은 필드를 채우도록
 * 일정 지연(D)·업무 과부하(W)·일정 영향도(I)를 단순한 규칙으로 계산한다. 영업일은 월~금, 1일 = 1MD.
 */

export type DelayJudgmentCode = "DELAY_OCCURRED" | "DELAY_RISK" | "PROGRESS_BEHIND" | "NORMAL" | "COMPLETED";
export type ImpactStatusCode = "PROJECT_END" | "MILESTONE" | "SUCCESSOR" | "NONE";
export type ImpactCauseCode = "SELF_DELAY" | "PREDECESSOR_DELAY" | "NO_DELAY";

export interface EngineTask {
  id: number;
  assigneeIds: number[];
  startDate: string;
  endDate: string;
  /** 예상 공수(MD) */
  estimate: number;
  progress: number;
  done: boolean;
  predecessorIds: number[];
}

export interface EngineMilestone {
  id: number;
  targetDate: string;
  taskIds: number[];
}

export interface EngineInput {
  baseDate: string;
  projectEnd: string;
  periodStart: string;
  periodEnd: string;
  tasks: EngineTask[];
  milestones: EngineMilestone[];
}

export interface TaskOutcome {
  taskId: number;
  delayJudgment: DelayJudgmentCode;
  impactStatus: ImpactStatusCode;
  impactCause: ImpactCauseCode;
  d01: number; d02: number; d03: number; d04: number; d05: number; d06: number;
  d07: number; d08: number; d09: number; d10: number | null; d11: number;
  zeroCapacity: boolean;
  i01: number; i02: string; i03: number; i05: number; i06: number; i07: number; i12: number; i14: number;
}

export interface PersonOutcome {
  userId: number;
  requiredMd: number;
  availableMd: number;
  excessMd: number;
  loadPct: number | null;
  judgment: "OVERLOAD_RISK" | "NORMAL";
}

export interface EngineResult {
  tasks: TaskOutcome[];
  persons: PersonOutcome[];
  /** 사람별·업무별 기간 내 필요 공수(MD, 반올림 전). 내 공수 전망(/me/risk-overloads)의 업무 목록에 쓴다 */
  taskLoads: { userId: number; taskId: number; requiredMd: number }[];
  workdays: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  expectedEnd: string;
  projectDelayDays: number;
  lateMilestones: number;
  affectedSuccessors: number;
  milestoneExpected: Map<number, string>;
  basis: {
    late: number; atRisk: number; behind: number; overloaded: number; peakLoadPct: number;
    overrunWorkdays: number; lateMilestones: number; affectedSuccessors: number;
    delayPoints: number; loadPoints: number; impactPoints: number;
  };
  exactScore: number;
}

const DAY = 86_400_000;
/** 진척률이 계획보다 이만큼(%p) 이상 낮으면 진행 부진 */
const BEHIND_MARGIN = 10;
const MAX_DELAY_POINTS = 30;
const MAX_LOAD_POINTS = 25;
const MAX_IMPACT_POINTS = 45;
/** 프로젝트 종료일이 이 영업일만큼 늦어지면 종료일 초과 항목이 만점 */
const OVERRUN_FULL_DAYS = 5;

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromTime = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => fromTime(toTime(date) + n * DAY);
export const isWorkday = (date: string) => {
  const day = new Date(toTime(date)).getUTCDay();
  return day !== 0 && day !== 6;
};
/** from~to(양끝 포함)의 영업일 수. from > to면 0 */
export const workdaysBetween = function (from: string, to: string) {
  if (from > to) return 0;
  let count = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isWorkday(d)) count += 1;
  return count;
};
export const nextWorkday = function (date: string) {
  let d = addDays(date, 1);
  while (!isWorkday(d)) d = addDays(d, 1);
  return d;
};
/** date를 첫날로 n번째 영업일(n ≥ 1). date가 휴일이면 다음 영업일부터 센다 */
const nthWorkday = function (date: string, n: number) {
  let d = isWorkday(date) ? date : nextWorkday(date);
  for (let i = 1; i < n; i += 1) d = nextWorkday(d);
  return d;
};
/** a에서 b까지 늘어난 영업일(b가 늦으면 양수, 빠르면 음수) */
export const workdayDiff = (a: string, b: string) => (b >= a ? workdaysBetween(addDays(a, 1), b) : -workdaysBetween(addDays(b, 1), a));
const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const plannedPercent = function (task: EngineTask, base: string) {
  if (base < task.startDate) return 0;
  if (base >= task.endDate) return 100;
  const total = workdaysBetween(task.startDate, task.endDate);
  return total === 0 ? 100 : round1((workdaysBetween(task.startDate, base) / total) * 100);
};

/** 선후행 순서(선행 먼저). 순환이 있으면 남은 업무를 원래 순서대로 붙인다 */
const topoOrder = function (tasks: EngineTask[]) {
  const ids = new Set(tasks.map((t) => t.id));
  const done = new Set<number>();
  const order: EngineTask[] = [];
  let progressed = true;
  while (order.length < tasks.length && progressed) {
    progressed = false;
    for (const t of tasks) {
      if (done.has(t.id)) continue;
      if (t.predecessorIds.every((p) => !ids.has(p) || done.has(p))) {
        done.add(t.id);
        order.push(t);
        progressed = true;
      }
    }
  }
  return [...order, ...tasks.filter((t) => !done.has(t.id))];
};

export const runRiskEngine = function (input: EngineInput): EngineResult {
  const { baseDate: base, tasks } = input;
  const successors = new Map<number, number[]>();
  tasks.forEach((t) => t.predecessorIds.forEach((p) => successors.set(p, [...(successors.get(p) ?? []), t.id])));
  const allSuccessors = (id: number) => {
    const seen = new Set<number>();
    const stack = [...(successors.get(id) ?? [])];
    while (stack.length) {
      const next = stack.pop() as number;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(successors.get(next) ?? []));
    }
    return seen;
  };

  // 예상 일정: 남은 공수를 담당자 수로 나눠 기준일 다음 영업일부터(선행이 늦으면 선행 예상 완료 다음 영업일부터) 이어 간다
  const expectedStart = new Map<number, string>();
  const expectedEnd = new Map<number, string>();
  const ownDelay = new Map<number, number>();
  const inherited = new Map<number, number>();
  for (const t of topoOrder(tasks)) {
    if (t.done) {
      expectedStart.set(t.id, t.startDate);
      expectedEnd.set(t.id, t.endDate);
      ownDelay.set(t.id, 0);
      inherited.set(t.id, 0);
      continue;
    }
    const people = Math.max(1, t.assigneeIds.length);
    const remaining = t.estimate * (1 - t.progress / 100);
    const needDays = Math.max(1, Math.ceil(remaining / people - 1e-9));
    const afterPreds = t.predecessorIds.map((p) => expectedEnd.get(p)).filter((d): d is string => Boolean(d));
    const predReady = afterPreds.length ? nextWorkday(afterPreds.sort().at(-1) as string) : t.startDate;
    const earliest = [t.startDate, nextWorkday(base), predReady].sort().at(-1) as string;
    const start = t.progress > 0 && t.startDate <= base ? nextWorkday(base) : earliest;
    const finish = nthWorkday(start > earliest ? start : earliest, needDays);
    expectedStart.set(t.id, start);
    expectedEnd.set(t.id, finish);
    const totalDelay = Math.max(0, workdayDiff(t.endDate, finish));
    const predPush = afterPreds.length ? Math.max(0, workdayDiff(t.startDate, predReady)) : 0;
    const fromPred = Math.min(totalDelay, predPush);
    inherited.set(t.id, fromPred);
    ownDelay.set(t.id, totalDelay - fromPred);
  }

  const projectExpected = [input.projectEnd, ...expectedEnd.values()].sort().at(-1) as string;
  const projectDelayDays = Math.max(0, workdayDiff(input.projectEnd, projectExpected));
  const milestoneExpected = new Map<number, string>();
  const lateMilestoneIds = new Set<number>();
  input.milestones.forEach((m) => {
    const ends = m.taskIds.map((id) => expectedEnd.get(id)).filter((d): d is string => Boolean(d)).sort();
    const expected = ends.at(-1) ?? m.targetDate;
    milestoneExpected.set(m.id, expected);
    if (expected > m.targetDate) lateMilestoneIds.add(m.id);
  });

  const outcomes: TaskOutcome[] = tasks.map((t) => {
    const people = Math.max(1, t.assigneeIds.length);
    const planned = plannedPercent(t, base);
    const remaining = round1(t.estimate * (1 - t.progress / 100));
    const availableDays = t.endDate > base ? workdaysBetween(nextWorkday(base), t.endDate) : 0;
    const capacity = availableDays * people;
    const shortage = round1(remaining - capacity);
    const overdue = !t.done && t.endDate < base ? workdaysBetween(addDays(t.endDate, 1), base) : 0;
    const d05 = round1(t.progress - planned);
    const delayJudgment: DelayJudgmentCode = t.done ? "COMPLETED" : overdue > 0 ? "DELAY_OCCURRED" : shortage > 0 ? "DELAY_RISK" : d05 <= -BEHIND_MARGIN ? "PROGRESS_BEHIND" : "NORMAL";
    const i03 = (ownDelay.get(t.id) ?? 0) + (inherited.get(t.id) ?? 0);
    const succ = allSuccessors(t.id);
    const chain = [t.id, ...succ];
    const milestoneHits = input.milestones.filter((m) => m.taskIds.some((id) => chain.includes(id)));
    const chainEnd = chain.map((id) => expectedEnd.get(id) as string).sort().at(-1) as string;
    const i12 = i03 > 0 ? Math.max(0, workdayDiff(input.projectEnd, chainEnd)) : 0;
    const lateHit = milestoneHits.some((m) => lateMilestoneIds.has(m.id));
    const impactStatus: ImpactStatusCode = i03 === 0 ? "NONE" : i12 > 0 ? "PROJECT_END" : lateHit ? "MILESTONE" : succ.size > 0 ? "SUCCESSOR" : "NONE";
    const i14 = ownDelay.get(t.id) ?? 0;
    return {
      taskId: t.id,
      delayJudgment,
      impactStatus,
      impactCause: i03 === 0 ? "NO_DELAY" : i14 > 0 ? "SELF_DELAY" : "PREDECESSOR_DELAY",
      d01: workdaysBetween(t.startDate, t.endDate),
      d02: workdaysBetween(t.startDate, base < t.endDate ? base : t.endDate),
      d03: t.endDate > base ? workdaysBetween(t.startDate > nextWorkday(base) ? t.startDate : nextWorkday(base), t.endDate) : 0,
      d04: planned,
      d05,
      d06: round1(t.estimate * t.progress / 100),
      d07: remaining,
      d08: capacity,
      d09: shortage,
      d10: capacity === 0 ? null : round1((remaining / capacity) * 100),
      d11: overdue,
      zeroCapacity: capacity === 0,
      i01: workdaysBetween(t.startDate, t.endDate),
      i02: expectedEnd.get(t.id) as string,
      i03,
      i05: inherited.get(t.id) ?? 0,
      i06: succ.size,
      i07: milestoneHits.length,
      i12,
      i14,
    };
  });

  // 과부하: 선택 기간 중 기준일 이후 영업일만 센다. 업무의 남은 공수는 예상 일정에 고르게 나눈다
  const from = [input.periodStart, nextWorkday(base)].sort().at(-1) as string;
  const workdays = workdaysBetween(from, input.periodEnd);
  const effectiveStart = workdays > 0 ? nthWorkday(from, 1) : null;
  let effectiveEnd: string | null = null;
  for (let d = input.periodEnd; workdays > 0 && d >= from; d = addDays(d, -1)) if (isWorkday(d)) { effectiveEnd = d; break; }
  const required = new Map<number, number>();
  const taskLoads: EngineResult["taskLoads"] = [];
  tasks.filter((t) => !t.done).forEach((t) => {
    const start = expectedStart.get(t.id) as string;
    const end = expectedEnd.get(t.id) as string;
    const span = Math.max(1, workdaysBetween(start, end));
    const overlap = effectiveStart && effectiveEnd ? workdaysBetween([start, effectiveStart].sort().at(-1) as string, [end, effectiveEnd].sort()[0]) : 0;
    const share = (t.estimate * (1 - t.progress / 100)) / Math.max(1, t.assigneeIds.length);
    t.assigneeIds.forEach((u) => {
      required.set(u, (required.get(u) ?? 0) + (share * overlap) / span);
      if (overlap > 0) taskLoads.push({ userId: u, taskId: t.id, requiredMd: (share * overlap) / span });
    });
  });
  const assignees = [...new Set(tasks.flatMap((t) => t.assigneeIds))];
  const persons: PersonOutcome[] = assignees.map((userId) => {
    const req = round1(required.get(userId) ?? 0);
    const loadPct = workdays === 0 ? null : Math.round((req / workdays) * 100);
    return { userId, requiredMd: req, availableMd: workdays, excessMd: round1(req - workdays), loadPct, judgment: loadPct !== null && loadPct > 100 ? "OVERLOAD_RISK" : "NORMAL" };
  });

  const count = (code: DelayJudgmentCode) => outcomes.filter((o) => o.delayJudgment === code).length;
  const late = count("DELAY_OCCURRED");
  const atRisk = count("DELAY_RISK");
  const behind = count("PROGRESS_BEHIND");
  const overloaded = persons.filter((p) => p.judgment === "OVERLOAD_RISK").length;
  const peakLoadPct = persons.reduce((max, p) => Math.max(max, p.loadPct ?? 0), 0);
  const affected = new Set(outcomes.filter((o) => o.i03 > 0).flatMap((o) => [...allSuccessors(o.taskId)]));
  const n = Math.max(1, tasks.length);
  const delayPoints = round1(MAX_DELAY_POINTS * clamp((late + 0.6 * atRisk + 0.3 * behind) / n, 0, 1));
  const loadPoints = round1(MAX_LOAD_POINTS * clamp((overloaded / Math.max(1, assignees.length)) * 0.6 + (Math.max(0, peakLoadPct - 100) / 100) * 0.4, 0, 1));
  const impactPoints = round1(
    MAX_IMPACT_POINTS * clamp((Math.min(projectDelayDays, OVERRUN_FULL_DAYS) / OVERRUN_FULL_DAYS) * 0.5 + (lateMilestoneIds.size / Math.max(1, input.milestones.length)) * 0.3 + (affected.size / n) * 0.2, 0, 1),
  );
  return {
    tasks: outcomes,
    persons,
    taskLoads,
    workdays,
    effectiveStart,
    effectiveEnd,
    expectedEnd: projectExpected,
    projectDelayDays,
    lateMilestones: lateMilestoneIds.size,
    affectedSuccessors: affected.size,
    milestoneExpected,
    basis: { late, atRisk, behind, overloaded, peakLoadPct, overrunWorkdays: projectDelayDays, lateMilestones: lateMilestoneIds.size, affectedSuccessors: affected.size, delayPoints, loadPoints, impactPoints },
    exactScore: round1(delayPoints + loadPoints + impactPoints),
  };
};

/** 표시용 정수 점수(HALF_UP) */
export const displayScore = (exact: number) => Math.floor(exact + 0.5);
