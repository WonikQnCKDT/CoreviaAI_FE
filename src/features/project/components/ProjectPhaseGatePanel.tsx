import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import { useRequestKey } from "@/hooks/useRequestKey";
import type { ApiFailure } from "@/shared/api/client";
import {
  completeProjectPhase,
  decideProjectPhaseGate,
  fetchProjectPhaseGateHistories,
  fetchProjectPhases,
  startProjectPhase,
  type PhaseGateHistory,
  type ServerProjectPhase,
} from "@/features/project/api/projectApi";

const STATUS: Record<ServerProjectPhase["status"], string> = {
  notStarted: "시작 전",
  inProgress: "진행 중",
  completed: "완료",
};
const GATE: Record<ServerProjectPhase["gateStatus"], string> = {
  pending: "판정 대기",
  passed: "승인",
  rejected: "반려",
};
const EVENT: Record<PhaseGateHistory["eventType"], string> = {
  PHASE_STARTED: "단계 시작",
  PHASE_COMPLETED: "단계 완료",
  GATE_PASSED: "게이트 승인",
  GATE_REJECTED: "게이트 반려",
};

export default function ProjectPhaseGatePanel({ projectId }: { projectId: number }) {
  const { account } = useAuth();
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
    else setError(result.failure.kind === "http" ? (result.failure.message ?? "단계 정보를 불러오지 못했습니다.") : "단계 정보를 불러오지 못했습니다.");
  }, [projectId]);

  useEffect(() => { void loadPhases(); }, [loadPhases]);

  const run = async (action: () => Promise<{ ok: true; data: unknown } | { ok: false; failure: ApiFailure }>, success: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await action();
    if (result.ok === false) setError(result.failure.kind === "http" ? (result.failure.message ?? "요청을 처리하지 못했습니다.") : "요청을 처리하지 못했습니다. 권한과 입력값을 확인해 주세요.");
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
      setError(result.failure.kind === "http" ? (result.failure.message ?? "이력을 불러오지 못했습니다.") : "이력을 불러오지 못했습니다.");
      return;
    }
    setHistories((current) => ({ ...current, [phaseId]: result.data?.items ?? [] }));
  };

  if (!Number.isInteger(projectId) || projectId <= 0) return null;

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-background-200 px-4 py-3">
        <h2 className="text-[14px] font-semibold text-foreground-950">프로젝트 단계 및 승인</h2>
        <p className="mt-1 text-[11px] text-foreground-500">단계 이동은 승인 없이 진행하고, 게이트 판정은 선택적으로 기록합니다.</p>
      </div>
      {(error || notice) && <p role={error ? "alert" : "status"} className={`px-4 pt-3 text-sm ${error ? "text-rose-600" : "text-emerald-700"}`}>{error || notice}</p>}
      <div className="divide-y divide-background-200">
        {phases.map((phase) => (
          <article key={phase.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[150px] flex-1">
                <h3 className="text-sm font-semibold text-foreground-900">{phase.order + 1}. {phase.name}</h3>
                <p className="mt-0.5 text-[11px] text-foreground-500">{STATUS[phase.status]} · {GATE[phase.gateStatus]}</p>
              </div>
              {phase.status === "notStarted" && <button disabled={busy} onClick={() => void run(() => startProjectPhase({ projectId, phaseId: phase.id, requestId: transitionKey.keyFor(JSON.stringify({ action: "start", projectId, phaseId: phase.id })) }), "단계를 시작했습니다.")} className="btn btn-secondary">시작</button>}
              {phase.status === "inProgress" && <button disabled={busy} onClick={() => void run(() => completeProjectPhase({ projectId, phaseId: phase.id, requestId: transitionKey.keyFor(JSON.stringify({ action: "complete", projectId, phaseId: phase.id })) }), "단계를 완료했습니다.")} className="btn btn-secondary">완료</button>}
              {phase.status === "completed" && phase.gateStatus === "pending" && (
                <div className="flex flex-wrap items-center gap-2">
                  <input value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500}
                    aria-label={`${phase.name} 승인 의견`} placeholder="승인 의견 또는 반려 사유" className="field w-56 text-sm" />
                  <button disabled={busy} onClick={() => void run(() => decideProjectPhaseGate({ projectId, phaseId: phase.id, decision: "PASS", comment, requestId: transitionKey.keyFor(JSON.stringify({ action: "gate", projectId, phaseId: phase.id, decision: "PASS", comment })) }), "승인 결과를 기록했습니다.")} className="btn btn-primary">승인</button>
                  <button disabled={busy || !comment.trim()} onClick={() => void run(() => decideProjectPhaseGate({ projectId, phaseId: phase.id, decision: "REJECT", comment, requestId: transitionKey.keyFor(JSON.stringify({ action: "gate", projectId, phaseId: phase.id, decision: "REJECT", comment })) }), "반려 결과를 기록했습니다.")} className="btn btn-secondary">반려</button>
                </div>
              )}
              <button type="button" onClick={() => void loadHistory(phase.id)} className="btn btn-ghost">판정 이력</button>
            </div>
            {histories[phase.id] && (
              <ul className="mt-3 space-y-2 border-t border-background-200 pt-2">
                {histories[phase.id].length === 0 && <li className="text-xs text-foreground-500">기록된 이력이 없습니다.</li>}
                {histories[phase.id].map((item) => (
                  <li key={item.id} className="text-xs text-foreground-700">
                    <span className="font-medium">{EVENT[item.eventType]}</span> · {item.decidedByName ?? item.decidedBy} · {new Date(item.occurredAt).toLocaleString()}
                    {item.decisionComment && <p className="mt-0.5 text-foreground-500">{item.decisionComment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        {phases.length === 0 && <p className="px-4 py-8 text-center text-sm text-foreground-500">등록된 단계가 없습니다.</p>}
      </div>
      {account && <span className="sr-only">현재 사용자 {account.userId}</span>}
    </section>
  );
}
