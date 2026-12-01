import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import {
  fetchAllProjectMembers,
  fetchProjectPhases,
  setPhaseGateApprover,
  type GateStatus,
  type ServerProjectMember,
  type ServerProjectPhase,
} from "@/features/project/api/projectApi";
import { PROJECT_GATE_TEXT } from "@/features/project/i18n/member";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: number;
  /** PM이면 바꿀 수 있다(최종 판정은 서버) */
  editable: boolean;
  /** 단계별 지정 API가 있는지. 서버에는 아직 없어(14-4) api 모드는 false로 보기만 한다 */
  perStageSupported: boolean;
  /** 바뀌면 다시 불러온다(설정에서 모든 단계 승인자를 바꾼 뒤 등) */
  refreshKey: number;
  onChanged: () => void;
}

type State =
  | { phase: "loading" }
  | { phase: "error" }
  | { phase: "ready"; phases: ServerProjectPhase[]; members: ServerProjectMember[] };

const GATE_LABEL: Record<GateStatus, () => string> = {
  pending: () => PROJECT_GATE_TEXT.pending,
  passed: () => PROJECT_GATE_TEXT.passed,
  rejected: () => PROJECT_GATE_TEXT.rejected,
};

/**
 * 단계별 게이트 승인자(FR-PRJ-05). 단계 조회 응답의 단계별 승인자를 보여 주고, 단계마다 바꾼다.
 * 승인자 후보는 PM을 뺀 멤버다(3.2 공통 규칙). 화면은 서버가 성공을 응답한 뒤에만 바뀐다.
 */
export default function ServerGateApproverPanel({ projectId, editable, perStageSupported, refreshKey, onChanged }: Props) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    Promise.all([fetchProjectPhases({ projectId, signal }), fetchAllProjectMembers({ projectId, signal })]).then(([phases, members]) => {
      if (signal.aborted) return;
      if (phases.ok === false || members.ok === false) {
        setState({ phase: "error" });
        return;
      }
      setState({ phase: "ready", phases: phases.data, members: members.data });
    });
  }, [projectId]);

  useEffect(() => {
    load();
    return () => controller.current?.abort();
  }, [load, refreshKey]);

  if (state.phase === "loading") return <p role="status" className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.loading}</p>;
  if (state.phase === "error") {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-[12px] text-rose-700">{PROJECT_GATE_TEXT.loadFailed}</p>
        <button type="button" className="btn-outline py-1 text-[12px]" onClick={load}>{PROJECT_GATE_TEXT.retry}</button>
      </div>
    );
  }
  if (state.phases.length === 0) return <p className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.noPhases}</p>;

  const candidates = state.members.filter((m) => m.actor !== "pm");
  const canChange = editable && perStageSupported;

  const change = async (phase: ServerProjectPhase, value: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const result = await setPhaseGateApprover({ projectId, phaseId: phase.id, userId: value ? Number(value) : null });
    setBusy(false);
    if (result.ok === true) {
      setState((prev) =>
        prev.phase === "ready"
          ? { ...prev, phases: prev.phases.map((p) => (p.id === phase.id ? { ...p, gateApproverUserId: result.data.gateApproverUserId, gateApproverName: result.data.gateApproverName } : p)) }
          : prev,
      );
      setNotice({ tone: "success", text: formatLabel(PROJECT_GATE_TEXT.saved, { phase: phase.name }) });
      onChanged();
      return;
    }
    const message = result.failure.kind === "http" && result.failure.status === 400 && result.failure.message ? result.failure.message : PROJECT_GATE_TEXT.saveFailed;
    setNotice({ tone: "error", text: message });
    load();
  };

  return (
    <div className="space-y-2">
      <table className="w-full text-left text-[12.5px]">
        <thead>
          <tr>
            <th className="th">{PROJECT_GATE_TEXT.phase}</th>
            <th className="th">{PROJECT_GATE_TEXT.approver}</th>
            <th className="th">{PROJECT_GATE_TEXT.gateStatus}</th>
          </tr>
        </thead>
        <tbody>
          {state.phases.map((phase) => {
            // 지금 승인자가 후보 목록에 없으면(비활성 등) 값이 사라지지 않게 선택지에 남긴다
            const known = phase.gateApproverUserId === null || candidates.some((m) => m.userId === phase.gateApproverUserId);
            return (
              <tr key={phase.id} className="border-t border-background-200">
                <td className="td font-medium text-foreground-900">{phase.name}</td>
                <td className="td">
                  {canChange ? (
                    <select
                      className="field py-1 text-[12px]"
                      aria-label={formatLabel(PROJECT_GATE_TEXT.selectLabel, { phase: phase.name })}
                      value={phase.gateApproverUserId ?? ""}
                      disabled={busy}
                      onChange={(e) => void change(phase, e.target.value)}
                    >
                      <option value="">{PROJECT_GATE_TEXT.none}</option>
                      {candidates.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                      {!known && <option value={phase.gateApproverUserId ?? ""}>{phase.gateApproverName ?? `#${phase.gateApproverUserId}`}</option>}
                    </select>
                  ) : (
                    <span className="text-foreground-800">{phase.gateApproverName ?? PROJECT_GATE_TEXT.none}</span>
                  )}
                </td>
                <td className="td">
                  <Badge className={phase.gateStatus === "passed" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : phase.gateStatus === "rejected" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-background-300 text-foreground-600"}>
                    {GATE_LABEL[phase.gateStatus]()}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {editable && !perStageSupported && <p className="text-[11.5px] text-foreground-500">{PROJECT_GATE_TEXT.serverPending}</p>}
      {!editable && <p className="text-[11.5px] text-foreground-500">{PROJECT_GATE_TEXT.pmOnly}</p>}
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
