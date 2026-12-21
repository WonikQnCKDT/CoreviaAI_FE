import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { demoActionGate, type DemoGate } from "@/mocks/demoApi/actionGate";
import type { DemoAction } from "@/mocks/demoApi/actionPermissions";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { readDemoCompanyNote, readPublishedDemoEntry } from "@/mocks/demoApi/knowledgeHub";
import { readableDemoNote } from "@/mocks/demoApi/projectNotes";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { createTaskCommentRoutes } from "@/mocks/demoApi/taskComments";
import { buildDraftProposal, isApplyError, readDraftInput, validateApplyBody } from "@/mocks/demoApi/wbsDraft";
import { fail, ok, parsePageSize, parsePositiveInt, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { bumpTaskVersion, taskVersionOf, workMetaStore, type ColumnRow, type StatusCategory, type WorkMeta } from "@/mocks/demoApi/workMeta";
import { phaseIdOf, phaseName, stageOfPhase, stagesOf } from "@/mocks/demoApi/phases";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge, type DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, HistoryEntry, Milestone, Priority, Project, RoleKey, StageKey, Task, TaskStatus } from "@/types";
import { TODAY } from "@/utils/date";
import { readDemoHours } from "@/mocks/demoApi/effortHours";
import { weightedProgress } from "@/features/task/utils/taskTree";

/**
 * 데모 프로젝트 업무 API — 03 단계·멤버, 04 WBS(트리·등록·수정·이동·삭제·진척률·선후행·마일스톤), 05 업무 상세·속성·이력·칸반 보드.
 * 데모 모드의 api 화면(ServerWbsView·ServerKanbanView·ServerTaskDetailDialog·ServerMilestonePanel)이 보내는 요청을 받는다.
 * 업무 데이터는 데모 저장소(DemoStore)를 그대로 읽고 바꾸므로 데모 간트·개요·내 업무와 같은 값을 보인다.
 * 명세와 다른 점: 업무 담당자는 여러 명(2026-11-30 결정, docs/backend-requests.md 14-5)이라 응답에 assignees를 함께 주고,
 * 요청은 assigneeUserIds(없으면 assigneeUserId)를 받는다.
 * ID: 단계 = 프로젝트 번호×100 + 순서(phases.ts), 칸반 컬럼 = 프로젝트 번호×100 + 번호, 그 밖은 demoIds 대응표.
 */

const STATUS_TO_DTO: Record<TaskStatus, StatusCategory> = { todo: "TODO", progress: "IN_PROGRESS", review: "REVIEW", done: "DONE" };
const STATUS_FROM_DTO: Record<StatusCategory, TaskStatus> = { TODO: "todo", IN_PROGRESS: "progress", REVIEW: "review", DONE: "done" };
const CATEGORIES: StatusCategory[] = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"];
const ACTOR: Record<RoleKey, string> = { pm: "PM", biz: "BUSINESS_OWNER", dev: "DEVELOPER", qa: "QA" };
const PRIORITY_TO_DTO: Record<Priority, string> = { high: "HIGH", normal: "MEDIUM", low: "LOW" };
const PRIORITY_FROM_DTO: Record<string, Priority> = { HIGH: "high", MEDIUM: "normal", LOW: "low" };
const NAME_MAX = 200;
const TEXT_MAX = 2000;
const TASK_LIMIT = 2000;
const MILESTONE_LIMIT = 200;
const COLUMN_LIMIT = 20;
const LINK_LIMIT = 200;
// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL = /[\u0000-\u001f\u007f]/;

/* ===== 값 도구 ===== */

const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const nameOk = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.trim().length <= NAME_MAX && !CONTROL.test(value.trim());
const optionalText = (value: unknown, max = TEXT_MAX) => value === null || value === undefined || (typeof value === "string" && value.length <= max);
const textOrEmpty = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const nowIso = () => new Date().toISOString();
const uid = (prefix: string) => `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`;

const assigneesOf = (task: Task) => (task.assigneeIds && task.assigneeIds.length > 0 ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : []);
const roleOf = (project: Project, userId: string): RoleKey | null =>
  project.pmId === userId ? "pm" : project.members.find((m) => m.userId === userId)?.role ?? null;
const isMemberOf = (project: Project, userId: string) => roleOf(project, userId) !== null;
const projectNumber = (project: Project) => toDemoNumber("project", project.id);
const userRef = (state: DemoState, userId: string | null | undefined) => {
  const user = userId ? state.users.find((u) => u.id === userId) : undefined;
  return user ? { id: toDemoNumber("user", user.id), name: user.name } : null;
};


/* ===== 업무 트리 ===== */

const projectTasks = (state: DemoState, project: Project) => state.tasks.filter((t) => t.projectId === project.id && !t.personal);
const bySortOrder = (a: Task, b: Task) => a.order - b.order || a.id.localeCompare(b.id);
const childrenOf = (state: DemoState, parent: Task) => state.tasks.filter((t) => t.parentId === parent.id && !t.personal).sort(bySortOrder);

/** 상위 작업 기간·진척률: 하위작업 최소 시작~최대 종료, 예상 공수 가중 평균(공수 미입력은 1 MD) */
const rollup = (task: Task, children: Task[]) => {
  if (children.length === 0) return { startDate: task.startDate, endDate: task.endDate, progress: task.progress, derived: false };
  const dated = children.filter((c) => isDate(c.startDate) && isDate(c.endDate));
  return {
    startDate: dated.length ? dated.map((c) => c.startDate).sort()[0] : task.startDate,
    endDate: dated.length ? dated.map((c) => c.endDate).sort().reverse()[0] : task.endDate,
    progress: weightedProgress(children),
    derived: true,
  };
};

