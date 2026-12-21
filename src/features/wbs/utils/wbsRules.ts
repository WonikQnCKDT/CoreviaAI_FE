import { parseHoursInput } from "@/features/wbs/utils/effortHours";
import type { ApiFailure } from "@/shared/api/client";
import type { ActionPermission, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor, ProjectFeature, ServerProjectMember } from "@/features/project/api/projectApi";
import { actionScopesOf, canDo, canDoOn, type ActionScopes } from "@/features/project/utils/actionScopes";
import type {
  ApplyDraftBody,
  DraftInput,
  DraftMilestone,
  DraftTask,
  TaskPriority,
  TaskType,
  WbsItem,
  WbsStatus,
  WbsTaskCreateAttributes,
  WbsTaskFields,
} from "@/features/wbs/api/wbsApi";
import { WBS_DRAFT_TEXT, WBS_FORM_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import type { TaskStatus } from "@/types";

/* =====================================================================
 * 권한 (NFR-05, 요구사항 명세서 3.3 WBS-01, BE ProjectActionGate → WbsEditor)
 * 역할별 권한 표의 범위로 판정한다. 최상위 작업 등록·이동·삭제·담당자 변경은 표와 상관없이 PM만 한다.
 * 화면 표시용 판단일 뿐이다. 최종 판정은 서버가 하고, 서버가 403을 주면 그 결과를 따른다.
 * ===================================================================== */

export interface WbsViewer {
  /** 서버 사용자 ID */
  userId: number | null;
  /** 이 프로젝트에서 맡은 역할 전체. 멤버가 아니면 빈 배열. 허용 권한은 역할들의 합집합이다(FR-PRJ-04) */
  actors: readonly ProjectActor[];
  /** 맡은 역할로 할 수 있는 행위. 없는 행위는 할 수 없다 */
  scopes: ActionScopes;
}

export const wbsViewerOf = function ({
  members,
  userId,
  permissions,
  features,
  readOnly = false,
}: {
  members: readonly ServerProjectMember[];
  userId: number | null;
  permissions: readonly ActionPermission[];
  features?: readonly ProjectFeature[];
  /** 경영진은 멤버여도 프로젝트를 조회만 한다(BE 시스템 역할 판정이 먼저다) */
  readOnly?: boolean;
}): WbsViewer {
  const actors = readOnly ? [] : (members.find((m) => m.userId === userId)?.actors ?? []);
  return { userId, actors, scopes: actionScopesOf({ permissions, actors, features }) };
};

export const isWbsPm = (viewer: WbsViewer) => viewer.actors.includes("pm");

type Assigned = { assignee: { id: number } | null; assignees?: readonly { id: number }[] };

/** 업무 하나를 바꾸는 행위. 범위가 전체이거나, 본인이면서 담당자(여러 명이면 그중 한 명)일 때. PM은 권한이 남아 있으면 모든 업무 */
export const canActOnTask = function (viewer: WbsViewer, action: ProjectAction, task: Assigned): boolean {
  const { userId, scopes } = viewer;
  const own = userId !== null && (task.assignee?.id === userId || (task.assignees ?? []).some((a) => a.id === userId));
  return canDoOn(scopes, action, own || isWbsPm(viewer));
};

/** 최상위 작업 등록·이동·삭제·담당자 변경: PM만 */
export const canManageWbs = (viewer: WbsViewer) => isWbsPm(viewer) && canDo(viewer.scopes, "wbsEdit");

/** 하위작업 추가: 상위 작업을 고칠 수 있는 사람. 하위작업 아래에는 만들 수 없다(2단계) */
export const canAddSubtask = (viewer: WbsViewer, parent: WbsItem) => parent.parentTaskId === null && canActOnTask(viewer, "wbsEdit", parent);

/** 기본 필드·선행 작업 수정 */
export const canEditItem = (viewer: WbsViewer, item: WbsItem) => canActOnTask(viewer, "wbsEdit", item);

/** 진척률: 하위작업이 없는 항목만. 서버는 업무 상세 수정 권한으로 판정한다 */
export const canEditProgress = (viewer: WbsViewer, item: WbsItem) => item.subtasks.length === 0 && canActOnTask(viewer, "taskEdit", item);

/**
 * WBS에서 상태 바꾸기(2026-11-30 결정). 서버에 WBS 상태 변경 API가 없어 칸반 카드 이동 API(05. 칸반)로 옮긴다.
 * 하위작업이 있는 항목은 상태가 하위작업 기준으로 계산되므로 바꿀 수 없다. 권한은 칸반 카드 이동과 같다.
 */
export const canChangeStatus = (viewer: WbsViewer, item: WbsItem) => item.subtasks.length === 0 && canActOnTask(viewer, "kanbanMove", item);

/** 바꿀 상태의 첫 컬럼(정렬 순서, 같으면 ID 순). 그 상태의 컬럼이 없으면 null */
export const firstColumnOfStatus = function (
  columns: readonly { id: number; statusCategory: WbsStatus; sortOrder: number }[],
  status: WbsStatus,
): number | null {
  const candidates = columns.filter((c) => c.statusCategory === status).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  return candidates[0]?.id ?? null;
};

/** 할 수 있는 범위 안내. WBS를 못 고쳐도 진척률·상태를 바꿀 수 있으면 조회만 한다고 하지 않는다 */
export const viewerNote = function (viewer: WbsViewer): string | null {
  const { scopes } = viewer;
  if (canManageWbs(viewer) || scopes.wbsEdit === "all") return null;
  if (scopes.wbsEdit === "own") return WBS_TEXT.memberNote;
  return canDo(scopes, "taskEdit") || canDo(scopes, "kanbanMove") ? null : WBS_TEXT.viewerNote;
};

/* =====================================================================
 * 이동 (PUT .../position). index는 자신을 뺀 형제 목록에서의 위치
 * ===================================================================== */

export const siblingsOf = (tree: WbsItem[], item: WbsItem) =>
  item.parentTaskId === null ? tree.filter((t) => t.phaseId === item.phaseId) : (tree.find((t) => t.id === item.parentTaskId)?.subtasks ?? []);

/**
 * 같은 단계(또는 같은 상위 작업) 안에서 한 칸 위·아래로. 서버의 형제 목록은 단계와 상관없이 최상위 작업 전체라서
 * 화면의 이웃 항목 위치를 서버 형제 목록 기준 index로 바꿔 보낸다. 옮길 수 없으면 null.
 */
export const moveTarget = function (tree: WbsItem[], item: WbsItem, direction: "up" | "down"): { parentTaskId: number | null; index: number } | null {
  const visible = siblingsOf(tree, item);
  const at = visible.findIndex((t) => t.id === item.id);
  const neighbor = visible[direction === "up" ? at - 1 : at + 1];
  if (at < 0 || !neighbor) return null;
  const serverSiblings = (item.parentTaskId === null ? tree : visible).filter((t) => t.id !== item.id);
  const neighborIndex = serverSiblings.findIndex((t) => t.id === neighbor.id);
  return { parentTaskId: item.parentTaskId, index: direction === "up" ? neighborIndex : neighborIndex + 1 };
};

export interface ReparentOption {
  parentTaskId: number | null;
  phaseId: number | null;
  name: string;
  index: number;
}

/**
 * 상위 작업 변경 후보(2단계 계층 규칙):
 * - 하위작업이 있는 최상위 작업은 다른 작업 아래로 옮길 수 없다.
 * - 하위작업은 최상위로 올리거나 다른 최상위 작업 아래로 옮길 수 있다.
 * - 하위작업이 없는 최상위 작업은 다른 최상위 작업 아래로 옮길 수 있다.
 */
export const reparentCandidates = function (tree: WbsItem[], item: WbsItem): ReparentOption[] {
  if (item.parentTaskId === null && item.subtasks.length > 0) return [];
  const options: ReparentOption[] = [];
  if (item.parentTaskId !== null) {
    options.push({ parentTaskId: null, phaseId: item.phaseId, name: "", index: tree.length });
  }
  for (const root of tree) {
    if (root.id === item.id || root.id === item.parentTaskId) continue;
    options.push({ parentTaskId: root.id, phaseId: root.phaseId, name: root.name, index: root.subtasks.length });
  }
  return options;
};

export const canReparent = (tree: WbsItem[], item: WbsItem) => reparentCandidates(tree, item).length > 0;

export type WbsDropPosition = "before" | "inside" | "after";

export type DropMoveValidation =
  | { ok: true; parentTaskId: number | null; index: number }
  | {
      ok: false;
      reason: "forbidden" | "notFound" | "sameItem" | "samePosition" | "descendant" | "maxDepth" | "crossPhase";
      message: string;
    };

export const findWbsItem = function (tree: WbsItem[], id: number): WbsItem | null {
  for (const task of tree) {
    if (task.id === id) return task;
    const sub = task.subtasks.find((s) => s.id === id);
    if (sub) return sub;
  }
  return null;
};

/**
 * 포인터 위치(clientY)와 대상 행의 사각형 영역으로 드롭 위치를 정한다.
 * - 상단 25%: 대상 앞(before)
 * - 중앙 50%: 대상의 하위작업(inside)
 * - 하단 25%: 대상 뒤(after)
 * 높이를 알 수 없는 환경(테스트 등)에서는 기본값("before")을 쓴다.
 */
export const resolveDropPosition = function (clientY: number, rect: { top: number; height: number }): WbsDropPosition {
  if (!Number.isFinite(clientY) || rect.height <= 0) return "before";
  const ratio = (clientY - rect.top) / rect.height;
  if (ratio < 0.25) return "before";
  if (ratio > 0.75) return "after";
  return "inside";
};

/**
 * HTML5 Drag & Drop 이동 유효성 검증 및 PUT .../position 요청 인자 계산.
 * - 권한: PM만 이동 가능
 * - 자기 자신·자손(자신의 하위작업)으로의 드롭 금지
 * - 2단계(작업 > 하위작업) 제한: 하위작업 아래로 이동 금지, 하위작업이 있는 작업의 하위 편입 금지
 * - 최상위 작업 간 순서 변경(before/after)은 같은 단계 내에서만 허용(BE PUT .../position은 최상위 이동 시 phaseId를 유지)
 */
export const resolveDropMove = function ({
  tree,
  viewer,
  draggedId,
  targetId,
  position,
}: {
  tree: WbsItem[];
  viewer: WbsViewer;
  draggedId: number;
  targetId: number;
  position: WbsDropPosition;
}): DropMoveValidation {
  if (!canManageWbs(viewer)) {
    return { ok: false, reason: "forbidden", message: WBS_TEXT.dragForbidden };
  }
  const dragged = findWbsItem(tree, draggedId);
  const target = findWbsItem(tree, targetId);
  if (!dragged || !target) {
    return { ok: false, reason: "notFound", message: WBS_TEXT.notFound };
  }
  if (dragged.id === target.id) {
    return { ok: false, reason: "sameItem", message: WBS_TEXT.dragSamePosition };
  }
  if (target.parentTaskId === dragged.id) {
    return { ok: false, reason: "descendant", message: WBS_TEXT.dragDescendant };
  }

  if (position === "inside") {
    if (target.parentTaskId !== null || dragged.subtasks.length > 0) {
      return { ok: false, reason: "maxDepth", message: WBS_TEXT.dragMaxDepth };
    }
    const destWithout = target.subtasks.filter((s) => s.id !== dragged.id);
    const newIndex = destWithout.length;
    if (dragged.parentTaskId === target.id) {
      const currentIndex = target.subtasks.findIndex((s) => s.id === dragged.id);
      if (currentIndex === newIndex) {
        return { ok: false, reason: "samePosition", message: WBS_TEXT.dragSamePosition };
      }
    }
    return { ok: true, parentTaskId: target.id, index: newIndex };
  }

  // before / after: target과 같은 부모 아래로 이동
  const newParentId = target.parentTaskId;
  if (newParentId !== null) {
    if (dragged.subtasks.length > 0) {
      return { ok: false, reason: "maxDepth", message: WBS_TEXT.dragMaxDepth };
    }
    const parent = tree.find((t) => t.id === newParentId);
    if (!parent) {
      return { ok: false, reason: "notFound", message: WBS_TEXT.notFound };
    }
    const destWithout = parent.subtasks.filter((s) => s.id !== dragged.id);
    const targetIndex = destWithout.findIndex((s) => s.id === target.id);
    if (targetIndex < 0) {
      return { ok: false, reason: "notFound", message: WBS_TEXT.notFound };
    }
    const newIndex = position === "before" ? targetIndex : targetIndex + 1;
    if (dragged.parentTaskId === newParentId) {
      const currentIndex = parent.subtasks.findIndex((s) => s.id === dragged.id);
      if (currentIndex === newIndex) {
        return { ok: false, reason: "samePosition", message: WBS_TEXT.dragSamePosition };
      }
    }
    return { ok: true, parentTaskId: newParentId, index: newIndex };
  }

  // 최상위(parentTaskId === null) 위치로 이동
  if (dragged.phaseId !== target.phaseId) {
    return { ok: false, reason: "crossPhase", message: WBS_TEXT.dragCrossPhase };
  }
  if (dragged.parentTaskId === null) {
    const visibleSamePhase = tree.filter((t) => t.phaseId === dragged.phaseId);
    const currentVisibleIndex = visibleSamePhase.findIndex((t) => t.id === dragged.id);
    const visibleWithout = visibleSamePhase.filter((t) => t.id !== dragged.id);
    const targetVisibleIndex = visibleWithout.findIndex((t) => t.id === target.id);
    const newVisibleIndex = position === "before" ? targetVisibleIndex : targetVisibleIndex + 1;
    if (currentVisibleIndex === newVisibleIndex) {
      return { ok: false, reason: "samePosition", message: WBS_TEXT.dragSamePosition };
    }
  }
  const serverSiblings = tree.filter((t) => t.id !== dragged.id);
  const targetServerIndex = serverSiblings.findIndex((t) => t.id === target.id);
  if (targetServerIndex < 0) {
    return { ok: false, reason: "notFound", message: WBS_TEXT.notFound };
  }
  return {
    ok: true,
    parentTaskId: null,
    index: position === "before" ? targetServerIndex : targetServerIndex + 1,
  };
};

export interface PhaseSummary {
  taskCount: number;
  startDate: string | null;
  endDate: string | null;
  totalEffort: number | null;
}

/**
 * 단계(phase) 그룹의 기간·예상공수를 소속 작업에서 파생한다(FR-WBS-01 상위 기간 자동 산출).
 * - 시작일: 소속 작업(하위작업이 있으면 하위작업 기준) 중 유효한 시작일의 최솟값
 * - 종료일: 소속 작업(하위작업이 있으면 하위작업 기준) 중 유효한 종료일의 최댓값
 * - 예상공수 합계: 말단 작업 기준(하위작업에 공수가 있으면 하위작업 합, 없으면 상위 작업 공수)으로 중복 없이 합산
 */
export const derivePhaseSummary = function (tasks: WbsItem[]): PhaseSummary {
  let startDate: string | null = null;
  let endDate: string | null = null;
  let effortSum = 0;
  let hasEffort = false;

  const collectDate = (target: WbsItem) => {
    if (target.startDate && (startDate === null || target.startDate < startDate)) {
      startDate = target.startDate;
    }
    if (target.endDate && (endDate === null || target.endDate > endDate)) {
      endDate = target.endDate;
    }
  };

  for (const task of tasks) {
    if (task.subtasks.length > 0) {
      const hasSubDate = task.subtasks.some((sub) => Boolean(sub.startDate || sub.endDate));
      if (hasSubDate) {
        for (const sub of task.subtasks) collectDate(sub);
      } else {
        collectDate(task);
      }

      const subEfforts = task.subtasks.filter((sub) => sub.estimatedEffort !== null);
      if (subEfforts.length > 0) {
        for (const sub of subEfforts) effortSum += sub.estimatedEffort!;
        hasEffort = true;
      } else if (task.estimatedEffort !== null) {
        effortSum += task.estimatedEffort;
        hasEffort = true;
      }
    } else {
      collectDate(task);
      if (task.estimatedEffort !== null) {
        effortSum += task.estimatedEffort;
        hasEffort = true;
      }
    }
  }

  return {
    taskCount: tasks.length,
    startDate,
    endDate,
    totalEffort: hasEffort ? Math.round(effortSum * 10) / 10 : null,
  };
};

/**
 * WBS 화면 표시용 상태:
 * - 하위작업이 없으면 서버 상태를 그대로 보여 준다.
 * - 하위작업이 있으면 하위작업 상태를 기준으로 계산한다(모두 완료 → 완료, 모두 대기 → 대기, 검토·완료만 → 검토, 그 외 → 진행).
 */
export const deriveDisplayStatus = function (item: WbsItem): TaskStatus {
  if (item.subtasks.length === 0) return item.status;
  const statuses = item.subtasks.map((sub) => sub.status);
  if (statuses.every((s) => s === "done")) return "done";
  if (statuses.every((s) => s === "todo")) return "todo";
  if (statuses.every((s) => s === "review" || s === "done")) return "review";
  return "progress";
};

/* =====================================================================
 * 입력 검증 (서버 DTO 제약과 같게)
 * ===================================================================== */

export interface WbsFormValues {
  name: string;
  description: string;
  phaseId: number | null;
  /** 담당자 여러 명(고른 순서). 첫 사람이 대표 담당자 */
  assigneeUserIds: number[];
  startDate: string;
  endDate: string;
  /** 예상 소요 시간(h) 입력칸 그대로(빈 문자열 = 미입력, 편집 중 입력을 보존) */
  hours: string;
  taskType?: TaskType;
  priority?: TaskPriority;
  completionCriteria?: string;
}

/**
 * initialHours: 수정 화면을 열 때의 시간 입력값. 바뀌지 않았으면 hoursChanged=false로 시간을 보내지 않는다
 * (예전 MD만 있는 업무에서 다른 필드만 고칠 때 시간을 지어내지 않는다).
 */
export const validateWbsForm = function (
  values: WbsFormValues,
  initialHours = "",
): { ok: true; fields: WbsTaskFields; attributes: WbsTaskCreateAttributes } | { ok: false; message: string } {
  const name = values.name.trim();
  if (!name) return { ok: false, message: WBS_FORM_TEXT.nameRequired };
  if (name.length > 200) return { ok: false, message: WBS_FORM_TEXT.nameTooLong };
  if (values.description.trim().length > 2000) return { ok: false, message: WBS_FORM_TEXT.descriptionTooLong };
  const completionCriteria = values.completionCriteria ?? "";
  if (completionCriteria.trim().length > 2000) return { ok: false, message: WBS_FORM_TEXT.completionCriteriaTooLong };
  if (!values.startDate || !values.endDate) return { ok: false, message: WBS_FORM_TEXT.dateRequired };
  if (values.startDate > values.endDate) return { ok: false, message: WBS_FORM_TEXT.dateOrder };
  const hours = parseHoursInput(values.hours);
  if (!hours.ok) return { ok: false, message: WBS_FORM_TEXT.hoursInvalid };
  return {
    ok: true,
    fields: {
      name,
      description: values.description,
      assigneeUserId: values.assigneeUserIds[0] ?? null,
      assigneeUserIds: [...new Set(values.assigneeUserIds)],
      startDate: values.startDate,
      endDate: values.endDate,
      estimatedHours: hours.value === null ? null : Number(hours.value),
      hoursChanged: values.hours.trim() !== initialHours.trim(),
    },
    attributes: {
      taskType: values.taskType ?? "task",
      priority: values.priority ?? "medium",
      completionCriteria,
    },
  };
};

export const parseProgress = function (raw: string): number | null {
  const value = raw.trim();
  if (!/^\d{1,3}$/.test(value)) return null;
  const num = Number(value);
  return num <= 100 ? num : null;
};

/* =====================================================================
 * 실패 해석. 오류 본문에 code가 없어(공통 규약 6절) API마다 HTTP status로 정한다.
 * 한 status에 여러 상황이 있는 400은 서버 메시지를 보여 준다.
 * ===================================================================== */

export type WbsAction = "load" | "create" | "update" | "move" | "delete" | "progress";

export interface WbsFailureView {
  message: string;
  /** 서버의 최신 트리를 다시 받아야 하는지(권한·version·대상 변화) */
  reload: boolean;
}

/** 네트워크·timeout·5xx 등 API와 상관없는 공통 실패 문구 */
export const commonMessage = function (failure: ApiFailure): string {
  if (failure.kind === "network") return WBS_TEXT.network;
  if (failure.kind === "timeout") return WBS_TEXT.timeout;
  if (failure.kind === "http" && failure.status >= 500) return WBS_TEXT.serverError;
  return WBS_TEXT.unknown;
};

export const interpretWbsFailure = function (action: WbsAction, failure: ApiFailure): WbsFailureView {
  if (failure.kind !== "http") return { message: commonMessage(failure), reload: false };
  const { status } = failure;
  if (action === "load") {
    // 404: PROJECT_NOT_FOUND·FEATURE_DISABLED — 화면이 따로 안내한다
    return { message: status === 404 ? WBS_TEXT.unavailable : commonMessage(failure), reload: false };
  }
  if (status === 400) return { message: failure.message || WBS_TEXT.invalid, reload: false };
  // 403: PROJECT_PM_ONLY·WBS_TASK_ASSIGNEE_ONLY — 역할·담당이 바뀌었을 수 있다
  if (status === 403) return { message: WBS_TEXT.forbidden, reload: true };
  // 404: WBS_TASK_NOT_FOUND·PROJECT_PHASE_NOT_FOUND 등 — 다른 사용자가 지웠을 수 있다
  if (status === 404) return { message: WBS_TEXT.notFound, reload: true };
  if (status === 409) {
    if (action === "delete") return { message: WBS_TEXT.inUse, reload: true };
    if (action === "create") return { message: WBS_TEXT.limitExceeded, reload: false };
    // update·move·progress: CONCURRENT_MODIFICATION
    return { message: WBS_TEXT.concurrent, reload: true };
  }
  return { message: commonMessage(failure), reload: false };
};

/* =====================================================================
 * AI 초안
 * ===================================================================== */

/** AI 초안에 첨부할 수 있는 자료 개수 상한. 서버는 노트(noteIds)·지식 허브 문서(knowledgeIds)·회사 문서(companyNoteIds)를 합쳐 5개까지 받는다 */
export const MAX_DRAFT_NOTES = 5;

/** 세 종류를 합친 첨부 개수. 서버처럼 같은 번호는 한 번만 센다 */
export const draftAttachmentCount = (input: Pick<DraftInput, "noteIds" | "knowledgeIds" | "companyNoteIds">) =>
  new Set(input.noteIds).size + new Set(input.knowledgeIds).size + new Set(input.companyNoteIds).size;

/**
 * 첨부 자료의 출처. 개인·프로젝트 노트는 noteIds, 지식 허브 공개 문서는 knowledgeIds(registrationId),
 * 회사 문서(전사 공용)는 companyNoteIds로 보낸다
 */
export type DraftSourceKind = "personal" | "project" | "hub" | "company";

/** 출처별로 요청 본문에 담을 필드 */
export const draftIdField = (kind: DraftSourceKind): "noteIds" | "knowledgeIds" | "companyNoteIds" =>
  kind === "hub" ? "knowledgeIds" : kind === "company" ? "companyNoteIds" : "noteIds";

export interface DraftSource {
  kind: DraftSourceKind;
  id: number;
  title: string;
}

/**
 * 네 목록을 한 첨부 목록으로 합친다. 순서는 개인 노트 → 프로젝트 노트 → 지식 허브 → 회사 문서.
 * 번호 체계가 다른 목록(노트·등록 번호·회사 문서)끼리는 숫자가 같아도 다른 자료다.
 * 내 노트를 프로젝트에 공유하면 두 목록에 같은 노트가 나오므로, 번호가 같은 프로젝트 노트는 개인 노트로 한 번만 둔다.
 * 번호가 양의 정수가 아닌 항목은 서버가 받지 않으므로 뺀다.
 */
export const mergeDraftSources = function (lists: Record<DraftSourceKind, { id: number; title: string }[]>): DraftSource[] {
  const valid = (item: { id: number }) => Number.isInteger(item.id) && item.id > 0;
  const noteIds = new Set<number>();
  const result: DraftSource[] = [];
  for (const kind of ["personal", "project"] as const) {
    for (const item of lists[kind].filter(valid)) {
      if (noteIds.has(item.id)) continue;
      noteIds.add(item.id);
      result.push({ kind, id: item.id, title: item.title });
    }
  }
  for (const kind of ["hub", "company"] as const) {
    const ids = new Set<number>();
    for (const item of lists[kind].filter(valid)) {
      if (ids.has(item.id)) continue;
      ids.add(item.id);
      result.push({ kind, id: item.id, title: item.title });
    }
  }
  return result;
};

/** 제목 검색(대소문자 무시). 이미 고른 자료는 검색어와 상관없이 계속 보인다 */
export const filterDraftSources = function (sources: DraftSource[], query: string, isPicked: (source: DraftSource) => boolean) {
  const keyword = query.trim().toLocaleLowerCase();
  if (!keyword) return sources;
  return sources.filter((source) => isPicked(source) || source.title.toLocaleLowerCase().includes(keyword));
};

export const validateDraftInput = function (input: DraftInput): string | null {
  const purpose = input.projectPurpose.trim();
  const requirements = input.requirementsText.trim();
  if (!purpose && !requirements) return WBS_DRAFT_TEXT.inputRequired;
  if (purpose.length > 2000) return WBS_DRAFT_TEXT.purposeTooLong;
  if (requirements.length > 20000) return WBS_DRAFT_TEXT.requirementsTooLong;
  const constraints = input.constraints.map((c) => c.trim()).filter(Boolean);
  if (constraints.length > 20 || constraints.some((c) => c.length > 200)) return WBS_DRAFT_TEXT.constraintsInvalid;
  if (input.userInstruction.trim().length > 1000) return WBS_DRAFT_TEXT.instructionTooLong;
  if (draftAttachmentCount(input) > MAX_DRAFT_NOTES) return WBS_DRAFT_TEXT.notesLimit;
  return null;
};

export type DraftAction = "generate" | "apply";

export interface DraftFailureView {
  message: string;
  /** 초안을 버리고 다시 만들어야 하는지(토큰 만료·이미 반영) */
  discardDraft: boolean;
}

export const interpretDraftFailure = function (action: DraftAction, failure: ApiFailure): DraftFailureView {
  if (failure.kind !== "http") return { message: commonMessage(failure), discardDraft: false };
  if (failure.code === "AI_SOURCE_EXPORT_BLOCKED") return { message: WBS_DRAFT_TEXT.sourceBlocked, discardDraft: false };
  const { status } = failure;
  if (status === 400) return { message: failure.message || WBS_TEXT.invalid, discardDraft: false };
  if (status === 403) return { message: WBS_DRAFT_TEXT.pmOnly, discardDraft: false };
  if (status === 404) {
    if (action === "generate" && failure.code === "NOTE_NOT_FOUND") return { message: WBS_DRAFT_TEXT.noteNotFound, discardDraft: false };
    if (action === "generate" && failure.code === "KNOWLEDGE_REGISTRATION_NOT_FOUND") return { message: WBS_DRAFT_TEXT.hubNotFound, discardDraft: false };
    if (action === "generate" && failure.code === "KNOWLEDGE_COMPANY_NOTE_NOT_FOUND") return { message: WBS_DRAFT_TEXT.companyNotFound, discardDraft: false };
    // apply의 404는 AI_DRAFT_EXPIRED가 가장 흔하다(PROJECT_NOT_FOUND·FEATURE_DISABLED과 status가 같다)
    return action === "apply" ? { message: WBS_DRAFT_TEXT.expired, discardDraft: true } : { message: WBS_TEXT.unavailable, discardDraft: false };
  }
  if (status === 409) {
    return action === "apply" ? { message: WBS_DRAFT_TEXT.alreadyApplied, discardDraft: true } : { message: commonMessage(failure), discardDraft: false };
  }
  if (status === 502) return { message: WBS_DRAFT_TEXT.aiFailed, discardDraft: false };
  if (status === 503) return { message: WBS_DRAFT_TEXT.aiUnavailable, discardDraft: false };
  if (status === 504) return { message: WBS_DRAFT_TEXT.aiTimeout, discardDraft: false };
  return { message: commonMessage(failure), discardDraft: false };
};

/** 검토 화면에서 PM이 고르고 고친 작업 */
export interface ReviewTask extends DraftTask {
  selected: boolean;
  /** 반영할 담당자(프로젝트 멤버만) */
  assigneeUserId: number | null;
}

export interface ReviewMilestone extends DraftMilestone {
  selected: boolean;
}

/**
 * AI 제안을 검토 상태로. AI 값은 신뢰하지 않는다:
 * - 단계는 프로젝트에 있는 단계만, 없으면 첫 단계
 * - 담당자는 프로젝트 멤버일 때만 미리 채운다
 * 처음에는 아무것도 선택하지 않는다(PM이 직접 승인, NFR-07·08).
 */
export const toReview = function ({
  tasks,
  milestones,
  phaseIds,
  memberIds,
}: {
  tasks: DraftTask[];
  milestones: DraftMilestone[];
  phaseIds: number[];
  memberIds: number[];
}): { tasks: ReviewTask[]; milestones: ReviewMilestone[] } {
  const firstPhase = phaseIds[0] ?? null;
  return {
    tasks: tasks.map((task) => ({
      ...task,
      phaseId: task.phaseId !== null && phaseIds.includes(task.phaseId) ? task.phaseId : firstPhase,
      assigneeUserId: task.suggestedAssigneeId !== null && memberIds.includes(task.suggestedAssigneeId) ? task.suggestedAssigneeId : null,
      selected: false,
    })),
    milestones: milestones.map((m) => ({ ...m, selected: false })),
  };
};

/**
 * 선택한 항목만 반영 요청으로. 선택하지 않은 작업을 가리키는 선행·마일스톤 연결은 뺀다
 * (서버는 요청에 없는 tempId를 400 INVALID_WBS_DRAFT_REFERENCE로 거부한다).
 */
export const buildApplyBody = function ({
  draftToken,
  tasks,
  milestones,
}: {
  draftToken: string;
  tasks: ReviewTask[];
  milestones: ReviewMilestone[];
}): { ok: true; body: ApplyDraftBody } | { ok: false; message: string } {
  const chosenTasks = tasks.filter((t) => t.selected);
  const chosenMilestones = milestones.filter((m) => m.selected);
  if (chosenTasks.length === 0 && chosenMilestones.length === 0) return { ok: false, message: WBS_DRAFT_TEXT.nothingSelected };
  for (const task of chosenTasks) {
    if (!task.name.trim()) return { ok: false, message: WBS_DRAFT_TEXT.taskNameRequired };
    if (!task.startDate || !task.endDate) return { ok: false, message: formatLabel(WBS_DRAFT_TEXT.taskDateRequired, { name: task.name.trim() }) };
    if (task.startDate > task.endDate) return { ok: false, message: formatLabel(WBS_DRAFT_TEXT.taskDateOrder, { name: task.name.trim() }) };
  }
  for (const milestone of chosenMilestones) {
    if (!milestone.targetDate) return { ok: false, message: formatLabel(WBS_DRAFT_TEXT.milestoneDateRequired, { name: milestone.name.trim() }) };
  }
  const chosenIds = new Set(chosenTasks.map((t) => t.tempId));
  return {
    ok: true,
    body: {
      draftToken,
      tasks: chosenTasks.map((task) => ({
        tempId: task.tempId,
        phaseId: task.phaseId,
        name: task.name.trim(),
        description: task.description.trim() || null,
        startDate: task.startDate,
        endDate: task.endDate,
        estimatedHours: task.estimatedHours,
        assigneeUserId: task.assigneeUserId,
        dependencies: task.dependencies.filter((id) => id !== task.tempId && chosenIds.has(id)),
        subtasks: task.subtasks
          .filter((s) => s.name.trim())
          .map((s) => ({
            tempId: s.tempId,
            name: s.name.trim(),
            description: s.description.trim() || null,
            startDate: null,
            endDate: null,
            estimatedHours: s.estimatedHours,
            assigneeUserId: null,
          })),
      })),
      milestones: chosenMilestones.map((m) => ({
        tempId: m.tempId,
        name: m.name.trim(),
        targetDate: m.targetDate,
        relatedTaskIds: m.relatedTaskIds.filter((id) => chosenIds.has(id)),
      })),
      rejectedCount: Math.min(1000, tasks.length - chosenTasks.length + (milestones.length - chosenMilestones.length)),
    },
  };
};
