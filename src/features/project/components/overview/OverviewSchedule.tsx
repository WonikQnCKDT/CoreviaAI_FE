import { Link } from "react-router-dom";
import ProgressBar from "@/components/ui/ProgressBar";
import InfoTip from "@/components/ui/InfoTip";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { milestoneTimeline, visibleTimeline, type TimelineMilestone } from "@/features/project/utils/overviewRules";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import { stageProgress } from "@/features/task/utils/taskTree";
import { formatLabel } from "@/shared/i18n/store";
import { ddayLabel, formatShort } from "@/utils/date";
import { projectStages } from "@/utils/stages";
import type { Project, Task } from "@/types";

interface Props {
  project: Project;
  tasks: Task[];
  today: string;
  milestones: SectionState<Milestone[]>;
  onRetry: () => void;
}

const MILESTONE_STYLE: Record<TimelineMilestone["state"], { dot: string; icon: string; text: string }> = {
  done: { dot: "bg-emerald-500 text-background-50", icon: "ri-check-line", text: "text-foreground-500" },
  late: { dot: "bg-rose-500 text-background-50", icon: "ri-alarm-warning-line", text: "text-rose-700" },
  upcoming: { dot: "border border-background-400 bg-background-50 text-foreground-400", icon: "ri-flag-2-line", text: "text-foreground-700" },
};

/**
 * 일정 흐름. 단계가 있으면 단계 띠(단계별 진척률)와 그 아래 마일스톤, 단계가 없으면 마일스톤만 보인다.
 * 마일스톤은 단계와 관계없이 등록되므로 두 경우 모두 같은 타임라인을 쓴다. 둘 다 없으면 등록 안내를 둔다.
 */
export default function OverviewSchedule({ project, tasks, today, milestones, onRetry }: Props) {
  const stages = projectStages(project);
  const wbsPath = `/projects/${project.id}/wbs`;

  return (
    <section className="card" aria-labelledby="overview-schedule">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-4 py-3">
        <span className="flex items-center gap-1.5">
          <h3 id="overview-schedule" className="text-[13.5px] font-semibold text-foreground-950">
            {T.scheduleTitle}
          </h3>
          {stages.length > 0 && <InfoTip label={T.stageTipLabel} text={T.stageTip} />}
        </span>
        {milestones.phase !== "off" && (
          <Link to={wbsPath} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
            {T.scheduleOpenWbs}
            <i className="ri-arrow-right-s-line" aria-hidden="true" />
          </Link>
        )}
      </div>

      {stages.length > 0 && (
        <ol className="grid grid-cols-1 gap-2 px-4 pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {stages.map((stage, index) => {
            // 서버 프로젝트는 서버가 계산한 단계 진척률을 쓴다(데모 업무가 없어 계산하면 0%가 된다)
            const value = project.serverId !== undefined ? project.serverStageProgress?.[stage.key] ?? 0 : stageProgress(tasks, project.id, stage.key);
            const isCurrent = project.stage === stage.key && value < 100;
            const isDone = value >= 100;
            return (
              <li key={stage.key}>
                <Link
                  to={`${wbsPath}?stage=${encodeURIComponent(stage.key)}`}
                  aria-label={formatLabel(T.stageOpen, { stage: stage.label })}
                  className={`block rounded-md border px-3 py-2.5 transition hover:border-primary-300 ${isCurrent ? "border-primary-300 bg-primary-50/50" : "border-background-200"}`}
                >
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-semibold ${
                          isDone ? "bg-emerald-500 text-background-50" : isCurrent ? "bg-primary-500 text-background-50" : "bg-background-200 text-foreground-500"
                        }`}
                        aria-hidden="true"
                      >
                        {isDone ? <i className="ri-check-line" /> : index + 1}
                      </span>
                      <span className={`truncate text-[12px] font-medium ${isCurrent ? "text-primary-800" : "text-foreground-900"}`}>{stage.label}</span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold tabular-nums text-foreground-800">{value}%</span>
                  </span>
                  <ProgressBar value={value} color={isDone ? "bg-emerald-500" : "bg-primary-500"} className="mt-2" />
                  {isCurrent && <span className="mt-1.5 block text-[10px] font-medium text-primary-700">{T.stageCurrent}</span>}
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      <div className="px-4 py-3">
        {stages.length > 0 && milestones.phase !== "off" && <p className="mb-2 text-[11px] font-medium text-foreground-500">{T.milestones}</p>}
        <MilestoneBody milestones={milestones} today={today} wbsPath={wbsPath} onRetry={onRetry} />
      </div>
    </section>
  );
}

function MilestoneBody({ milestones, today, wbsPath, onRetry }: { milestones: SectionState<Milestone[]>; today: string; wbsPath: string; onRetry: () => void }) {
  if (milestones.phase === "off") return <p className="py-2 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;
  if (milestones.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (milestones.phase === "error") return <OverviewSectionStatus phase="error" message={milestones.message} onRetry={onRetry} />;
  if (milestones.phase === "forbidden") return <p className="py-2 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;

  const timeline = milestoneTimeline(milestones.data, today);
  if (timeline.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2 py-3 text-[12px] text-foreground-500">
        <i className="ri-flag-2-line text-foreground-400" aria-hidden="true" />
        {T.milestoneEmpty}
        <Link to={wbsPath} className="font-medium text-primary-600 hover:text-primary-700">
          {T.milestoneEmptyAction}
        </Link>
      </div>
    );
  }
  const { items, hidden } = visibleTimeline(timeline);
  return (
    <ol className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-0" aria-label={T.milestones}>
      {items.map((milestone, index) => {
        const style = MILESTONE_STYLE[milestone.state];
        return (
          <li key={milestone.id} className="flex min-w-0 flex-1 items-start gap-2 sm:flex-col sm:items-center sm:text-center">
            <span className="flex items-center sm:w-full">
              <span className={`hidden h-px flex-1 sm:block ${index === 0 ? "bg-transparent" : "bg-background-300"}`} aria-hidden="true" />
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${style.dot}`} aria-hidden="true">
                <i className={style.icon} />
              </span>
              <span className={`hidden h-px flex-1 sm:block ${index === items.length - 1 ? "bg-transparent" : "bg-background-300"}`} aria-hidden="true" />
            </span>
            <span className="min-w-0 sm:mt-1 sm:px-1">
              <span className={`block truncate text-[12px] font-medium ${style.text}`} title={milestone.name}>
                {milestone.name}
              </span>
              <span className="block text-[10.5px] text-foreground-500">
                {formatShort(milestone.targetDate)}
                {" · "}
                {milestone.state === "done"
                  ? T.milestoneDone
                  : milestone.state === "late" && milestone.incompleteTaskCount > 0
                    ? formatLabel(T.milestoneLate, { count: milestone.incompleteTaskCount })
                    : ddayLabel(milestone.targetDate, today)}
              </span>
            </span>
          </li>
        );
      })}
      {hidden > 0 && (
        <li className="flex shrink-0 items-center self-center px-2 text-[11px] text-foreground-500">
          <Link to={wbsPath} className="hover:text-primary-600">
            {formatLabel(T.milestoneHidden, { count: hidden })}
          </Link>
        </li>
      )}
    </ol>
  );
}
