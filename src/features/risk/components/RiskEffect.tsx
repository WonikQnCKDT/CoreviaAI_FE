import { ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useEffect, useRef, useState } from "react";
import { saveScenario } from "@/features/risk/api/riskActionApi";
import type { SimulationOutcome } from "@/features/risk/components/RiskSimulationDialog";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 시나리오 이름 길이(10-1: 1~100자) */
const MAX_NAME = 100;

const scoreText = (v: number | null) => (v === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(v) }));
const changeText = (reduction: number | null) =>
  reduction === null ? T.recNotScored : reduction > 0 ? formatLabel(T.reduction, { value: fmt(reduction) }) : reduction < 0 ? formatLabel(T.increase, { value: fmt(-reduction) }) : T.noChange;

interface Props {
  projectId: number;
  outcome: SimulationOutcome;
  /** 시나리오 저장은 PM만(10-1). 그 밖은 결과만 본다 */
  canSave: boolean;
  onSaved: (snapshotId: number) => void;
}

/** 시뮬레이션 결과(현재 → 적용 후)와 PM의 시나리오 저장. requestId는 결과마다 하나라 다시 눌러도 한 번만 저장된다 */
export default function RiskEffect({ projectId, outcome, canSave, onSaved }: Props) {
  const { before, after, displayRiskReduction } = outcome.result;
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [requestId] = useState(newRequestId);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const trimmed = name.trim();
  const nameValid = trimmed.length >= 1 && trimmed.length <= MAX_NAME;

  const save = async () => {
    if (busy) return;
    if (!nameValid) return setNotice({ tone: "danger", text: T.scenarioNameInvalid });
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setNotice(null);
    const result = await saveScenario({ projectId, snapshotId: outcome.result.snapshotId, requestId, name: trimmed, changes: outcome.changes, signal: current.signal });
    if (current.signal.aborted) return;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: formatLabel(T.scenarioSaved, { name: trimmed }) });
      onSaved(outcome.result.snapshotId);
      return;
    }
    const f = result.failure;
    if (f.kind === "http" && f.status === 409) return setNotice({ tone: "danger", text: T.scenarioConflict });
    if (f.kind === "http" && f.status === 403) return setNotice({ tone: "danger", text: T.scenarioPmOnly });
    setNotice({ tone: "danger", text: f.kind === "http" && f.status === 400 ? T.scenarioNameInvalid : T.scenarioSaveFailed });
  };

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.currentScore}</p>
          <p className="mt-1 text-heading font-semibold text-fg-strong">{scoreText(before.riskScore)}</p>
        </div>
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.afterScore}</p>
          <p className="mt-1 text-heading font-semibold text-fg-selected">{scoreText(after.riskScore)}</p>
          <p className="text-caption text-fg-muted">{changeText(displayRiskReduction)}</p>
        </div>
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.expectedEnd}</p>
          <p className="mt-1 text-heading font-semibold text-fg-strong">
            {formatShort(before.projectExpectedEnd)} → {formatShort(after.projectExpectedEnd)}
          </p>
        </div>
      </div>
      <ul className="space-y-1">
        {outcome.assumptions.map((a) => (
          <li key={a} className="rounded-lg bg-surface-subtle px-3 py-2 text-label text-fg">
            {a}
          </li>
        ))}
      </ul>
      <p className="text-caption text-fg-muted">{T.assumptionNote}</p>
      {canSave ? (
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <label className="min-w-[220px] flex-1 text-caption text-fg-muted">
            {T.scenarioName}
            <input className="field mt-0.5" value={name} maxLength={MAX_NAME} placeholder={T.scenarioNamePlaceholder} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="button" className="btn-outline" onClick={save} disabled={busy} aria-busy={busy}>
            {busy && <ProcessingSpinner />} {busy ? T.scenarioSaving : T.scenarioSave}
          </button>
        </div>
      ) : (
        <p className="text-caption text-fg-muted">{T.scenarioPmOnly}</p>
      )}
      {notice && (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-label ${TONE[notice.tone]}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
