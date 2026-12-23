import { useCallback, useEffect, useState } from "react";
import { useRequestKey } from "@/hooks/useRequestKey";
import type { ApiFailure } from "@/shared/api/client";
import {
  completeProjectPhase,
  decideProjectPhaseGate,
  fetchProjectPhaseGateHistories,
  fetchProjectPhases,
  startProjectPhase,
  type PhaseGateHistory,
  type ProjectActor,
  type ServerProjectPhase,
} from "@/features/project/api/projectApi";
import { PROJECT_PHASE_GATE_TEXT as T } from "@/features/project/i18n/literal/projectPhaseGate";
import { formatLabel } from "@/shared/i18n/store";

/** 문구는 읽을 때마다 현재 언어로 가져온다(모듈에 값을 고정하지 않는다) */
const STATUS: Record<ServerProjectPhase["status"], () => string> = {
  notStarted: () => T.statusNotStarted,
  inProgress: () => T.statusInProgress,
  completed: () => T.statusCompleted,
};
const GATE: Record<ServerProjectPhase["gateStatus"], () => string> = {
  pending: () => T.gatePending,
  passed: () => T.gatePassed,
  rejected: () => T.gateRejected,
};
const EVENT: Record<PhaseGateHistory["eventType"], () => string> = {
  PHASE_STARTED: () => T.eventStarted,
  PHASE_COMPLETED: () => T.eventCompleted,
  GATE_PASSED: () => T.eventPassed,
  GATE_REJECTED: () => T.eventRejected,
};

interface ProjectPhaseGatePanelProps {
  projectId: number;
  /** 단계 시작·완료(PM의 설정 변경 권한) */
  canManagePhases: boolean;
  /** 게이트를 판정할 수 있는 내 역할. 단계의 승인 역할이 이 안에 있을 때만 판정 칸을 보인다. PM이면 빈 배열(자기 승인 금지) */
  gateActors: readonly ProjectActor[];
}

/**
 * 단계 시작·완료와 게이트 판정(FR-PRJ-05). 권한이 확인되지 않으면 버튼을 보이지 않는다(기본 거부, NFR-05).
 * 최종 판정은 서버가 한다.
 */
export default function ProjectPhaseGatePanel({ projectId, canManagePhases, gateActors }: ProjectPhaseGatePanelProps) {
  const [phases, setPhases] = useState<ServerProjectPhase[]>([]);
  const [histories, setHistories] = useState<Record<number, PhaseGateHistory[]>>({});
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const transitionKey = useRequestKey();

  const loadPhases = useCallback(async () => {
    const result = await fetchProjectPhases({ projectId });
    if (result.ok === true) setPhases(result.data ?? []);
    else setError(result.failure.kind === "http" ? (result.failure.message ?? T.loadFailed) : T.loadFailed);
  }, [projectId]);

  useEffect(() => { void loadPhases(); }, [loadPhases]);

  const run = async (action: () => Promise<{ ok: true; data: unknown } | { ok: false; failure: ApiFailure }>, success: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await action();
    if (result.ok === false) setError(result.failure.kind === "http" ? (result.failure.message ?? T.requestFailed) : T.requestFailedHint);
    else {
      transitionKey.done();
      setNotice(success);
      await loadPhases();
    }
    setBusy(false);
  };

  const loadHistory = async (phaseId: number) => {
    const result = await fetchProjectPhaseGateHistories({ projectId, phaseId, size: 50 });
    if (result.ok === false) {
      setError(result.failure.kind === "http" ? (result.failure.message ?? T.historyFailed) : T.historyFailed);
      return;
    }
    setHistories((current) => ({ ...current, [phaseId]: result.data?.items ?? [] }));
  };

  if (!Number.isInteger(projectId) || projectId <= 0) return null;

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-background-200 px-4 py-3">
        <h2 className="text-[14px] font-semibold text-foreground-950">{T.title}</h2>
        <p className="mt-1 text-[11px] text-foreground-500">{T.description}</p>
      </div>
      {(error || notice) && <p role={error ? "alert" : "status"} className={`px-4 pt-3 text-sm ${error ? "text-rose-600" : "text-emerald-700"}`}>{error || notice}</p>}
      <div className="divide-y divide-background-200">
        {phases.map((phase, index) => (
          <article key={phase.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[150px] flex-1">
                <h3 className="text-sm font-semibold text-foreground-900">{index + 1}. {phase.name}</h3>
                <p className="mt-0.5 text-[11px] text-foreground-500">{STATUS[phase.status]()} · {GATE[phase.gateStatus]()}</p>
              </div>
              {canManagePhases && phase.status === "notStarted" && <button disabled={busy} onClick={() => void run(() => startProjectPhase({ projectId, phaseId: phase.id, requestId: transitionKey.keyFor(JSON.stringify({ action: "start", projectId, phaseId: phase.id })) }), T.started)} className="btn btn-secondary">{T.start}</button>}
              {canManagePhases && phase.status === "inProgress" && <button disabled={busy} onClick={() => void run(() => completeProjectPhase({ projectId, phaseId: phase.id, requestId: transitionKey.keyFor(JSON.stringify({ action: "complete", projectId, phaseId: phase.id })) }), T.completed)} className="btn btn-secondary">{T.complete}</button>}
              {phase.status === "completed" && phase.gateStatus === "pending" && phase.gateApproverActor !== null && gateActors.includes(phase.gateApproverActor) && (
                <div className="flex flex-wrap items-center gap-2">
                  <input value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500}
                    aria-label={formatLabel(T.commentLabel, { phase: phase.name })} placeholder={T.commentPlaceholder} className="field w-56 text-sm" />
                  <button disabled={busy} onClick={() => void run(() => decideProjectPhaseGate({ projectId, phaseId: phase.id, decision: "PASS", comment, requestId: transitionKey.keyFor(JSON.stringify({ action: "gate", projectId, phaseId: phase.id, decision: "PASS", comment })) }), T.approved)} className="btn btn-primary">{T.approve}</button>
                  <button disabled={busy || !comment.trim()} onClick={() => void run(() => decideProjectPhaseGate({ projectId, phaseId: phase.id, decision: "REJECT", comment, requestId: transitionKey.keyFor(JSON.stringify({ action: "gate", projectId, phaseId: phase.id, decision: "REJECT", comment })) }), T.rejected)} className="btn btn-secondary">{T.reject}</button>
                </div>
              )}
              <button type="button" onClick={() => void loadHistory(phase.id)} className="btn btn-ghost">{T.history}</button>
            </div>
            {histories[phase.id] && (
              <ul className="mt-3 space-y-2 border-t border-background-200 pt-2">
                {histories[phase.id].length === 0 && <li className="text-xs text-foreground-500">{T.noHistory}</li>}
                {histories[phase.id].map((item) => (
                  <li key={item.id} className="text-xs text-foreground-700">
                    <span className="font-medium">{EVENT[item.eventType]()}</span> · {item.decidedByName ?? item.decidedBy} · {new Date(item.occurredAt).toLocaleString()}
                    {item.decisionComment && <p className="mt-0.5 text-foreground-500">{item.decisionComment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        {phases.length === 0 && <p className="px-4 py-8 text-center text-sm text-foreground-500">{T.noPhases}</p>}
      </div>
    </section>
  );
}
