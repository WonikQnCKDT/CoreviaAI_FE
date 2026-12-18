import type { DemoContext } from "@/mocks/demoApi/http";
import { workMetaStore } from "@/mocks/demoApi/workMeta";
import { addDays, displayScore, isWorkday, nextWorkday, runRiskEngine, type EngineInput, type EngineResult, type EngineTask } from "@/mocks/demoApi/riskEngine";
import { toDemoNumber } from "@/shared/demo/demoIds";
import type { DemoState, Project, User } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 데모 AI 리스크 공용 계산(SCRUM-89). 리스크 점수 API(riskScore.ts), 프로젝트 목록의 risk, 내 할 일의 risk, 내 공수 전망이
 * 같은 공식 분석 결과를 쓰도록 한곳에 둔다. 공식 분석은 기준일(데모 오늘의 전날)까지 영업일마다 한 번 돈 것으로 본다.
 */

/** 기준일 = 데모 오늘의 전날(명세: KST 현재일의 전날) */
export const BASE_DATE = addDays(TODAY, -1);
export const RULE_VERSION = "DEMO-1";
export const SCORE_VERSION = "S1";
/** 가장 최근 공식 분석의 기준일(기준일까지의 마지막 영업일) */
export const latestOfficialBase = () => {
  let d = BASE_DATE;
  while (!isWorkday(d)) d = addDays(d, -1);
  return d;
};
/** 공식 이력으로 보여 줄 분석 횟수(기준일까지 영업일마다 1회) */
const HISTORY_COUNT = 4;

/** 기준일 다음 5영업일(명세의 기본 분석 기간) */
export const defaultPeriod = (base: string) => {
  const start = nextWorkday(base);
  let end = start;
  for (let i = 1; i < 5; i += 1) end = nextWorkday(end);
  return { start, end };
};

/** 기준일까지의 최근 영업일 n개(오래된 것부터) */
const recentWorkdays = (base: string, n: number) => {
  const out: string[] = [];
  for (let d = base; out.length < n; d = addDays(d, -1)) if (isWorkday(d)) out.unshift(d);
  return out;
};

/** 리스크 상세 열람: 공개 범위 안의 내부 일반 사용자. 경영진·시스템 관리자는 총점만(10 공통 사항) */
export const canViewRiskDetail = (user: User | undefined) => Boolean(user && user.active && user.systemRole === "user");

export interface OfficialRun {
  snapshotId: number;
  base: string;
  result: EngineResult;
}

export const calculatedAt = (base: string) => `${base}T09:05:00Z`;

export const createDemoRiskModel = function (context: DemoContext) {
  const workMeta = workMetaStore(context);

  const inputOf = (state: DemoState, project: Project, base: string, period = defaultPeriod(base)): EngineInput => {
    const all = state.tasks.filter((t) => t.projectId === project.id && !t.personal);
    const leaves = all.filter((t) => !all.some((c) => c.parentId === t.id));
    const tasks: EngineTask[] = leaves.map((t) => ({
      id: toDemoNumber("task", t.id),
      assigneeIds: (t.assigneeIds?.length ? t.assigneeIds : t.assigneeId ? [t.assigneeId] : []).map((u) => toDemoNumber("user", u)),
      startDate: t.startDate,
      endDate: t.endDate,
      estimate: Math.max(0, t.estimate || 0),
      progress: Math.min(100, Math.max(0, t.progress || 0)),
      done: t.status === "done" || t.progress >= 100,
      predecessorIds: t.predecessors.filter((p) => leaves.some((l) => l.id === p)).map((p) => toDemoNumber("task", p)),
    }));
    // 마일스톤 연결 작업은 데모 마일스톤 API와 같은 저장값을 쓴다. 상위 작업이 연결됐으면 그 아래 말단 작업으로 펼친다
    const links = workMeta.read().milestoneTasks;
    const leavesUnder = (id: string): string[] => (leaves.some((l) => l.id === id) ? [id] : all.filter((c) => c.parentId === id).flatMap((c) => leavesUnder(c.id)));
    const milestones = project.milestones.map((m, i) => ({
      id: i + 1,
      targetDate: m.date,
      taskIds: [...new Set((links[m.id] ?? []).flatMap(leavesUnder))].map((id) => toDemoNumber("task", id)),
    }));
    return { baseDate: base, projectEnd: project.endDate, periodStart: period.start, periodEnd: period.end, tasks, milestones };
  };

  /** 공식 이력(오래된 것부터). ID는 프로젝트 번호에 묶는다. 말단 업무가 없으면 분석하지 않은 것으로 본다 */
  const history = (state: DemoState, project: Project): OfficialRun[] => {
    const projectNumber = toDemoNumber("project", project.id);
    if (inputOf(state, project, BASE_DATE).tasks.length === 0) return [];
    return recentWorkdays(BASE_DATE, HISTORY_COUNT).map((base, i) => ({ snapshotId: projectNumber * 100 + i + 1, base, result: runRiskEngine(inputOf(state, project, base)) }));
  };

  const latest = (state: DemoState, project: Project): OfficialRun | null => history(state, project).at(-1) ?? null;

  /** summary·목록 risk 공통 본문. detail이 아니면 과부하 인원은 null(조회 제한) */
  const summaryDto = (r: EngineResult, project: Project, detail: boolean) => {
    const count = (code: string) => r.tasks.filter((t) => t.delayJudgment === code).length;
    const impact = (code: string) => r.tasks.filter((t) => t.impactStatus === code).length;
    return {
      taskCount: r.tasks.length,
      delayOccurred: count("DELAY_OCCURRED"),
      delayRisk: count("DELAY_RISK"),
      progressBehind: count("PROGRESS_BEHIND"),
      normal: count("NORMAL"),
      completed: count("COMPLETED"),
      overloadedCount: detail ? r.basis.overloaded : null,
      projectEndImpact: impact("PROJECT_END"),
      milestoneImpact: impact("MILESTONE"),
      successorImpact: impact("SUCCESSOR"),
      plannedEnd: project.endDate,
      expectedEnd: r.expectedEnd,
      projectDelayDays: r.projectDelayDays,
    };
  };

  /** GET /projects 항목의 risk. 분석 전이면 null */
  const listRisk = (state: DemoState, project: Project, detail: boolean) => {
    const run = latest(state, project);
    if (!run) return null;
    return {
      snapshotId: run.snapshotId,
      baseDate: run.base,
      calculatedAt: calculatedAt(run.base),
      ruleVersion: RULE_VERSION,
      riskScore: displayScore(run.result.exactScore),
      ...summaryDto(run.result, project, detail),
    };
  };

  return { inputOf, history, latest, summaryDto, listRisk };
};

export type DemoRiskModel = ReturnType<typeof createDemoRiskModel>;
