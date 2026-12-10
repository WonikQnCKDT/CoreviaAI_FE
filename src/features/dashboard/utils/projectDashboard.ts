import type { ProjectOverload } from "@/features/risk/api/overloadApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";

/**
 * 전체 현황 › 프로젝트 현황의 계산(FR-DSH-02). 여러 프로젝트를 모아 주는 서버 API가 없어
 * 프로젝트마다 받은 마일스톤·업무 과부하 응답을 FE에서 모은다. 날짜 판단은 서버가 계산한 dDay(한국 날짜 기준)를 그대로 쓴다.
 */

/** 다가오는 일정·사전 확인으로 볼 기간(오늘 포함 7일 뒤까지) */
export const SCHEDULE_WINDOW_DAYS = 7;

export interface ProjectRef {
  /** 화면 프로젝트 ID(이동 주소에 쓴다) */
  id: string;
  name: string;
  dept: string;
}

/** 프로젝트 하나에서 받은 일정·과부하. 받지 못했으면 null */
export interface ProjectSchedule extends ProjectRef {
  milestones: Milestone[] | null;
  overload: ProjectOverload | null;
}

/** overdue: 목표일이 지났는데 미완료 작업이 남음. soon: 7일 안에 목표일인데 미완료 작업이 남음 */
export type ScheduleRiskKind = "overdue" | "soon";

export interface ScheduleRisk extends ProjectRef {
  milestone: Milestone;
  kind: ScheduleRiskKind;
}

export interface UpcomingMilestone extends ProjectRef {
  milestone: Milestone;
}

/** 연결 작업이 없는 마일스톤은 끝났는지 알 수 없어 위험으로 보지 않는다 */
export const riskOf = function (milestone: Milestone): ScheduleRiskKind | null {
  if (milestone.dDay === null || milestone.incompleteTaskCount === 0) return null;
  if (milestone.dDay < 0) return "overdue";
  return milestone.dDay <= SCHEDULE_WINDOW_DAYS ? "soon" : null;
};

const refOf = ({ id, name, dept }: ProjectRef): ProjectRef => ({ id, name, dept });

const byDday = (a: Milestone, b: Milestone) => (a.dDay ?? 0) - (b.dDay ?? 0) || a.targetDate.localeCompare(b.targetDate) || a.id - b.id;

/** 프로젝트마다 가장 급한 위험 일정 하나. 오래 지난 것부터, 그다음 목표일이 가까운 것 */
export const scheduleRisks = function (schedules: ProjectSchedule[]): ScheduleRisk[] {
  return schedules
    .flatMap((schedule) => {
      const project = refOf(schedule);
      const risky = (schedule.milestones ?? []).filter((milestone) => riskOf(milestone) !== null).sort(byDday);
      const first = risky[0];
      return first ? [{ ...project, milestone: first, kind: riskOf(first) as ScheduleRiskKind }] : [];
    })
    .sort((a, b) => byDday(a.milestone, b.milestone) || a.name.localeCompare(b.name, "ko"));
};

/** 오늘부터 7일 안의 마일스톤(완료 여부와 관계없이), 가까운 순 */
export const upcomingMilestones = function (schedules: ProjectSchedule[]): UpcomingMilestone[] {
  return schedules
    .flatMap((schedule) =>
      (schedule.milestones ?? [])
        .filter((milestone) => milestone.dDay !== null && milestone.dDay >= 0 && milestone.dDay <= SCHEDULE_WINDOW_DAYS)
        .map((milestone) => ({ ...refOf(schedule), milestone })),
    )
    .sort((a, b) => byDday(a.milestone, b.milestone) || a.name.localeCompare(b.name, "ko"));
};

export interface DeptOverload {
  name: string;
  /** 기준을 넘은 사람이 있는 프로젝트 수(한 프로젝트에서 여러 명이 넘어도 1) */
  projects: number;
}

/**
 * 부서별 업무 편중. 서버가 부서 단위(경영진)로 준 응답만 모은다.
 * 사람 단위 응답(PM)은 부서를 알 수 없어 세지 않고 available=false로 알린다.
 */
export const overloadByDept = function (schedules: ProjectSchedule[]): { available: boolean; rows: DeptOverload[] } {
  const counts = new Map<string, number>();
  let available = false;
  schedules.forEach(({ overload }) => {
    if (overload?.scope !== "departments") return;
    available = true;
    new Set(overload.departments.filter((dept) => dept.overloadedCount > 0).map((dept) => dept.name)).forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1));
  });
  const rows = [...counts.entries()].map(([name, projects]) => ({ name, projects })).sort((a, b) => b.projects - a.projects || a.name.localeCompare(b.name, "ko"));
  return { available, rows };
};

export interface DeptProjectInput {
  dept: string;
  /** 진척률을 모르면 null(평균에서 뺀다) */
  progress: number | null;
}

export interface DeptRow {
  dept: string;
  ongoing: number;
  /** 진척률을 아는 프로젝트의 평균. 하나도 모르면 null */
  averageProgress: number | null;
  /** 주요 일정 위험이 있는 프로젝트 수 */
  riskProjects: number;
  /** 목표일이 지난 미완료 마일스톤 수 */
  delayedMilestones: number;
}

/** 진행 중 프로젝트를 주관 부서별로 묶는다. 많은 부서 → 이름 순 */
export const deptRows = function (projects: (DeptProjectInput & { id: string })[], schedules: ProjectSchedule[], risks: ScheduleRisk[]): DeptRow[] {
  const riskIds = new Set(risks.map((risk) => risk.id));
  const scheduleOf = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  const map = new Map<string, { ongoing: number; total: number; known: number; risk: number; delayed: number }>();
  projects.forEach((project) => {
    const entry = map.get(project.dept) ?? { ongoing: 0, total: 0, known: 0, risk: 0, delayed: 0 };
    entry.ongoing += 1;
    if (project.progress !== null) {
      entry.total += project.progress;
      entry.known += 1;
    }
    if (riskIds.has(project.id)) entry.risk += 1;
    entry.delayed += (scheduleOf.get(project.id)?.milestones ?? []).filter((milestone) => riskOf(milestone) === "overdue").length;
    map.set(project.dept, entry);
  });
  return [...map.entries()]
    .map(([dept, entry]) => ({
      dept,
      ongoing: entry.ongoing,
      averageProgress: entry.known > 0 ? Math.round(entry.total / entry.known) : null,
      riskProjects: entry.risk,
      delayedMilestones: entry.delayed,
    }))
    .sort((a, b) => b.ongoing - a.ongoing || a.dept.localeCompare(b.dept, "ko"));
};
