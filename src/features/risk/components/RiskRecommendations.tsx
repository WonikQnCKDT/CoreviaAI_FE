import { ProcessingStatus, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { requestExplanations, type ExplanationView, type Recommendation, type RecommendationStatus, type RecommendationView } from "@/features/risk/api/riskActionApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import type { LoadState } from "@/features/risk/hooks/useRiskDashboardData";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, responseSourceLabel, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/**
 * 개선 추천(10-1 GET recommendations)과 추천 근거(POST recommendations/explanations).
 * 추천 점수·종료일은 서버가 실제로 다시 계산한 값이며, 근거 문장은 LLM 또는 규칙 기반(source로 구분)이다.
 */

const STATUS: Record<RecommendationStatus, { label: () => string; tone: keyof typeof TONE }> = {
  improved: { label: () => T.recImproved, tone: "success" },
  noChange: { label: () => T.recNoChange, tone: "neutral" },
  worsened: { label: () => T.recWorsened, tone: "danger" },
  notScored: { label: () => T.recNotScored, tone: "neutral" },
};

type ExplainState = { phase: "idle" } | { phase: "loading" } | { phase: "error"; timedOut: boolean } | { phase: "ready"; data: ExplanationView };

interface Props {
  projectId: number;
  state: LoadState<RecommendationView>;
  onRetry: () => void;
  /** 추천 변경으로 시뮬레이션해 예상 효과에 보여 준다 */
  onSimulate: (recommendation: Recommendation) => void;
  simulatingId: string | null;
}

export default function RiskRecommendations({ projectId, state, onRetry, onSimulate, simulatingId }: Props) {
  const [explain, setExplain] = useState<ExplainState>({ phase: "idle" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  // 다른 분석으로 바뀌면 부모가 key로 새로 만들어 이전 근거가 남지 않는다
  const snapshotId = state.phase === "ready" ? state.data.snapshotId : null;

  const loadExplanations = async () => {
    if (snapshotId === null || explain.phase === "loading") return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setExplain({ phase: "loading" });
    const result = await requestExplanations({ projectId, snapshotId, signal: current.signal });
    if (current.signal.aborted) return;
    setExplain(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", timedOut: result.failure.kind === "timeout" });
  };

  const explanationOf = (candidateId: string) => (explain.phase === "ready" ? explain.data.items.find((e) => e.candidateId === candidateId) : undefined);
  const canExplain = state.phase === "ready" && state.data.items.length > 0;

  return (
    <Section
      title={T.recTitle}
      description={T.recDescription}
      actions={
        canExplain && (
          <button type="button" className="btn-outline py-1 text-label" onClick={loadExplanations} disabled={explain.phase === "loading"} aria-busy={explain.phase === "loading"}>
            {explain.phase === "loading" && <ProcessingSpinner />} {explain.phase === "loading" ? T.recExplaining : T.recExplain}
          </button>
        )
      }
    >
      {state.phase === "loading" && (
        <ProcessingStatus title={T.recLoading} compact />
      )}
      {state.phase === "error" && (
        <div className="space-y-2">
          <p role="alert" className="text-label text-danger">
            {state.failure.kind === "timeout" ? T.requestTimeout : T.recFailed}
          </p>
          <button type="button" className="btn-outline py-1 text-label" onClick={onRetry}>
            {T.retry}
          </button>
        </div>
      )}
      {state.phase === "ready" && (
        <>
          {!state.data.scoreAvailable && <p className="mb-2 text-caption text-fg-muted">{T.recScoreUnavailable}</p>}
          {state.data.items.length === 0 ? (
            <Empty text={T.recEmpty} />
          ) : (
            <ol className="divide-y divide-line">
              {state.data.items.map((rec) => {
                const explanation = explanationOf(rec.candidateId);
                const status = STATUS[rec.status];
                return (
                  <li key={rec.candidateId} className="space-y-1.5 py-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-action-soft text-caption font-semibold text-fg-selected">{rec.priority}</span>
                      <p className="min-w-0 flex-1 text-label font-semibold text-fg-strong">{rec.title}</p>
                      <Badge className={TONE[status.tone]}>{status.label()}</Badge>
                      {rec.reduction !== null && rec.reduction > 0 && <Badge className={TONE.success}>{formatLabel(T.expectedReduction, { value: fmt(rec.reduction) })}</Badge>}
                    </div>
                    <p className="pl-8 text-caption text-fg-muted">
                      {rec.beforeScore !== null && rec.afterScore !== null && <span>{formatLabel(T.recScore, { before: fmt(rec.beforeScore), after: fmt(rec.afterScore) })} · </span>}
                      {formatLabel(T.recEnd, { before: formatShort(rec.beforeExpectedEnd), after: formatShort(rec.afterExpectedEnd) })}
                    </p>
                    {explanation && (
                      <dl className="ml-8 space-y-1 rounded-lg bg-surface-subtle px-3 py-2 text-caption">
                        <div>
                          <dt className="inline font-semibold text-fg">{T.recRationale}</dt> <dd className="inline text-fg">{explanation.rationale}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-fg-muted">{T.recAssumption}</dt> <dd className="inline text-fg-muted">{explanation.assumption}</dd>
                        </div>
                      </dl>
                    )}
                    {rec.changes.length > 0 && (
                      <div className="pl-8">
                        <button type="button" className="btn-ghost px-2 py-1 text-label text-fg-link" onClick={() => onSimulate(rec)} disabled={simulatingId !== null} aria-busy={simulatingId === rec.candidateId}>
                          {simulatingId === rec.candidateId && <ProcessingSpinner />} {simulatingId === rec.candidateId ? T.simRunning : T.recSimulate}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {state.data.searchLimited && <p className="mt-2 text-caption text-fg-muted">{formatLabel(T.recLimited, { count: state.data.evaluatedCount })}</p>}
          {explain.phase === "loading" && <div className="mt-3"><ProcessingStatus title={T.recExplaining} compact /></div>}
          {explain.phase === "ready" && <p className="mt-2 text-caption text-fg-muted">{responseSourceLabel(explain.data.source)}</p>}
          {explain.phase === "error" && (
            <p role="alert" className="mt-2 text-label text-danger">
              {explain.timedOut ? T.requestTimeout : T.recExplainFailed}
            </p>
          )}
        </>
      )}
    </Section>
  );
}
