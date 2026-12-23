import { ProcessingSteps, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { requestRiskResponse, type ResponseType, type ResponseItem, type RiskResponse } from "@/features/risk/api/riskActionApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { assigneeText, fmt, signed, responseSourceLabel, TONE } from "@/features/risk/utils/riskFormat";
import { WBS_DRAFT_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { assigneeOptions, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatShort } from "@/utils/date";

/**
 * AI 대응안(10-1 POST risk-response). 사용자가 요청할 때만 부른다(LLM 비용·시간).
 * 근거·대응·가정은 서버 문장을 그대로 보이고, 출처(LLM/규칙 기반)를 함께 표시한다.
 */

const TYPES: { type: ResponseType; label: () => string; tone: keyof typeof TONE; icon: string }[] = [
  { type: "delay", label: () => T.responseDelay, tone: "danger", icon: "ri-time-line" },
  { type: "overload", label: () => T.responseOverload, tone: "warning", icon: "ri-team-line" },
  { type: "impact", label: () => T.responseImpact, tone: "info", icon: "ri-node-tree" },
];

type State = { phase: "idle" } | { phase: "loading"; previous: RiskResponse | null } | { phase: "error"; timedOut: boolean } | { phase: "ready"; data: RiskResponse };

export default function RiskResponsePanel({ projectId, snapshotId, rows }: { projectId: number; snapshotId: number; rows: RiskTaskRow[] }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const request = async () => {
    if (state.phase === "loading") return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ phase: "loading", previous: state.phase === "ready" ? state.data : null });
    const result = await requestRiskResponse({ projectId, snapshotId, signal: current.signal });
    if (current.signal.aborted) return;
    setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", timedOut: result.failure.kind === "timeout" });
  };

  const displayed = state.phase === "ready" ? state.data : state.phase === "loading" ? state.previous : null;

  return (
    <Section
      title={T.responseTitle}
      description={T.responseDescription}
      actions={
        <button type="button" className="btn-primary" onClick={request} disabled={state.phase === "loading"} aria-busy={state.phase === "loading"}>
          {state.phase === "loading" ? <ProcessingSpinner /> : <i className="ri-sparkling-2-line" aria-hidden="true" />} {state.phase === "loading" ? T.responseRequesting : T.responseRequest}
        </button>
      }
    >
      {state.phase === "idle" && <Empty text={T.responseIdle} />}
      {state.phase === "loading" && (
        <ProcessingSteps title={P.responseTitle} description={P.responseHint} steps={[P.analysisSelected, P.responseWriting, P.resultReview]} activeIndex={1} />
      )}
      {state.phase === "error" && (
        <p role="alert" className="text-label text-danger">
          {state.timedOut ? T.requestTimeout : T.responseFailed}
        </p>
      )}
      {displayed && (
        <div className="space-y-3" aria-live="polite">
          {state.phase === "loading" && <p className="text-caption text-fg-muted">{P.previousResult}</p>}
          {displayed.items.length === 0 ? <Empty text={T.responseEmpty} /> : <ResponseResults data={displayed} rows={rows} />}
        </div>
      )}
    </Section>
  );
}

const judgmentText = (code: string) => ({
  DELAY_OCCURRED: T.judgeDelayOccurred, DELAY_RISK: T.judgeDelayRisk, PROGRESS_BEHIND: T.judgeBehind,
  NORMAL: T.judgeNormal, COMPLETED: T.judgeCompleted, OVERLOAD_RISK: T.loadOver,
  PROJECT_END: T.scopeProjectEnd, MILESTONE: T.scopeMilestone, SUCCESSOR: T.scopeSuccessor, NONE: T.scopeNone,
  SELF_DELAY: T.causeSelf, PREDECESSOR_DELAY: T.causePredecessor, NO_DELAY: T.causeNone,
} as Record<string, string>)[code] ?? code;

