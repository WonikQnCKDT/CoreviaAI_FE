import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ProgressBar from "@/components/ui/ProgressBar";
import { useAuth } from "@/features/auth/authContext";
import { MoreButton, Panel, SummaryCard } from "@/features/dashboard/components/DashboardParts";
import { useProjectSchedules, SCHEDULE_PROJECT_MAX } from "@/features/dashboard/hooks/useProjectSchedules";
import { PROJECT_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { monthDay, monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { deptRows, overloadByDept, scheduleRisks, SCHEDULE_WINDOW_DAYS, upcomingMilestones, type ScheduleRisk } from "@/features/dashboard/utils/projectDashboard";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { formatLabel } from "@/shared/i18n/store";
import type { Project } from "@/types";
import { addDays } from "@/utils/date";

interface ProjectDashboardProps {
  /** 볼 수 있는 프로젝트와 진척률(모르면 null). 필터와 관계없이 전체 기준 */
  projects: { project: Project; progress: number | null }[];
  /** 기준일(api 모드 실제 오늘, 데모 모드 데모 기준일) */
  today: string;
  /** "전체 목록 보기": 아래 프로젝트 표로 내려간다 */
  onShowList: () => void;
}

const DEFAULT_THRESHOLD = 120;
const SECTION = { risk: "dashboard-risk", upcoming: "dashboard-upcoming", dept: "dashboard-dept" } as const;
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

const stateBadge = (risk: ScheduleRisk) => {
  const days = Math.abs(risk.milestone.dDay ?? 0);
  if (risk.kind === "overdue") return { text: formatLabel(T.stateOverdue, { days }), tone: "border-rose-200 bg-rose-50 text-rose-700" };
  if (days === 0) return { text: T.stateToday, tone: "border-amber-200 bg-amber-50 text-amber-800" };
  return { text: formatLabel(T.stateSoon, { days }), tone: "border-amber-200 bg-amber-50 text-amber-800" };
};

const ddayTone = (days: number) => (days <= 3 ? "bg-amber-50 text-amber-800" : "bg-primary-50 text-primary-800");

/**
 * 전체 현황 › 프로젝트 현황(시안). 진행 중 프로젝트의 마일스톤·업무 과부하를 프로젝트마다 받아(서버 집계 API 없음)
 * 주요 일정 위험, 다가오는 일정, 부서별 현황, 부서별 업무 편중을 보인다. 데모·api 모드가 같은 API 경로를 쓴다.
 */
export default function ProjectDashboard({ projects, today, onShowList }: ProjectDashboardProps) {
  const { mode } = useAuth();
  const navigate = useNavigate();
  const ongoing = useMemo(() => projects.filter(({ project }) => project.status !== "done"), [projects]);
  const targets = useMemo(
    () => ongoing.map(({ project }) => ({ id: project.id, name: project.name, dept: project.dept, number: projectNumberOf(project, mode) })),
    [ongoing, mode],
  );
  const { state, reload } = useProjectSchedules(targets);
  const schedules = useMemo(() => (state.phase === "ready" ? state.schedules : []), [state]);
  const risks = useMemo(() => scheduleRisks(schedules), [schedules]);
  const upcoming = useMemo(() => upcomingMilestones(schedules), [schedules]);
  const overload = useMemo(() => overloadByDept(schedules), [schedules]);
  const rows = useMemo(() => deptRows(ongoing.map(({ project, progress }) => ({ id: project.id, dept: project.dept, progress })), schedules, risks), [ongoing, schedules, risks]);
  const threshold = schedules.find((schedule) => schedule.overload?.scope === "departments")?.overload?.thresholdPercent || DEFAULT_THRESHOLD;
  const loading = state.phase === "loading";
  const overdueCount = risks.filter((risk) => risk.kind === "overdue").length;
  const delayedTotal = rows.reduce((sum, row) => sum + row.delayedMilestones, 0);
  const topRisk = risks[0];
  const topOverload = overload.rows[0];
  const maxOverload = Math.max(1, ...overload.rows.map((row) => row.projects));
  const pending = loading ? "…" : undefined;

  const bannerTitle =
    ongoing.length === 0 ? T.bannerEmpty : risks.length > 0 ? formatLabel(T.bannerRisk, { total: ongoing.length, risk: risks.length }) : formatLabel(T.bannerCalm, { total: ongoing.length });
  const bannerDetail = loading
    ? T.loadingSchedules
    : topRisk
      ? formatLabel(topRisk.kind === "overdue" ? T.bannerOverdueDetail : T.bannerSoonDetail, {
          project: topRisk.name,
          milestone: topRisk.milestone.name,
          days: Math.abs(topRisk.milestone.dDay ?? 0),
          count: topRisk.milestone.incompleteTaskCount,
        })
      : ongoing.length > 0
        ? formatLabel(T.bannerCalmDetail, { count: upcoming.length })
        : "";

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-primary-900 px-6 py-5 text-white">
        <div className="min-w-0">
          <h2 className="text-[19px] font-bold leading-7">{bannerTitle}</h2>
          {bannerDetail && <p className="mt-1 text-[13px] text-white/85">{bannerDetail}</p>}
        </div>
        {topRisk && (
          <button type="button" onClick={() => navigate(`/projects/${topRisk.id}`)} className="min-h-10 shrink-0 cursor-pointer rounded-lg bg-white px-5 text-[13px] font-semibold text-primary-900 hover:bg-primary-50">
            {T.bannerAction}
          </button>
        )}
      </section>

      {state.phase === "ready" && (state.failed > 0 || state.truncated) && (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          <i className="ri-error-warning-line" aria-hidden="true" />
          {state.failed > 0 && <span>{formatLabel(T.partialFailed, { count: state.failed })}</span>}
          {state.truncated && <span>{formatLabel(T.truncated, { count: SCHEDULE_PROJECT_MAX })}</span>}
          {state.failed > 0 && (
            <button type="button" className="cursor-pointer font-semibold underline" onClick={reload}>
              {T.retry}
            </button>
          )}
        </p>
      )}
      {loading && (
        <p role="status" className="sr-only">
          {T.loadingSchedules}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={T.cardOngoing}
          value={ongoing.length}
          unit={T.unitProjects}
          hint={formatLabel(T.cardOngoingHint, { depts: new Set(ongoing.map(({ project }) => project.dept)).size, delayed: pending ?? delayedTotal })}
          footer={<MoreButton label={T.linkAll} onClick={onShowList} />}
        />
        <SummaryCard
          label={T.cardRisk}
          value={pending ?? risks.length}
          unit={pending ? undefined : T.unitProjects}
          tone="danger"
          hint={formatLabel(T.cardRiskHint, { overdue: pending ?? overdueCount, soon: pending ?? risks.length - overdueCount })}
          footer={<MoreButton label={T.linkRisk} tone="danger" onClick={() => scrollTo(SECTION.risk)} />}
        />
        <SummaryCard
          label={T.cardOverload}
          value={pending ?? (overload.available ? overload.rows.length : "-")}
          unit={pending || !overload.available ? undefined : T.unitDepts}
          tone="accent"
          hint={loading ? T.loadingSchedules : !overload.available ? T.cardOverloadUnavailable : topOverload ? formatLabel(T.cardOverloadHint, { name: topOverload.name, count: topOverload.projects }) : T.cardOverloadNone}
          footer={<MoreButton label={T.linkDept} onClick={() => scrollTo(SECTION.dept)} />}
        />
        <SummaryCard
          label={T.cardUpcoming}
          value={pending ?? upcoming.length}
          unit={pending ? undefined : T.unitItems}
          hint={formatLabel(T.cardUpcomingHint, { from: monthDay(today), to: monthDay(addDays(today, SCHEDULE_WINDOW_DAYS)) })}
          footer={<MoreButton label={T.linkUpcoming} onClick={() => scrollTo(SECTION.upcoming)} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel id={SECTION.risk} title={T.riskTitle} className="xl:col-span-2" aside={<p className="text-[11px] text-foreground-500">{T.riskRule}</p>}>
          {loading ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.loadingSchedules}</p>
          ) : risks.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.riskEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[12.5px]">
                <thead className="bg-background-100 text-[11.5px] text-foreground-600">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colState}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colProject}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colMilestone}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colTarget}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colReason}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-background-200">
                  {risks.map((risk) => {
                    const badge = stateBadge(risk);
                    return (
                      <tr key={`${risk.id}-${risk.milestone.id}`}>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[11.5px] font-semibold ${badge.tone}`}>{badge.text}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/projects/${risk.id}`} className="font-semibold text-foreground-950 hover:underline">
                            {risk.name}
                          </Link>
                          <p className="text-[11.5px] text-foreground-500">{risk.dept}</p>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-foreground-900">{risk.milestone.name}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-foreground-800">{monthDayWeekday(risk.milestone.targetDate)}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-foreground-900">{risk.kind === "overdue" ? T.reasonOverdue : T.reasonSoon}</p>
                          <p className="text-[11.5px] text-foreground-600">{formatLabel(T.reasonDetail, { linked: risk.milestone.linkedTaskCount, count: risk.milestone.incompleteTaskCount })}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel id={SECTION.upcoming} title={T.upcomingTitle} aside={<p className="text-[11.5px] text-foreground-500">{T.upcomingRange}</p>}>
          {loading ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.loadingSchedules}</p>
          ) : upcoming.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.upcomingEmpty}</p>
          ) : (
            <ul className="divide-y divide-background-200">
              {upcoming.map((item) => {
                const days = item.milestone.dDay ?? 0;
                return (
                  <li key={`${item.id}-${item.milestone.id}`} className="flex items-center gap-3 py-2">
                    <span className={`w-12 shrink-0 rounded-md py-1 text-center text-[11.5px] font-semibold ${ddayTone(days)}`}>{days === 0 ? "D-Day" : `D-${days}`}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-foreground-950">{item.milestone.name}</span>
                      <Link to={`/projects/${item.id}`} className="block truncate text-[11.5px] text-foreground-500 hover:underline">
                        {item.name}
                      </Link>
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-foreground-700">{monthDayWeekday(item.milestone.targetDate)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel id={SECTION.dept} title={T.deptTitle} className="xl:col-span-2" aside={<MoreButton label={T.linkAll} onClick={onShowList} />}>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.deptEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[12.5px]">
                <thead className="bg-background-100 text-[11.5px] text-foreground-600">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colDept}</th>
                    <th scope="col" className="px-3 py-2 text-center font-medium">{T.colOngoing}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{T.colAverage}</th>
                    <th scope="col" className="px-3 py-2 text-center font-medium">{T.colRisk}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{T.colDelayed}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-background-200">
                  {rows.map((row) => (
                    <tr key={row.dept}>
                      <th scope="row" className="px-3 py-2.5 font-semibold text-foreground-950">{row.dept}</th>
                      <td className="px-3 py-2.5 text-center tabular-nums text-foreground-700">{row.ongoing}{T.unitProjects}</td>
                      <td className="w-[38%] px-3 py-2.5">
                        <ProgressBar value={row.averageProgress} showLabel />
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums font-semibold text-foreground-900">{loading ? "…" : row.riskProjects > 0 ? `${row.riskProjects}${T.unitProjects}` : T.none}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-foreground-700">{loading ? "…" : row.delayedMilestones > 0 ? `${row.delayedMilestones}${T.unitItems}` : T.none}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title={T.overloadTitle}>
          {loading ? (
            <p className="py-6 text-center text-[12px] text-foreground-500">{T.loadingSchedules}</p>
          ) : !overload.available ? (
            <p className="py-4 text-[12px] leading-5 text-foreground-600">{T.overloadUnavailable}</p>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-md bg-background-100 px-3 py-2 text-[11.5px] text-foreground-600">
                <span>{T.colOverloadDept}</span>
                <span>{formatLabel(T.colOverloadCount, { threshold })}</span>
              </div>
              {overload.rows.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-foreground-500">{T.overloadEmpty}</p>
              ) : (
                <ul className="divide-y divide-background-200">
                  {overload.rows.map((row) => (
                    <li key={row.name} className="flex items-center gap-3 py-3">
                      <span className="w-24 shrink-0 truncate text-[12.5px] font-semibold text-foreground-950">{row.name}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-background-300" aria-hidden="true">
                        <span className="block h-full rounded-full bg-orange-500" style={{ width: `${Math.round((row.projects / maxOverload) * 100)}%` }} />
                      </span>
                      <span className="w-10 shrink-0 text-right text-[12.5px] font-bold tabular-nums text-orange-600">
                        {row.projects}
                        {T.unitProjects}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11px] text-foreground-500">{T.overloadNote}</p>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
