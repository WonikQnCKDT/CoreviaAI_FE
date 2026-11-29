import type { ApiFailure } from "@/shared/api/client";
import { MAX_PREDECESSORS, type Predecessor } from "@/features/wbs/api/dependencyApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import { DEPENDENCY_TEXT } from "@/features/wbs/i18n/ko";
import { canEditItem, commonMessage, type WbsViewer } from "@/features/wbs/utils/wbsRules";
import { formatLabel } from "@/shared/i18n/store";

/* =====================================================================
 * 권한 (BE TaskDependencyService.replace → WbsEditor.requireCanUpdate)
 * 선행 작업 변경은 후행 작업 수정과 같은 규칙이다: PM, 또는 후행 작업을 담당한 개발자·QA.
 * 화면 표시용 판단일 뿐이고 최종 판정은 서버가 한다.
 * ===================================================================== */

export const canEditDependencies = (viewer: WbsViewer, successor: WbsItem) => canEditItem(viewer, successor);

/* =====================================================================
 * 선택지
 * ===================================================================== */

export interface PredecessorOption {
  id: number;
  name: string;
  /** 0: 작업, 1: 하위작업 */
  depth: 0 | 1;
}

/**
 * 후행 작업에 고를 수 있는 선행 작업. 자기 자신은 서버도 막는다(INVALID_WBS_DEPENDENCY).
 * 자기 하위작업과 자기 상위 작업은 계층 관계라 선후행으로 묶지 않게 뺀다(서버는 막지 않으므로 화면 안내다).
 * 순환 여부는 프로젝트 전체 관계가 있어야 알 수 있어 서버가 판정한다(400 WBS_DEPENDENCY_CYCLE).
 */
export const predecessorCandidates = function (tree: WbsItem[], successor: WbsItem): PredecessorOption[] {
  const ownSubtasks = new Set(successor.subtasks.map((sub) => sub.id));
  const excluded = (id: number) => id === successor.id || id === successor.parentTaskId || ownSubtasks.has(id);
  return tree.flatMap((task) => [
    ...(excluded(task.id) ? [] : [{ id: task.id, name: task.name, depth: 0 as const }]),
    ...task.subtasks.filter((sub) => !excluded(sub.id)).map((sub) => ({ id: sub.id, name: sub.name, depth: 1 as const })),
  ]);
};

/**
 * 화면에 보일 선택지 = 트리 후보 + 이미 연결돼 있지만 후보에 없는 선행 작업.
 * 트리가 조금 늦어도(다른 사용자가 연결) 연결을 몰래 끊지 않도록 서버가 준 연결은 항상 보이고 선택돼 있다.
 */
export const predecessorOptions = function (candidates: PredecessorOption[], linked: Predecessor[]): PredecessorOption[] {
  const known = new Set(candidates.map((c) => c.id));
  const extra = linked
    .filter((p) => !known.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, depth: (p.parentTaskId === null ? 0 : 1) as 0 | 1 }));
  return [...candidates, ...extra];
};

/** 보내기 전 확인: 자기 자신·0 이하·정수 아님을 빼고, 중복을 하나로, 상한 초과는 거부 */
export const validatePredecessorSelection = function (
  successorId: number,
  ids: number[],
): { ok: true; ids: number[] } | { ok: false; message: string } {
  const cleaned = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0 && id !== successorId))];
  if (cleaned.length > MAX_PREDECESSORS) return { ok: false, message: formatLabel(DEPENDENCY_TEXT.limitReached, { max: MAX_PREDECESSORS }) };
  return { ok: true, ids: cleaned };
};

/* =====================================================================
 * 지연·영향 표시. 서버가 계산한 값을 문구로만 바꾼다.
 * ===================================================================== */

export const predecessorDelayLabel = (p: Pick<Predecessor, "delayed" | "delayDays">): string | null =>
  p.delayed ? formatLabel(DEPENDENCY_TEXT.delayDays, { days: p.delayDays }) : null;

/** 후행 작업이 받는 영향 요약. 영향 주는 선행이 없으면 null */
export const successorImpactLabel = function (predecessors: Predecessor[]): string | null {
  const impacting = predecessors.filter((p) => p.impactsSuccessor);
  if (impacting.length === 0) return null;
  const maxDays = Math.max(...impacting.map((p) => p.delayDays));
  return formatLabel(DEPENDENCY_TEXT.impactSummary, { count: impacting.length, days: maxDays });
};

/* =====================================================================
 * 실패 해석. 오류 본문에 code가 없어 HTTP status로 정한다(wbsRules와 같은 방식).
 * ===================================================================== */

export type DependencyAction = "load" | "save";

export interface DependencyFailureView {
  message: string;
  /** WBS 트리를 다시 받아야 하는지(권한·대상 변화) */
  reload: boolean;
}

export const interpretDependencyFailure = function (action: DependencyAction, failure: ApiFailure): DependencyFailureView {
  if (failure.kind !== "http") return { message: commonMessage(failure), reload: false };
  const { status } = failure;
  // 404: WBS_TASK_NOT_FOUND·PROJECT_NOT_FOUND·FEATURE_DISABLED — 작업이 지워졌을 수 있다
  if (status === 404) return { message: DEPENDENCY_TEXT.notFound, reload: true };
  if (action === "save") {
    // 400: WBS_DEPENDENCY_CYCLE·INVALID_WBS_DEPENDENCY·개수 초과 — 서버 메시지가 이유를 정확히 말한다
    if (status === 400) return { message: failure.message || DEPENDENCY_TEXT.invalid, reload: false };
    // 403: PROJECT_PM_ONLY·WBS_TASK_ASSIGNEE_ONLY — 역할·담당이 바뀌었을 수 있다
    if (status === 403) return { message: DEPENDENCY_TEXT.forbidden, reload: true };
  }
  return { message: commonMessage(failure), reload: false };
};