export const createProjectWorkHandler = function (context: DemoContext): DemoHandler {
  const metaStore = workMetaStore(context);
  const commentRoutes = createTaskCommentRoutes(context);

  const taskDto = (state: DemoState, meta: WorkMeta, project: Project, task: Task, withChildren: boolean): Record<string, unknown> => {
    const children = withChildren ? childrenOf(state, task) : [];
    const values = rollup(task, children);
    const assignees = assigneesOf(task)
      .map((id) => userRef(state, id))
      .filter((ref): ref is { id: number; name: string } => ref !== null);
    return {
      id: toDemoNumber("task", task.id),
      phaseId: phaseIdOf(project, task.stage),
      parentTaskId: task.parentId ? toDemoNumber("task", task.parentId) : null,
      sortOrder: task.order,
      name: task.name,
      description: task.description || null,
      assignee: assignees[0] ?? null,
      assignees,
      startDate: isDate(values.startDate) ? values.startDate : null,
      endDate: isDate(values.endDate) ? values.endDate : null,
      scheduleDerived: values.derived,
      estimatedEffort: task.estimate > 0 ? task.estimate : null,
      estimatedHours: task.estimatedHours ?? null,
      taskType: task.type === "defect" ? "DEFECT" : "TASK",
      priority: PRIORITY_TO_DTO[task.priority] ?? "MEDIUM",
      progress: values.progress,
      status: STATUS_TO_DTO[task.status],
      source: meta.aiTasks?.includes(task.id) ? "AI_DRAFT" : "MANUAL",
      version: taskVersionOf(meta, task.id),
      predecessorTaskIds: task.predecessors.map((id) => toDemoNumber("task", id)),
      subtasks: children.map((child) => taskDto(state, meta, project, child, false)),
    };
  };

  const tree = (state: DemoState, meta: WorkMeta, project: Project) => {
    const stages = stagesOf(project);
    const rank = (task: Task) => (task.stage ? stages.indexOf(task.stage) : -1);
    return projectTasks(state, project)
      .filter((t) => !t.parentId)
      .sort((a, b) => rank(a) - rank(b) || bySortOrder(a, b))
      .map((t) => taskDto(state, meta, project, t, true));
  };

  /* ===== 요청 공통 ===== */

  interface Scope {
    bridge: DemoStoreBridge;
    state: DemoState;
    project: Project;
    me: string;
    role: RoleKey | null;
  }

  /** 프로젝트를 찾고 볼 수 있는지 확인한다(시스템 관리자·비공개 멤버 전용은 404) */
  const scopeOf = (rawProjectId: string): Scope | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const projectId = fromDemoNumber("project", number);
    const project = state.projects.find((p) => p.id === projectId);
    const me = state.currentUserId;
    const user = state.users.find((u) => u.id === me);
    if (!project || !user) return fail(404, DEMO_TEXT.projectNotFound);
    // 공개 범위(03): 시스템 관리자 불가, 경영진은 소속 범위(하위 부서 포함) 전부, 부서 공개는 주관 부서 소속자
    if (!canSeeDemoProject(context, state, project, me)) return fail(404, DEMO_TEXT.projectNotFound);
    return { bridge, state, project, me, role: roleOf(project, me) };
  };
  const isScope = (value: Scope | DemoResult): value is Scope => "project" in value;

  const featureOn = (project: Project, feature: "wbs" | "kanban") => effectiveFeatures(project).includes(feature);

  /**
   * 요청의 예상 소요 시간(BE EffortHours와 같게). 없거나 null이면 null, 형식·범위가 틀리거나
   * 예전 MD 필드(estimatedEffort)를 숫자로 보내면 undefined(400). MD는 서버가 시간 / 8을 올려 계산한다.
   */
  const readHours = (body: Record<string, unknown>) => ((body.estimatedEffort ?? null) !== null ? undefined : readDemoHours(body.estimatedHours));

  /** 업무를 바꾸고(데모 저장소) 업무 이력을 남긴다 */
  const changeTask = (scope: Scope, taskId: string, patch: Partial<Task>, histories: Omit<HistoryEntry, "id" | "taskId" | "userId" | "createdAt">[]) => {
    const at = nowIso();
    return scope.bridge.update((state) => ({
      ...state,
      tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, ...patch, lastUpdated: at } : t)),
      history: [...histories.map((h) => ({ ...h, id: uid("h"), taskId, userId: scope.me, createdAt: at })), ...state.history],
    }));
  };

  const findTask = (scope: Scope, rawTaskId: string): Task | DemoResult => {
    const number = parsePositiveInt(rawTaskId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const taskId = fromDemoNumber("task", number);
    const task = scope.state.tasks.find((t) => t.id === taskId && t.projectId === scope.project.id && !t.personal);
    return task ?? fail(404, DEMO_TEXT.taskNotFound);
  };
  const isTask = (value: Task | DemoResult): value is Task => "projectId" in value;

  /** 담당자 목록(assigneeUserIds 우선, 없으면 assigneeUserId). 프로젝트 멤버만 */
  const readAssignees = (scope: Scope, body: Record<string, unknown>): string[] | null => {
    const raw = Array.isArray(body.assigneeUserIds) ? body.assigneeUserIds : body.assigneeUserId === null || body.assigneeUserId === undefined ? [] : [body.assigneeUserId];
    const ids: string[] = [];
    for (const value of raw) {
      if (!Number.isInteger(value) || (value as number) < 1) return null;
      const userId = fromDemoNumber("user", value as number);
      if (!userId || !isMemberOf(scope.project, userId)) return null;
      if (!ids.includes(userId)) ids.push(userId);
    }
    return ids;
  };

  const withinProject = (project: Project, start: string, end: string) =>
    start <= end && (!isDate(project.startDate) || start >= project.startDate) && (!isDate(project.endDate) || end <= project.endDate);

  const change = (scope: Scope, taskId: string) => {
    const state = scope.bridge.read();
    const meta = metaStore.read();
    const project = state.projects.find((p) => p.id === scope.project.id) as Project;
    return ok({ taskId: toDemoNumber("task", taskId), tasks: tree(state, meta, project) });
  };

  const gate = (scope: Scope, action: DemoAction) => demoActionGate(context, scope, action);
  /** 업무 하나를 바꿀 수 있는지(BE WbsEditor): PM이거나 범위가 전체, 본인이면 담당한 업무만 */
  const canActOn = (allowed: Extract<DemoGate, { pass: true }>, scope: Scope, task: Task) => allowed.isPm || allowed.all || assigneesOf(task).includes(scope.me);
  /** 업무를 바꾸는 요청의 권한. 막히면 그 응답, 통과하면 null */
  const denyTask = (scope: Scope, action: DemoAction, task: Task): DemoResult | null => {
    const allowed = gate(scope, action);
    if (allowed.pass === false) return allowed.result;
    return canActOn(allowed, scope, task) ? null : fail(403, DEMO_TEXT.assigneeOnly);
  };
  /** 표와 상관없이 PM만 하는 요청의 권한. 막히면 그 응답, 통과하면 null */
  const denyNonPm = (scope: Scope, action: DemoAction): DemoResult | null => {
    const allowed = gate(scope, action);
    if (allowed.pass === false) return allowed.result;
    return allowed.isPm ? null : fail(403, DEMO_TEXT.pmOnly);
  };

  /* ===== 04 WBS ===== */

  /**
   * WBS 작업 등록. fromCalendar면 BE createFromCalendar처럼 캘린더 화면의 등록이다:
   * WBS 권한 표 대신 캘린더 기능·보관 여부를 보고, 단계·상위 작업 없이 최상위 작업으로만 만든다.
   * PM이 아니면 담당자는 비우거나 본인만 지정할 수 있다.
   */
  const createTask = (scope: Scope, body: Record<string, unknown> | null, fromCalendar = false): DemoResult => {
    let allowed: Extract<DemoGate, { pass: true }>;
    if (fromCalendar) {
      if (scope.project.archivedAt) return fail(409, DEMO_TEXT.projectArchivedReadOnly, "PROJECT_ARCHIVED_READ_ONLY");
      if ((body?.parentTaskId ?? null) !== null || (body?.phaseId ?? null) !== null) return fail(400, DEMO_TEXT.invalidPhase, "INVALID_WBS_PHASE");
      allowed = { pass: true, isPm: demoMemberRoles(scope.project, scope.me).includes("pm"), all: true };
    } else {
      const checked = gate(scope, "WBS_EDIT");
      if (checked.pass === false) return checked.result;
      allowed = checked;
    }
    if (!body || !nameOk(body.name) || !optionalText(body.description) || !isDate(body.startDate) || !isDate(body.endDate)) return fail(400, DEMO_TEXT.invalidRequest);
    const hours = readHours(body);
    if (hours === undefined) return fail(400, DEMO_TEXT.invalidRequest);
    const parentNo = body.parentTaskId ?? null;
    const parentId = parentNo === null ? null : Number.isInteger(parentNo) ? fromDemoNumber("task", parentNo as number) : undefined;
    const parent = parentId ? scope.state.tasks.find((t) => t.id === parentId && t.projectId === scope.project.id) : null;
    if (parentId === undefined || (parentNo !== null && !parent)) return fail(404, DEMO_TEXT.taskNotFound);
    if (parent && parent.parentId) return fail(400, DEMO_TEXT.invalidHierarchy);
    const assignees = readAssignees(scope, body);
    if (assignees === null) return fail(400, DEMO_TEXT.invalidAssignee);
    // WBS 화면: 최상위 작업은 PM만, 하위작업은 상위 작업을 고칠 수 있는 사람. 캘린더 등록은 누구나. 둘 다 PM이 아니면 담당자는 비우거나 본인
    if (!allowed.isPm && fromCalendar) {
      if (assignees.some((id) => id !== scope.me)) return fail(403, DEMO_TEXT.pmOnly);
    } else if (!allowed.isPm) {
      if (!parent) return fail(403, DEMO_TEXT.pmOnly);
      if (!canActOn(allowed, scope, parent)) return fail(403, DEMO_TEXT.assigneeOnly);
      if (assignees.some((id) => id !== scope.me)) return fail(403, DEMO_TEXT.pmOnly);
    }
    if (!withinProject(scope.project, body.startDate as string, body.endDate as string)) return fail(400, DEMO_TEXT.invalidSchedule);
    if (projectTasks(scope.state, scope.project).length >= TASK_LIMIT) return fail(409, DEMO_TEXT.taskLimit);
    const stage = fromCalendar ? null : parent ? parent.stage : stageOfPhase(scope.project, body.phaseId);
    if (stage === undefined) return fail(400, DEMO_TEXT.invalidRequest);
    const siblings = scope.state.tasks.filter((t) => t.projectId === scope.project.id && (parent ? t.parentId === parent.id : !t.parentId));
    const task: Task = {
      id: uid("t"),
      projectId: scope.project.id,
      parentId: parent ? parent.id : null,
      level: parent ? 3 : 2,
      stage: fromCalendar ? null : (stage ?? (stagesOf(scope.project).length > 0 ? scope.project.stage : null)),
      name: (body.name as string).trim(),
      type: body.taskType === "DEFECT" ? "defect" : "task",
      assigneeId: assignees[0] ?? null,
      assigneeIds: assignees,
      startDate: body.startDate as string,
      endDate: body.endDate as string,
      estimate: hours === null ? 0 : hours.md,
      estimatedHours: hours === null ? null : hours.hours,
      progress: 0,
      status: "todo",
      priority: PRIORITY_FROM_DTO[String(body.priority)] ?? "normal",
      description: textOrEmpty(body.description),
      doneCondition: textOrEmpty(body.completionCriteria),
      predecessors: [],
      order: siblings.reduce((max, t) => Math.max(max, t.order), 0) + 1,
      lastUpdated: nowIso(),
    };
    scope.bridge.update((state) => ({
      ...state,
      tasks: [...state.tasks, task],
      history: [{ id: uid("h"), taskId: task.id, userId: scope.me, field: "등록", before: "-", after: task.name, createdAt: nowIso() }, ...state.history],
    }));
    return change(scope, task.id);
  };

  const updateTask = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    const allowed = gate(scope, "WBS_EDIT");
    if (allowed.pass === false) return allowed.result;
    if (!canActOn(allowed, scope, task)) return fail(403, DEMO_TEXT.assigneeOnly);
    if (!body || !nameOk(body.name) || !optionalText(body.description) || !isDate(body.startDate) || !isDate(body.endDate) || !Number.isInteger(body.version)) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    // PATCH: 시간 없음·null은 기존 값 유지, clearEstimatedHours만 삭제. 둘을 함께 보내면 400(BE와 같게)
    const hours = readHours(body);
    const clear = body.clearEstimatedHours ?? false;
    if (hours === undefined || typeof clear !== "boolean" || (clear && hours !== null)) return fail(400, DEMO_TEXT.invalidRequest);
    const nextEffort = clear ? { estimate: 0, estimatedHours: null } : hours ? { estimate: hours.md, estimatedHours: hours.hours } : { estimate: task.estimate, estimatedHours: task.estimatedHours ?? null };
    const assignees = readAssignees(scope, body);
    if (assignees === null) return fail(400, DEMO_TEXT.invalidAssignee);
    const sameAssignees = JSON.stringify([...assignees].sort()) === JSON.stringify([...assigneesOf(task)].sort());
    if (!allowed.isPm && !sameAssignees) return fail(403, DEMO_TEXT.pmOnly);
    const meta = metaStore.read();
    const children = childrenOf(scope.state, task);
    const current = rollup(task, children);
    if (children.length > 0 && (body.startDate !== current.startDate || body.endDate !== current.endDate)) return fail(400, DEMO_TEXT.scheduleDerived);
    if (!withinProject(scope.project, body.startDate as string, body.endDate as string)) return fail(400, DEMO_TEXT.invalidSchedule);
    const stage = task.parentId ? task.stage : stageOfPhase(scope.project, body.phaseId);
    if (stage === undefined) return fail(400, DEMO_TEXT.invalidRequest);
    const next = {
      name: (body.name as string).trim(),
      description: textOrEmpty(body.description),
      startDate: children.length ? task.startDate : (body.startDate as string),
      endDate: children.length ? task.endDate : (body.endDate as string),
      ...nextEffort,
      assigneeId: assignees[0] ?? null,
      assigneeIds: assignees,
      stage: stage ?? task.stage,
    };
    const unchanged =
      next.name === task.name && next.description === task.description && next.startDate === task.startDate && next.endDate === task.endDate &&
      next.estimate === task.estimate && next.estimatedHours === (task.estimatedHours ?? null) && sameAssignees && next.stage === task.stage;
    if (unchanged) return change(scope, task.id);
    if (body.version !== taskVersionOf(meta, task.id)) return fail(409, DEMO_TEXT.concurrentModification);
    const names = (ids: string[]) => ids.map((id) => scope.state.users.find((u) => u.id === id)?.name ?? id).join(", ") || "-";
    const histories = [
      ...(next.name !== task.name ? [{ field: "업무명", before: task.name, after: next.name }] : []),
      ...(!sameAssignees ? [{ field: "담당자", before: names(assigneesOf(task)), after: names(assignees) }] : []),
      ...(next.startDate !== task.startDate ? [{ field: "시작일", before: task.startDate, after: next.startDate }] : []),
      ...(next.endDate !== task.endDate ? [{ field: "종료일", before: task.endDate, after: next.endDate }] : []),
      ...(next.estimate !== task.estimate ? [{ field: "예상 작업량", before: String(task.estimate), after: String(next.estimate) }] : []),
      ...(next.estimatedHours !== (task.estimatedHours ?? null)
        ? [{ field: "예상 소요 시간", before: task.estimatedHours == null ? "-" : String(task.estimatedHours), after: next.estimatedHours == null ? "-" : String(next.estimatedHours) }]
        : []),
    ];
    // 하위작업은 상위 작업의 단계를 따른다
    if (next.stage !== task.stage && !task.parentId) {
      scope.bridge.update((state) => ({ ...state, tasks: state.tasks.map((t) => (t.parentId === task.id ? { ...t, stage: next.stage } : t)) }));
    }
    changeTask(scope, task.id, next, histories);
    bumpTaskVersion(meta, task.id);
    return metaStore.write(meta) ? change(scope, task.id) : fail(500, DEMO_TEXT.storageFailed);
  };

  const moveTask = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    if (!body || !Number.isInteger(body.index) || (body.index as number) < 0 || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);
    const denied = denyNonPm(scope, "WBS_EDIT");
    if (denied) return denied;
    const meta = metaStore.read();
    if (body.version !== taskVersionOf(meta, task.id)) return fail(409, DEMO_TEXT.concurrentModification);
    const parentNo = body.parentTaskId ?? null;
    const parentId = parentNo === null ? null : Number.isInteger(parentNo) ? fromDemoNumber("task", parentNo as number) : undefined;
    const parent = parentId ? scope.state.tasks.find((t) => t.id === parentId && t.projectId === scope.project.id) : null;
    if (parentId === undefined || (parentNo !== null && !parent)) return fail(400, DEMO_TEXT.invalidPosition);
    // 2단계까지: 하위작업 아래로, 자기 아래로, 하위작업이 있는 작업을 다른 작업 아래로 옮길 수 없다
    if (parent && (parent.parentId || parent.id === task.id || childrenOf(scope.state, task).length > 0)) return fail(400, DEMO_TEXT.invalidHierarchy);
    const siblings = scope.state.tasks
      .filter((t) => t.projectId === scope.project.id && !t.personal && t.id !== task.id && (parent ? t.parentId === parent.id : !t.parentId && t.stage === task.stage))
      .sort(bySortOrder);
    if ((body.index as number) > siblings.length) return fail(400, DEMO_TEXT.invalidPosition);
    const ordered = [...siblings.slice(0, body.index as number), task, ...siblings.slice(body.index as number)];
    const orders = new Map(ordered.map((t, index) => [t.id, index + 1]));
    const stage = parent ? parent.stage : task.stage;
    scope.bridge.update((state) => ({
      ...state,
      tasks: state.tasks.map((t) =>
        t.id === task.id
          ? { ...t, parentId: parent ? parent.id : null, level: parent ? 3 : 2, stage, order: orders.get(t.id) as number, lastUpdated: nowIso() }
          : orders.has(t.id)
            ? { ...t, order: orders.get(t.id) as number }
            : t,
      ),
    }));
    if ((task.parentId ?? null) !== (parent?.id ?? null)) {
      changeTask(scope, task.id, {}, [{ field: "상위 작업", before: task.parentId ?? "-", after: parent?.name ?? "-" }]);
      bumpTaskVersion(meta, task.id);
    }
    return metaStore.write(meta) ? change(scope, task.id) : fail(500, DEMO_TEXT.storageFailed);
  };

  const deleteTask = (scope: Scope, task: Task): DemoResult => {
    const denied = denyNonPm(scope, "WBS_EDIT");
    if (denied) return denied;
    const meta = metaStore.read();
    const linked =
      childrenOf(scope.state, task).length > 0 ||
      task.predecessors.length > 0 ||
      scope.state.tasks.some((t) => t.predecessors.includes(task.id)) ||
      Object.values(meta.milestoneTasks).some((ids) => ids.includes(task.id));
    if (linked) return fail(409, DEMO_TEXT.taskInUse);
    scope.bridge.update((state) => ({
      ...state,
      tasks: state.tasks.filter((t) => t.id !== task.id),
      history: [{ id: uid("h"), taskId: task.id, userId: scope.me, field: "삭제", before: task.name, after: "-", createdAt: nowIso() }, ...state.history],
    }));
    return change(scope, task.id);
  };

  const updateProgress = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyTask(scope, "TASK_EDIT", task);
    if (denied) return denied;
    const progress = body?.progress;
    if (!Number.isInteger(progress) || (progress as number) < 0 || (progress as number) > 100 || !Number.isInteger(body?.version)) return fail(400, DEMO_TEXT.invalidRequest);
    if (childrenOf(scope.state, task).length > 0) return fail(400, DEMO_TEXT.progressNotEditable);
    if (task.status === "done" && progress !== 100) return fail(400, DEMO_TEXT.progressDoneMustBeFull);
    const meta = metaStore.read();
    if (progress === task.progress) return detail(scope, task, meta);
    if (body?.version !== taskVersionOf(meta, task.id)) return fail(409, DEMO_TEXT.concurrentModification);
    changeTask(scope, task.id, { progress: progress as number }, [{ field: "진척률", before: `${task.progress}%`, after: `${progress}%` }]);
    bumpTaskVersion(meta, task.id);
    if (!metaStore.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return detail(scope, scope.bridge.read().tasks.find((t) => t.id === task.id) as Task, meta);
  };

  /* ----- 선후행 ----- */
  const predecessorsDto = (scope: Scope, task: Task) => {
    const state = scope.bridge.read();
    const current = state.tasks.find((t) => t.id === task.id) as Task;
    return {
      taskId: toDemoNumber("task", task.id),
      predecessors: current.predecessors
        .map((id) => state.tasks.find((t) => t.id === id))
        .filter((t): t is Task => Boolean(t))
        .map((p) => {
          const delayed = p.status !== "done" && isDate(p.endDate) && p.endDate < TODAY;
          return {
            id: toDemoNumber("task", p.id),
            parentTaskId: p.parentId ? toDemoNumber("task", p.parentId) : null,
            name: p.name,
            status: STATUS_TO_DTO[p.status],
            endDate: isDate(p.endDate) ? p.endDate : null,
            delayed,
            delayDays: delayed ? daysBetween(p.endDate, TODAY) : 0,
            impactsSuccessor: delayed && current.status !== "done",
          };
        }),
    };
  };

  const replacePredecessors = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyTask(scope, "WBS_EDIT", task);
    if (denied) return denied;
    const raw = body?.predecessorTaskIds;
    if (!Array.isArray(raw) || raw.length > LINK_LIMIT || !raw.every((v) => Number.isInteger(v) && v > 0)) return fail(400, DEMO_TEXT.invalidRequest);
    const ids = [...new Set(raw.map((n) => fromDemoNumber("task", n as number)))];
    const tasks = projectTasks(scope.state, scope.project);
    const family = new Set([task.id, task.parentId, ...childrenOf(scope.state, task).map((c) => c.id)].filter(Boolean));
    if (ids.some((id) => !id || family.has(id) || !tasks.some((t) => t.id === id))) return fail(400, DEMO_TEXT.invalidDependency);
    // 순환: 새 선행 작업에서 거꾸로 따라가다 이 작업에 닿으면 순환
    const graph = new Map(tasks.map((t) => [t.id, t.id === task.id ? (ids as string[]) : t.predecessors]));
    const reaches = (from: string, seen = new Set<string>()): boolean => {
      if (from === task.id) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      return (graph.get(from) ?? []).some((next) => reaches(next, seen));
    };
    if ((ids as string[]).some((id) => reaches(id))) return fail(400, DEMO_TEXT.dependencyCycle);
    const same = JSON.stringify([...task.predecessors].sort()) === JSON.stringify([...(ids as string[])].sort());
    if (!same) {
      const names = (list: string[]) => list.map((id) => tasks.find((t) => t.id === id)?.name ?? id).join(", ") || "없음";
      changeTask(scope, task.id, { predecessors: ids as string[] }, [{ field: "선행작업", before: names(task.predecessors), after: names(ids as string[]) }]);
    }
    return ok(predecessorsDto(scope, task));
  };

  /* ----- 마일스톤 ----- */
  const milestoneDto = (scope: Scope, meta: WorkMeta, milestone: Milestone) => {
    const state = scope.bridge.read();
    const linked = (meta.milestoneTasks[milestone.id] ?? []).map((id) => state.tasks.find((t) => t.id === id)).filter((t): t is Task => Boolean(t));
    // 하위작업이 있는 작업은 직속 하위작업으로 상태를 정한다(04 명세)
    const effective = (task: Task): TaskStatus => {
      const children = childrenOf(state, task);
      if (children.length === 0) return task.status;
      if (children.every((c) => c.status === "done")) return "done";
      if (children.every((c) => c.status === "todo")) return "todo";
      if (children.every((c) => c.status === "review" || c.status === "done")) return "review";
      return "progress";
    };
    const dDay = daysBetween(TODAY, milestone.date);
    const incomplete = linked.filter((t) => effective(t) !== "done").length;
    return {
      id: toDemoNumber("milestone", milestone.id),
      name: milestone.name,
      targetDate: milestone.date,
      source: meta.aiMilestones?.includes(milestone.id) ? "AI_DRAFT" : "MANUAL",
      dDay,
      delayed: dDay <= 0 && incomplete > 0,
      linkedTaskCount: linked.length,
      incompleteTaskCount: incomplete,
      tasks: linked
        .map((t) => ({ id: toDemoNumber("task", t.id), parentTaskId: t.parentId ? toDemoNumber("task", t.parentId) : null, name: t.name, status: STATUS_TO_DTO[effective(t)], endDate: isDate(t.endDate) ? t.endDate : null }))
        .sort((a, b) => a.id - b.id),
      version: meta.milestoneVersions[milestone.id] ?? 0,
    };
  };

  const readTaskIds = (scope: Scope, raw: unknown): string[] | null => {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.length > LINK_LIMIT || !raw.every((v) => Number.isInteger(v) && v > 0)) return null;
    const tasks = projectTasks(scope.state, scope.project);
    const ids = [...new Set(raw.map((n) => fromDemoNumber("task", n as number)))];
    return ids.every((id) => id && tasks.some((t) => t.id === id)) ? (ids as string[]) : null;
  };

  const milestoneDateOk = (project: Project, date: string) => (!isDate(project.startDate) || date >= project.startDate) && (!isDate(project.endDate) || date <= project.endDate);

  const milestonesRoute = (scope: Scope, method: string, body: Record<string, unknown> | null): DemoResult => {
    const meta = metaStore.read();
    if (method === "GET") {
      const list = [...scope.project.milestones].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).slice(0, MILESTONE_LIMIT);
      return ok({ milestones: list.map((m) => milestoneDto(scope, meta, m)) });
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const denied = denyNonPm(scope, "MILESTONE_EDIT");
    if (denied) return denied;
    if (!body || !nameOk(body.name) || !isDate(body.targetDate)) return fail(400, DEMO_TEXT.invalidRequest);
    if (!milestoneDateOk(scope.project, body.targetDate)) return fail(400, DEMO_TEXT.invalidMilestoneDate);
    const taskIds = readTaskIds(scope, body.taskIds);
    if (taskIds === null) return fail(400, DEMO_TEXT.invalidMilestoneTask);
    if (scope.project.milestones.length >= MILESTONE_LIMIT) return fail(409, DEMO_TEXT.milestoneLimit);
    const milestone: Milestone = { id: uid("m"), name: (body.name as string).trim(), date: body.targetDate as string, stage: scope.project.stage };
    scope.bridge.update((state) => ({ ...state, projects: state.projects.map((p) => (p.id === scope.project.id ? { ...p, milestones: [...p.milestones, milestone] } : p)) }));
    meta.milestoneTasks[milestone.id] = taskIds;
    meta.milestoneVersions[milestone.id] = 0;
    return metaStore.write(meta) ? ok(milestoneDto(scope, meta, milestone)) : fail(500, DEMO_TEXT.storageFailed);
  };

  const milestoneRoute = (scope: Scope, method: string, rawId: string, tasksPath: boolean, body: Record<string, unknown> | null): DemoResult => {
    const number = parsePositiveInt(rawId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const milestoneId = fromDemoNumber("milestone", number);
    const milestone = scope.project.milestones.find((m) => m.id === milestoneId);
    if (!milestone) return fail(404, DEMO_TEXT.milestoneNotFound);
    const meta = metaStore.read();
    if (method === "GET" && !tasksPath) return ok(milestoneDto(scope, meta, milestone));
    const denied = denyNonPm(scope, "MILESTONE_EDIT");
    if (denied) return denied;
    const version = meta.milestoneVersions[milestone.id] ?? 0;
    const save = (next: Milestone) => {
      scope.bridge.update((state) => ({
        ...state,
        projects: state.projects.map((p) => (p.id === scope.project.id ? { ...p, milestones: p.milestones.map((m) => (m.id === next.id ? next : m)) } : p)),
      }));
      return metaStore.write(meta) ? ok(milestoneDto(scope, meta, next)) : fail(500, DEMO_TEXT.storageFailed);
    };
    if (method === "DELETE" && !tasksPath) {
      scope.bridge.update((state) => ({
        ...state,
        projects: state.projects.map((p) => (p.id === scope.project.id ? { ...p, milestones: p.milestones.filter((m) => m.id !== milestone.id) } : p)),
      }));
      delete meta.milestoneTasks[milestone.id];
      delete meta.milestoneVersions[milestone.id];
      return metaStore.write(meta) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
    }
    if (method === "PATCH" && !tasksPath) {
      if (!body || !nameOk(body.name) || !isDate(body.targetDate) || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);
      const name = (body.name as string).trim();
      if (name === milestone.name && body.targetDate === milestone.date) return ok(milestoneDto(scope, meta, milestone));
      if (body.version !== version) return fail(409, DEMO_TEXT.concurrentModification);
      if (!milestoneDateOk(scope.project, body.targetDate as string)) return fail(400, DEMO_TEXT.invalidMilestoneDate);
      meta.milestoneVersions[milestone.id] = version + 1;
      return save({ ...milestone, name, date: body.targetDate as string });
    }
    if (method === "PUT" && tasksPath) {
      if (!body || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);
      const taskIds = readTaskIds(scope, body.taskIds);
      if (taskIds === null) return fail(400, DEMO_TEXT.invalidMilestoneTask);
      const current = meta.milestoneTasks[milestone.id] ?? [];
      if (JSON.stringify([...current].sort()) === JSON.stringify([...taskIds].sort())) return ok(milestoneDto(scope, meta, milestone));
      if (body.version !== version) return fail(409, DEMO_TEXT.concurrentModification);
      meta.milestoneTasks[milestone.id] = taskIds;
      meta.milestoneVersions[milestone.id] = version + 1;
      return save(milestone);
    }
    return fail(404, DEMO_TEXT.notFound);
  };

  /* ----- AI WBS 초안 (04 명세, PM만, 폭포수만) ----- */
  const DRAFT_TOKEN_MS = 60 * 60 * 1000;
  /**
   * 반영 토큰(04 명세: 1회 사용, 1시간). 서버의 Redis처럼 메모리에만 둔다.
   * 브라우저 저장소에 남기지 않으므로 새로 고치면 사라진다(만료와 같게 404로 답한다).
   */
  const draftTokens = new Map<string, { projectId: string; userId: string; expiresAt: string; used: boolean }>();

  const newToken = () => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  };

  const generateDraft = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyNonPm(scope, "WBS_EDIT");
    if (denied) return denied;
    if (stagesOf(scope.project).length === 0) return fail(404, DEMO_TEXT.phasesNotAvailable);
    const input = readDraftInput(body);
    if (!input) return fail(400, DEMO_TEXT.draftInputRequired);
    // 첨부 노트는 요청자 권한으로 읽는다. 하나라도 볼 수 없으면 서버처럼 존재를 숨기고 404
    const notes = input.noteIds.map((noteId) => readableDemoNote(context, scope.state, noteId, scope.me));
    if (notes.some((note) => note === null)) return fail(404, DEMO_TEXT.noteNotFound, "NOTE_NOT_FOUND");
    // 지식 허브 공개 문서도 같은 방식: 공개 중이 아니면 404. 노트로 이미 첨부한 원본과 같은 문서는 한 번만 담는다
    const entries = input.knowledgeIds.map((registrationId) => readPublishedDemoEntry(context, registrationId));
    if (entries.some((entry) => entry === null)) return fail(404, DEMO_TEXT.hubRegistrationNotFound, "KNOWLEDGE_REGISTRATION_NOT_FOUND");
    const companyNotes = input.companyNoteIds.map((companyNoteId) => readDemoCompanyNote(context, companyNoteId));
    if (companyNotes.some((note) => note === null)) return fail(404, DEMO_TEXT.hubCompanyNoteNotFound, "KNOWLEDGE_COMPANY_NOTE_NOT_FOUND");
    const noteTitles = [
      ...notes.map((note) => note?.title.trim() || DEMO_TEXT.draftUntitledNote),
      ...entries.filter((entry) => entry && !input.noteIds.includes(entry.noteNumber)).map((entry) => entry?.title.trim() || DEMO_TEXT.draftUntitledNote),
      ...companyNotes.map((note) => note?.title.trim() || DEMO_TEXT.draftUntitledNote),
    ];
    const members = [
      { userNo: toDemoNumber("user", scope.project.pmId), roles: demoMemberRoles(scope.project, scope.project.pmId) },
      ...scope.project.members.filter((m) => m.userId !== scope.project.pmId).map((m) => ({ userNo: toDemoNumber("user", m.userId), roles: demoMemberRoles(scope.project, m.userId) })),
    ];
    const proposal = buildDraftProposal({ project: scope.project, today: TODAY, phaseIdOf: (stage) => phaseIdOf(scope.project, stage), members }, input, noteTitles);
    const meta = metaStore.read();
    const aiDraftId = (meta.aiDraftSeq ?? 0) + 1;
    const draftToken = newToken();
    const expiresAt = new Date(context.now().getTime() + DRAFT_TOKEN_MS).toISOString();
    meta.aiDraftSeq = aiDraftId;
    if (!metaStore.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    draftTokens.set(draftToken, { projectId: scope.project.id, userId: scope.me, expiresAt, used: false });
    return ok({ status: "AI_DRAFT", draftToken, expiresAt, ...proposal });
  };

  /**
   * 승인 항목 반영. 판정 순서: PM 403(토큰 미소비) → 토큰 404·409 → 요청 400 → 담당자·단계 400 → 2,000개 409.
   * 검증에 실패하면 토큰을 쓰지 않은 상태로 두어 고친 뒤 같은 토큰으로 다시 반영할 수 있다.
   */
  const applyDraft = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyNonPm(scope, "WBS_EDIT");
    if (denied) return denied;
    if (stagesOf(scope.project).length === 0) return fail(404, DEMO_TEXT.phasesNotAvailable);
    const meta = metaStore.read();
    const token = typeof body?.draftToken === "string" ? body.draftToken : "";
    const row = token ? draftTokens.get(token) : undefined;
    if (!row || row.projectId !== scope.project.id || row.userId !== scope.me || Date.parse(row.expiresAt) <= context.now().getTime()) {
      return fail(404, DEMO_TEXT.draftExpired);
    }
    if (row.used) return fail(409, DEMO_TEXT.draftAlreadyApplied);
    const plan = validateApplyBody(body, scope.project);
    if (isApplyError(plan)) return fail(plan.status, plan.message);

    const userOf = (no: number | null): string | null | undefined => {
      if (no === null) return null;
      const id = fromDemoNumber("user", no);
      return id && isMemberOf(scope.project, id) ? id : undefined;
    };
    const stageOf = new Map<string, StageKey>();
    for (const t of plan.tasks) {
      const stage = stageOfPhase(scope.project, t.phaseId ?? null);
      if (stage === undefined) return fail(400, DEMO_TEXT.invalidPhase);
      stageOf.set(t.tempId, stage ?? scope.project.stage);
      if (userOf(t.assigneeNo) === undefined || t.subtasks.some((st) => userOf(st.assigneeNo) === undefined)) return fail(400, DEMO_TEXT.invalidAssignee);
    }
    const adding = plan.tasks.reduce((sum, t) => sum + 1 + t.subtasks.length, 0);
    if (projectTasks(scope.state, scope.project).length + adding > TASK_LIMIT) return fail(409, DEMO_TEXT.taskLimit);

    const at = nowIso();
    const ids = new Map<string, string>();
    plan.tasks.forEach((t) => {
      ids.set(t.tempId, uid("t"));
      t.subtasks.forEach((st) => ids.set(st.tempId, uid("t")));
    });
    const nextOrder = new Map<StageKey, number>();
    const orderIn = (stage: StageKey) => {
      const current =
        nextOrder.get(stage) ??
        projectTasks(scope.state, scope.project)
          .filter((t) => !t.parentId && t.stage === stage)
          .reduce((max, t) => Math.max(max, t.order), 0);
      nextOrder.set(stage, current + 1);
      return current + 1;
    };
    const created: Task[] = plan.tasks.flatMap((t) => {
      const stage = stageOf.get(t.tempId) as StageKey;
      const assignee = userOf(t.assigneeNo) ?? null;
      // 하위작업이 있으면 작업 기간은 하위작업 기간(최소 시작~최대 종료)으로 맞춘다
      const startDate = t.subtasks.length ? t.subtasks.map((st) => st.startDate).sort()[0] : t.startDate;
      const endDate = t.subtasks.length ? t.subtasks.map((st) => st.endDate).sort().reverse()[0] : t.endDate;
      const parent: Task = {
        id: ids.get(t.tempId) as string,
        projectId: scope.project.id,
        parentId: null,
        level: 2,
        stage,
        name: t.name,
        type: "task",
        assigneeId: assignee,
        assigneeIds: assignee ? [assignee] : [],
        startDate,
        endDate,
        estimate: t.estimate ?? 0,
        estimatedHours: t.hours,
        progress: 0,
        status: "todo",
        priority: "normal",
        description: t.description,
        doneCondition: "",
        predecessors: t.dependencies.map((d) => ids.get(d) as string),
        order: orderIn(stage),
        lastUpdated: at,
      };
      const subtasks: Task[] = t.subtasks.map((st, index) => {
        const subAssignee = userOf(st.assigneeNo) ?? null;
        return {
          ...parent,
          id: ids.get(st.tempId) as string,
          parentId: parent.id,
          level: 3,
          name: st.name,
          assigneeId: subAssignee,
          assigneeIds: subAssignee ? [subAssignee] : [],
          startDate: st.startDate,
          endDate: st.endDate,
          estimate: st.estimate ?? 0,
          estimatedHours: st.hours,
          description: st.description,
          predecessors: [],
          order: index + 1,
        };
      });
      return [parent, ...subtasks];
    });
    const milestones: Milestone[] = plan.milestones.map((m) => ({
      id: uid("m"),
      name: m.name,
      date: m.targetDate,
      stage: m.relatedTaskIds.length ? (stageOf.get(m.relatedTaskIds[0]) as StageKey) : scope.project.stage,
    }));

    scope.bridge.update((state) => ({
      ...state,
      tasks: [...state.tasks, ...created],
      projects: state.projects.map((p) => (p.id === scope.project.id ? { ...p, milestones: [...p.milestones, ...milestones] } : p)),
      history: [...created.map((t) => ({ id: uid("h"), taskId: t.id, userId: scope.me, field: "등록", before: "-", after: `${t.name} (AI 초안)`, createdAt: at })), ...state.history],
    }));
    plan.milestones.forEach((m, index) => {
      meta.milestoneTasks[milestones[index].id] = m.relatedTaskIds.map((r) => ids.get(r) as string);
      meta.milestoneVersions[milestones[index].id] = 0;
    });
    meta.aiTasks = [...(meta.aiTasks ?? []), ...created.map((t) => t.id)];
    meta.aiMilestones = [...(meta.aiMilestones ?? []), ...milestones.map((m) => m.id)];
    if (!metaStore.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    draftTokens.set(token, { ...row, used: true });
    return ok({
      taskIds: Object.fromEntries([...ids.entries()].map(([tempId, id]) => [tempId, toDemoNumber("task", id)])),
      milestoneIds: Object.fromEntries(plan.milestones.map((m, index) => [m.tempId, toDemoNumber("milestone", milestones[index].id)])),
    });
  };

  /* ===== 05 업무 상세·속성·이력 ===== */

  const detail = (scope: Scope, task: Task, meta = metaStore.read()): DemoResult => {
    const state = scope.bridge.read();
    const children = childrenOf(state, task);
    const values = rollup(task, children);
    const assignees = assigneesOf(task)
      .map((id) => userRef(state, id))
      .filter((ref): ref is { id: number; name: string } => ref !== null);
    const created = [...state.history].reverse().find((h) => h.taskId === task.id && h.field === "등록");
    return ok({
      id: toDemoNumber("task", task.id),
      projectId: projectNumber(scope.project),
      phaseId: phaseIdOf(scope.project, task.stage),
      parentTaskId: task.parentId ? toDemoNumber("task", task.parentId) : null,
      name: task.name,
      description: task.description || null,
      taskType: task.type === "defect" ? "DEFECT" : "TASK",
      priority: PRIORITY_TO_DTO[task.priority] ?? "MEDIUM",
      completionCriteria: task.doneCondition || null,
      assignee: assignees[0] ?? null,
      assignees,
      startDate: isDate(values.startDate) ? values.startDate : null,
      endDate: isDate(values.endDate) ? values.endDate : null,
      scheduleDerived: values.derived,
      estimatedEffort: task.estimate > 0 ? task.estimate : null,
      estimatedHours: task.estimatedHours ?? null,
      progress: values.progress,
      status: STATUS_TO_DTO[task.status],
      source: meta.aiTasks?.includes(task.id) ? "AI_DRAFT" : "MANUAL",
      completedAt: task.status === "done" ? task.lastUpdated ?? null : null,
      boardColumnId: meta.cardColumns[task.id] ?? null,
      statusChangedAt: null,
      createdBy: created ? userRef(state, created.userId) : null,
      createdAt: created?.createdAt ?? null,
      updatedAt: task.lastUpdated ?? null,
      version: taskVersionOf(meta, task.id),
    });
  };

  const updateAttributes = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyTask(scope, "TASK_EDIT", task);
    if (denied) return denied;
    if (!body || (body.taskType !== "TASK" && body.taskType !== "DEFECT") || !Object.hasOwn(PRIORITY_FROM_DTO, String(body.priority)) || !optionalText(body.completionCriteria) || !Number.isInteger(body.version)) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    const next = { type: body.taskType === "DEFECT" ? ("defect" as const) : ("task" as const), priority: PRIORITY_FROM_DTO[String(body.priority)], doneCondition: textOrEmpty(body.completionCriteria) };
    const meta = metaStore.read();
    if (next.type === task.type && next.priority === task.priority && next.doneCondition === task.doneCondition) return detail(scope, task, meta);
    if (body.version !== taskVersionOf(meta, task.id)) return fail(409, DEMO_TEXT.concurrentModification);
    const histories = [
      ...(next.type !== task.type ? [{ field: "유형", before: task.type, after: next.type }] : []),
      ...(next.priority !== task.priority ? [{ field: "우선순위", before: task.priority, after: next.priority }] : []),
      ...(next.doneCondition !== task.doneCondition ? [{ field: "완료 조건", before: task.doneCondition || "-", after: next.doneCondition || "-" }] : []),
    ];
    changeTask(scope, task.id, next, histories);
    bumpTaskVersion(meta, task.id);
    if (!metaStore.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return detail(scope, scope.bridge.read().tasks.find((t) => t.id === task.id) as Task, meta);
  };

  /** 데모 저장소의 변경 이력(필드 이름·전·후 문구)을 05 업무 이력 형식으로 바꾼다 */
  const ACTIVITY: Record<string, { type: string; key: string }> = {
    등록: { type: "CREATED", key: "name" },
    삭제: { type: "DELETED", key: "name" },
    상태: { type: "STATUS_CHANGED", key: "status" },
    담당자: { type: "ASSIGNED", key: "assignee" },
    진척률: { type: "PROGRESS_CHANGED", key: "progress" },
    시작일: { type: "DATE_CHANGED", key: "startDate" },
    종료일: { type: "DATE_CHANGED", key: "endDate" },
    "상위 작업": { type: "MOVED", key: "parentTask" },
  };

  const histories = (scope: Scope, task: Task, query: URLSearchParams): DemoResult => {
    const size = parsePageSize(query.get("size"));
    const cursorText = query.get("cursor");
    const cursor = cursorText === null ? 0 : parsePositiveInt(cursorText);
    if (size === null || cursor === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = scope.bridge.read();
    const entries = state.history
      .filter((h) => h.taskId === task.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((h, index) => {
        const kind = ACTIVITY[h.field] ?? { type: "DETAILS_CHANGED", key: h.field };
        return {
          id: index + 1,
          activityType: kind.type,
          before: kind.type === "CREATED" ? null : { [kind.key]: h.before },
          after: kind.type === "DELETED" ? null : { [kind.key]: h.after },
          actor: userRef(state, h.userId),
          occurredAt: h.createdAt,
        };
      })
      .filter((h) => h.id > cursor);
    const items = entries.slice(0, size);
    const hasNext = entries.length > size;
    return ok({ items, nextCursor: hasNext ? String(items[items.length - 1].id) : null, hasNext });
  };

  /* ===== 05 칸반 보드 ===== */

  const columnsOf = (meta: WorkMeta, project: Project): ColumnRow[] => {
    const saved = meta.columns[project.id];
    if (saved && saved.length > 0) return [...saved].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    const base = projectNumber(project) * 100;
    const wip = (status: TaskStatus) => (project.kanbanWip?.[status] > 0 && status !== "done" ? project.kanbanWip[status] : null);
    return CATEGORIES.map((category, index) => ({ id: base + index + 1, name: null, statusCategory: category, sortOrder: index + 1, wipLimit: wip(STATUS_FROM_DTO[category]) }));
  };

  const columnOfTask = (columns: ColumnRow[], meta: WorkMeta, task: Task) => {
    const category = STATUS_TO_DTO[task.status];
    const placed = columns.find((c) => c.id === meta.cardColumns[task.id] && c.statusCategory === category);
    return placed ?? columns.find((c) => c.statusCategory === category);
  };

  const columnDto = (column: ColumnRow, count: number) => ({
    id: column.id,
    name: column.name,
    labelKey: column.name === null ? `code.TASK_STATUS.${column.statusCategory}` : null,
    statusCategory: column.statusCategory,
    sortOrder: column.sortOrder,
    wipLimit: column.wipLimit,
    cardCount: count,
    wipExceeded: column.wipLimit !== null && count > column.wipLimit,
  });

  const cardDto = (state: DemoState, meta: WorkMeta, project: Project, task: Task) => {
    const parent = task.parentId ? state.tasks.find((t) => t.id === task.parentId) : undefined;
    const assignees = assigneesOf(task)
      .map((id) => userRef(state, id))
      .filter((ref): ref is { id: number; name: string } => ref !== null);
    return {
      id: toDemoNumber("task", task.id),
      phaseId: phaseIdOf(project, task.stage),
      parentTaskId: parent ? toDemoNumber("task", parent.id) : null,
      parentTaskName: parent?.name ?? null,
      name: task.name,
      taskType: task.type === "defect" ? "DEFECT" : "TASK",
      priority: PRIORITY_TO_DTO[task.priority] ?? "MEDIUM",
      status: STATUS_TO_DTO[task.status],
      assignee: assignees[0] ?? null,
      assignees,
      startDate: isDate(task.startDate) ? task.startDate : null,
      endDate: isDate(task.endDate) ? task.endDate : null,
      progress: task.progress,
      statusChangedAt: null,
      completedAt: task.status === "done" ? task.lastUpdated ?? null : null,
      version: taskVersionOf(meta, task.id),
    };
  };

  const board = (scope: Scope, query: URLSearchParams): DemoResult => {
    const assigneeText = query.get("assigneeUserId");
    const assigneeNo = assigneeText === null ? null : parsePositiveInt(assigneeText);
    if (assigneeText !== null && assigneeNo === null) return fail(400, DEMO_TEXT.invalidRequest);
    const assignee = assigneeNo === null ? null : fromDemoNumber("user", assigneeNo);
    const meta = metaStore.read();
    const columns = columnsOf(meta, scope.project);
    const tasks = projectTasks(scope.state, scope.project);
    const byColumn = new Map<number, Task[]>();
    tasks.forEach((task) => {
      const column = columnOfTask(columns, meta, task);
      if (column) byColumn.set(column.id, [...(byColumn.get(column.id) ?? []), task]);
    });
    return ok({
      columns: columns.map((column) => {
        const all = byColumn.get(column.id) ?? [];
        const cards = all
          .filter((t) => assignee === null || assigneesOf(t).includes(assignee))
          .sort((a, b) => (a.endDate || "9999").localeCompare(b.endDate || "9999") || toDemoNumber("task", a.id) - toDemoNumber("task", b.id))
          .map((t) => cardDto(scope.state, meta, scope.project, t));
        return { ...columnDto(column, all.length), cards };
      }),
    });
  };

  const moveCard = (scope: Scope, task: Task, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyTask(scope, "KANBAN_MOVE", task);
    if (denied) return denied;
    if (!body || !Number.isInteger(body.columnId) || (body.columnId as number) < 1 || !Number.isInteger(body.version) || (body.version as number) < 0) return fail(400, DEMO_TEXT.invalidRequest);
    const meta = metaStore.read();
    const columns = columnsOf(meta, scope.project);
    const column = columns.find((c) => c.id === body.columnId);
    if (!column) return fail(404, DEMO_TEXT.columnNotFound);
    const current = columnOfTask(columns, meta, task);
    const countAfter = (state: DemoState) => projectTasks(state, scope.project).filter((t) => columnOfTask(columns, meta, t)?.id === column.id).length;
    if (current?.id === column.id) {
      return ok({ card: cardDto(scope.state, meta, scope.project, task), column: columnDto(column, countAfter(scope.state)), wipWarning: false });
    }
    if (body.version !== taskVersionOf(meta, task.id)) return fail(409, DEMO_TEXT.concurrentModification);
    const status = STATUS_FROM_DTO[column.statusCategory];
    const histories: { field: string; before: string; after: string }[] = status !== task.status ? [{ field: "상태", before: task.status, after: status }] : [];
    const progress = status === "done" ? 100 : task.progress;
    if (progress !== task.progress) histories.push({ field: "진척률", before: `${task.progress}%`, after: `${progress}%` });
    meta.cardColumns[task.id] = column.id;
    bumpTaskVersion(meta, task.id);
    if (!metaStore.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    const state = changeTask(scope, task.id, { status, progress }, histories);
    const moved = state.tasks.find((t) => t.id === task.id) as Task;
    const count = countAfter(state);
    return ok({ card: cardDto(state, meta, scope.project, moved), column: columnDto(column, count), wipWarning: column.wipLimit !== null && count > column.wipLimit });
  };

  const columnsResult = (scope: Scope, meta: WorkMeta) => {
    const columns = columnsOf(meta, scope.project);
    const tasks = projectTasks(scope.bridge.read(), scope.project);
    return ok({ columns: columns.map((c) => columnDto(c, tasks.filter((t) => columnOfTask(columns, meta, t)?.id === c.id).length)) });
  };

  const readWip = (value: unknown): number | null | undefined => (value === null || value === undefined ? null : Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 999 ? (value as number) : undefined);
  const readColumnName = (value: unknown): string | null | undefined =>
    value === null || value === undefined || (typeof value === "string" && value.trim() === "") ? null : typeof value === "string" && value.trim().length <= 50 && !CONTROL.test(value) ? value.trim() : undefined;

  const columnsRoute = (scope: Scope, method: string, rawColumnId: string | null, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyNonPm(scope, "KANBAN_MOVE");
    if (denied) return denied;
    const meta = metaStore.read();
    const columns = columnsOf(meta, scope.project);
    const save = (next: ColumnRow[]) => {
      meta.columns[scope.project.id] = next;
      return metaStore.write(meta) ? columnsResult(scope, meta) : fail(500, DEMO_TEXT.storageFailed);
    };
    if (rawColumnId === null && method === "POST") {
      const name = readColumnName(body?.name);
      const wipLimit = readWip(body?.wipLimit);
      const category = body?.statusCategory;
      if (name === undefined || wipLimit === undefined || !CATEGORIES.includes(category as StatusCategory)) return fail(400, DEMO_TEXT.invalidRequest);
      if (columns.length >= COLUMN_LIMIT) return fail(409, DEMO_TEXT.columnLimit);
      const base = projectNumber(scope.project) * 100;
      const id = Math.max(base, ...columns.map((c) => c.id)) + 1;
      return save([...columns, { id, name, statusCategory: category as StatusCategory, sortOrder: Math.max(0, ...columns.map((c) => c.sortOrder)) + 1, wipLimit }]);
    }
    if (rawColumnId === "order" && method === "PUT") {
      const ids = body?.columnIds;
      if (!Array.isArray(ids) || ids.length === 0 || ids.some((v) => !Number.isInteger(v))) return fail(400, DEMO_TEXT.invalidRequest);
      if (ids.length !== columns.length || new Set(ids).size !== ids.length || ids.some((id) => !columns.some((c) => c.id === id))) return fail(400, DEMO_TEXT.invalidColumnOrder);
      return save(columns.map((c) => ({ ...c, sortOrder: ids.indexOf(c.id) + 1 })));
    }
    const columnNo = rawColumnId === null ? null : parsePositiveInt(rawColumnId);
    if (columnNo === null) return fail(404, DEMO_TEXT.notFound);
    const column = columns.find((c) => c.id === columnNo);
    if (!column) return fail(404, DEMO_TEXT.columnNotFound);
    if (method === "PATCH") {
      const name = readColumnName(body?.name);
      const wipLimit = readWip(body?.wipLimit);
      if (name === undefined || wipLimit === undefined) return fail(400, DEMO_TEXT.invalidRequest);
      return save(columns.map((c) => (c.id === column.id ? { ...c, name, wipLimit } : c)));
    }
    if (method === "DELETE") {
      if (columns.filter((c) => c.statusCategory === column.statusCategory).length <= 1) return fail(409, DEMO_TEXT.columnLastOfStatus);
      const hasCards = projectTasks(scope.state, scope.project).some((t) => columnOfTask(columns, meta, t)?.id === column.id);
      if (hasCards) return fail(409, DEMO_TEXT.columnNotEmpty);
      return save(columns.filter((c) => c.id !== column.id));
    }
    return fail(404, DEMO_TEXT.notFound);
  };

  /* ===== 03 단계·멤버 ===== */

  const phases = (scope: Scope): DemoResult => {
    const { project, state } = scope;
    const stages = stagesOf(project);
    const current = stages.indexOf(project.stage);
    // 서버처럼 리프 작업(하위작업이 없는 작업)의 예상 공수 가중 평균(공수 미입력은 1 MD)
    const all = projectTasks(state, project);
    const leaves = all.filter((t) => !all.some((c) => c.parentId === t.id));
    return ok(
      stages.map((stage, index) => {
        const progress = weightedProgress(leaves.filter((t) => t.stage === stage));
        return {
          id: phaseIdOf(project, stage),
          name: phaseName(stage),
          phaseOrder: index + 1,
          progress,
          status: index < current ? "COMPLETED" : index === current ? "IN_PROGRESS" : "NOT_STARTED",
          gateStatus: index < current ? "PASSED" : "PENDING",
          // 승인자를 사람으로 지정하던 필드. 서버처럼 항상 비운다
          gateApproverUserId: null,
          gateApproverName: null,
          gateApproverActor: project.gateApproverRole ? ACTOR[project.gateApproverRole] : null,
        };
      }),
    );
  };

  const members = (scope: Scope, query: URLSearchParams): DemoResult => {
    const size = parsePageSize(query.get("size"));
    const cursorText = query.get("cursor");
    const cursor = cursorText === null ? 0 : parsePositiveInt(cursorText);
    if (size === null || cursor === null) return fail(400, DEMO_TEXT.invalidRequest);
    const { project, state } = scope;
    const rows = [
      ...(project.members.some((m) => m.userId === project.pmId) ? [] : [{ userId: project.pmId, role: "pm" as RoleKey }]),
      ...project.members,
    ];
    const items = rows
      .map((m) => {
        const user = state.users.find((u) => u.id === m.userId);
        return user
          ? {
              userId: toDemoNumber("user", user.id),
              name: user.name,
              actor: ACTOR[demoMemberRoles(project, m.userId)[0]],
              actors: demoMemberRoles(project, m.userId).map((role) => ACTOR[role]),
              assignedTaskCount: projectTasks(state, project).filter((t) => t.status !== "done" && assigneesOf(t).includes(user.id)).length,
            }
          : null;
      })
      .filter((m): m is NonNullable<typeof m> => m !== null)
      .sort((a, b) => a.userId - b.userId)
      .filter((m) => m.userId > cursor);
    const shown = items.slice(0, size);
    const hasNext = items.length > size;
    return ok({ items: shown, nextCursor: hasNext ? String(shown[shown.length - 1].userId) : null, hasNext });
  };

  /* ===== 경로 ===== */

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/(.+)$/.exec(url.pathname);
    if (!match) return null;
    const [, rawProjectId, rest] = match;
    const handled =
      /^phases$/.test(rest) || /^members$/.test(rest) || rest.startsWith("wbs/tasks") || rest.startsWith("wbs/milestones") || /^wbs\/ai-draft(\/apply)?$/.test(rest) || rest.startsWith("board") || rest === "calendar/tasks" || /^tasks\/[^/]+(\/(histories|progress|comments(\/[^/]+)?))?$/.test(rest);
    if (!handled) return null;
    const scope = scopeOf(rawProjectId);
    if (!isScope(scope)) return scope;
    const query = url.searchParams;

    if (rest === "phases") return method === "GET" ? phases(scope) : fail(404, DEMO_TEXT.notFound);
    if (rest === "members") return method === "GET" ? members(scope, query) : null;

    if (rest === "calendar/tasks") {
      if (!effectiveFeatures(scope.project).includes("calendar")) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
      return method === "POST" ? createTask(scope, body, true) : fail(404, DEMO_TEXT.notFound);
    }

    if (rest.startsWith("wbs/")) {
      if (!featureOn(scope.project, "wbs")) return fail(404, DEMO_TEXT.featureDisabled);
      if (rest === "wbs/tasks") {
        if (method === "GET") return ok({ tasks: tree(scope.state, metaStore.read(), scope.project) });
        return method === "POST" ? createTask(scope, body) : fail(404, DEMO_TEXT.notFound);
      }
      const taskMatch = /^wbs\/tasks\/([^/]+)(?:\/(position|predecessors))?$/.exec(rest);
      if (taskMatch) {
        const task = findTask(scope, taskMatch[1]);
        if (!isTask(task)) return task;
        if (taskMatch[2] === "position") return method === "PUT" ? moveTask(scope, task, body) : fail(404, DEMO_TEXT.notFound);
        if (taskMatch[2] === "predecessors") return method === "GET" ? ok(predecessorsDto(scope, task)) : method === "PUT" ? replacePredecessors(scope, task, body) : fail(404, DEMO_TEXT.notFound);
        if (method === "PATCH") return updateTask(scope, task, body);
        if (method === "DELETE") return deleteTask(scope, task);
        return fail(404, DEMO_TEXT.notFound);
      }
      if (rest === "wbs/ai-draft") return method === "POST" ? generateDraft(scope, body) : fail(404, DEMO_TEXT.notFound);
      if (rest === "wbs/ai-draft/apply") return method === "POST" ? applyDraft(scope, body) : fail(404, DEMO_TEXT.notFound);
      if (rest === "wbs/milestones") return milestonesRoute(scope, method, body);
      const milestoneMatch = /^wbs\/milestones\/([^/]+)(\/tasks)?$/.exec(rest);
      if (milestoneMatch) return milestoneRoute(scope, method, milestoneMatch[1], Boolean(milestoneMatch[2]), body);
      return null;
    }

    if (rest.startsWith("board")) {
      if (!featureOn(scope.project, "kanban")) return fail(404, DEMO_TEXT.featureDisabled);
      if (rest === "board") return method === "GET" ? board(scope, query) : fail(404, DEMO_TEXT.notFound);
      const card = /^board\/cards\/([^/]+)\/column$/.exec(rest);
      if (card) {
        const task = findTask(scope, card[1]);
        if (!isTask(task)) return task;
        return method === "PUT" ? moveCard(scope, task, body) : fail(404, DEMO_TEXT.notFound);
      }
      if (rest === "board/columns") return columnsRoute(scope, method, null, body);
      const column = /^board\/columns\/([^/]+)$/.exec(rest);
      if (column) return columnsRoute(scope, method, column[1], body);
      return null;
    }

    // 05 업무 API는 WBS·칸반이 둘 다 꺼진 경우에만 막는다
    if (!featureOn(scope.project, "wbs") && !featureOn(scope.project, "kanban")) return fail(404, DEMO_TEXT.featureDisabled);
    const taskMatch = /^tasks\/([^/]+)(?:\/(histories|progress|comments)(?:\/([^/]+))?)?$/.exec(rest);
    if (!taskMatch) return null;
    const task = findTask(scope, taskMatch[1]);
    if (!isTask(task)) return task;
    if (taskMatch[2] === "comments") return commentRoutes(scope, task, method, taskMatch[3], body, query);
    if (taskMatch[3] !== undefined) return fail(404, DEMO_TEXT.notFound);
    if (taskMatch[2] === "histories") return method === "GET" ? histories(scope, task, query) : fail(404, DEMO_TEXT.notFound);
    if (taskMatch[2] === "progress") return method === "PATCH" ? updateProgress(scope, task, body) : fail(404, DEMO_TEXT.notFound);
    if (method === "GET") return detail(scope, task);
    if (method === "PATCH") return updateAttributes(scope, task, body);
    return fail(404, DEMO_TEXT.notFound);
  };
};

