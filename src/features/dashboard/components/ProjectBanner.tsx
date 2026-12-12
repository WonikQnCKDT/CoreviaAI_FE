import type { ProjectRiskReason, ProjectRiskSummary } from "@/features/dashboard/hooks/useProjectRiskSummary";
import { PROJECT_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import type { Project } from "@/types";

interface Props {
  /** 지금 보는 범위(내 프로젝트 / 볼 수 있는 전체)의 진행 중 프로젝트 */
  ongoing: Project[];
  summary: ProjectRiskSummary;
}

const detailOf = (project: Project, reason: ProjectRiskReason) =>
  reason.kind === "endOverdue"
    ? formatLabel(T.bannerEndDetail, { project: project.name, days: reason.days })
    : formatLabel(reason.kind === "milestoneOverdue" ? T.bannerOverdueDetail : T.bannerSoonDetail, { project: project.name, milestone: reason.milestone, days: reason.days, count: reason.count });

/** 프로젝트 화면 맨 위 한 줄 요약. 버튼은 두지 않는다(바로 아래 '일정 위험' 카드가 표를 거른다) */
export default function ProjectBanner({ ongoing, summary }: Props) {
  const risky = ongoing.filter((project) => summary.reasons.has(project.id));
  const topId = summary.riskOrder.find((id) => risky.some((project) => project.id === id));
  const top = risky.find((project) => project.id === topId);
  const topReason = topId ? summary.reasons.get(topId) : undefined;
  const title =
    ongoing.length === 0 ? T.bannerEmpty : risky.length > 0 ? formatLabel(T.bannerRisk, { total: ongoing.length, risk: risky.length }) : formatLabel(T.bannerCalm, { total: ongoing.length });
  const detail =
    top && topReason ? detailOf(top, topReason) : summary.loading ? T.loadingSchedules : ongoing.length > 0 ? formatLabel(T.bannerCalmDetail, { count: summary.upcoming.length }) : "";
  return (
    <section aria-label={T.bannerLabel} className="rounded-xl bg-surface-emphasis px-6 py-5 text-fg-on-action">
      <h2 className="text-[19px] font-bold leading-7">{title}</h2>
      {detail && <p className="mt-1 text-[13px] text-fg-on-action opacity-90">{detail}</p>}
    </section>
  );
}
