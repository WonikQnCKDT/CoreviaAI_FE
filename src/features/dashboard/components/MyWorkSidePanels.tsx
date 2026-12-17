import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import ProgressBar from "@/components/ui/ProgressBar";
import { useAuth } from "@/features/auth/authContext";
import { MoreButton, Panel } from "@/features/dashboard/components/DashboardParts";
import { useProjectAiRisks } from "@/features/dashboard/hooks/useProjectAiRisks";
import { AGENDA_LOOKAHEAD_DAYS, useTodayAgenda, type AgendaItem } from "@/features/dashboard/hooks/useTodayAgenda";
import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { dayParts, isWeekend, monthDayWeekday } from "@/features/dashboard/utils/dateText";
import type { MyWorkSummary } from "@/features/dashboard/utils/myWorkDashboard";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { RiskScoreCell } from "@/features/risk/components/ProjectRiskCells";
import { RISK_BRIEF_TEXT } from "@/features/risk/i18n/ko";
import { fmt } from "@/features/risk/utils/riskFormat";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";

interface Props {
  summary: MyWorkSummary;
  /** 기준일(api 모드 한국 날짜, 데모 모드 데모 기준일) */
  today: string;
  /** 같은 화면의 업무일지 탭을 연다 */
  onOpenJournal: () => void;
  /** '이번 주' 패널 위쪽에 둘 내 공수. 없으면 요일별 마감만 보인다 */
  weekLoad?: ReactNode;
}

const AGENDA_SHOWN = 2;
const PROJECTS_SHOWN = 3;
const CHART = { size: 132, stroke: 20 };
/** 이번 주 마감은 사이드바 캘린더에서 이번 주를 표시해 연다 */
const WEEK_CALENDAR = "/calendar?focus=week";

const durationText = (item: AgendaItem) => {
  if (item.minutes === null) return T.agendaAllDay;
  const hours = Math.floor(item.minutes / 60);
  const minutes = item.minutes % 60;
  if (hours === 0) return formatLabel(T.agendaMinutes, { minutes });
  return minutes === 0 ? formatLabel(T.agendaHours, { hours }) : formatLabel(T.agendaHoursMinutes, { hours, minutes });
};

