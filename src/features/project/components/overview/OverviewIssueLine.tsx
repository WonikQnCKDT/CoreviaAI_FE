import { Link } from "react-router-dom";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { TrendBucket } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";

/** 개요 이슈 줄에 보일 값. trend가 null이면 등록일 정보가 부족해 추이를 그릴 수 없다. */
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

/**
 * 상태 카드 안 이슈 한 줄(2026-12-18, SCRUM-155. 예전 맨 아래 이슈 카드를 합침): 미해결 수와 최근 4주 등록 추이(FR-DSH-01 '이슈 추이')를 작게 보인다.
 * 이슈 기능을 끄거나 볼 수 없는 프로젝트는 줄을 두지 않는다. 불러오는 중·실패는 0건으로 보이지 않게 글로 알린다.
 */
export default function OverviewIssueLine({ projectId, state, onRetry }: Props) {
  if (state.phase === "off" || state.phase === "forbidden") return null;
  return (
    <div role="group" aria-label={T.issuesLineLabel} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-background-100/70 px-4 py-2 text-[13px]">
      <i className="ri-bug-line text-foreground-500" aria-hidden="true" />
      <Body state={state} onRetry={onRetry} />
      {state.phase === "ready" && (
        <Link to={`/projects/${projectId}/issues`} className="ml-auto inline-flex min-h-[24px] shrink-0 items-center text-[12.5px] font-medium text-primary-600 hover:underline">
          {T.issuesOpenPage}
          <i className="ri-arrow-right-s-line" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function Body({ state, onRetry }: { state: SectionState<IssueSummary>; onRetry: () => void }) {
  if (state.phase === "loading") return <span role="status" className="text-foreground-500">{T.issuesLoading}</span>;
  if (state.phase === "error") {
    return (
      <>
        <span className="text-rose-600">{state.message}</span>
        <button type="button" className="btn-ghost min-h-[24px] px-2 py-0.5 text-[12.5px]" onClick={onRetry}>
          {T.retry}
        </button>
      </>
    );
  }
  if (state.phase !== "ready") return null;
  const { open, trend, truncated } = state.data;
  const max = Math.max(1, ...(trend ?? []).map((bucket) => bucket.count));
  return (
    <>
      <span className={open > 0 ? "font-medium text-foreground-900" : "text-foreground-600"}>{formatLabel(T.issuesOpenValue, { count: open })}</span>
      {truncated && <span className="text-[12px] text-amber-700">{T.issuesTruncated}</span>}
      <span aria-hidden="true" className="text-foreground-400">·</span>
      {trend === null ? (
        <span className="text-[12px] text-foreground-500">{T.issuesTrendUnsupported}</span>
      ) : (
        <div className="inline-flex items-center gap-1.5 text-[12px] text-foreground-500">
          <span aria-hidden="true">{T.issuesTrend}</span>
          <ul className="flex h-4 items-end gap-0.5" aria-label={T.issuesTrend}>
            {trend.map((bucket) => (
              <li key={bucket.weeksAgo} title={bucketLabel(bucket)} className="flex h-full w-2 items-end">
                <span className="sr-only">{bucketLabel(bucket)}</span>
                <span
                  aria-hidden="true"
                  className={`w-full rounded-t-sm ${bucket.count > 0 ? "bg-primary-400" : "bg-background-300"}`}
                  style={{ height: `${Math.max((bucket.count / max) * 100, 15)}%` }}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
