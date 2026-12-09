import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ProgressBar from "@/components/ui/ProgressBar";
import { useAuth } from "@/features/auth/authContext";
import { MoreButton, Panel, SummaryCard } from "@/features/dashboard/components/DashboardParts";
import { useTodayAgenda, type AgendaItem } from "@/features/dashboard/hooks/useTodayAgenda";
import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { dayParts, monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { summarizeMyWork } from "@/features/dashboard/utils/myWorkDashboard";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { useServerTodos } from "@/features/mywork/hooks/useServerTodos";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";

interface MyWorkDashboardProps {
  /** 기준일(api 모드 한국 날짜, 데모 모드 데모 기준일) */
  today: string;
}

const AGENDA_SHOWN = 2;
const PROJECTS_SHOWN = 3;
const CHART = { size: 152, stroke: 22 };
const MY_WORK = "/?tab=todo";
/** 이번 주 마감은 사이드바 캘린더에서 이번 주를 표시해 연다 */
const WEEK_CALENDAR = "/calendar?focus=week";

const durationText = (item: AgendaItem) => {
  if (item.minutes === null) return T.agendaAllDay;
  const hours = Math.floor(item.minutes / 60);
  const minutes = item.minutes % 60;
  if (hours === 0) return formatLabel(T.agendaMinutes, { minutes });
  return minutes === 0 ? formatLabel(T.agendaHours, { hours }) : formatLabel(T.agendaHoursMinutes, { hours, minutes });
};

const leftTone = (days: number) => (days === 0 ? "border-danger-line bg-danger-soft text-danger" : days <= 3 ? "border-warning-line bg-warning-soft text-warning" : "border-line-strong bg-surface-subtle text-fg-secondary");

/** 완료·기한 내·지연 비율 도넛. 숫자는 옆 범례와 화면 낭독기 이름으로도 알린다(색만으로 전하지 않는다) */
function StatusDonut({ done, onTime, late, percent }: { done: number; onTime: number; late: number; percent: number }) {
  const radius = (CHART.size - CHART.stroke) / 2;
  const length = 2 * Math.PI * radius;
  const total = done + onTime + late;
  let offset = 0;
  const arcs = [
    { value: done, color: "stroke-action" },
    { value: onTime, color: "stroke-info-line" },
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
        <span className="text-[26px] font-bold tabular-nums text-fg-strong">{percent}%</span>
        <span className="text-[11.5px] text-fg-muted">{T.statusRate}</span>
      </div>
    </div>
  );
}

/**
 * 내 업무 › 현황 탭(없앤 전체 현황의 내 업무 현황, 시안). 내 업무 화면과 같은 API(내 할 일·개인 일정·캘린더·업무일지)로 그린다.
 * 데모·api 모드가 같은 화면이다(데모 모드는 데모 API가 답한다).
 */
export default function MyWorkDashboard({ today }: MyWorkDashboardProps) {
  const { mode } = useAuth();
  const navigate = useNavigate();
  const { currentUser, projects, tasks } = useDemoStore();
  const { state, reload } = useServerTodos();
  const agenda = useTodayAgenda(today);
  const summary = useMemo(() => (state.phase === "ready" ? summarizeMyWork(state.active, state.done, today) : null), [state, today]);

  const projectOf = (projectId: number | null) => (projectId === null ? undefined : findProjectByNumber(projects, projectId, mode));
  const projectName = (item: TodoItem) => (item.projectId === null ? T.personalTodo : (projectOf(item.projectId)?.name ?? formatLabel(T.projectFallback, { id: item.projectId })));
  const openItem = (item: TodoItem) => {
    if (item.source !== "task" || item.projectId === null) return navigate(MY_WORK);
    navigate(`/projects/${projectOf(item.projectId)?.id ?? item.projectId}/kanban?task=${item.id}`);
  };

  if (state.phase === "loading") {
    return (
      <p role="status" className="px-4 py-12 text-center text-sm text-fg-tertiary">
        {T.loading}
      </p>
    );
  }
  if (state.phase === "error" || !summary) {
    return (
      <div role="alert" className="px-4 py-12 text-center">
        <p className="text-sm font-medium text-fg-strong">{T.failed}</p>
        {state.phase === "error" && <p className="mt-1 text-xs text-fg-muted">{state.message}</p>}
        <button type="button" className="btn-outline mt-3" onClick={() => reload()}>
          {T.retry}
        </button>
      </div>
    );
  }

  const name = currentUser.name;
  const oldest = summary.overdue[0];
  const firstToday = summary.dueToday[0];
  const bannerTitle = oldest
    ? formatLabel(T.bannerLate, { name, count: summary.overdue.length })
    : firstToday
      ? formatLabel(T.bannerToday, { name, count: summary.dueToday.length })
      : formatLabel(T.bannerCalm, { name });
  const bannerDetail = oldest
    ? formatLabel(T.bannerLateDetail, { today: summary.dueToday.length, title: oldest.title })
    : firstToday
      ? formatLabel(T.bannerTodayDetail, { title: firstToday.title })
      : formatLabel(T.bannerCalmDetail, { count: summary.weekRemaining });
  const agendaItems = agenda.state.phase === "ready" ? agenda.state.items : [];
  const participating = summary.projectIds
    .map((id) => projectOf(id))
    .filter((project) => project !== undefined)
    .slice(0, PROJECTS_SHOWN);
  const weekFrom = summary.week[0]?.date ?? today;
  const weekTo = summary.week[summary.week.length - 1]?.date ?? today;

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface-emphasis px-6 py-5 text-fg-on-action">
        <div className="min-w-0">
          <h2 className="text-[19px] font-bold leading-7">{bannerTitle}</h2>
          <p className="mt-1 text-[13px] text-fg-on-action opacity-90">{bannerDetail}</p>
        </div>
        <Link to={oldest ? `${MY_WORK}&filter=late` : MY_WORK} className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-lg bg-surface px-5 text-[13px] font-semibold text-fg-strong hover:bg-surface-hover">
          {oldest ? T.bannerAction : T.bannerActionCalm}
        </Link>
      </section>

      {state.truncated && (
        <p role="status" className="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[12px] text-warning">
          {T.truncated}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={T.cardLate}
          value={summary.overdue.length}
          unit={T.unitItems}
          tone={summary.overdue.length > 0 ? "danger" : "default"}
          hint={oldest ? formatLabel(T.cardLateHint, { title: oldest.title, date: monthDayWeekday(oldest.dueDate ?? "") }) : T.cardLateNone}
          footer={<MoreButton label={T.linkLate} tone={summary.overdue.length > 0 ? "danger" : "default"} onClick={() => navigate(`${MY_WORK}&filter=late`)} />}
        />
        <SummaryCard
          label={T.cardToday}
          value={summary.dueToday.length}
          unit={T.unitItems}
          tone="warning"
          hint={firstToday ? formatLabel(T.cardTodayHint, { title: firstToday.title }) : T.cardTodayNone}
          footer={<MoreButton label={T.linkToday} onClick={() => navigate(`${MY_WORK}&filter=today`)} />}
        />
        <SummaryCard
          label={T.cardWeek}
          value={summary.weekRemaining}
          unit={T.unitItems}
          hint={formatLabel(T.cardWeekHint, { total: summary.weekTotal, done: summary.weekDone })}
          footer={<MoreButton label={T.linkWeek} onClick={() => navigate(WEEK_CALENDAR)} />}
        />
        <SummaryCard
          label={T.cardWorklog}
          value={agenda.state.phase === "ready" ? (agenda.state.worklogWritten ? T.cardWorklogDone : T.cardWorklogTodo) : "-"}
          hint={agenda.state.phase === "ready" ? (agenda.state.worklogWritten ? T.cardWorklogHintDone : T.cardWorklogHintTodo) : agenda.state.phase === "error" ? T.cardWorklogUnknown : T.loading}
          footer={
            <Link to="/?tab=journal" className="btn-primary flex w-full justify-center">
              {T.writeWorklog}
            </Link>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title={T.firstTitle} className="xl:col-span-2" aside={<p className="text-[11.5px] text-fg-tertiary">{T.firstOrder}</p>}>
          {summary.firstTasks.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-fg-tertiary">{T.firstEmpty}</p>
          ) : (
            <ol className="divide-y divide-line-subtle">
              {summary.firstTasks.map(({ item, lateDays }, index) => (
                <li key={item.key} className="flex items-center gap-3 py-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${index === 0 ? "bg-action text-fg-on-action" : "bg-action-soft text-fg-selected"}`} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-semibold text-fg-strong">{item.title}</span>
                      <span className="whitespace-nowrap rounded-md border border-danger-line bg-danger-soft px-1.5 py-0.5 text-[11px] font-semibold text-danger">
                        {lateDays > 0 ? formatLabel(T.lateBadge, { days: lateDays }) : T.todayBadge}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-fg-tertiary">
                      {projectName(item)} · {formatLabel(T.dueOn, { date: monthDayWeekday(item.dueDate ?? "") })}
                    </span>
                  </span>
                  <button type="button" onClick={() => openItem(item)} className={`${index === 0 ? "btn-primary" : "btn-outline"} min-w-[96px] shrink-0 justify-center`}>
                    {item.source === "task" ? T.openTask : T.openTodo}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title={T.statusTitle} aside={<p className="text-[11.5px] text-fg-tertiary">{formatLabel(T.statusBasis, { count: summary.status.total })}</p>}>
          <div className="flex flex-wrap items-center gap-6">
            <StatusDonut done={summary.status.done} onTime={summary.status.onTime} late={summary.status.late} percent={summary.status.percent} />
            <dl className="min-w-[150px] flex-1 space-y-3 text-[13px]">
              {[
                { label: T.statusDone, value: summary.status.done, dot: "bg-action", text: "text-fg-strong" },
                { label: T.statusOnTime, value: summary.status.onTime, dot: "bg-info-line", text: "text-fg-strong" },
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
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title={T.upcomingTitle} className="xl:col-span-2" aside={<MoreButton label={T.upcomingLink} onClick={() => navigate(MY_WORK)} />}>
          {summary.upcoming.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-fg-tertiary">{T.upcomingEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead className="bg-surface-subtle text-[11.5px] text-fg-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colTask}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colProject}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colDue}</th>
                    <th scope="col" className="px-3 py-2 text-center font-medium">{T.colLeft}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {summary.upcoming.map(({ item, daysLeft }) => (
                    <tr key={item.key}>
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => openItem(item)} className="cursor-pointer text-left font-medium text-fg-strong hover:underline">
                          {item.title}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-fg-secondary">{projectName(item)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-fg-secondary">{monthDayWeekday(item.dueDate ?? "")}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`inline-flex min-w-14 justify-center rounded-md border px-2 py-0.5 text-[11.5px] font-semibold ${leftTone(daysLeft)}`}>
                          {daysLeft === 0 ? T.dDay : formatLabel(T.dLeft, { days: daysLeft })}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title={T.weekTitle}
          aside={
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] text-fg-tertiary">{formatLabel(T.weekRange, { from: monthDayWeekday(weekFrom), to: monthDayWeekday(weekTo) })}</span>
              <MoreButton label={T.weekCalendar} onClick={() => navigate(WEEK_CALENDAR)} />
            </span>
          }
        >
          <ol className="grid grid-cols-7 gap-1.5">
            {summary.week.map((day) => {
              const parts = dayParts(day.date);
              return (
                <li
                  key={day.date}
                  aria-label={formatLabel(T.weekDayLabel, { date: monthDayWeekday(day.date), count: day.count })}
                  aria-current={day.isToday ? "date" : undefined}
                  className={`flex flex-col items-center rounded-lg border py-2 text-center ${day.isToday ? "border-line-focus bg-action-soft" : "border-line bg-surface-subtle"}`}
                >
                  <span className="text-[11px] text-fg-tertiary" aria-hidden="true">{parts.weekday}</span>
                  <span className="text-[15px] font-bold tabular-nums text-fg-strong" aria-hidden="true">{parts.day}</span>
                  <span className={`mt-1 text-[11px] font-semibold tabular-nums ${day.count > 0 ? "text-fg-link" : "text-fg-subtle"}`} aria-hidden="true">
                    {formatLabel(T.weekDayCount, { count: day.count })}
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-[14px] font-semibold text-fg-strong">{formatLabel(T.agendaTitle, { count: agendaItems.length })}</h4>
              <MoreButton
                label={agendaItems.length > AGENDA_SHOWN ? formatLabel(T.agendaMore, { count: agendaItems.length - AGENDA_SHOWN }) : T.agendaOpen}
                onClick={() => navigate(`/?tab=calendar&date=${today}`)}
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
              <p className="text-[12px] text-fg-tertiary">{T.agendaEmpty}</p>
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
      </div>

      <Panel title={T.projectsTitle}>
        {participating.length === 0 ? (
          <p className="text-[12px] text-fg-tertiary">{T.projectsEmpty}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-3">
            {participating.map((project) => {
              const progress = displayProjectProgress(tasks, project);
              return (
                <li key={project.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                    <Link to={`/projects/${project.id}`} className="truncate text-fg hover:underline">
                      {project.name}
                    </Link>
                    <span className="font-bold tabular-nums text-fg-strong">{progress === null ? "-" : `${progress}%`}</span>
                  </div>
                  <ProgressBar value={progress} size="md" color="bg-action" />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
