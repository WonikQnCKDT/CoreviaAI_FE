import { ProcessingStatus, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { requestRiskResponse, type ResponseType, type RiskResponse } from "@/features/risk/api/riskActionApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { responseSourceLabel, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/**
 * AI 대응안(10-1 POST risk-response). 사용자가 요청할 때만 부른다(LLM 비용·시간).
 * 근거·대응·가정은 서버 문장을 그대로 보이고, 출처(LLM/규칙 기반)를 함께 표시한다.
 */

const TYPES: { type: ResponseType; label: () => string; tone: keyof typeof TONE }[] = [
  { type: "delay", label: () => T.responseDelay, tone: "danger" },
  { type: "overload", label: () => T.responseOverload, tone: "warning" },
  { type: "impact", label: () => T.responseImpact, tone: "info" },
];

type State = { phase: "idle" } | { phase: "loading" } | { phase: "error"; timedOut: boolean } | { phase: "ready"; data: RiskResponse };

export default function RiskResponsePanel({ projectId, snapshotId }: { projectId: number; snapshotId: number }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const request = async () => {
    if (state.phase === "loading") return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ phase: "loading" });
    const result = await requestRiskResponse({ projectId, snapshotId, signal: current.signal });
    if (current.signal.aborted) return;
    setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", timedOut: result.failure.kind === "timeout" });
  };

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
        <ProcessingStatus title={T.responseRequesting} />
      )}
      {state.phase === "error" && (
        <p role="alert" className="text-label text-danger">
          {state.timedOut ? T.requestTimeout : T.responseFailed}
        </p>
      )}
      {state.phase === "ready" && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-caption text-fg-muted">
            {formatLabel(T.responseMeta, { date: formatShort(state.data.baseDate), delay: state.data.counts.delay, overload: state.data.counts.overload, impact: state.data.counts.impact })} ·{" "}
            {responseSourceLabel(state.data.source)}
          </p>
          {state.data.items.length === 0 ? (
            <Empty text={T.responseEmpty} />
          ) : (
            TYPES.map(({ type, label, tone }) => {
              const items = state.data.items.filter((i) => i.type === type).sort((a, b) => a.priority - b.priority);
              if (items.length === 0) return null;
              return (
                <div key={type}>
                  <Badge className={TONE[tone]}>{label()}</Badge>
                  <ol className="mt-1.5 space-y-2">
                    {items.map((item) => (
                      <li key={`${type}-${item.priority}-${item.targetId ?? "none"}`} className="rounded-lg border border-line px-3 py-2">
                        <dl className="space-y-1 text-label">
                          <div>
                            <dt className="inline font-semibold text-fg-strong">{T.responseEvidence}</dt> <dd className="inline text-fg">{item.evidence}</dd>
                          </div>
                          <div>
                            <dt className="inline font-semibold text-fg-strong">{T.responseAction}</dt> <dd className="inline text-fg">{item.action}</dd>
                          </div>
                          {item.assumption && (
                            <div className="text-caption">
                              <dt className="inline font-semibold text-fg-muted">{T.responseAssumption}</dt> <dd className="inline text-fg-muted">{item.assumption}</dd>
                            </div>
                          )}
                        </dl>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })
          )}
        </div>
      )}
    </Section>
  );
}
