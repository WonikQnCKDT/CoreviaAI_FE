import { Link } from "react-router-dom";
import InfoTip from "@/components/ui/InfoTip";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { AGENDA_DAYS, type AgendaItem, type AgendaKind } from "@/features/project/utils/overviewRules";
import { stageProgress } from "@/features/task/utils/taskTree";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort, weekdayOf } from "@/utils/date";
import { projectStages } from "@/utils/stages";
import type { Project, Task } from "@/types";

interface Props {
  project: Project;
  tasks: Task[];
  today: string;
  agenda: SectionState<AgendaItem[]>;
  /** 캘린더만 실패했을 때 안내(마일스톤·마감은 보인다). 없으면 null */
  calendarError: string | null;
  calendarOn: boolean;
  onRetry: () => void;
  onRetryCalendar: () => void;
}

/** 개요에 보일 항목 수. 나머지는 캘린더·간트에서 */
export const AGENDA_ROWS = 6;

const KIND_STYLE: Record<AgendaKind, { icon: string; label: string }> = {
  milestone: { icon: "ri-flag-2-line bg-primary-50 text-primary-600", label: T.kindMilestone },
  event: { icon: "ri-calendar-event-line bg-violet-50 text-violet-600", label: T.kindEvent },
  task: { icon: "ri-checkbox-blank-circle-line bg-background-100 text-foreground-500", label: T.kindTask },
};

/**
 * ③ 다가오는 것: 단계 띠(단계가 있을 때 한 줄)와 앞으로 2주 안의 마일스톤·캘린더 일정·업무 마감을 날짜순으로.
 * 지난 마일스톤 중 미완료 업무가 남은 것은 맨 앞에 붉게 둔다.
 */
export default function OverviewUpcoming({ project, tasks, today, agenda, calendarError, calendarOn, onRetry, onRetryCalendar }: Props) {
  const stages = projectStages(project);
  return (
    <section className="card flex flex-col" aria-labelledby="overview-upcoming">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
        <h3 id="overview-upcoming" className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground-950">
          {T.upcomingTitle}
          <span className="text-[11px] font-normal text-foreground-500">{formatLabel(T.upcomingRange, { days: AGENDA_DAYS })}</span>
        </h3>
      </div>

      {stages.length > 0 && (
        <div className="flex items-center gap-1.5 border-b border-background-200 px-4 py-2">
          <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-foreground-500">
            {T.stages}
            <InfoTip label={T.stageTipLabel} text={T.stageTip} />
          </span>
          <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-1" aria-label={T.stages}>
            {stages.map((stage) => {
              // 서버 프로젝트는 서버가 계산한 단계 진척률을 쓴다(데모 업무가 없어 계산하면 0%가 된다)
              const value = project.serverId !== undefined ? project.serverStageProgress?.[stage.key] ?? 0 : stageProgress(tasks, project.id, stage.key);
              const isDone = value >= 100;
              const isCurrent = project.stage === stage.key && !isDone;
              return (
                <li key={stage.key} className="flex items-center">
                  <Link
                    to={`/projects/${project.id}/wbs?stage=${encodeURIComponent(stage.key)}`}
                    aria-label={formatLabel(T.stageOpen, { stage: stage.label })}
                    aria-current={isCurrent ? "step" : undefined}
                    title={isCurrent ? T.stageCurrent : undefined}
                    className={`flex min-h-[24px] items-center gap-1 rounded-full border px-2 text-[11px] ${
                      isCurrent ? "border-primary-300 bg-primary-50 font-semibold text-primary-800" : isDone ? "border-emerald-200 text-emerald-800" : "border-background-200 text-foreground-600"
                    } hover:border-primary-300`}
                  >
                    {isDone && <i className="ri-check-line" aria-hidden="true" />}
                    {stage.label}
                    <span className="tabular-nums">{value}%</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <Body project={project} today={today} agenda={agenda} onRetry={onRetry} />

      {calendarError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-t border-background-200 px-4 py-2 text-[11px] text-amber-800">
          <i className="ri-error-warning-line" aria-hidden="true" />
          <span className="flex-1">{T.calendarError}</span>
          <button type="button" className="font-medium text-primary-600 hover:text-primary-700" onClick={onRetryCalendar}>
            {T.retry}
          </button>
        </div>
      )}

      {agenda.phase === "ready" && (
        <div className="flex items-center justify-between gap-2 border-t border-background-200 px-4 py-2 text-[11.5px]">
          <span className="text-foreground-500">{agenda.data.length > AGENDA_ROWS ? formatLabel(T.upcomingMore, { count: agenda.data.length - AGENDA_ROWS }) : ""}</span>
          <span className="flex items-center gap-3">
            {calendarOn && (
              <Link to={`/projects/${project.id}/calendar`} className="font-medium text-primary-600 hover:text-primary-700">
                {T.upcomingOpenCalendar}
              </Link>
            )}
            <Link to={`/projects/${project.id}/gantt`} className="font-medium text-primary-600 hover:text-primary-700">
              {T.upcomingOpenWbs}
              <i className="ri-arrow-right-s-line" aria-hidden="true" />
            </Link>
          </span>
        </div>
      )}
    </section>
  );
}

function Body({ project, today, agenda, onRetry }: { project: Project; today: string; agenda: SectionState<AgendaItem[]>; onRetry: () => void }) {
  if (agenda.phase === "off" || agenda.phase === "forbidden") return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;
  if (agenda.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (agenda.phase === "error") return <OverviewSectionStatus phase="error" message={agenda.message} onRetry={onRetry} />;
  if (agenda.data.length === 0) return <p className="flex-1 px-4 py-8 text-center text-[12px] text-foreground-500">{formatLabel(T.upcomingEmpty, { days: AGENDA_DAYS })}</p>;

  const targetOf = (item: AgendaItem) =>
    item.kind === "task" ? `/projects/${project.id}/kanban?task=${item.taskId}` : item.kind === "event" ? `/projects/${project.id}/calendar` : `/projects/${project.id}/gantt`;

  return (
    <ul className="flex-1 divide-y divide-background-200" aria-label={T.upcomingTitle}>
      {agenda.data.slice(0, AGENDA_ROWS).map((item) => {
        const style = KIND_STYLE[item.kind];
        return (
          <li key={item.key}>
            <Link to={targetOf(item)} className="flex items-center gap-2.5 px-4 py-2 hover:bg-background-100">
              <span className={`w-[58px] shrink-0 text-[11.5px] tabular-nums ${item.late ? "font-semibold text-rose-600" : item.date === today ? "font-semibold text-primary-700" : "text-foreground-600"}`}>
                {item.date === today ? T.upcomingToday : `${formatShort(item.date)} (${weekdayOf(item.date)})`}
              </span>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${item.late ? "ri-alarm-warning-line bg-rose-50 text-rose-600" : style.icon}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[12.5px] font-medium ${item.late ? "text-rose-700" : "text-foreground-900"}`}>{item.title}</span>
                {item.late && <span className="block text-[10.5px] text-rose-600">{T.milestoneLateText}</span>}
              </span>
              <span className="shrink-0 text-[10.5px] text-foreground-500">
                {item.kind === "event" ? item.time ?? T.upcomingAllDay : style.label}
                {item.kind === "event" && <span className="sr-only"> {style.label}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
