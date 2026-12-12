import { Link } from "react-router-dom";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { TrendBucket } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";

/** 개요 이슈 카드에 보일 값. trend가 null이면 등록일을 몰라 추이를 보일 수 없다(api: 서버 응답에 등록일 없음) */
export interface IssueSummary {
  open: number;
  trend: TrendBucket[] | null;
  truncated: boolean;
}

interface Props {
  projectId: string;
  state: SectionState<IssueSummary>;
  onRetry: () => void;
}

const bucketLabel = (bucket: TrendBucket) =>
  bucket.weeksAgo === 0 ? formatLabel(T.issuesTrendThisWeek, { count: bucket.count }) : formatLabel(T.issuesTrendWeek, { weeks: bucket.weeksAgo, count: bucket.count });

/** 이슈: 미해결 수와 최근 4주 등록 추이(작은 막대) */
export default function OverviewIssuesCard({ projectId, state, onRetry }: Props) {
  return (
    <section className="card" aria-labelledby="overview-issues">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
        <h3 id="overview-issues" className="text-[13.5px] font-semibold text-foreground-950">
          {T.issuesTitle}
        </h3>
        {state.phase !== "off" && (
          <Link to={`/projects/${projectId}/issues`} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
            {T.issuesOpenPage}
            <i className="ri-arrow-right-s-line" aria-hidden="true" />
          </Link>
        )}
      </div>
      <Body state={state} onRetry={onRetry} />
    </section>
  );
}

function Body({ state, onRetry }: { state: SectionState<IssueSummary>; onRetry: () => void }) {
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{T.issuesOff}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  const { open, trend, truncated } = state.data;
  const max = Math.max(1, ...(trend ?? []).map((bucket) => bucket.count));
  return (
    <div className="flex items-end justify-between gap-4 px-4 py-3">
      <div>
        <p className="text-[11px] text-foreground-500">{T.issuesOpen}</p>
        <p className={`text-[20px] font-semibold tabular-nums leading-tight ${open > 0 ? "text-foreground-950" : "text-foreground-500"}`}>
          {formatLabel(T.countValue, { count: open })}
        </p>
        {truncated && <p className="mt-0.5 text-[10.5px] text-amber-700">{T.issuesTruncated}</p>}
      </div>
      {trend === null ? (
        <p className="max-w-[60%] text-right text-[10.5px] leading-4 text-foreground-500">{T.issuesTrendUnsupported}</p>
      ) : (
        <figure className="flex flex-col items-end">
          <ul className="flex h-10 items-end gap-1" aria-label={T.issuesTrend}>
            {trend.map((bucket) => (
              <li key={bucket.weeksAgo} title={bucketLabel(bucket)} className="flex h-full w-4 items-end">
                <span className="sr-only">{bucketLabel(bucket)}</span>
                <span
                  aria-hidden="true"
                  className={`w-full rounded-t-sm ${bucket.count > 0 ? "bg-primary-400" : "bg-background-200"}`}
                  style={{ height: `${Math.max((bucket.count / max) * 100, 8)}%` }}
                />
              </li>
            ))}
          </ul>
          <figcaption className="mt-1 text-[10px] text-foreground-500">{T.issuesTrend}</figcaption>
        </figure>
      )}
    </div>
  );
}
