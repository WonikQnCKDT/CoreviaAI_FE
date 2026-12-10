import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import {
  decideRiskResponse,
  fetchDelayDetections,
  fetchRiskResponses,
  fetchRiskScore,
  type DelayDetection,
  type DelayReason,
  type ResponseStatus,
  type ResponseType,
  type RiskGrade,
  type RiskResponse,
  type RiskScore,
} from "@/features/risk/api/riskApi";
import ServerOverloadPanel from "@/features/risk/components/ServerOverloadPanel";
import { OVERLOAD_TEXT, RISK_VIEW_TEXT } from "@/features/risk/i18n/ko";
import type { ApiResult } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: number;
  viewerIsPm: boolean;
  /** 점수·지연·대응 제안 조회 API가 있는지. 서버에는 아직 없어(14-6) api 모드는 false로 "계산 전"을 보인다 */
  riskApiSupported: boolean;
}

type Load<T> = { phase: "loading" } | { phase: "error" } | { phase: "ready"; data: T };

/** 조회 하나를 불러오고 다시 시도할 수 있게 한다. enabled가 false면 부르지 않는다 */
const useLoad = function <T>(enabled: boolean, request: (signal: AbortSignal) => Promise<ApiResult<T>>) {
  const [state, setState] = useState<Load<T>>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ phase: "loading" });
    request(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error" });
    });
    return () => controller.abort();
  }, [enabled, request, attempt]);
  return { state, setState, retry: () => setAttempt((n) => n + 1) };
};

const GRADE_TEXT: Record<RiskGrade, () => string> = {
  normal: () => RISK_VIEW_TEXT.gradeNormal,
  caution: () => RISK_VIEW_TEXT.gradeCaution,
  danger: () => RISK_VIEW_TEXT.gradeDanger,
};
const GRADE_CLASS: Record<RiskGrade, string> = {
  normal: "border-emerald-200 bg-emerald-50 text-emerald-700",
  caution: "border-amber-200 bg-amber-50 text-amber-800",
  danger: "border-rose-200 bg-rose-50 text-rose-700",
};
const REASON_TEXT: Record<DelayReason, () => string> = {
  overdue: () => RISK_VIEW_TEXT.reasonOverdue,
  progressBehind: () => RISK_VIEW_TEXT.reasonProgressBehind,
  predecessorDelay: () => RISK_VIEW_TEXT.reasonPredecessorDelay,
  milestoneAtRisk: () => RISK_VIEW_TEXT.reasonMilestoneAtRisk,
};
const TYPE_TEXT: Record<ResponseType, () => string> = {
  reschedule: () => RISK_VIEW_TEXT.typeReschedule,
  reassign: () => RISK_VIEW_TEXT.typeReassign,
  rescope: () => RISK_VIEW_TEXT.typeRescope,
};
const STATUS_TEXT: Record<ResponseStatus, () => string> = {
  proposed: () => RISK_VIEW_TEXT.statusProposed,
  approved: () => RISK_VIEW_TEXT.statusApproved,
  rejected: () => RISK_VIEW_TEXT.statusRejected,
};

const metricText = (d: DelayDetection) => {
  if (d.reason === "progressBehind") return formatLabel(RISK_VIEW_TEXT.metricBehind, { value: d.metricValue });
  if (d.reason === "milestoneAtRisk") {
    return d.metricValue < 0 ? formatLabel(RISK_VIEW_TEXT.metricMilestonePast, { value: -d.metricValue }) : formatLabel(RISK_VIEW_TEXT.metricMilestone, { value: d.metricValue });
  }
  return formatLabel(RISK_VIEW_TEXT.metricLateDays, { value: d.metricValue });
};

const Failed = ({ onRetry }: { onRetry: () => void }) => (
  <div className="space-y-2">
    <p role="alert" className="text-[12px] text-rose-700">{RISK_VIEW_TEXT.loadFailed}</p>
    <button type="button" className="btn-outline py-1 text-[12px]" onClick={onRetry}>{RISK_VIEW_TEXT.retry}</button>
  </div>
);
const Loading = () => <p role="status" className="text-[12px] text-foreground-500">{RISK_VIEW_TEXT.loading}</p>;