/** 완료·기한 내·지연 비율 도넛. 색은 위 요약 카드와 맞춘다(완료 초록·지연 빨강). 숫자는 옆 범례와 화면 낭독기 이름으로도 알린다(색만으로 전하지 않는다) */
function StatusDonut({ done, onTime, late, percent }: { done: number; onTime: number; late: number; percent: number }) {
  const radius = (CHART.size - CHART.stroke) / 2;
  const length = 2 * Math.PI * radius;
  const total = done + onTime + late;
  let offset = 0;
  const arcs = [
    { value: done, color: "stroke-success" },
    { value: onTime, color: "stroke-action" },
    { value: late, color: "stroke-danger" },
  ].map((arc) => {
    const size = total === 0 ? 0 : (arc.value / total) * length;
    const item = { ...arc, size, offset };
    offset += size;
    return item;
  });
  return (
    <div role="img" aria-label={formatLabel(T.statusChart, { done, onTime, late, percent })} className="relative shrink-0" style={{ width: CHART.size, height: CHART.size }}>
      <svg width={CHART.size} height={CHART.size} viewBox={`0 0 ${CHART.size} ${CHART.size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={CHART.size / 2} cy={CHART.size / 2} r={radius} fill="none" strokeWidth={CHART.stroke} className="stroke-line-subtle" />
        {arcs.map((arc, index) =>
          arc.size > 0 ? (
            <circle
              key={index}
              cx={CHART.size / 2}
              cy={CHART.size / 2}
              r={radius}
              fill="none"
              strokeWidth={CHART.stroke}
              className={arc.color}
              strokeDasharray={`${arc.size} ${length - arc.size}`}
              strokeDashoffset={-arc.offset}
            />
          ) : null,
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-[24px] font-bold tabular-nums text-fg-strong">{percent}%</span>
        <span className="text-[11.5px] text-fg-muted">{T.statusRate}</span>
      </div>
    </div>
  );
}

/**
 * 내 업무 › 할 일 탭의 옆 영역(2026-12-12 현황·할 일 통합). 목록에 없는 정보만 둔다:
 * 오늘 업무일지·일정(없으면 다음 일정), 내 업무 상태, 이번 주 마감, 참여 프로젝트. 좁은 화면에서는 목록 아래로 내려간다.
 * 할 일이 하나도 없으면 그릴 것이 없는 상태·이번 주 마감은 숨기고, 이번 주 마감만 0건이면 7칸 대신 한 줄로 알린다.
 */
export default function MyWorkSidePanels({ summary, today, onOpenJournal, weekLoad }: Props) {
  const { mode } = useAuth();
  const navigate = useNavigate();
  const { projects, tasks } = useDemoStore();
  const agenda = useTodayAgenda(today);
  const hasItems = summary.status.total > 0;
  const agendaItems = agenda.state.phase === "ready" ? agenda.state.items : [];
  const nextItem = agenda.state.phase === "ready" ? agenda.state.next : null;
  const weekend = isWeekend(today);
  // 참여 프로젝트의 이름·최신 AI 리스크 점수(프로젝트 목록과 같은 응답). 받는 중·실패면 점수 칸이 그 상태를 알린다
  const aiRisks = useProjectAiRisks(summary.projectIds.length > 0);
  // 화면 저장소에 있으면 진척률까지, 없으면(api 모드에서 목록 화면에 들르기 전) 목록 응답의 이름과 점수만 보인다
  const participating = summary.projectIds
    .map((number) => {
      const project = findProjectByNumber(projects, number, mode);
      const listed = aiRisks.phase === "ready" ? aiRisks.projects.get(number) : undefined;
      return {
        number,
        name: project?.name ?? listed?.name,
        href: `/projects/${project?.id ?? number}`,
        progress: project ? displayProjectProgress(tasks, project) : undefined,
        risk: listed?.risk,
      };
    })
    .filter((entry) => entry.name !== undefined)
    .slice(0, PROJECTS_SHOWN);
  const weekFrom = summary.week[0]?.date ?? today;
  const weekTo = summary.week[summary.week.length - 1]?.date ?? today;
  const written = agenda.state.phase === "ready" && agenda.state.worklogWritten;
  // 주말에는 미작성이어도 재촉하지 않는다. 버튼은 보조 버튼으로 두어 위쪽 [할 일 추가]와 강조가 겹치지 않게 한다
  const worklog =
    agenda.state.phase === "ready"
      ? { value: written ? T.cardWorklogDone : T.cardWorklogTodo, hint: written ? T.cardWorklogHintDone : weekend ? T.cardWorklogHintWeekend : T.cardWorklogHintTodo }
      : { value: "-", hint: agenda.state.phase === "error" ? T.cardWorklogUnknown : T.loading };
  const calendarDate = agendaItems.length === 0 && nextItem ? nextItem.date : today;

  return (
    <div className="space-y-4">
      <Panel title={T.todayTitle}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-fg-strong">
              {T.cardWorklog} · {worklog.value}
            </p>
            <p className="mt-0.5 text-[12px] text-fg-muted">{worklog.hint}</p>
          </div>
          <button type="button" className="btn-outline shrink-0" onClick={onOpenJournal}>
            {written ? T.viewWorklog : T.writeWorklog}
          </button>
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-[14px] font-semibold text-fg-strong">{agendaItems.length > 0 ? formatLabel(T.agendaTitle, { count: agendaItems.length }) : T.agendaTitleNone}</h4>
            <MoreButton
              label={agendaItems.length > AGENDA_SHOWN ? formatLabel(T.agendaMore, { count: agendaItems.length - AGENDA_SHOWN }) : T.agendaOpen}
              onClick={() => navigate(`/calendar?date=${calendarDate}`)}
            />
          </div>
          {agenda.state.phase === "loading" ? (
            <p role="status" className="text-[12px] text-fg-tertiary">{T.loading}</p>
          ) : agenda.state.phase === "error" ? (
            <p role="alert" className="flex items-center gap-2 text-[12px] text-danger">
              {T.agendaFailed}
              <button type="button" className="cursor-pointer underline" onClick={agenda.reload}>
                {T.retry}
              </button>
            </p>
          ) : agendaItems.length === 0 ? (
            <div className="space-y-2">
              <p className="text-[12px] text-fg-tertiary">{weekend ? T.agendaEmptyWeekend : T.agendaEmpty}</p>
              {nextItem ? (
                <p className="flex items-center gap-2 rounded-lg bg-surface-subtle px-3 py-2 text-[13px]">
                  <span className="shrink-0 text-[11.5px] font-semibold text-fg-link">{T.agendaNext}</span>
                  <span className="shrink-0 tabular-nums text-fg-secondary">
                    {monthDayWeekday(nextItem.date)} {nextItem.time ?? T.agendaAllDay}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-fg-strong" title={nextItem.title}>{nextItem.title}</span>
                </p>
              ) : (
                <p className="text-[12px] text-fg-tertiary">{formatLabel(T.agendaNoUpcoming, { days: AGENDA_LOOKAHEAD_DAYS })}</p>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {agendaItems.slice(0, AGENDA_SHOWN).map((item) => (
                <li key={item.key} className="flex items-center gap-3 text-[13px]">
                  <span className="w-12 shrink-0 font-bold tabular-nums text-fg-strong">{item.time ?? T.agendaAllDay}</span>
                  <span className="min-w-0 flex-1 truncate text-fg-strong">{item.title}</span>
                  <span className="shrink-0 text-[11.5px] text-fg-tertiary">{durationText(item)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {hasItems && (
      <Panel title={T.statusTitle} aside={<p className="text-[11.5px] text-fg-tertiary">{formatLabel(T.statusBasis, { count: summary.status.total })}</p>}>
        <div className="flex flex-wrap items-center gap-5">
          <StatusDonut done={summary.status.done} onTime={summary.status.onTime} late={summary.status.late} percent={summary.status.percent} />
          <dl className="min-w-[130px] flex-1 space-y-3 text-[13px]">
            {[
              { label: T.statusDone, value: summary.status.done, dot: "bg-success", text: "text-fg-strong" },
              { label: T.statusOnTime, value: summary.status.onTime, dot: "bg-action", text: "text-fg-strong" },
              { label: T.statusLate, value: summary.status.late, dot: "bg-danger", text: "text-danger" },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-fg-secondary">
                  <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} aria-hidden="true" />
                  {row.label}
                </dt>
                <dd className={`font-bold tabular-nums ${row.text}`}>
                  {row.value}
                  {T.unitItems}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {summary.status.noDue > 0 && <p className="mt-3 text-[11.5px] text-fg-tertiary">{formatLabel(T.statusNoDue, { count: summary.status.noDue })}</p>}
      </Panel>
      )}

      {(hasItems || weekLoad) && (
      <Panel title={T.weekTitle} aside={<MoreButton label={T.weekCalendar} onClick={() => navigate(WEEK_CALENDAR)} />}>
        {weekLoad && <div className={hasItems ? "mb-4 border-b border-line pb-4" : undefined}>{weekLoad}</div>}
        {hasItems && weekLoad && <h4 className="mb-2 text-[14px] font-semibold text-fg-strong">{T.weekDueHeading}</h4>}
        {!hasItems ? null : summary.weekTotal === 0 ? (
          <p className="text-[12px] text-fg-tertiary">{T.weekEmpty}</p>
        ) : (
        <>
        <p className="mb-2 text-[11.5px] text-fg-tertiary">
          {formatLabel(T.weekRange, { from: monthDayWeekday(weekFrom), to: monthDayWeekday(weekTo) })} · {formatLabel(T.cardWeekHint, { total: summary.weekTotal, done: summary.weekDone })}
        </p>
        <ol className="grid grid-cols-7 gap-1">
          {summary.week.map((day) => {
            const parts = dayParts(day.date);
            return (
              <li
                key={day.date}
                aria-label={formatLabel(T.weekDayLabel, { date: monthDayWeekday(day.date), count: day.count })}
                aria-current={day.isToday ? "date" : undefined}
                className={`flex flex-col items-center rounded-lg border py-1.5 text-center ${day.isToday ? "border-line-focus bg-action-soft" : "border-line bg-surface-subtle"}`}
              >
                <span className="text-[11px] text-fg-tertiary" aria-hidden="true">{parts.weekday}</span>
                <span className="text-[14px] font-bold tabular-nums text-fg-strong" aria-hidden="true">{parts.day}</span>
                <span className={`mt-0.5 text-[11px] font-semibold tabular-nums ${day.count > 0 ? "text-fg-link" : "text-fg-subtle"}`} aria-hidden="true">
                  {formatLabel(T.weekDayCount, { count: day.count })}
                </span>
              </li>
            );
          })}
        </ol>
        </>
        )}
      </Panel>
      )}

      <Panel title={T.projectsTitle}>
        {participating.length === 0 ? (
          // 참여 프로젝트 번호는 있는데 이름을 아직 모르면(목록을 받는 중·실패) '없음'으로 보이지 않는다
          summary.projectIds.length > 0 && aiRisks.phase === "loading" ? (
            <p role="status" className="text-[12px] text-fg-tertiary">{T.projectsLoading}</p>
          ) : summary.projectIds.length > 0 && aiRisks.phase === "failed" ? (
            <p role="alert" className="text-[12px] text-danger">{T.projectsFailed}</p>
          ) : (
            <p className="text-[12px] text-fg-tertiary">{T.projectsEmpty}</p>
          )
        ) : (
          <ul className="space-y-3">
            {participating.map(({ number, name, href, progress, risk }) => {
              return (
                <li key={number}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                    <Link to={href} className="truncate text-fg hover:underline">
                      {name}
                    </Link>
                    {progress !== undefined && <span className="font-bold tabular-nums text-fg-strong">{progress === null ? "-" : `${progress}%`}</span>}
                  </div>
                  {progress !== undefined && <ProgressBar value={progress} size="md" color="bg-action" />}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-fg-muted">
                    <span>{RISK_BRIEF_TEXT.colScore}</span>
                    <RiskScoreCell state={aiRisks.phase} risk={risk} />
                    {risk && risk.summary.projectDelayDays > 0 && (
                      <span className="font-medium text-danger">{formatLabel(RISK_BRIEF_TEXT.endDelay, { days: fmt(risk.summary.projectDelayDays) })}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
