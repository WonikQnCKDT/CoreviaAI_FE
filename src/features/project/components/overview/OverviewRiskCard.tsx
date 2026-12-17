import { Link } from "react-router-dom";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import type { RiskScore } from "@/features/risk/api/riskScoreApi";
import { RISK_BRIEF_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, scoreTone, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

interface Props {
  projectId: string;
  state: SectionState<RiskScore | null>;
  onRetry: () => void;
}

/**
 * 개요의 AI 리스크 요약(10. AI 리스크 분석, SCRUM-89). 예전 인력 편중 카드를 대신한다(2026-12-17 결정).
 * 위험 점수 · 지연 발생/위험/부진 · 예상 종료일(계획 대비 영업일) · 과부하 담당자 수를 보이고 AI 리스크 화면으로 잇는다.
 * 미분석·미산정·조회 제한은 0이나 정상으로 보이지 않고 글로 알린다.
 */
export default function OverviewRiskCard({ projectId, state, onRetry }: Props) {
  return (
    <section className="card" aria-labelledby="overview-risk">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
        <div>
          <h3 id="overview-risk" className="text-[15px] font-semibold text-fg-strong">
            {T.cardTitle}
          </h3>
          {state.phase === "ready" && state.data && <p className="text-caption text-fg-muted">{formatLabel(T.cardDescription, { date: formatShort(state.data.baseDate) })}</p>}
        </div>
        <Link to={`/projects/${projectId}/risk`} className="text-[12.5px] font-medium text-fg-link hover:underline">
          {T.cardOpen}
          <i className="ri-arrow-right-s-line" aria-hidden="true" />
        </Link>
      </div>
      <Body state={state} onRetry={onRetry} />
    </section>
  );
}

const Stat = ({ label, value, tone }: { label: string; value: string; tone?: keyof typeof TONE }) => (
  <div className={`rounded-lg border px-3 py-2 ${tone ? TONE[tone] : TONE.neutral}`}>
    <p className="text-caption">{label}</p>
    <p className="mt-0.5 text-body font-semibold text-fg-strong">{value}</p>
  </div>
);

function Body({ state, onRetry }: { state: SectionState<RiskScore | null>; onRetry: () => void }) {
  if (state.phase === "off") return null;
  if (state.phase === "forbidden") return <p className="px-4 py-6 text-center text-[13px] text-fg-muted">{T.restricted}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  const score = state.data;
  if (!score || !score.summary) return <p className="px-4 py-6 text-center text-[13px] text-fg-muted">{T.cardNotAnalyzed}</p>;
  const { summary } = score;
  const count = (n: number) => formatLabel(T.countValue, { count: n });
  const late = summary.projectDelayDays > 0;
  return (
    <div className="space-y-3 px-4 py-3">
      {score.riskScore === null ? (
        <p className="rounded-lg bg-surface-subtle px-3 py-2 text-label text-fg-muted">{T.cardNotScored}</p>
      ) : (
        <p className="flex items-baseline gap-2">
          <span className={`rounded-md border px-2 py-0.5 text-heading font-bold ${TONE[scoreTone(score.riskScore)]}`}>{formatLabel(T.scoreValue, { value: fmt(score.riskScore) })}</span>
          <span className="text-caption text-fg-muted">/ 100</span>
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Stat label={T.cardDelayOccurred} value={count(summary.delayOccurred)} tone={summary.delayOccurred > 0 ? "danger" : undefined} />
        <Stat label={T.cardDelayRisk} value={count(summary.delayRisk)} tone={summary.delayRisk > 0 ? "warning" : undefined} />
        <Stat label={T.cardBehind} value={count(summary.progressBehind)} tone={summary.progressBehind > 0 ? "info" : undefined} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat
          label={T.cardExpectedEnd}
          value={summary.expectedEnd ? formatShort(summary.expectedEnd) : T.unavailable}
          tone={late ? "danger" : undefined}
        />
        <Stat
          label={T.cardOverloaded}
          value={summary.overloadedCount === null ? T.restricted : formatLabel(T.peopleValue, { count: summary.overloadedCount })}
          tone={summary.overloadedCount ? "warning" : undefined}
        />
      </div>
      {summary.plannedEnd && (
        <p className="text-caption text-fg-muted">
          {formatLabel(T.cardEndCompare, { planned: formatShort(summary.plannedEnd), diff: late ? formatLabel(T.cardEndLate, { days: fmt(summary.projectDelayDays) }) : T.cardEndSame })}
        </p>
      )}
    </div>
  );
}
