import { Badge } from "@/components/ui/Badge";
import type { ProjectRisk } from "@/features/risk/api/riskScoreApi";
import { RISK_BRIEF_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, scoreTone, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 프로젝트 목록의 위험 점수·위험 요약 칸(GET /api/projects의 risk, SCRUM-89).
 * - risk null: 아직 분석 전 → '미분석'(정상으로 보이지 않는다)
 * - risk undefined: 서버가 risk를 주지 않음 → '-'
 * - 점수 null: 기준 계획이 없어 미산정 → '미분석'과 같은 회색 표시
 */

export type RiskCellState = "loading" | "failed" | "ready";

const Muted = ({ text }: { text: string }) => <span className="text-[12px] text-fg-muted">{text}</span>;

const fallback = (state: RiskCellState, risk: ProjectRisk | null | undefined) => {
  if (state === "loading") return <Muted text={T.loading} />;
  if (state === "failed") return <Muted text={T.failed} />;
  if (risk === undefined) return <Muted text={T.unavailable} />;
  if (risk === null) return <Badge className={TONE.neutral}>{T.notAnalyzed}</Badge>;
  return null;
};

export function RiskScoreCell({ state, risk }: { state: RiskCellState; risk: ProjectRisk | null | undefined }) {
  const early = fallback(state, risk);
  if (early || !risk) return early;
  if (risk.riskScore === null) return <Badge className={TONE.neutral}>{T.notAnalyzed}</Badge>;
  return (
    <Badge className={TONE[scoreTone(risk.riskScore)]}>{formatLabel(T.scoreValue, { value: fmt(risk.riskScore) })}</Badge>
  );
}

export function RiskSummaryCell({ state, risk }: { state: RiskCellState; risk: ProjectRisk | null | undefined }) {
  const early = fallback(state, risk);
  if (early || !risk) return early;
  const { summary } = risk;
  return (
    <div className="space-y-0.5 text-[11.5px] leading-snug">
      <p className="text-fg">{formatLabel(T.counts, { occurred: summary.delayOccurred, risk: summary.delayRisk, behind: summary.progressBehind })}</p>
      <p className="text-fg-muted">
        {summary.overloadedCount === null ? T.overloadRestricted : formatLabel(T.overloaded, { count: summary.overloadedCount })}
        {" · "}
        <span className={summary.projectDelayDays > 0 ? "font-medium text-danger" : undefined}>
          {summary.projectDelayDays > 0 ? formatLabel(T.endDelay, { days: fmt(summary.projectDelayDays) }) : T.endOnTime}
        </span>
      </p>
    </div>
  );
}
