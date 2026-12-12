import { Link } from "react-router-dom";
import { Panel } from "@/features/dashboard/components/DashboardParts";
import type { ProjectRiskSummary } from "@/features/dashboard/hooks/useProjectRiskSummary";
import { PROJECT_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { formatLabel } from "@/shared/i18n/store";

const ddayTone = (days: number) => (days <= 3 ? "bg-warning-soft text-warning" : "bg-action-soft text-fg-link");

/**
 * 요약 카드와 표 사이의 띠(2026-12-12 목록·현황 통합). 표를 전체 너비로 두려고 옆 칸 대신 가로로 놓는다.
 * 다가오는 주요 일정은 있을 때만, 부서별 업무 편중은 서버가 부서 단위로 답하는 경영진에게만 보인다. 둘 다 없으면 띠를 두지 않는다.
 */
export default function ProjectScheduleStrip({ summary }: { summary: ProjectRiskSummary }) {
  const { loading, upcoming, overload, threshold } = summary;
  const showUpcoming = loading || upcoming.length > 0;
  const showOverload = !loading && overload.available;
  if (!showUpcoming && !showOverload) return null;
  const maxOverload = Math.max(1, ...overload.rows.map((row) => row.projects));
  return (
    <div className={`grid grid-cols-1 gap-3 ${showUpcoming && showOverload ? "xl:grid-cols-3" : ""}`}>
      {showUpcoming && (
        <Panel title={T.upcomingTitle} aside={<p className="text-[11.5px] text-fg-tertiary">{T.upcomingRange}</p>} className={showOverload ? "xl:col-span-2" : ""}>
          {loading ? (
            <p className="py-2 text-[12px] text-fg-tertiary">{T.loadingSchedules}</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
              {upcoming.map((item) => {
                const days = item.milestone.dDay ?? 0;
                return (
                  <li key={`${item.id}-${item.milestone.id}`} className="flex items-center gap-3 rounded-lg border border-line-subtle px-3 py-2">
                    <span className={`w-12 shrink-0 rounded-md py-1 text-center text-[11.5px] font-semibold ${ddayTone(days)}`}>{days === 0 ? "D-Day" : `D-${days}`}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-fg-strong">{item.milestone.name}</span>
                      <Link to={`/projects/${item.id}`} className="block truncate text-[11.5px] text-fg-tertiary hover:underline">
                        {item.name}
                      </Link>
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-fg-secondary">{monthDayWeekday(item.milestone.targetDate)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {showOverload && (
        <Panel title={T.overloadTitle}>
          <div className="flex items-center justify-between rounded-md bg-surface-subtle px-3 py-2 text-[11.5px] text-fg-muted">
            <span>{T.colOverloadDept}</span>
            <span>{formatLabel(T.colOverloadCount, { threshold })}</span>
          </div>
          {overload.rows.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-fg-tertiary">{T.overloadEmpty}</p>
          ) : (
            <ul className="divide-y divide-line-subtle">
              {overload.rows.map((row) => (
                <li key={row.name} className="flex items-center gap-3 py-2">
                  <span className="w-24 shrink-0 truncate text-[12.5px] font-semibold text-fg-strong">{row.name}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
                    <span className="block h-full rounded-full bg-warning" style={{ width: `${Math.round((row.projects / maxOverload) * 100)}%` }} />
                  </span>
                  <span className="w-10 shrink-0 text-right text-[12.5px] font-bold tabular-nums text-warning">
                    {row.projects}
                    {T.unitProjects}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-fg-tertiary">{T.overloadNote}</p>
        </Panel>
      )}
    </div>
  );
}
