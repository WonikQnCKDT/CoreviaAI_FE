import { Link } from "react-router-dom";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { ProjectOverload } from "@/features/risk/api/overloadApi";
import { formatDecimal } from "@/features/risk/utils/overloadRules";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: string;
  state: SectionState<ProjectOverload>;
  onRetry: () => void;
}

/** 개요에 보일 사람·부서 수. 나머지는 리스크 화면에서 */
export const OVERLOAD_ROWS = 3;

/**
 * 인력 편중 요약. 리스크 화면(FR-AIR-03)과 같은 서버 배치 결과(배정률)를 쓴다.
 * 보이는 범위도 서버가 정한다: PM은 기준을 넘은 담당자 전원, 개발자·QA는 본인, 경영진은 부서별 인원 수.
 */
export default function OverviewOverloadCard({ projectId, state, onRetry }: Props) {
  return (
    <section className="card" aria-labelledby="overview-overload">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
        <h3 id="overview-overload" className="text-[13.5px] font-semibold text-foreground-950">
          {T.overloadTitle}
        </h3>
        {state.phase === "ready" && (
          <Link to={`/projects/${projectId}/risk`} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
            {T.overloadOpenRisk}
            <i className="ri-arrow-right-s-line" aria-hidden="true" />
          </Link>
        )}
      </div>
      <Body state={state} onRetry={onRetry} />
    </section>
  );
}

function Body({ state, onRetry }: { state: SectionState<ProjectOverload>; onRetry: () => void }) {
  if (state.phase === "off") return null;
  if (state.phase === "forbidden") return <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{T.overloadForbidden}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  const overload = state.data;
  if (!overload.runDate) return <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{T.overloadNotRun}</p>;

  const rows =
    overload.scope === "departments"
      ? overload.departments.filter((d) => d.overloadedCount > 0).map((d) => ({ key: `d${d.departmentId ?? "none"}`, name: d.name, value: formatLabel(T.overloadDept, { count: d.overloadedCount }) }))
      : [...overload.assignees]
          .sort((a, b) => b.allocationPercent - a.allocationPercent)
          .map((a) => ({ key: `u${a.userId}`, name: a.name, value: formatLabel(T.overloadPerson, { rate: formatDecimal(a.allocationPercent) }) }));

  return (
    <div className="px-4 py-3">
      <p className="text-[10.5px] text-foreground-500">{formatLabel(T.overloadCriteria, { threshold: overload.thresholdPercent })}</p>
      {rows.length === 0 ? (
        <p className="mt-1.5 text-[12px] text-foreground-600">{T.overloadNone}</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {rows.slice(0, OVERLOAD_ROWS).map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-2 text-[12px]">
              <span className="truncate text-foreground-800">{row.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-rose-700">{row.value}</span>
            </li>
          ))}
          {rows.length > OVERLOAD_ROWS && <li className="text-[11px] text-foreground-500">{formatLabel(T.moreCount, { count: rows.length - OVERLOAD_ROWS })}</li>}
        </ul>
      )}
    </div>
  );
}
