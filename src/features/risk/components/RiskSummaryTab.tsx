import type { ReactNode } from "react";
import type { RiskHistoryItem, RiskScore } from "@/features/risk/api/riskScoreApi";
import RiskScoreTrend from "@/features/risk/components/RiskScoreTrend";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import { assigneeText, fmt, signed, TONE } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { hasImpact, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 종합 현황: 위험 점수·세부 점수, 대응 우선순위(추천 효과), 점수 추이, 개선 추천·AI 대응안, 변경 사항(준비 중), 예상 효과(시뮬레이션)·시나리오 */

const PARTS = [
  { key: "delayPoints", label: () => T.partDelay, max: 30 },
  { key: "loadPoints", label: () => T.partLoad, max: 25 },
  { key: "impactPoints", label: () => T.partImpact, max: 45 },
] as const;

/** 점수 구간별 색. 색만으로 뜻을 전하지 않도록 숫자를 함께 보인다 */
const gaugeTone = (score: number) => (score >= 60 ? "stroke-danger" : score >= 30 ? "stroke-warning" : "stroke-success");

const Gauge = ({ score }: { score: number }) => (
  <div className="relative mx-auto w-48">
    <svg viewBox="0 0 120 66" className="w-full" aria-hidden="true">
      <path d="M10 60 A50 50 0 0 1 110 60" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-line" />
      <path d="M10 60 A50 50 0 0 1 110 60" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.min(100, Math.max(0, score))} 100`} className={gaugeTone(score)} />
    </svg>
    <p className="absolute inset-x-0 bottom-0 text-center">
      <span className="text-[40px] font-bold leading-none text-fg-strong">{fmt(score)}</span>
      <span className="ml-1 text-caption text-fg-muted">{T.scoreUnit}</span>
    </p>
  </div>
);

const deltaText = (delta: number) => (delta > 0 ? formatLabel(T.scoreUp, { value: fmt(delta) }) : delta < 0 ? formatLabel(T.scoreDown, { value: fmt(-delta) }) : T.scoreSame);

const actionText = (row: RiskTaskRow) => {
  if (row.delayJudgment === "delayOccurred") return formatLabel(T.actionDelayOccurred, { days: fmt(row.d11) });
  if (row.delayJudgment === "delayRisk") return formatLabel(T.actionDelayRisk, { md: fmt(row.d09) });
  if (row.delayJudgment === "progressBehind") return formatLabel(T.actionBehind, { gap: signed(row.d05) });
  return T.actionPredecessor;
};

interface Props {
  score: RiskScore;
  delta: number | null;
  history: RiskHistoryItem[];
  historyFailed: boolean;
  priorities: RiskTaskRow[];
  /** 업무별 추천 효과(표시용 감소 점수). 개선 추천이 그 업무를 바꿀 때만 있다 */
  reductions: Map<number, number>;
  canSimulate: boolean;
  /** 개선 추천·AI 대응안(리스크 상세 열람 권한일 때만) */
  insights: ReactNode;
  effect: ReactNode;
  /** 저장한 시나리오(리스크 상세 열람 권한일 때만) */
  scenarios: ReactNode;
  onCriteria: () => void;
  onOpenTask: (row: RiskTaskRow) => void;
  onSimulate: () => void;
}

export default function RiskSummaryTab({ score, delta, history, historyFailed, priorities, reductions, canSimulate, insights, effect, scenarios, onCriteria, onOpenTask, onSimulate }: Props) {
  const basis = score.scoreBasis;
  const restricted = !basis || PARTS.some((p) => basis[p.key] === null);
  const summary = score.summary;
  const criteria = (
    <button type="button" className="btn-ghost px-2 py-1 text-label text-fg-link" onClick={onCriteria}>
      {T.criteria}
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <Section title={T.scoreTitle} actions={criteria}>
          {score.riskScore !== null && <Gauge score={score.riskScore} />}
          {delta !== null && <p className={`mx-auto mt-2 w-fit rounded-md border px-2 py-0.5 text-caption ${delta > 0 ? TONE.warning : TONE.neutral}`}>{deltaText(delta)}</p>}
          {restricted ? (
            <p className="mt-4 rounded-lg bg-surface-subtle px-3 py-2 text-label text-fg-muted">{T.scoreRestricted}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {PARTS.map((p) => {
                const value = basis[p.key] ?? 0;
                return (
                  <li key={p.key}>
                    <div className="flex justify-between text-label">
                      <span className="text-fg">{p.label()}</span>
                      <span className="font-semibold text-fg-strong">{formatLabel(T.partValue, { value: fmt(value), max: p.max })}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-strong" role="meter" aria-label={p.label()} aria-valuemin={0} aria-valuemax={p.max} aria-valuenow={value}>
                      <div className="h-full rounded-full bg-action" style={{ width: `${Math.min(100, (value / p.max) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-caption text-fg-muted">{T.scoreHint}</p>
        </Section>

        <Section title={T.priorityTitle} actions={criteria}>
          {summary && summary.projectDelayDays > 0 && (
            <div className={`mb-3 rounded-lg border px-4 py-3 ${TONE.warning}`} role="note">
              <p className="text-label font-semibold">{formatLabel(T.endDelayNotice, { days: fmt(summary.projectDelayDays) })}</p>
              <p className="mt-0.5 text-caption">{formatLabel(T.endPlanVsExpected, { planned: formatShort(summary.plannedEnd), expected: formatShort(summary.expectedEnd) })}</p>
            </div>
          )}
          {priorities.length === 0 ? (
            <Empty text={T.priorityEmpty} />
          ) : (
            <ol className="divide-y divide-line">
              {priorities.slice(0, 5).map((row, index) => (
                <li key={row.taskId} className="flex items-start gap-3 py-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-action-soft text-caption font-semibold text-fg-selected">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-label font-semibold text-fg-strong">
                      <span className="min-w-0 truncate">{row.name}</span>
                      {reductions.has(row.taskId) && (
                        <span className={`rounded-md border px-1.5 text-caption font-medium ${TONE.success}`}>{formatLabel(T.expectedReduction, { value: fmt(reductions.get(row.taskId) as number) })}</span>
                      )}
                    </p>
                    <p className="text-caption text-fg-muted">
                      {assigneeText(row.assignees)} · {actionText(row)}
                    </p>
                    {hasImpact(row) && <p className="text-caption text-fg-muted">{formatLabel(T.impactLine, { successors: row.i06, milestones: row.i07, end: fmt(row.i12) })}</p>}
                  </div>
                  <button type="button" className="btn-ghost shrink-0 px-2 py-1 text-label text-fg-link" aria-label={formatLabel(T.detailOf, { name: row.name })} onClick={() => onOpenTask(row)}>
                    {T.detail} <i className="ri-arrow-right-s-line" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      <RiskScoreTrend history={history} failed={historyFailed} />

      {insights}

      <Section title={T.changesTitle}>
        <Empty text={T.changesPending} />
      </Section>

      <Section
        title={T.effectTitle}
        description={T.effectDescription}
        actions={
          <button type="button" className="btn-primary" onClick={onSimulate} disabled={!canSimulate}>
            {T.simulate}
          </button>
        }
      >
        {effect}
      </Section>

      {scenarios}
    </div>
  );
}
