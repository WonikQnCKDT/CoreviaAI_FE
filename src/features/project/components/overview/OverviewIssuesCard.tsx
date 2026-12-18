import { Link } from "react-router-dom";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { TrendBucket } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";

/** 개요 이슈 카드에 보일 값. trend가 null이면 등록일 정보가 부족해 추이를 그릴 수 없다. */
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

const axisLabel = (bucket: TrendBucket) => (bucket.weeksAgo === 0 ? T.issuesAxisThisWeek : formatLabel(T.issuesAxisWeek, { weeks: bucket.weeksAgo }));

/**
 * 이슈: 미해결 수와 최근 4주 등록 추이 막대.
 * 옆 카드(확인이 필요한 업무)와 높이를 맞추도록 카드가 줄 높이를 채우고, 남는 높이는 막대 그래프가 쓴다(2026-12-18).
 */
export default function OverviewIssuesCard({ projectId, state, onRetry }: Props) {
  return (
    <section className="card flex h-full flex-col" aria-labelledby="overview-issues">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-5 py-3">
        <h3 id="overview-issues" className="text-[15px] font-semibold text-foreground-950">
          {T.issuesTitle}
        </h3>
        {state.phase !== "off" && (
          <Link to={`/projects/${projectId}/issues`} className="text-[12.5px] font-medium text-primary-600 hover:text-primary-700">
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
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-6 text-center text-[13px] text-foreground-500">{T.issuesOff}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  const { open, trend, truncated } = state.data;
  const max = Math.max(1, ...(trend ?? []).map((bucket) => bucket.count));
  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-4">
      <div>
        <p className="text-[12px] text-foreground-500">{T.issuesOpen}</p>
        <p className={`text-[22px] font-semibold tabular-nums leading-tight ${open > 0 ? "text-foreground-950" : "text-foreground-500"}`}>
          {formatLabel(T.countValue, { count: open })}
        </p>
        {truncated && <p className="mt-0.5 text-[12px] text-amber-700">{T.issuesTruncated}</p>}
      </div>
      {trend === null ? (
        <p className="text-[12px] leading-4 text-foreground-500">{T.issuesTrendUnsupported}</p>
      ) : (
        <figure className="flex min-h-[160px] flex-1 flex-col">
          <figcaption className="text-[12px] font-medium text-foreground-600">{T.issuesTrend}</figcaption>
          <ul className="mt-2 grid flex-1 grid-cols-4 gap-3" aria-label={T.issuesTrend}>
            {trend.map((bucket) => (
              <li key={bucket.weeksAgo} title={bucketLabel(bucket)} className="flex min-h-0 flex-col items-center">
                <span className="sr-only">{bucketLabel(bucket)}</span>
                <span aria-hidden="true" className="flex w-full flex-1 flex-col items-center justify-end">
                  <span className="mb-1 text-[12px] font-medium tabular-nums text-foreground-700">{bucket.count}</span>
                  <span
                    className={`w-full max-w-[48px] rounded-t ${bucket.count > 0 ? "bg-primary-400" : "bg-background-200"}`}
                    style={{ height: `${Math.max((bucket.count / max) * 100, 4)}%` }}
                  />
                </span>
                <span aria-hidden="true" className="mt-1.5 w-full border-t border-background-200 pt-1.5 text-center text-[11.5px] text-foreground-500">
                  {axisLabel(bucket)}
                </span>
              </li>
            ))}
          </ul>
        </figure>
      )}
    </div>
  );
}
