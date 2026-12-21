import { Fragment, useRef, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import ProgressBar from "@/components/ui/ProgressBar";
import RowMenu, { type RowMenuItem } from "@/components/ui/RowMenu";
import { parseRouteId } from "@/utils/routeId";
import WorkPlanTabs from "@/features/task/components/WorkPlanTabs";
import { useAuth } from "@/features/auth/authContext";
import { fetchBoard, moveBoardCard } from "@/features/board/api/boardApi";
import { assigneeNamesOf } from "@/features/board/utils/boardRules";
import {
  createWbsTask,
  deleteWbsTask,
  moveWbsTask,
  updateTaskProgress,
  updateWbsTask,
  type ProgressResult,
  type WbsItem,
  type WbsStatus,
  type WbsTaskCreateAttributes,
  type WbsTaskFields,
} from "@/features/wbs/api/wbsApi";
import ServerTaskDetailDialog from "@/features/board/components/ServerTaskDetailDialog";
import ServerMilestonePanel from "@/features/wbs/components/ServerMilestonePanel";
import TaskDependencyDialog from "@/features/wbs/components/TaskDependencyDialog";
import { canEditDependencies } from "@/features/wbs/utils/dependencyRules";
import WbsProgressDialog from "@/features/wbs/components/WbsProgressDialog";
import WbsReparentDialog from "@/features/wbs/components/WbsReparentDialog";
import WbsTaskFormDialog, { type WbsFormTarget } from "@/features/wbs/components/WbsTaskFormDialog";
import { useServerWbs } from "@/features/wbs/hooks/useServerWbs";
import { useServerProgressRefresh } from "@/features/project/hooks/useServerProjects";
import { DEPENDENCY_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import {
  canAddSubtask,
  canChangeStatus,
  canEditItem,
  canEditProgress,
  canManageWbs,
  canReparent,
  deriveDisplayStatus,
  derivePhaseSummary,
  findWbsItem,
  firstColumnOfStatus,
  interpretWbsFailure,
  moveTarget,
  reparentCandidates,
  resolveDropMove,
  resolveDropPosition,
  viewerNote,
  type ReparentOption,
  type WbsAction,
  type WbsDropPosition,
} from "@/features/wbs/utils/wbsRules";
import type { ApiResult } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { effortLabel } from "@/features/wbs/utils/effortHours";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import type { Project } from "@/types";
import { useRequestKey } from "@/hooks/useRequestKey";

type Notice = { tone: "success" | "error"; text: string } | null;
type DropTarget = { taskId: number; position: WbsDropPosition };

const period = (item: WbsItem) => (item.startDate && item.endDate ? `${item.startDate} ~ ${item.endDate}` : "-");
const STATUS_OPTIONS: WbsStatus[] = ["todo", "progress", "review", "done"];
/** 담당자 표시: 두 명까지 이름, 더 있으면 "외 n명" */
const VISIBLE_ASSIGNEES = 2;
const effortText = (item: WbsItem) => effortLabel(item.estimatedEffort, item.estimatedHours) ?? WBS_TEXT.noEffort;

const parseDraggedId = (dataTransfer: DataTransfer | null | undefined): number | null => {
  const raw = dataTransfer?.getData?.("text/plain");
  if (!raw) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
};

/**
 * api 모드 WBS(FR-WBS-01). 화면에 보이는 트리는 언제나 서버가 준 트리다.
 * 변경이 성공하면 응답의 트리 전체로 바꾸고, 실패하면 아무것도 바꾸지 않는다(가짜 성공 없음).
 * 버튼 노출은 역할에 따른 안내일 뿐이고 최종 판정은 서버가 한다.
 */
export default function ServerWbsView({ project }: { project: Project & { serverId: number } }) {
  const createKey = useRequestKey();
  // 캘린더의 마일스톤 항목에서 들어오면 그 마일스톤 행으로 이동한다
  const [searchParams] = useSearchParams();
  const focusMilestoneId = parseRouteId(searchParams.get("milestone"));
  const projectId = project.serverId;
  const { state, reload, replaceTree, viewer } = useServerWbs(projectId);
  const { mode } = useAuth();
  // 진척률·상태가 바뀌면 프로젝트·단계 진척률(서버 집계)도 다시 받는다
  const refreshProjectProgress = useServerProgressRefresh();
  // 기능 구성을 모르면(상세를 받기 전) 켜진 것으로 보고 서버 판정을 따른다
  const kanbanOff = project.features !== undefined && !project.features.includes("kanban");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [formTarget, setFormTarget] = useState<WbsFormTarget | null>(null);
  const [progressTarget, setProgressTarget] = useState<WbsItem | null>(null);
  const [reparentTarget, setReparentTarget] = useState<WbsItem | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [detailTaskId, setDetailTaskId] = useState<number | null>(null);
  const [dependencyTarget, setDependencyTarget] = useState<WbsItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const busyRef = useRef(false);
  const draggingIdRef = useRef<number | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);

  if (state.phase === "loading") {
    return <p className="py-10 text-center text-[13px] text-foreground-500" role="status">{WBS_TEXT.loading}</p>;
  }
  if (state.phase === "unavailable") {
    return <EmptyState icon="ri-node-tree" title={WBS_TEXT.unavailable} />;
  }
  if (state.phase === "error") {
    return (
      <EmptyState
        tone="danger"
        icon="ri-error-warning-line"
        title={WBS_TEXT.loadFailed}
        description={state.message}
        action={
          <button type="button" className="btn-outline" onClick={reload}>
            {WBS_TEXT.retry}
          </button>
        }
      />
    );
  }

  const { tree, phases, members } = state;
  const pm = canManageWbs(viewer);
  const note = viewerNote(viewer);
  const groups = [
    ...phases.map((phase) => ({ key: String(phase.id), phaseId: phase.id as number | null, name: phase.name })),
    // 단계 없는 프로젝트이거나 단계가 사라진 작업
    ...(tree.some((t) => t.phaseId === null || !phases.some((p) => p.id === t.phaseId))
      ? [{ key: "none", phaseId: null as number | null, name: WBS_TEXT.noPhase }]
      : []),
  ];
  const tasksOf = (phaseId: number | null) =>
    tree.filter((t) => (phaseId === null ? t.phaseId === null || !phases.some((p) => p.id === t.phaseId) : t.phaseId === phaseId));

  const closeDialogs = () => {
    setFormTarget(null);
    setProgressTarget(null);
    setReparentTarget(null);
    setDialogError("");
  };

  /** 변경 요청 하나를 보내고 결과를 반영한다. 동시에 두 요청을 보내지 않는다 */
  const run = async function <T>(
    action: WbsAction,
    request: () => Promise<ApiResult<T>>,
    onSuccess: (data: T) => string,
    { inDialog }: { inDialog: boolean },
  ): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setDialogError("");
    const result = await request();
    busyRef.current = false;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: onSuccess(result.data) });
      return true;
    }
    const view = interpretWbsFailure(action, result.failure);
    if (view.reload) reload();
    if (inDialog && !view.reload) setDialogError(view.message);
    else {
      setNotice({ tone: "error", text: view.message });
      if (inDialog) closeDialogs();
    }
    return false;
  };

  const submitForm = async ({
    phaseId,
    fields,
    attributes,
  }: {
    phaseId: number | null;
    fields: WbsTaskFields;
    attributes: WbsTaskCreateAttributes;
  }) => {
    if (!formTarget) return;
    const target = formTarget;
    const ok =
      target.kind === "edit"
        ? await run(
            "update",
            () => updateWbsTask({ projectId, taskId: target.item.id, phaseId: target.item.parentTaskId === null ? phaseId : target.item.phaseId, fields, version: target.item.version }),
            (change) => {
              replaceTree(change.tasks);
              return formatLabel(WBS_TEXT.updated, { name: fields.name });
            },
            { inDialog: true },
          )
        : await run(
            "create",
            () => {
              const parentTaskId = target.kind === "createSubtask" ? target.parent.id : null;
              const taskPhaseId = target.kind === "createTask" ? phaseId : null;
              return createWbsTask({
                projectId,
                parentTaskId,
                phaseId: taskPhaseId,
                fields,
                attributes,
                requestId: createKey.keyFor(JSON.stringify({ projectId, parentTaskId, phaseId: taskPhaseId, fields, attributes })),
              });
            },
            (change) => {
              createKey.done();
              replaceTree(change.tasks);
              return formatLabel(WBS_TEXT.created, { name: fields.name });
            },
            { inDialog: true },
          );
    if (ok) closeDialogs();
  };

  /** 작업 진척률·상태가 바뀐 뒤: 상위 작업·단계 진척률이 함께 바뀌므로 트리와 프로젝트 진척률을 다시 받는다 */
  const afterProgressChange = () => {
    reload();
    void refreshProjectProgress(projectId);
  };

  const submitProgress = async (progress: number) => {
    if (!progressTarget) return;
    const item = progressTarget;
    const saved: { value: ProgressResult | null } = { value: null };
    const ok = await run(
      "progress",
      () => updateTaskProgress({ projectId, taskId: item.id, progress, version: item.version }),
      (data) => {
        saved.value = data;
        return formatLabel(WBS_TEXT.progressSaved, { value: progress });
      },
      { inDialog: true },
    );
    if (!ok) return;
    closeDialogs();
    const result = saved.value;
    // 100%로 저장하면 상태도 완료로 바꾼다(2026-12-07 결정). 서버는 진척률만 바꾸므로 상태 변경 API를 이어서 부른다.
    // 상태를 바꿀 권한이 없으면 진척률만 저장된 채로 둔다. 상태 변경이 실패해도 저장한 진척률은 다시 받아 보여 준다
    if (result !== null && result.progress >= 100 && result.status !== "done" && canChangeStatus(viewer, item)) {
      const failed = (reason: string) => formatLabel(WBS_TEXT.progressSavedStatusFailed, { reason });
      if (kanbanOff) {
        setNotice({ tone: "error", text: failed(WBS_TEXT.statusKanbanOff) });
      } else {
        const changed = await changeStatus({ ...item, status: result.status, version: result.version }, "done", {
          success: formatLabel(WBS_TEXT.progressSavedDone, { name: item.name }),
          failure: failed,
        });
        if (changed) return;
      }
    }
    afterProgressChange();
  };

  const remove = (item: WbsItem) => {
    if (!window.confirm(formatLabel(WBS_TEXT.confirmDelete, { name: item.name }))) return;
    void run(
      "delete",
      () => deleteWbsTask({ projectId, taskId: item.id }),
      (change) => {
        replaceTree(change.tasks);
        return formatLabel(WBS_TEXT.deleted, { name: item.name });
      },
      { inDialog: false },
    );
  };

  const move = (item: WbsItem, direction: "up" | "down") => {
    const target = moveTarget(tree, item, direction);
    if (!target) return;
    void run(
      "move",
      () => moveWbsTask({ projectId, taskId: item.id, parentTaskId: target.parentTaskId, index: target.index, version: item.version }),
      (change) => {
        replaceTree(change.tasks);
        return WBS_TEXT.moved;
      },
      { inDialog: false },
    );
  };

  const submitReparent = async (option: ReparentOption) => {
    if (!reparentTarget) return;
    const item = reparentTarget;
    const ok = await run(
      "move",
      () => moveWbsTask({ projectId, taskId: item.id, parentTaskId: option.parentTaskId, index: option.index, version: item.version }),
      (change) => {
        replaceTree(change.tasks);
        return WBS_TEXT.moved;
      },
      { inDialog: true },
    );
    if (ok) closeDialogs();
  };

  /** 상태 바꾸기: 칸반에서 그 상태의 첫 컬럼으로 카드를 옮긴다(서버가 상태·이력을 바꾼다) */
  const changeStatus = async (
    item: WbsItem,
    status: WbsStatus,
    texts?: { success: string; failure: (reason: string) => string },
  ): Promise<boolean> => {
    if (busyRef.current || status === item.status) return false;
    const fail = (reason: string) => setNotice({ tone: "error", text: texts ? texts.failure(reason) : reason });
    busyRef.current = true;
    setBusy(true);
    const board = await fetchBoard({ projectId });
    const columnId = board.ok === true ? firstColumnOfStatus(board.data, status) : null;
    const result =
      board.ok !== true ? board : columnId === null ? null : await moveBoardCard({ projectId, taskId: item.id, columnId, version: item.version });
    busyRef.current = false;
    setBusy(false);
    // 화면을 연 뒤 칸반 기능이 꺼졌다(404 FEATURE_DISABLED). 작업이 사라진 것이 아니다
    if (board.ok !== true && board.failure.kind === "http" && board.failure.status === 404) {
      fail(WBS_TEXT.statusKanbanOff);
      return false;
    }
    if (result === null) {
      fail(WBS_TEXT.statusNoColumn);
      return false;
    }
    if (result.ok === true) {
      setNotice({ tone: "success", text: texts?.success ?? formatLabel(WBS_TEXT.statusChanged, { name: item.name, status: taskStatusLabelOf(TASK_STATUS_TO_CODE[status]) }) });
      // 완료로 바꾸면 서버가 진척률을 100%로 바꾼다(FR-TSK-04). 상위 작업·단계·프로젝트 진척률도 함께 바뀐다
      afterProgressChange();
      return true;
    }
    const view = interpretWbsFailure("update", result.failure);
    if (view.reload) reload();
    fail(view.message);
    return false;
  };

  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const resetDrag = () => {
    draggingIdRef.current = null;
    dropTargetRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  };

  const handleDragStart = (event: DragEvent<HTMLTableRowElement>, item: WbsItem) => {
    if (!pm || busy) {
      event.preventDefault();
      return;
    }
    draggingIdRef.current = item.id;
    setDraggingId(item.id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(item.id));
    }
  };

  const handleDragOver = (event: DragEvent<HTMLTableRowElement>, target: WbsItem) => {
    if (!pm || busy || draggingIdRef.current === null) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const position = resolveDropPosition(event.clientY, event.currentTarget.getBoundingClientRect());
    const next: DropTarget = { taskId: target.id, position };
    dropTargetRef.current = next;
    setDropTarget((prev) => (prev?.taskId === target.id && prev.position === position ? prev : next));
  };

  const handleDragLeave = (event: DragEvent<HTMLTableRowElement>, targetId: number) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (dropTargetRef.current?.taskId === targetId) dropTargetRef.current = null;
    setDropTarget((prev) => (prev?.taskId === targetId ? null : prev));
  };

  const handleDrop = (event: DragEvent<HTMLTableRowElement>, target: WbsItem) => {
    event.preventDefault();
    if (!pm || busy) {
      resetDrag();
      return;
    }
    const sourceId = draggingIdRef.current ?? parseDraggedId(event.dataTransfer);
    const activeTarget = dropTargetRef.current;
    const position =
      activeTarget?.taskId === target.id
        ? activeTarget.position
        : resolveDropPosition(event.clientY, event.currentTarget.getBoundingClientRect());
    resetDrag();
    if (sourceId === null) return;

    const validation = resolveDropMove({ tree, viewer, draggedId: sourceId, targetId: target.id, position });
    if (validation.ok === false) {
      setNotice({ tone: "error", text: validation.message });
      return;
    }
    const draggedItem = findWbsItem(tree, sourceId);
    if (!draggedItem) return;

    void run(
      "move",
      () =>
        moveWbsTask({
          projectId,
          taskId: draggedItem.id,
          parentTaskId: validation.parentTaskId,
          index: validation.index,
          version: draggedItem.version,
        }),
      (change) => {
        replaceTree(change.tasks);
        return WBS_TEXT.moved;
      },
      { inDialog: false },
    );
  };

  const actions = (item: WbsItem) => {
    // 자주 쓰는 순서로 둔다. 선행 작업은 볼 수 있는 사람 모두 열람하고, 편집 가능 여부는 대화상자 안에서 나눈다
    const items: RowMenuItem[] = [];
    if (canEditItem(viewer, item)) {
      items.push({ key: "edit", label: WBS_TEXT.edit, icon: "ri-pencil-line", onClick: () => setFormTarget({ kind: "edit", item }) });
    }
    if (canAddSubtask(viewer, item)) {
      items.push({ key: "sub", label: WBS_TEXT.addSubtask, icon: "ri-add-line", onClick: () => setFormTarget({ kind: "createSubtask", parent: item }) });
    }
    items.push({ key: "dependency", label: DEPENDENCY_TEXT.open, icon: "ri-git-branch-line", onClick: () => setDependencyTarget(item) });
    if (canEditProgress(viewer, item)) {
      items.push({ key: "progress", label: WBS_TEXT.editProgress, icon: "ri-percent-line", onClick: () => setProgressTarget(item) });
    }
    if (pm) {
      // 순서는 행을 끌어서 바꾸는 것이 기본이다. 위로·아래로는 키보드 사용자를 위해 메뉴에 남긴다
      items.push(
        { key: "reparent", label: WBS_TEXT.reparent, icon: "ri-node-tree", onClick: () => setReparentTarget(item), disabled: !canReparent(tree, item) },
        { key: "up", label: WBS_TEXT.moveUp, icon: "ri-arrow-up-line", onClick: () => move(item, "up"), disabled: moveTarget(tree, item, "up") === null },
        { key: "down", label: WBS_TEXT.moveDown, icon: "ri-arrow-down-line", onClick: () => move(item, "down"), disabled: moveTarget(tree, item, "down") === null },
        { key: "delete", label: WBS_TEXT.delete, icon: "ri-delete-bin-line", onClick: () => remove(item), danger: true },
      );
    }
    return (
      <div className="flex justify-end">
        <RowMenu label={WBS_TEXT.moreActions} name={item.name} items={items} disabled={busy} />
      </div>
    );
  };

  const rowClassName = (item: WbsItem) => {
    const classes = ["border-t border-background-200"];
    if (pm && !busy) classes.push("cursor-grab active:cursor-grabbing");
    if (draggingId === item.id) classes.push("opacity-50");
    if (dropTarget?.taskId === item.id) {
      if (dropTarget.position === "before") classes.push("border-t-2 border-t-primary-500");
      else if (dropTarget.position === "after") classes.push("border-b-2 border-b-primary-500");
      else classes.push("bg-primary-50/70 ring-1 ring-inset ring-primary-400");
    }
    return classes.join(" ");
  };

  const row = (item: WbsItem, depth: 0 | 1) => (
    <tr
      key={item.id}
      draggable={pm && !busy}
      onDragStart={(e) => handleDragStart(e, item)}
      onDragOver={(e) => handleDragOver(e, item)}
      onDragLeave={(e) => handleDragLeave(e, item.id)}
      onDrop={(e) => handleDrop(e, item)}
      onDragEnd={resetDrag}
      data-drop-position={dropTarget?.taskId === item.id ? dropTarget.position : undefined}
      className={rowClassName(item)}
    >
      <td className="td min-w-[10rem]">
        <div className={`flex items-center gap-1.5 ${depth === 1 ? "pl-6" : ""}`}>
          {pm && <i className="ri-draggable shrink-0 text-foreground-400" aria-hidden="true" title={WBS_TEXT.dragHandle} />}
          {depth === 1 && <i className="ri-corner-down-right-line text-foreground-400" aria-hidden="true" />}
          <button
            type="button"
            className={`min-w-0 break-keep break-words text-left hover:underline ${depth === 0 ? "font-medium text-foreground-950" : "text-foreground-800"}`}
            aria-label={`${WBS_TEXT.openDetail}: ${item.name}`}
            onClick={() => setDetailTaskId(item.id)}
          >
            {item.name}
          </button>
          {item.source === "aiDraft" && <Badge className="border-violet-200 bg-violet-50 text-violet-700">{WBS_TEXT.aiSource}</Badge>}
        </div>
      </td>
      <td className="td wbs-col-assignee text-[12px]">
        {(() => {
          const names = assigneeNamesOf(item);
          if (names.length === 0) return WBS_TEXT.unassigned;
          const rest = names.length - VISIBLE_ASSIGNEES;
          return (
            <span title={names.join(", ")}>
              {names.slice(0, VISIBLE_ASSIGNEES).join(", ")}
              {rest > 0 && ` ${formatLabel(WBS_TEXT.assigneeMore, { count: rest })}`}
            </span>
          );
        })()}
      </td>
      <td className="td wbs-col-period whitespace-nowrap text-[12px] tabular-nums" title={item.scheduleDerived ? WBS_TEXT.derivedSchedule : undefined}>
        {period(item)}
        {item.scheduleDerived && <span className="ml-1 text-[10.5px] text-foreground-500">({WBS_TEXT.derivedSchedule})</span>}
      </td>
      <td className="td wbs-col-effort whitespace-nowrap text-[12px]">{effortText(item)}</td>
      <td className="td min-w-[110px]" title={item.subtasks.length > 0 ? WBS_TEXT.derivedProgress : undefined}>
        {canEditProgress(viewer, item) ? (
          <button
            type="button"
            className="-mx-1 block w-[calc(100%+0.5rem)] cursor-pointer rounded px-1 py-1 text-left hover:bg-background-100 disabled:cursor-default disabled:opacity-60"
            aria-label={`${WBS_TEXT.editProgress}: ${item.name} ${item.progress}%`}
            title={WBS_TEXT.editProgress}
            disabled={busy}
            onClick={() => setProgressTarget(item)}
          >
            <ProgressBar value={item.progress} showLabel />
          </button>
        ) : (
          <ProgressBar value={item.progress} showLabel />
        )}
      </td>
      <td className="td whitespace-nowrap" title={item.subtasks.length > 0 ? WBS_TEXT.derivedStatus : undefined}>
        {(() => {
          const displayStatus = deriveDisplayStatus(item);
          if (!canChangeStatus(viewer, item)) {
            return <StatusBadge status={displayStatus} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[displayStatus])} />;
          }
          return (
            <select
              className="rounded-md border border-background-300 bg-background-50 px-1.5 py-1 text-[12px] text-foreground-800 disabled:opacity-60"
              aria-label={`${WBS_TEXT.changeStatus}: ${item.name}`}
              title={kanbanOff ? WBS_TEXT.statusKanbanOff : undefined}
              value={item.status}
              disabled={busy || kanbanOff}
              onChange={(e) => void changeStatus(item, e.target.value as WbsStatus)}
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {taskStatusLabelOf(TASK_STATUS_TO_CODE[status])}
                </option>
              ))}
            </select>
          );
        })()}
      </td>
      <td className="td">{actions(item)}</td>
    </tr>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WorkPlanTabs projectId={project.id} active="wbs" />
        {pm && (
          <Link to={`/projects/${project.id}/wbs/draft`} className="btn-outline py-1.5 text-[12px]">
            <i className="ri-sparkling-2-line" /> {WBS_TEXT.aiDraftLink}
          </Link>
        )}
      </div>

      {note && <p className="rounded-md bg-background-100 px-3 py-2 text-[12px] text-foreground-600">{note}</p>}
      {pm && <p className="text-[11.5px] text-foreground-500">{WBS_TEXT.dragHint}</p>}
      <p className="text-[11.5px] text-foreground-500">{DEPENDENCY_TEXT.note}</p>
      {kanbanOff && tree.some((t) => canChangeStatus(viewer, t) || t.subtasks.some((s) => canChangeStatus(viewer, s))) && (
        <p className="text-[11.5px] text-foreground-500">{WBS_TEXT.statusKanbanOff}</p>
      )}
      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}
        >
          {notice.text}
        </p>
      )}

      <ServerMilestonePanel projectId={projectId} tree={tree} viewer={viewer} focusId={focusMilestoneId} />

      {tree.length === 0 && <p className="text-[12px] text-foreground-600">{pm ? WBS_TEXT.emptyHintPm : WBS_TEXT.emptyHintViewer}</p>}

      {groups.length > 1 && (
        <div className="flex justify-end gap-1.5">
          <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => setCollapsed(new Set(groups.map((g) => g.key)))}>
            <i className="ri-contract-up-down-line" aria-hidden="true" /> {WBS_TEXT.collapseAll}
          </button>
          <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => setCollapsed(new Set())}>
            <i className="ri-expand-up-down-line" aria-hidden="true" /> {WBS_TEXT.expandAll}
          </button>
        </div>
      )}

      {(groups.length > 0 ? groups : [{ key: "none", phaseId: null, name: WBS_TEXT.noPhase }]).map((group) => {
        const isCollapsed = collapsed.has(group.key);
        const bodyId = `wbs-phase-${group.key}`;
        const tasks = tasksOf(group.phaseId);
        const summary = derivePhaseSummary(tasks);
        const phasePeriodText = summary.startDate && summary.endDate ? `${summary.startDate} ~ ${summary.endDate}` : "-";
        const phaseEffortText =
          summary.totalEffort !== null ? formatLabel(WBS_TEXT.personDays, { value: summary.totalEffort }) : WBS_TEXT.noEffort;
        return (
          <section key={group.key} className="card wbs-table-container overflow-x-auto" aria-label={group.name}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-[13px] font-semibold text-foreground-950">
                  <button
                    type="button"
                    className="flex items-center gap-1 rounded hover:underline"
                    aria-expanded={!isCollapsed}
                    aria-controls={bodyId}
                    aria-label={formatLabel(isCollapsed ? WBS_TEXT.expandPhase : WBS_TEXT.collapsePhase, { name: group.name })}
                    onClick={() => toggleGroup(group.key)}
                  >
                    <i className={isCollapsed ? "ri-arrow-right-s-line" : "ri-arrow-down-s-line"} aria-hidden="true" />
                    {group.name}
                  </button>
                </h3>
                <span className="text-[11.5px] text-foreground-500">
                  {formatLabel(WBS_TEXT.phaseTaskCount, { count: summary.taskCount })}
                </span>
                {tasks.length > 0 && (
                  <>
                    <span
                      className="text-[11.5px] tabular-nums text-foreground-600"
                      title={WBS_TEXT.phaseDerivedSchedule}
                    >
                      {formatLabel(WBS_TEXT.phasePeriod, { period: phasePeriodText })}
                    </span>
                    <span className="text-[11.5px] tabular-nums text-foreground-600">
                      {formatLabel(WBS_TEXT.phaseEffort, { effort: phaseEffortText })}
                    </span>
                  </>
                )}
              </div>
              {pm && (group.phaseId !== null || phases.length === 0) && (
                <button
                  type="button"
                  className="btn-outline py-1 text-[12px]"
                  disabled={busy}
                  onClick={() => setFormTarget({ kind: "createTask", phaseId: group.phaseId })}
                >
                  <i className="ri-add-line" /> {WBS_TEXT.addTask}
                </button>
              )}
            </div>
            {isCollapsed ? null : tasks.length === 0 ? (
              <p id={bodyId} className="px-4 py-4 text-[12px] text-foreground-500">{WBS_TEXT.empty}</p>
            ) : (
              <table id={bodyId} className="w-full text-left text-[13px]">
                <thead>
                  <tr>
                    <th className="th">{WBS_TEXT.columnName}</th>
                    <th className="th wbs-col-assignee">{WBS_TEXT.columnAssignee}</th>
                    <th className="th wbs-col-period">{WBS_TEXT.columnPeriod}</th>
                    <th className="th wbs-col-effort">{WBS_TEXT.columnEffort}</th>
                    <th className="th">{WBS_TEXT.progress}</th>
                    <th className="th">{WBS_TEXT.columnStatus}</th>
                    <th className="th text-right">{WBS_TEXT.columnActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => (
                    <Fragment key={task.id}>
                      {row(task, 0)}
                      {task.subtasks.map((sub) => row(sub, 1))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}

      {formTarget && (
        <WbsTaskFormDialog
          target={formTarget}
          phases={phases}
          members={members}
          viewer={viewer}
          submitting={busy}
          error={dialogError}
          onClose={closeDialogs}
          onSubmit={submitForm}
          multiAssigneeSaved={mode !== "api"}
        />
      )}
      {detailTaskId !== null && (
        <ServerTaskDetailDialog projectId={projectId} taskId={detailTaskId} viewer={viewer} members={members} onClose={() => setDetailTaskId(null)} onChanged={afterProgressChange} />
      )}
      {dependencyTarget && (
        <TaskDependencyDialog
          projectId={projectId}
          successor={dependencyTarget}
          tree={tree}
          canEdit={canEditDependencies(viewer, dependencyTarget)}
          onClose={() => setDependencyTarget(null)}
          onSaved={(message) => {
            setDependencyTarget(null);
            setNotice({ tone: "success", text: message });
          }}
          onStale={(message) => {
            setDependencyTarget(null);
            setNotice({ tone: "error", text: message });
            reload();
          }}
        />
      )}
      {progressTarget && (
        <WbsProgressDialog item={progressTarget} submitting={busy} error={dialogError} onClose={closeDialogs} onSubmit={submitProgress} />
      )}
      {reparentTarget && (
        <WbsReparentDialog
          item={reparentTarget}
          options={reparentCandidates(tree, reparentTarget)}
          phases={phases}
          submitting={busy}
          error={dialogError}
          onClose={closeDialogs}
          onSubmit={submitReparent}
        />
      )}
    </div>
  );
}
