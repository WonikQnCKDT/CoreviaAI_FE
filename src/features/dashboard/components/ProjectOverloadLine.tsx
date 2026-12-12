import type { ProjectRiskSummary } from "@/features/dashboard/hooks/useProjectRiskSummary";
import { PROJECT_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 부서별 업무 편중 한 줄(FR-DSH-02). 서버가 부서 단위로 답하는 경영진에게만 보인다.
 * 표와 관계없는 정보라 표 위 칸을 차지하지 않게 배너 아래 한 줄로 둔다(2026-12-12).
 */
export default function ProjectOverloadLine({ summary }: { summary: ProjectRiskSummary }) {
  const { loading, overload, threshold } = summary;
  if (loading || !overload.available) return null;
  return (
    <section aria-label={T.overloadTitle} title={T.overloadNote} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface px-4 py-2.5 text-[12.5px]">
      <span className="font-semibold text-fg-strong">{T.overloadTitle}</span>
      {overload.rows.length === 0 ? (
        <span className="text-fg-tertiary">{T.overloadEmpty}</span>
      ) : (
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {overload.rows.map((row) => (
            <li key={row.name} className="text-fg-secondary">
              {row.name} <span className="font-bold tabular-nums text-warning">{formatLabel(T.overloadCount, { count: row.projects })}</span>
            </li>
          ))}
        </ul>
      )}
      <span className="text-[11.5px] text-fg-tertiary">{formatLabel(T.overloadCriteria, { threshold })}</span>
    </section>
  );
}
