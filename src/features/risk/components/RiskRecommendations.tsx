import { ProcessingSteps, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { Badge } from "@/components/ui/Badge";
import type { Recommendation, RecommendationStatus, RecommendationView } from "@/features/risk/api/riskActionApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import type { LoadState } from "@/features/risk/hooks/useRiskDashboardData";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/**
 * 대응 대안별 예상 효과(GET recommendations).
 * 추천 점수·종료일은 서버가 실제로 다시 계산한 값이다.
 */

const STATUS: Record<RecommendationStatus, { label: () => string; tone: keyof typeof TONE }> = {
  improved: { label: () => T.recImproved, tone: "success" },
  noChange: { label: () => T.recNoChange, tone: "neutral" },
  worsened: { label: () => T.recWorsened, tone: "danger" },
  notScored: { label: () => T.recNotScored, tone: "neutral" },
};

interface Props {
  currentScore: number | null;
  simulationFailed: boolean;
  state: LoadState<RecommendationView>;
  onRetry: () => void;
  /** 추천 변경으로 시뮬레이션해 예상 효과에 보여 준다 */
  onSimulate: (recommendation: Recommendation) => void;
  simulatingId: string | null;
}

export default function RiskRecommendations({ currentScore, simulationFailed, state, onRetry, onSimulate, simulatingId }: Props) {
  // 서버가 반환한 표시용 감소량만 비교한다. 0점과 미산정(null)은 다르다.
  const bestReduction = state.phase === "ready" && state.data.scoreAvailable
    ? state.data.items.reduce<number | null>((best, item) => item.reduction !== null && Number.isFinite(item.reduction)
      ? (best === null ? item.reduction : Math.max(best, item.reduction)) : best, null)
    : null;
  const bestEffectLabel = bestReduction === null ? T.recEffectUnavailable
    : bestReduction > 0 ? formatLabel(T.recEffectDecrease, { value: fmt(bestReduction) })
    : bestReduction === 0 ? T.recEffectZero : T.recEffectNoDecrease;
  const bestEffectColor = bestReduction === null || bestReduction === 0 ? "text-fg-muted"
    : bestReduction > 0 ? "text-success" : "text-danger";
  const scoreText = (score: number | null) => score === null ? T.recNotScored : formatLabel(T.scoreValue, { value: fmt(score) });
  const effectText = (value: number | null) => value === null ? T.recNotScored : value > 0 ? formatLabel(T.reduction, { value: fmt(value) }) : value < 0 ? formatLabel(T.increase, { value: fmt(-value) }) : T.noChange;

  return (
    <Section
      title={T.recTitle}
      description={T.recDescription}
    >
      {state.phase === "loading" && (
        <ProcessingSteps title={T.recLoading} steps={[P.analysisSelected, P.recCalculation, P.resultReview]} activeIndex={1} compact ai={false} />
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
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-line bg-surface-subtle px-4 py-3">
                  <p className="text-label text-fg-muted">{T.currentScore}</p>
                  <p className="mt-1 text-heading font-bold tabular-nums text-fg-strong">{scoreText(currentScore)}</p>
                </div>
                <div className="rounded-lg border border-info-line bg-action-soft px-4 py-3">
                  <p className="text-label text-fg-muted">{T.recMaxImprovement}</p>
                  <p className={`mt-1 text-heading font-bold tabular-nums ${bestEffectColor}`}>{bestEffectLabel}</p>
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[760px] border-collapse text-label">
                  <caption className="sr-only">{T.recTitle}</caption>
                  <thead className="bg-surface-subtle text-left text-caption text-fg-muted">
                    <tr>
                      {[T.recRank, T.recAlternative, T.recScoreEffect, T.recEndEffect, T.recDetail].map((label) => <th key={label} scope="col" className="whitespace-nowrap px-3 py-3 font-medium">{label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.items.map((rec) => {
                      const status = STATUS[rec.status];
                      return (
                        <tr key={rec.candidateId} className="border-t border-line align-top">
                          <td className="px-3 py-3 tabular-nums"><Badge className={rec.priority === 1 ? TONE.info : TONE.neutral}>{rec.priority}</Badge></td>
                          <td className="min-w-[160px] px-3 py-3">
                            <p className="font-semibold text-fg-strong">{rec.title}</p>
                            <div className="mt-1"><Badge className={TONE[status.tone]}>{status.label()}</Badge></div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                            <p className="font-semibold text-fg-strong">{rec.beforeScore === null || rec.afterScore === null ? T.recNotScored : formatLabel(T.recScore, { before: fmt(rec.beforeScore), after: fmt(rec.afterScore) })}</p>
                            <p className={`mt-1 text-caption ${rec.reduction === null || rec.reduction === 0 ? "text-fg-muted" : rec.reduction > 0 ? "text-success" : "text-danger"}`}>{effectText(rec.reduction)}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                            <p className="font-medium">{rec.beforeExpectedEnd && rec.afterExpectedEnd ? formatLabel(T.recEnd, { before: formatShort(rec.beforeExpectedEnd), after: formatShort(rec.afterExpectedEnd) }) : T.noScore}</p>
                            {rec.beforeDelayDays !== null && rec.afterDelayDays !== null && <p className="mt-1 text-caption text-fg-muted">{formatLabel(T.recDelayEffect, { before: rec.beforeDelayDays, after: rec.afterDelayDays })}</p>}
                          </td>
                          <td className="px-3 py-3">
                            {rec.changes.length > 0 && <button type="button" className="btn-outline whitespace-nowrap py-1 text-label" onClick={() => onSimulate(rec)} disabled={simulatingId !== null} aria-busy={simulatingId === rec.candidateId}>
                              {simulatingId === rec.candidateId && <ProcessingSpinner />} {simulatingId === rec.candidateId ? T.simRunning : T.recSimulate}
                            </button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {simulatingId !== null && <ProcessingSteps title={T.simRunning} steps={[P.simulationConditions, P.simulationCalc, P.effectReview]} activeIndex={1} compact ai={false} />}
              {simulationFailed && <p role="alert" className="text-label text-danger">{T.simFailed}</p>}
              <p className="text-caption text-fg-muted">{T.recIndependent}</p>
              <p className="text-caption text-fg-muted">{T.assumptionNote}</p>
            </div>
          )}
          {state.data.searchLimited && <p className="mt-2 text-caption text-fg-muted">{formatLabel(T.recLimited, { count: state.data.evaluatedCount })}</p>}
        </>
      )}
    </Section>
  );
}