/**
 * AI 리스크(ERD 10 구조): 점수·기여 요인(FR-AIR-06·07), 지연 감지(FR-AIR-01), 인력 편중(FR-AIR-03), 대응 제안·승인(FR-AIR-08·09).
 * 모두 규칙 계산 결과를 그대로 보이고, 대응 제안은 PM이 승인해야 업무에 반영된다. 파급효과(FR-AIR-04)는 ERD상 후속이다.
 */
export default function ServerRiskView({ projectId, viewerIsPm, riskApiSupported }: Props) {
  const score = useLoad<RiskScore>(riskApiSupported, useCallback((signal) => fetchRiskScore({ projectId, signal }), [projectId]));
  const delays = useLoad(riskApiSupported, useCallback((signal) => fetchDelayDetections({ projectId, signal }), [projectId]));
  const responses = useLoad<RiskResponse[]>(riskApiSupported && viewerIsPm, useCallback((signal) => fetchRiskResponses({ projectId, signal }), [projectId]));
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const decide = async (item: RiskResponse, approve: boolean) => {
    if (busyId !== null) return;
    setBusyId(item.id);
    setNotice(null);
    const result = await decideRiskResponse({ projectId, responseId: item.id, approve });
    setBusyId(null);
    if (result.ok === true && result.data) {
      const updated = result.data;
      responses.setState((prev) => (prev.phase === "ready" ? { phase: "ready", data: prev.data.map((r) => (r.id === updated.id ? updated : r)) } : prev));
      setNotice({ tone: "success", text: formatLabel(approve ? RISK_VIEW_TEXT.approved : RISK_VIEW_TEXT.rejected, { title: item.title }) });
      if (approve) delays.retry();
      return;
    }
    setNotice({ tone: "error", text: RISK_VIEW_TEXT.decisionFailed });
    responses.retry();
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-foreground-950">{OVERLOAD_TEXT.pageTitle}</h2>
        <p className="mt-0.5 text-[12px] text-foreground-500">{OVERLOAD_TEXT.pageDescription}</p>
      </div>
      {!riskApiSupported && <p className="rounded-md bg-background-100 px-3 py-2 text-[12px] text-foreground-600">{RISK_VIEW_TEXT.serverPending}</p>}

      <section className="card px-4 py-3" aria-label={RISK_VIEW_TEXT.scoreTitle}>
        <h3 className="text-[13px] font-semibold text-foreground-950">{RISK_VIEW_TEXT.scoreTitle}</h3>
        <div className="mt-2">
          {!riskApiSupported ? (
            <Badge className="border-background-300 bg-background-100 text-foreground-600">{RISK_VIEW_TEXT.notCalculated}</Badge>
          ) : score.state.phase === "loading" ? (
            <Loading />
          ) : score.state.phase === "error" ? (
            <Failed onRetry={score.retry} />
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[22px] font-semibold tabular-nums text-foreground-950">{formatLabel(RISK_VIEW_TEXT.scoreValue, { score: score.state.data.score })}</span>
                <Badge className={GRADE_CLASS[score.state.data.grade]}>{GRADE_TEXT[score.state.data.grade]()}</Badge>
                {score.state.data.runDate && <span className="text-[11px] text-foreground-500">{formatLabel(RISK_VIEW_TEXT.runDate, { date: score.state.data.runDate })}</span>}
              </div>
              <p className="text-[11.5px] font-medium text-foreground-700">{RISK_VIEW_TEXT.factorsTitle}</p>
              <ul className="grid gap-2 sm:grid-cols-3">
                {score.state.data.factors.map((f) => (
                  <li key={f.code} className="rounded-md border border-background-200 px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[12px] font-medium text-foreground-900">
                      {f.label} <Badge className={GRADE_CLASS[f.level]}>{GRADE_TEXT[f.level]()}</Badge>
                    </p>
                    <p className="text-[13px] font-semibold tabular-nums text-foreground-950">{f.value}</p>
                    <p className="text-[11px] text-foreground-500">{f.detail}</p>
                  </li>
                ))}
              </ul>
              {score.state.data.explanation && <p className="text-[11.5px] text-foreground-600">{score.state.data.explanation}</p>}
            </div>
          )}
        </div>
      </section>

      <section className="card px-4 py-3" aria-label={RISK_VIEW_TEXT.delayTitle}>
        <h3 className="text-[13px] font-semibold text-foreground-950">{RISK_VIEW_TEXT.delayTitle}</h3>
        <div className="mt-2">
          {!riskApiSupported ? (
            <Badge className="border-background-300 bg-background-100 text-foreground-600">{RISK_VIEW_TEXT.notCalculated}</Badge>
          ) : delays.state.phase === "loading" ? (
            <Loading />
          ) : delays.state.phase === "error" ? (
            <Failed onRetry={delays.retry} />
          ) : delays.state.data.items.length === 0 ? (
            <p className="text-[12px] text-foreground-500">{RISK_VIEW_TEXT.delayEmpty}</p>
          ) : (
            <ul className="divide-y divide-background-200">
              {delays.state.data.items.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-1.5 text-[12.5px]">
                  <Badge className={d.reason === "overdue" ? GRADE_CLASS.danger : GRADE_CLASS.caution}>{REASON_TEXT[d.reason]()}</Badge>
                  <span className="text-[11px] text-foreground-500">{d.targetType === "task" ? RISK_VIEW_TEXT.targetTask : RISK_VIEW_TEXT.targetMilestone}</span>
                  <span className="font-medium text-foreground-900">{d.targetName}</span>
                  <span className="tabular-nums text-foreground-600">{metricText(d)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ServerOverloadPanel projectId={projectId} viewerIsPm={viewerIsPm} />

      <section className="card px-4 py-3" aria-label={RISK_VIEW_TEXT.responsesTitle}>
        <div className="flex items-center gap-1.5">
          <h3 className="text-[13px] font-semibold text-foreground-950">{RISK_VIEW_TEXT.responsesTitle}</h3>
          <Badge className="border-violet-200 bg-violet-50 text-violet-700">{RISK_VIEW_TEXT.aiDraft}</Badge>
        </div>
        <div className="mt-2 space-y-2">
          {notice && (
            <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
              {notice.text}
            </p>
          )}
          {!viewerIsPm ? (
            <p className="text-[12px] text-foreground-500">{RISK_VIEW_TEXT.responsesPmOnly}</p>
          ) : !riskApiSupported ? (
            <Badge className="border-background-300 bg-background-100 text-foreground-600">{RISK_VIEW_TEXT.notCalculated}</Badge>
          ) : responses.state.phase === "loading" ? (
            <Loading />
          ) : responses.state.phase === "error" ? (
            <Failed onRetry={responses.retry} />
          ) : responses.state.data.length === 0 ? (
            <p className="text-[12px] text-foreground-500">{RISK_VIEW_TEXT.responsesEmpty}</p>
          ) : (
            <ol className="space-y-2">
              {responses.state.data.map((r) => (
                <li key={r.id} className="rounded-md border border-background-200 px-3 py-2" aria-label={r.title}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] tabular-nums text-foreground-500">#{r.priority}</span>
                    <Badge className="border-background-300 text-foreground-600">{TYPE_TEXT[r.type]()}</Badge>
                    <span className="text-[12.5px] font-medium text-foreground-900">{r.title}</span>
                    <Badge className={r.status === "approved" ? GRADE_CLASS.normal : r.status === "rejected" ? "border-background-300 text-foreground-500" : GRADE_CLASS.caution}>{STATUS_TEXT[r.status]()}</Badge>
                  </div>
                  <p className="mt-1 text-[11.5px] text-foreground-600">{r.explanation}</p>
                  {r.changes.length > 0 && (
                    <ul className="mt-1 text-[11.5px] text-foreground-700">
                      {r.changes.map((c, i) => <li key={i}>{c.label}: {c.before} → {c.after}</li>)}
                    </ul>
                  )}
                  {r.status === "proposed" ? (
                    <div className="mt-2 flex gap-1.5">
                      <button type="button" className="btn-primary py-1 text-[12px]" disabled={busyId !== null} aria-label={`${RISK_VIEW_TEXT.approve}: ${r.title}`} onClick={() => void decide(r, true)}>{RISK_VIEW_TEXT.approve}</button>
                      <button type="button" className="btn-outline py-1 text-[12px]" disabled={busyId !== null} aria-label={`${RISK_VIEW_TEXT.reject}: ${r.title}`} onClick={() => void decide(r, false)}>{RISK_VIEW_TEXT.reject}</button>
                    </div>
                  ) : (
                    r.decidedByName && <p className="mt-1 text-[11px] text-foreground-500">{formatLabel(RISK_VIEW_TEXT.decidedBy, { name: r.decidedByName })}</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
