import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import {
  fetchTaskPredecessors,
  MAX_PREDECESSORS,
  replaceTaskPredecessors,
  type Predecessor,
} from "@/features/wbs/api/dependencyApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import { DEPENDENCY_TEXT } from "@/features/wbs/i18n/ko";
import {
  interpretDependencyFailure,
  predecessorCandidates,
  predecessorDelayLabel,
  predecessorOptions,
  successorImpactLabel,
  validatePredecessorSelection,
} from "@/features/wbs/utils/dependencyRules";
import { formatLabel } from "@/shared/i18n/store";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; predecessors: Predecessor[] };

interface Props {
  projectId: number;
  /** 후행 작업(선행 작업을 고를 대상) */
  successor: WbsItem;
  /** WBS 트리(작업 > 하위작업). 선행 작업 선택지 */
  tree: WbsItem[];
  /** 화면 안내용 권한. 최종 판정은 서버 */
  canEdit: boolean;
  onClose: () => void;
  /** 저장 성공. 화면 알림 문구를 받는다 */
  onSaved: (message: string) => void;
  /** 권한·대상이 바뀌어 WBS를 다시 받아야 할 때. 알림 문구를 받는다 */
  onStale: (message: string) => void;
}

const FORM_ID = "task-dependency-form";

/** 연결된 선행 작업 한 줄: 상태, 종료일, 서버가 계산한 지연·후행 영향 */
function PredecessorRow({ predecessor, statusLabel }: { predecessor: Predecessor; statusLabel: string }) {
  const delay = predecessorDelayLabel(predecessor);
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5 text-[12.5px]">
      <span className="min-w-0 flex-1 truncate font-medium text-foreground-900">{predecessor.name}</span>
      {predecessor.endDate && (
        <span className="text-[11.5px] tabular-nums text-foreground-500">{formatLabel(DEPENDENCY_TEXT.endDate, { date: predecessor.endDate })}</span>
      )}
      <StatusBadge status={predecessor.status} label={statusLabel} />
      {delay && <Badge className="border-amber-200 bg-amber-50 text-amber-800">{delay}</Badge>}
      {predecessor.impactsSuccessor && (
        <span title={DEPENDENCY_TEXT.impactTitle}>
          <Badge className="border-rose-200 bg-rose-50 text-rose-700">
            <i className="ri-error-warning-line mr-0.5" aria-hidden="true" />
            {DEPENDENCY_TEXT.impact}
          </Badge>
        </span>
      )}
    </li>
  );
}

/**
 * 작업 하나의 선행 작업(FR-WBS-03). 열 때 서버에서 받고, 편집 권한이 있으면 전체 교체(PUT)로 저장한다.
 * 화면에 보이는 연결은 언제나 서버 응답이다(가짜 성공 없음). 순환·잘못된 대상은 서버가 400으로 알려 준다.
 */