/** 원본 근거에서 이미 제공된 지표 값만 표시한다. 없는 숫자를 만들지 않는다. */
const evidenceValue = (evidence: string, code: string) => evidence.match(new RegExp(`\\(${code}\\)\\s*:\\s*([+-]?[0-9]+(?:\\.[0-9]+)?\\s*(?:MD|%p|%|영업일|일|건))`))?.[1];
function ResponseCard({ item, rows }: { item: ResponseItem; rows: RiskTaskRow[] }) {
  const row = item.type === "overload" ? undefined : rows.find((r) => r.taskId === item.targetId);
  const person = item.type === "overload" ? assigneeOptions(rows).find((p) => p.id === item.targetId) : undefined;
  const title = row?.name ?? person?.name ?? (item.targetId === null ? T.responseTargetUnknown : formatLabel(item.type === "overload" ? T.responseTargetPerson : T.responseTargetTask, { id: item.targetId }));
  const metrics = item.type === "overload"
    ? [{ label: T.responseRequired, value: evidenceValue(item.evidence, "W01") }, { label: T.responseAvailable, value: evidenceValue(item.evidence, "W02") }, { label: T.responseLoad, value: evidenceValue(item.evidence, "W04") }]
    : item.type === "delay" && row
      ? [{ label: T.responseActual, value: `${fmt(row.d04 + row.d05)}%` }, { label: T.responseProgressGap, value: `${signed(row.d05)}%p` }, { label: T.responseShortage, value: `${fmt(row.d09)} MD` }]
      : item.type === "impact" && row
        ? [{ label: T.responseSuccessors, value: formatLabel(T.tabCount, { count: row.i06 }) }, { label: T.responseMilestones, value: formatLabel(T.tabCount, { count: row.i07 }) }, { label: T.responseEndImpact, value: formatLabel(T.daysValue, { value: fmt(row.i12) }) }]
        : [];
  return (
    <article className="min-w-0 space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h4 className="font-semibold text-fg-strong">{title}</h4>{row && <p className="text-caption text-fg-muted">{assigneeText(row.assignees)}</p>}</div>
        {item.judgment && <Badge className={TONE[item.type === "delay" ? item.judgment === "DELAY_OCCURRED" ? "danger" : item.judgment === "DELAY_RISK" ? "warning" : "info" : item.type === "overload" ? "warning" : "info"]}>{judgmentText(item.judgment)}</Badge>}
      </div>
      {metrics.some((metric) => metric.value !== undefined) && <div className="grid gap-2 sm:grid-cols-3">
        {metrics.filter((metric) => metric.value !== undefined).map((metric) => <div key={metric.label} className="rounded-md bg-surface-subtle px-3 py-2"><p className="text-caption text-fg-muted">{metric.label}</p><p className="font-semibold text-fg-strong">{metric.value}</p></div>)}
      </div>}
      <div className="rounded-lg bg-action-soft px-3 py-3">
        <p className="font-semibold text-label text-fg-strong">{T.responseActionTitle}</p><p className="mt-1 whitespace-pre-wrap break-words text-label leading-6 text-fg">{item.action}</p>
      </div>
      {item.assumption && <div className="rounded-lg bg-surface-subtle p-3"><p className="font-semibold text-caption text-fg-strong">{T.responseCheckTitle}</p><p className="mt-1 whitespace-pre-wrap break-words text-label leading-6 text-fg">{item.assumption}</p></div>}
      <details className="border-t border-line pt-2"><summary className="cursor-pointer text-label font-medium text-fg-link">{T.responseEvidenceTitle}</summary>
        <p className="mt-2 whitespace-pre-wrap break-words text-label leading-6 text-fg">{item.evidence.replace(/\b(?:DELAY_OCCURRED|DELAY_RISK|PROGRESS_BEHIND|OVERLOAD_RISK|PROJECT_END|MILESTONE|SUCCESSOR|SELF_DELAY|PREDECESSOR_DELAY|NO_DELAY|NORMAL|COMPLETED|NONE)\b/g, judgmentText).replace(/,\s+(?=[^,\n]{1,40}:)/g, ",\n")}</p>
      </details>
    </article>
  );
}

/** 유형 선택은 표시만 바꾸며, 새 API 호출은 하지 않는다. */
function ResponseResults({ data, rows }: { data: RiskResponse; rows: RiskTaskRow[] }) {
  const [selected, setSelected] = useState<ResponseType>(() =>
    TYPES.find(({ type }) => data.items.some((item) => item.type === type))?.type ?? "delay");
  const active = TYPES.find(({ type }) => type === selected) ?? TYPES[0];
  const items = data.items.filter((item) => item.type === selected).sort((a, b) => a.priority - b.priority);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-surface-subtle px-4 py-3">
        <div>
          <p className="font-semibold text-fg-strong">{T.responseReady}</p>
          <p className="mt-1 text-caption text-fg-muted">{formatLabel(T.responseMeta, { date: formatShort(data.baseDate), delay: data.counts.delay, overload: data.counts.overload, impact: data.counts.impact })}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {/* NFR-10: LLM이 쓴 문장이 하나라도 있으면 'AI 초안'으로 표시한다 */}
          {data.source !== "ruleBased" && <Badge className={TONE.warning}>{WBS_DRAFT_TEXT.aiBadge}</Badge>}
          <Badge className={TONE.info}>{responseSourceLabel(data.source)}</Badge>
        </div>
      </div>
      <div role="group" aria-label={T.responseTitle} className="grid gap-2 sm:grid-cols-3">
        {TYPES.map(({ type, label, tone, icon }) => {
          const count = data.items.filter((item) => item.type === type).length;
          const isActive = type === selected;
          return <button key={type} type="button" aria-pressed={isActive}
            aria-label={formatLabel(T.responseTypeCount, { type: label(), count })}
            onClick={() => setSelected(type)}
            className={`rounded-lg border px-4 py-3 text-left ${isActive ? TONE[tone] + " ring-1 ring-current" : "border-line bg-surface text-fg hover:bg-surface-hover"}`}>
            <span className="flex items-center gap-2 text-label font-semibold"><i className={icon} aria-hidden="true" />{label()}</span>
            <span className="mt-1 block text-heading font-bold tabular-nums">{formatLabel(T.tabCount, { count })}</span>
          </button>;
        })}
      </div>
      <p className="text-caption text-fg-muted">{T.responseNameContext}</p>
      <section aria-label={active.label()}>
        {items.length === 0 ? <Empty text={T.responseNoType} /> : (
          <div className={`grid gap-3 ${items.length > 1 ? "xl:grid-cols-2" : ""}`}>
            {items.map((item) => <ResponseCard key={`${item.type}-${item.priority}-${item.targetId ?? "none"}`} item={item} rows={rows} />)}
          </div>
        )}
      </section>
    </div>
  );
}
