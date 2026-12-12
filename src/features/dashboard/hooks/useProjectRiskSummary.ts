import { useMemo } from "react";
import { useProjectSchedules } from "@/features/dashboard/hooks/useProjectSchedules";
import { overloadByDept, scheduleRisks, upcomingMilestones, type ScheduleRisk, type UpcomingMilestone } from "@/features/dashboard/utils/projectDashboard";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import type { AuthMode } from "@/features/auth/authContext";
import type { Project } from "@/types";
import { diffDays } from "@/utils/date";

/**
 * 프로젝트 하나의 일정 위험 사유. 마일스톤 위험(목표일 경과·7일 안)이 있으면 그것을, 없으면 종료일 경과를 쓴다.
 * 예전 목록의 '지연'(종료일 경과)과 현황의 '주요 일정 위험'(마일스톤)을 '일정 위험' 하나로 합쳤다(2026-12-12).
 */
export type ProjectRiskReason =
  | { kind: "milestoneOverdue" | "milestoneSoon"; milestone: string; days: number; /** 마일스톤에 남은 미완료 작업 수 */ count: number }
  | { kind: "endOverdue"; days: number };

export interface ProjectRiskSummary {
  /** 일정을 받는 중이면 true(마일스톤 위험·다가오는 일정은 아직 모른다. 종료일 경과는 바로 안다) */
  loading: boolean;
  failed: number;
  truncated: boolean;
  reload: () => void;
  /** 프로젝트 ID → 위험 사유. 위험이 없으면 없다 */
  reasons: ReadonlyMap<string, ProjectRiskReason>;
  /** 위험 프로젝트 ID, 급한 순(마일스톤 경과 → 종료일 경과 → 7일 안) */
  riskOrder: string[];
  upcoming: UpcomingMilestone[];
  /** 7일 안에 마일스톤이 있는 프로젝트 ID */
  upcomingIds: ReadonlySet<string>;
  overload: ReturnType<typeof overloadByDept>;
  /** 부서 편중 기준(%). 서버가 주지 않으면 120 */
  threshold: number;
}

const DEFAULT_THRESHOLD = 120;
const RANK: Record<ProjectRiskReason["kind"], number> = { milestoneOverdue: 0, endOverdue: 1, milestoneSoon: 2 };

const milestoneReason = (risk: ScheduleRisk): ProjectRiskReason => ({
  kind: risk.kind === "overdue" ? "milestoneOverdue" : "milestoneSoon",
  milestone: risk.milestone.name,
  days: Math.abs(risk.milestone.dDay ?? 0),
  count: risk.milestone.incompleteTaskCount,
});

/**
 * 진행 중 프로젝트의 일정 위험·다가오는 일정·부서 편중. 프로젝트마다 마일스톤을 받는다(서버 집계 API 없음, 최대 60개).
 * projects는 화면이 보이는 범위(내 프로젝트 / 볼 수 있는 전체)의 프로젝트다.
 */
export const useProjectRiskSummary = function (projects: Project[], today: string, mode: AuthMode): ProjectRiskSummary {
  const ongoing = useMemo(() => projects.filter((project) => project.status !== "done"), [projects]);
  const targets = useMemo(
    () => ongoing.map((project) => ({ id: project.id, name: project.name, dept: project.dept, number: projectNumberOf(project, mode) })),
    [ongoing, mode],
  );
  const { state, reload } = useProjectSchedules(targets);
  return useMemo(() => {
    const schedules = state.phase === "ready" ? state.schedules : [];
    const reasons = new Map<string, ProjectRiskReason>();
    scheduleRisks(schedules).forEach((risk) => reasons.set(risk.id, milestoneReason(risk)));
    ongoing.forEach((project) => {
      const current = reasons.get(project.id);
      if (current?.kind === "milestoneOverdue" || !project.endDate || project.endDate >= today) return;
      reasons.set(project.id, { kind: "endOverdue", days: diffDays(project.endDate, today) });
    });
    const riskOrder = [...reasons.entries()]
      .sort(([, a], [, b]) => RANK[a.kind] - RANK[b.kind] || (a.kind === "milestoneSoon" ? a.days - b.days : b.days - a.days))
      .map(([id]) => id);
    const upcoming = upcomingMilestones(schedules);
    const threshold = schedules.find((schedule) => schedule.overload?.scope === "departments")?.overload?.thresholdPercent || DEFAULT_THRESHOLD;
    return {
      loading: state.phase === "loading",
      failed: state.phase === "ready" ? state.failed : 0,
      truncated: state.phase === "ready" && state.truncated,
      reload,
      reasons,
      riskOrder,
      upcoming,
      upcomingIds: new Set(upcoming.map((item) => item.id)),
      overload: overloadByDept(schedules),
      threshold,
    };
  }, [state, ongoing, today, reload]);
};