export default function TaskDependencyDialog({ projectId, successor, tree, canEdit, onClose, onSaved, onStale }: Props) {
  const hintId = useId();
  // WBS 표와 같은 공통 코드 라벨을 쓴다(관리자가 바꾼 상태 문구가 같게 보이도록)
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [selected, setSelected] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  // 부모가 다시 그려질 때마다 새 함수가 와도 조회를 다시 하지 않게 최신 콜백만 기억한다
  const onStaleRef = useRef(onStale);
  useEffect(() => {
    onStaleRef.current = onStale;
  }, [onStale]);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: "loading" });
    void fetchTaskPredecessors({ projectId, taskId: successor.id, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) {
        setState({ phase: "ready", predecessors: result.data.predecessors });
        setSelected(result.data.predecessors.map((p) => p.id));
        return;
      }
      const view = interpretDependencyFailure("load", result.failure);
      if (view.reload) {
        onStaleRef.current(view.message);
        return;
      }
      setState({ phase: "error", message: view.message });
    });
  }, [projectId, successor.id]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit || submittingRef.current || state.phase !== "ready") return;
    const checked = validatePredecessorSelection(successor.id, selected);
    if (checked.ok === false) {
      setError(checked.message);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    const controller = new AbortController();
    controllerRef.current = controller;
    const result = await replaceTaskPredecessors({ projectId, taskId: successor.id, predecessorTaskIds: checked.ids, signal: controller.signal });
    submittingRef.current = false;
    if (controller.signal.aborted) return;
    setSubmitting(false);
    if (result.ok === true) {
      onSaved(formatLabel(DEPENDENCY_TEXT.saved, { name: successor.name }));
      return;
    }
    const view = interpretDependencyFailure("save", result.failure);
    if (view.reload) onStale(view.message);
    else setError(view.message);
  };

  const body = () => {
    if (state.phase === "loading") {
      return (
        <p className="py-6 text-center text-[12.5px] text-foreground-500" role="status">
          {DEPENDENCY_TEXT.loading}
        </p>
      );
    }
    if (state.phase === "error") {
      return (
        <div className="space-y-2 py-4 text-center">
          <p role="alert" className="text-[12.5px] text-rose-700">
            {DEPENDENCY_TEXT.loadFailed} {state.message}
          </p>
          <button type="button" className="btn-outline py-1 text-[12px]" onClick={load}>
            {DEPENDENCY_TEXT.retry}
          </button>
        </div>
      );
    }

    const { predecessors } = state;
    const impact = successorImpactLabel(predecessors);
    const options = predecessorOptions(predecessorCandidates(tree, successor), predecessors);
    const chosen = new Set(selected);
    const full = chosen.size >= MAX_PREDECESSORS;
    const toggle = (id: number) => setSelected((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));

    return (
      <form id={FORM_ID} className="space-y-3" onSubmit={submit} noValidate>
        {impact && (
          <p role="status" className="rounded-md bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
            <i className="ri-error-warning-line mr-1" aria-hidden="true" />
            {impact}
          </p>
        )}
        <section aria-label={DEPENDENCY_TEXT.current}>
          <h3 className="text-[12px] font-medium text-foreground-700">{DEPENDENCY_TEXT.current}</h3>
          {predecessors.length === 0 ? (
            <p className="py-1.5 text-[12px] text-foreground-500">{DEPENDENCY_TEXT.none}</p>
          ) : (
            <ul className="divide-y divide-background-200">
              {predecessors.map((p) => (
                <PredecessorRow key={p.id} predecessor={p} statusLabel={taskStatusLabelOf(TASK_STATUS_TO_CODE[p.status])} />
              ))}
            </ul>
          )}
        </section>

        {canEdit ? (
          <fieldset className="space-y-1" aria-describedby={hintId} disabled={submitting}>
            <legend className="text-[12px] font-medium text-foreground-700">{DEPENDENCY_TEXT.pick}</legend>
            <p id={hintId} className="text-[11.5px] text-foreground-500">
              {formatLabel(DEPENDENCY_TEXT.pickHint, { max: MAX_PREDECESSORS })}
            </p>
            {options.length === 0 ? (
              <p className="text-[12px] text-foreground-500">{DEPENDENCY_TEXT.noCandidates}</p>
            ) : (
              <ul className="max-h-64 overflow-y-auto rounded-md border border-background-200 px-3 py-1.5">
                {options.map((option) => (
                  <li key={option.id}>
                    <label className={`flex items-center gap-2 py-1 text-[12.5px] text-foreground-800 ${option.depth === 1 ? "pl-6" : ""}`}>
                      <input
                        type="checkbox"
                        checked={chosen.has(option.id)}
                        disabled={full && !chosen.has(option.id)}
                        onChange={() => toggle(option.id)}
                      />
                      {option.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11.5px] text-foreground-600" role="status">
              {full ? formatLabel(DEPENDENCY_TEXT.limitReached, { max: MAX_PREDECESSORS }) : formatLabel(DEPENDENCY_TEXT.selected, { count: chosen.size })}
            </p>
          </fieldset>
        ) : (
          <p className="rounded-md bg-background-100 px-3 py-2 text-[12px] text-foreground-600">{DEPENDENCY_TEXT.readOnly}</p>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
            {error}
          </p>
        )}
      </form>
    );
  };

  return (
    <Modal
      open
      title={formatLabel(DEPENDENCY_TEXT.title, { name: successor.name })}
      description={DEPENDENCY_TEXT.description}
      onClose={onClose}
      width="max-w-xl"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
            {canEdit ? DEPENDENCY_TEXT.cancel : DEPENDENCY_TEXT.close}
          </button>
          {canEdit && (
            <button type="submit" form={FORM_ID} className="btn-primary" disabled={submitting || state.phase !== "ready"}>
              {submitting ? DEPENDENCY_TEXT.submitting : DEPENDENCY_TEXT.submit}
            </button>
          )}
        </div>
      }
    >
      {body()}
    </Modal>
  );
}
