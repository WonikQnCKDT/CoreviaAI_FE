import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { completeTaskOnBoard } from "@/features/mywork/api/taskCompletion";
import { canEditProgress, completionFailureReason, parseProgress, progressFailureView, riskLinkOf } from "@/features/mywork/utils/todoRisk";
import { JudgmentBadge } from "@/features/risk/components/RiskParts";
import { RISK_DASHBOARD_TEXT } from "@/features/risk/i18n/ko";
import { updateTaskProgress } from "@/features/wbs/api/wbsApi";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 내 할 일의 배정 업무 줄에 붙는 AI 리스크 조각(10. AI 리스크 분석 API v2, SCRUM-89).
 * - 판정 배지: 최신 공식 분석에서 판정이 있는 말단 업무에만 둔다. 누르면 AI 리스크 지연 탭에서 그 업무를 연다.
 * - 진척률: 현재 값을 보이고, 말단 업무이고 version을 아는 때만 PATCH .../progress로 고친다.
 *   100%로 저장하면 칸반의 완료 컬럼으로 옮겨 상태도 완료로 바꾼다.
 *   판정은 공식 분석 결과라 진척률을 바꿔도 다음 공식 분석 전에는 그대로다.
 */

const JUDGMENT_LABEL = {
  delayOccurred: () => RISK_DASHBOARD_TEXT.judgeDelayOccurred,
  delayRisk: () => RISK_DASHBOARD_TEXT.judgeDelayRisk,
  progressBehind: () => RISK_DASHBOARD_TEXT.judgeBehind,
  normal: () => RISK_DASHBOARD_TEXT.judgeNormal,
  completed: () => RISK_DASHBOARD_TEXT.judgeCompleted,
} as const;

export function TodoJudgmentLink({ item }: { item: TodoItem }) {
  const to = riskLinkOf(item);
  if (!item.risk || !to) return null;
  return (
    <Link
      to={to}
      className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1"
      aria-label={formatLabel(T.judgmentLink, { judgment: JUDGMENT_LABEL[item.risk.delayJudgment](), name: item.title })}
      title={formatLabel(T.judgmentTitle, { date: item.risk.baseDate })}
    >
      <JudgmentBadge judgment={item.risk.delayJudgment} />
    </Link>
  );
}

/** 진척률 저장 결과 안내. 진척률은 저장했지만 완료 처리에 실패하면 error */
export interface ProgressNotice {
  tone: "success" | "error";
  text: string;
}

export function TodoProgress({ item, onSaved, onReload }: { item: TodoItem; onSaved: (notice: ProgressNotice) => void; onReload: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  if (typeof item.taskProgress !== "number") return null;
  const editable = canEditProgress(item);

  const open = () => {
    setValue(String(item.taskProgress));
    setError(null);
    setEditing(true);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !editable || item.projectId === null || typeof item.taskVersion !== "number") return;
    const progress = parseProgress(value);
    if (progress === null) {
      setError(T.progressInvalid);
      return;
    }
    if (progress === item.taskProgress) {
      setEditing(false);
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSaving(true);
    setError(null);
    const result = await updateTaskProgress({ projectId: item.projectId, taskId: item.id, progress, version: item.taskVersion, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) {
      const saved = result.data;
      // 100%로 저장하면 상태도 완료로 바꾼다(WBS 화면과 같은 규칙). 서버의 진척률 API는 상태를 바꾸지 않는다
      if (saved.progress >= 100 && saved.status !== "done") {
        const completion = await completeTaskOnBoard({ projectId: item.projectId, taskId: item.id, version: saved.version, signal: controller.signal });
        if (controller.signal.aborted) return;
        setSaving(false);
        setEditing(false);
        const reason = completionFailureReason(completion);
        onSaved(
          reason === null
            ? { tone: "success", text: formatLabel(T.progressSavedDone, { name: item.title }) }
            : { tone: "error", text: formatLabel(T.progressSavedStatusFailed, { name: item.title, reason }) },
        );
        return;
      }
      setSaving(false);
      setEditing(false);
      onSaved({ tone: "success", text: formatLabel(T.progressSaved, { name: item.title, value: saved.progress }) });
      return;
    }
    setSaving(false);
    if (result.failure.kind === "aborted") return;
    const view = progressFailureView(result.failure);
    setError(view.message);
    if (view.reload) {
      setEditing(false);
      onReload();
    }
  };

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="text-fg-muted">{formatLabel(T.progressValue, { value: item.taskProgress })}</span>
        {editable && (
          <button type="button" className="btn-ghost min-h-6 px-1.5 py-0.5 text-caption" aria-label={formatLabel(T.progressEditLabel, { name: item.title })} onClick={open}>
            {T.progressEdit}
          </button>
        )}
        {error && <span role="alert" className="text-danger">{error}</span>}
      </span>
    );
  }

  return (
    // 브라우저 기본 검증 말풍선 대신 같은 안내 문구(role=alert)로 알린다
    <form noValidate className="inline-flex flex-wrap items-center gap-1" onSubmit={submit}>
      <input
        type="number"
        min={0}
        max={100}
        step={1}
        inputMode="numeric"
        className="input h-7 w-16 px-2 py-0.5 text-caption"
        aria-label={formatLabel(T.progressInput, { name: item.title })}
        aria-invalid={error !== null}
        value={value}
        disabled={saving}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
      />
      <span className="text-fg-muted">%</span>
      <button type="submit" className="btn-primary min-h-6 px-2 py-0.5 text-caption" disabled={saving}>
        {saving ? T.progressSaving : T.progressSave}
      </button>
      <button type="button" className="btn-ghost min-h-6 px-2 py-0.5 text-caption" disabled={saving} onClick={() => setEditing(false)}>
        {T.progressCancel}
      </button>
      {error && <span role="alert" className="text-danger">{error}</span>}
    </form>
  );
}
