import { ProcessingSteps, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { useEffect, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import { runManualAnalysis, runSimulation, type SimulationChange, type SimulationResult } from "@/features/risk/api/riskScoreApi";
import { assigneeText, fmt } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import type { RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatLabel } from "@/shared/i18n/store";

/** 10-1 명세: 변경은 1~30개 */
export const MAX_SIMULATION_CHANGES = 30;

export interface SimulationOutcome {
  result: SimulationResult;
  /** 시나리오로 저장할 때 그대로 보낸다 */
  changes: SimulationChange[];
  assumptions: string[];
}

interface Choice {
  catchUp: boolean;
  helperId: number | null;
}

interface Props {
  open: boolean;
  projectId: number;
  period: { start: string; end: string };
  /** PM은 별도 수동 분석을 명시적으로 선택할 수 있다. 기본은 현재 공식 분석이다. */
  canAnalyze: boolean;
  officialSnapshotId: number;
  targets: RiskTaskRow[];
  people: { id: number; name: string }[];
  onClose: () => void;
  onDone: (outcome: SimulationOutcome) => void;
}

/**
 * 가상 시뮬레이션은 기본적으로 지금 보는 공식 분석에 적용한다.
 * PM이 별도 수동 분석을 명시적으로 선택한 경우에만 선택 기간으로 새 분석을 생성한다.
 * 실제 WBS는 바뀌지 않으며, 점수 차이는 서버의 displayRiskReduction만 쓴다.
 */
export default function RiskSimulationDialog({ open, projectId, period, canAnalyze, officialSnapshotId, targets, people, onClose, onDone }: Props) {
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [step, setStep] = useState<"analysis" | "simulation" | null>(null);
  const busy = step !== null;
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  /** 닫으면 진행 중 요청을 멈춰 닫힌 뒤 결과가 반영되지 않게 한다 */
  const close = () => {
    controller.current?.abort();
    setStep(null);
    setManual(false);
    onClose();
  };
  const choiceOf = (taskId: number): Choice => choices[taskId] ?? { catchUp: false, helperId: null };
  const update = (taskId: number, patch: Partial<Choice>) => setChoices((prev) => ({ ...prev, [taskId]: { ...choiceOf(taskId), ...patch } }));

  const changes: SimulationChange[] = [];
  const assumptions: string[] = [];
  targets.forEach((row) => {
    const c = choiceOf(row.taskId);
    if (c.catchUp && row.d05 < 0) {
      changes.push({ type: "PROGRESS", taskId: row.taskId, progressPercent: Math.ceil(row.d04) });
      assumptions.push(formatLabel(T.simAssumeCatchUp, { name: row.name, value: fmt(Math.ceil(row.d04)) }));
    }
    const helper = people.find((p) => p.id === c.helperId);
    if (helper && !row.assignees.some((a) => a.id === helper.id)) {
      changes.push({ type: "ASSIGNEES", taskId: row.taskId, assigneeIds: [...row.assignees.map((a) => a.id), helper.id] });
      assumptions.push(formatLabel(T.simAssumeHelper, { name: row.name, helper: helper.name }));
    }
  });
  const tooMany = changes.length > MAX_SIMULATION_CHANGES;

  const run = async () => {
    if (busy || changes.length === 0 || tooMany) return;
    setStep(canAnalyze && manual ? "analysis" : "simulation");
    setError(null);
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    let snapshotId = officialSnapshotId;
    if (canAnalyze && manual) {
      const analysis = await runManualAnalysis({ projectId, startDate: period.start, endDate: period.end, signal: current.signal });
      if (current.signal.aborted) return;
      if (analysis.ok !== true || !analysis.data) {
        setStep(null);
        setError(T.simFailed);
        return;
      }
      snapshotId = analysis.data.snapshotId;
      setStep("simulation");
    }
    const result = await runSimulation({ projectId, snapshotId, changes, signal: current.signal });
    if (current.signal.aborted) return;
    setStep(null);
    if (result.ok !== true) {
      setError(result.failure.kind === "timeout" ? T.requestTimeout : result.failure.kind === "http" && result.failure.status === 400 ? T.simInvalid : T.simFailed);
      return;
    }
    setManual(false);
    onDone({ result: result.data, changes, assumptions });
  };

  const footer = (
    <div className="flex justify-end gap-2">
      <button type="button" className="btn-outline" onClick={close}>
        {T.close}
      </button>
      <button type="button" className="btn-primary" onClick={run} disabled={busy || changes.length === 0 || tooMany} aria-busy={busy}>
        {busy && <ProcessingSpinner />} {busy ? T.simRunning : T.simRun}
      </button>
    </div>
  );

  return (
    <Modal open={open} title={T.simTitle} description={T.simDescription} onClose={close} footer={footer} width="max-w-2xl">
      <p className="text-caption text-fg-muted">{formatLabel(T.simOfficialBase, { id: officialSnapshotId })}</p>
      {canAnalyze && (
        <div className="mt-2 space-y-1">
          <label className="flex items-center gap-2 text-label text-fg">
            <input type="checkbox" checked={manual} disabled={busy} onChange={(e) => setManual(e.target.checked)} />
            {T.simManualChoice}
          </label>
          {manual && <p className="text-caption text-fg-muted">{T.simPeriod} {period.start} ~ {period.end} · {T.simManualHint}</p>}
        </div>
      )}
      {busy && <div className="mt-3"><ProcessingSteps title={T.simRunning} steps={canAnalyze && manual ? [P.simulationConditions, P.manualAnalysis, P.simulationCalc, P.effectReview] : [P.simulationConditions, P.simulationCalc, P.effectReview]} activeIndex={canAnalyze && manual && step === "simulation" ? 2 : 1} compact ai={false} /></div>}
      {targets.length === 0 ? (
        <p className="mt-3 text-label text-fg-muted">{T.simNoTarget}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {targets.map((row) => {
            const c = choiceOf(row.taskId);
            const canCatchUp = row.d05 < 0;
            return (
              <li key={row.taskId} className="space-y-2 py-3">
                <p className="text-label font-semibold text-fg-strong">
                  {row.name} <span className="font-normal text-fg-muted">· {assigneeText(row.assignees)}</span>
                </p>
                {canCatchUp && (
                  <label className="flex items-center gap-2 text-label text-fg">
                    <input type="checkbox" className="h-4 w-4" checked={c.catchUp} disabled={busy} onChange={(e) => update(row.taskId, { catchUp: e.target.checked })} />
                    {formatLabel(T.simCatchUp, { value: fmt(Math.ceil(row.d04)) })}
                  </label>
                )}
                <label className="flex flex-wrap items-center gap-2 text-label text-fg">
                  {T.simHelper}
                  <select className="field w-auto py-1" value={c.helperId ?? ""} disabled={busy} onChange={(e) => update(row.taskId, { helperId: e.target.value === "" ? null : Number(e.target.value) })}>
                    <option value="">{T.simNoHelper}</option>
                    {people
                      .filter((p) => !row.assignees.some((a) => a.id === p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {(changes.length === 0 || tooMany) && targets.length > 0 && <p className="mt-2 text-caption text-fg-muted">{formatLabel(T.simNeedChange, { max: MAX_SIMULATION_CHANGES })}</p>}
      {error && (
        <p role="alert" className="mt-2 text-label text-danger">
          {error}
        </p>
      )}
    </Modal>
  );
}
