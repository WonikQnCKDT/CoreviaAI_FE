import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 04. WBS·일정 (API) — 계층형 WBS(FR-WBS-01, SCRUM-107), 진척률(SCRUM-119), AI WBS 초안(FR-PRJ-07, SCRUM-112).
 * 기준: Confluence 04. WBS·일정 (API) v12, BE develop 50f96d2 (WbsTaskController·TaskController·WbsAiDraftController DTO).
 * 서버 값은 신뢰하지 않는 입력이라 형태를 확인하고, 모르는 값은 안전한 기본값으로 바꾼다.
 */

/* ===== 서버 DTO ===== */

interface AssigneeDto {
  id: number;
  name: string | null;
}

interface WbsTaskDto {
  id: number;
  phaseId: number | null;
  parentTaskId: number | null;
  sortOrder: number;
  name: string;
  description: string | null;
  assignee: AssigneeDto | null;
  /** 담당자 여러 명(서버 지원 전 제안 필드, docs/backend-requests.md 14-5). 없으면 assignee 한 명 */
  assignees?: AssigneeDto[] | null;
  startDate: string;
  endDate: string;
  scheduleDerived: boolean;
  estimatedEffort: number | string | null;
  /** 예상 소요 시간(h, SCRUM-89). 예전 MD만 있는 업무는 null */
  estimatedHours?: number | string | null;
  taskType: string;
  priority: string;
  progress: number;
  status: string;
  source: string;
  version: number;
  predecessorTaskIds?: number[] | null;
  subtasks: WbsTaskDto[] | null;
}

interface WbsTreeDto {
  tasks: WbsTaskDto[] | null;
}

interface WbsTaskChangeDto {
  taskId: number;
  tasks: WbsTaskDto[] | null;
}

interface TaskDetailDto {
  id: number;
  progress: number;
  status: string;
  version: number;
}

interface ProposedSubtaskDto {
  tempId: string;
  name: string;
  description: string | null;
  estimatedPersonDays: number | string | null;
  /** 제안 시간(MD × 8). 반영할 때 이 시간을 보낸다 */
  estimatedHours?: number | string | null;
}

interface ProposedTaskDto {
  tempId: string;
  name: string;
  description: string | null;
  estimatedPersonDays: number | string | null;
  estimatedHours?: number | string | null;
  suggestedAssigneeId: number | null;
  suggestedRole: string | null;
  startDate: string | null;
  endDate: string | null;
  dependencies: string[] | null;
  subtasks: ProposedSubtaskDto[] | null;
  reason: string | null;
}

interface ProposedStageDto {
  phaseId: number | null;
  phaseName: string | null;
  tasks: ProposedTaskDto[] | null;
}

interface ProposedMilestoneDto {
  tempId: string;
  name: string;
  targetDate: string | null;
  relatedTaskIds: string[] | null;
  reason: string | null;
}

interface WbsDraftDto {
  status: string;
  draftToken: string;
  expiresAt: string;
  stages: ProposedStageDto[] | null;
  milestones: ProposedMilestoneDto[] | null;
  feasibility: { status: string; reason: string | null } | null;
  warnings: string[] | null;
  suggestions: string[] | null;
  assumptions: string[] | null;
  clarificationQuestions: string[] | null;
}

interface ApplyWbsDraftDto {
  taskIds: Record<string, number> | null;
  milestoneIds: Record<string, number> | null;
}

/* ===== 화면 모델 ===== */

export type WbsStatus = "todo" | "progress" | "review" | "done";
export type TaskType = "task" | "defect";
export type TaskPriority = "high" | "medium" | "low";

export const TASK_TYPE_TO_DTO: Record<TaskType, string> = { task: "TASK", defect: "DEFECT" };
export const TASK_PRIORITY_TO_DTO: Record<TaskPriority, string> = { high: "HIGH", medium: "MEDIUM", low: "LOW" };

export interface WbsItem {
  id: number;
  phaseId: number | null;
  parentTaskId: number | null;
  sortOrder: number;
  name: string;
  description: string;
  /** 대표 담당자(명세의 assignee). assignees의 첫 사람 */
  assignee: { id: number; name: string } | null;
  /** 담당자 전체(여러 명). 서버가 아직 한 명만 주면 assignee 한 명 */
  assignees: { id: number; name: string }[];
  startDate: string;
  endDate: string;
  /** true면 기간이 하위작업 기간으로 산출된 값이라 직접 바꿀 수 없다 */
  scheduleDerived: boolean;
  /** 인일(서버가 시간에서 계산한 값). 없으면 null */
  estimatedEffort: number | null;
  /** 예상 소요 시간(h). 예전 MD만 있는 업무는 null */
  estimatedHours: number | null;
  progress: number;
  status: WbsStatus;
  /** 직접 등록(MANUAL)·AI 초안(AI_DRAFT) */
  source: "manual" | "aiDraft";
  version: number;
  predecessorTaskIds?: number[];
  subtasks: WbsItem[];
}

export interface WbsChange {
  taskId: number;
  tasks: WbsItem[];
}

export interface ProgressResult {
  id: number;
  progress: number;
  status: WbsStatus;
  version: number;
}

export interface DraftSubtask {
  tempId: string;
  name: string;
  description: string;
  estimatedPersonDays: number | null;
  /** 제안 시간(h). 반영 요청에 보낸다 */
  estimatedHours: number | null;
}

export interface DraftTask {
  tempId: string;
  /** AI가 제안한 단계. 프로젝트에 없는 단계면 null */
  phaseId: number | null;
  name: string;
  description: string;
  estimatedPersonDays: number | null;
  estimatedHours: number | null;
  suggestedAssigneeId: number | null;
  suggestedRole: string;
  startDate: string;
  endDate: string;
  dependencies: string[];
  subtasks: DraftSubtask[];
  reason: string;
}

export interface DraftMilestone {
  tempId: string;
  name: string;
  targetDate: string;
  relatedTaskIds: string[];
  reason: string;
}

export type Feasibility = "feasible" | "atRisk" | "infeasible" | "insufficientInfo";

export interface WbsDraft {
  draftToken: string;
  expiresAt: string;
  tasks: DraftTask[];
  milestones: DraftMilestone[];
  feasibility: { status: Feasibility; reason: string } | null;
  warnings: string[];
  suggestions: string[];
  assumptions: string[];
  clarificationQuestions: string[];
}

/* ===== 변환 ===== */

const STATUS_FROM_DTO: Record<string, WbsStatus> = { TODO: "todo", IN_PROGRESS: "progress", REVIEW: "review", DONE: "done" };
const FEASIBILITY_FROM_DTO: Record<string, Feasibility> = {
  FEASIBLE: "feasible",
  AT_RISK: "atRisk",
  INFEASIBLE: "infeasible",
  INSUFFICIENT_INFO: "insufficientInfo",
};

/** 서버 목록이 비정상적으로 커도 화면이 멈추지 않도록 자르는 상한(서버 상한: 항목 2,000·초안 작업 200·하위작업 50) */
const MAX_TREE_ITEMS = 2000;
const MAX_PREDECESSOR_IDS = 200;
const MAX_DRAFT_TASKS = 200;
const MAX_DRAFT_SUBTASKS = 50;
const MAX_DRAFT_MILESTONES = 50;
const MAX_NOTES = 50;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isoDate = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "");
const positiveId = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);
const strings = (value: unknown, limit = MAX_NOTES) =>
  (Array.isArray(value) ? value : []).filter((v): v is string => typeof v === "string").slice(0, limit);
const positiveIds = (value: unknown) =>
  Array.isArray(value)
    ? [...new Set(value.map(positiveId).filter((id): id is number => id !== null))].slice(0, MAX_PREDECESSOR_IDS)
    : [];

/** BigDecimal은 숫자나 문자열로 올 수 있다. 0 이하·숫자가 아니면 없음 */
export const toEffort = function (value: unknown): number | null {
  const num = typeof value === "string" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) && num > 0 ? num : null;
};

const toProgress = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;

const toStatus = (value: unknown): WbsStatus =>
  typeof value === "string" && Object.hasOwn(STATUS_FROM_DTO, value) ? STATUS_FROM_DTO[value] : "todo";

/** 담당자 목록: assignees가 있으면 그것(중복·잘못된 ID 제외), 없으면 assignee 한 명 */
const toAssignees = function (dto: WbsTaskDto): { id: number; name: string }[] {
  const list = Array.isArray(dto.assignees) ? dto.assignees : dto.assignee ? [dto.assignee] : [];
  const seen = new Set<number>();
  return list.flatMap((ref) => {
    const id = positiveId(ref?.id);
    if (id === null || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name: text(ref?.name) }];
  });
};

const toItem = function (dto: WbsTaskDto, depth: number): WbsItem {
  const assigneeId = positiveId(dto.assignee?.id);
  return {
    id: dto.id,
    phaseId: positiveId(dto.phaseId),
    parentTaskId: positiveId(dto.parentTaskId),
    sortOrder: Number.isInteger(dto.sortOrder) ? dto.sortOrder : 0,
    name: text(dto.name),
    description: text(dto.description),
    assignee: assigneeId === null ? null : { id: assigneeId, name: text(dto.assignee?.name) },
    assignees: toAssignees(dto),
    startDate: isoDate(dto.startDate),
    endDate: isoDate(dto.endDate),
    scheduleDerived: dto.scheduleDerived === true,
    estimatedEffort: toEffort(dto.estimatedEffort),
    estimatedHours: toEffort(dto.estimatedHours),
    progress: toProgress(dto.progress),
    status: toStatus(dto.status),
    source: dto.source === "AI_DRAFT" ? "aiDraft" : "manual",
    version: typeof dto.version === "number" ? dto.version : 0,
    predecessorTaskIds: positiveIds(dto.predecessorTaskIds),
    // 2단계(작업 > 하위작업)만 있다. 서버가 더 깊게 보내도 하위작업 아래는 버린다.
    subtasks: depth === 0 ? toItems(dto.subtasks, 1) : [],
  };
};

const toItems = (list: WbsTaskDto[] | null | undefined, depth = 0): WbsItem[] =>
  (Array.isArray(list) ? list : [])
    .filter((dto) => dto && positiveId(dto.id) !== null)
    .slice(0, MAX_TREE_ITEMS)
    .map((dto) => toItem(dto, depth));

const toChange = (dto: WbsTaskChangeDto): WbsChange => ({ taskId: dto.taskId, tasks: toItems(dto.tasks) });

const toDraftTask = (dto: ProposedTaskDto, phaseId: number | null): DraftTask => ({
  tempId: text(dto.tempId),
  phaseId,
  name: text(dto.name),
  description: text(dto.description),
  estimatedPersonDays: toEffort(dto.estimatedPersonDays),
  estimatedHours: toEffort(dto.estimatedHours),
  suggestedAssigneeId: positiveId(dto.suggestedAssigneeId),
  suggestedRole: text(dto.suggestedRole),
  startDate: isoDate(dto.startDate),
  endDate: isoDate(dto.endDate),
  dependencies: strings(dto.dependencies),
  subtasks: (Array.isArray(dto.subtasks) ? dto.subtasks : [])
    .filter((s) => s && text(s.tempId))
    .slice(0, MAX_DRAFT_SUBTASKS)
    .map((s) => ({ tempId: s.tempId, name: text(s.name), description: text(s.description), estimatedPersonDays: toEffort(s.estimatedPersonDays), estimatedHours: toEffort(s.estimatedHours) })),
  reason: text(dto.reason),
});

export const toDraft = function (dto: WbsDraftDto): WbsDraft {
  const tasks = (Array.isArray(dto.stages) ? dto.stages : [])
    .flatMap((stage) => (Array.isArray(stage?.tasks) ? stage.tasks : []).map((task) => ({ task, phaseId: positiveId(stage.phaseId) })))
    .filter(({ task }) => task && text(task.tempId))
    .slice(0, MAX_DRAFT_TASKS)
    .map(({ task, phaseId }) => toDraftTask(task, phaseId));
  const milestones = (Array.isArray(dto.milestones) ? dto.milestones : [])
    .filter((m) => m && text(m.tempId))
    .slice(0, MAX_DRAFT_MILESTONES)
    .map((m) => ({ tempId: m.tempId, name: text(m.name), targetDate: isoDate(m.targetDate), relatedTaskIds: strings(m.relatedTaskIds, MAX_DRAFT_TASKS), reason: text(m.reason) }));
  const feasibilityStatus = dto.feasibility?.status;
  return {
    draftToken: text(dto.draftToken),
    expiresAt: text(dto.expiresAt),
    tasks,
    milestones,
    feasibility:
      typeof feasibilityStatus === "string" && Object.hasOwn(FEASIBILITY_FROM_DTO, feasibilityStatus)
        ? { status: FEASIBILITY_FROM_DTO[feasibilityStatus], reason: text(dto.feasibility?.reason) }
        : null,
    warnings: strings(dto.warnings),
    suggestions: strings(dto.suggestions),
    assumptions: strings(dto.assumptions),
    clarificationQuestions: strings(dto.clarificationQuestions),
  };
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const wbsPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/wbs`;
const taskPath = (projectId: number, taskId: number) => `${wbsPath(projectId)}/tasks/${encodeURIComponent(String(taskId))}`;

/* ===== 요청 ===== */

export interface WbsTaskFields {
  name: string;
  description: string;
  /** 대표 담당자(명세 필드). assigneeUserIds의 첫 사람 */
  assigneeUserId: number | null;
  /** 담당자 전체. 두 명 이상이면 assigneeUserIds로도 보낸다(서버 지원 전 제안 필드, 지금 서버는 첫 사람만 저장) */
  assigneeUserIds: number[];
  startDate: string;
  endDate: string;
  /** 예상 소요 시간(h). 없으면 null. MD는 서버가 계산한다(SCRUM-89) */
  estimatedHours: number | null;
  /** 수정 때 시간 입력을 바꿨는지. false면 시간을 보내지 않아 기존 MD·시간을 그대로 둔다 */
  hoursChanged: boolean;
}

/** 업무 등록 시 함께 보내는 업무 속성(FR-TSK-01). 수정은 업무 상세 API(PATCH /tasks/{taskId})로 한다 */
export interface WbsTaskCreateAttributes {
  taskType: TaskType;
  priority: TaskPriority;
  completionCriteria: string;
}

const fieldsBody = (fields: WbsTaskFields) => ({
  name: fields.name.trim(),
  description: fields.description.trim() || null,
  assigneeUserId: fields.assigneeUserIds[0] ?? fields.assigneeUserId,
  ...(fields.assigneeUserIds.length > 1 ? { assigneeUserIds: fields.assigneeUserIds } : {}),
  startDate: fields.startDate,
  endDate: fields.endDate,
});

/**
 * 수정(PATCH)의 시간 필드. 바꾸지 않았으면 보내지 않고(기존 값 유지, 예전 MD만 있는 업무에 시간을 지어내지 않음),
 * 비웠으면 clearEstimatedHours, 넣었으면 estimatedHours. estimatedEffort는 응답 전용이라 보내지 않는다.
 */
const updateHoursBody = (fields: WbsTaskFields) =>
  !fields.hoursChanged ? {} : fields.estimatedHours === null ? { clearEstimatedHours: true } : { estimatedHours: fields.estimatedHours };

/** GET /api/projects/{projectId}/wbs/tasks — 트리 전체(작업 > 하위작업). 페이지 없음 */
export const fetchWbsTree = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<WbsTreeDto>({ path: `${wbsPath(projectId)}/tasks`, signal });
  return mapResult(result, (dto) => toItems(dto?.tasks));
};

/** POST /api/projects/{projectId}/wbs/tasks — parentTaskId가 있으면 하위작업(phaseId는 상위 상속이라 보내지 않는다) */
export const createWbsTask = async function ({
  projectId,
  parentTaskId,
  phaseId,
  fields,
  attributes,
  requestId,
  signal,
}: {
  projectId: number;
  parentTaskId: number | null;
  phaseId: number | null;
  fields: WbsTaskFields;
  attributes?: WbsTaskCreateAttributes;
  requestId: string;
  signal?: AbortSignal;
}) {
  const body = {
    requestId,
    ...fieldsBody(fields),
    estimatedHours: fields.estimatedHours,
    parentTaskId,
    phaseId: parentTaskId === null ? phaseId : null,
    ...(attributes
      ? {
          taskType: TASK_TYPE_TO_DTO[attributes.taskType],
          priority: TASK_PRIORITY_TO_DTO[attributes.priority],
          completionCriteria: attributes.completionCriteria.trim() || null,
        }
      : {}),
  };
  const result = await apiRequest<WbsTaskChangeDto>({ method: "POST", path: `${wbsPath(projectId)}/tasks`, body, signal });
  return mapResult(result, toChange);
};

/** POST /api/projects/{projectId}/calendar/tasks — WBS와 독립된 캘린더 업무 등록(단계·상위 업무 없음) */
export const createCalendarTask = async function ({
  projectId,
  fields,
  attributes,
  requestId,
  signal,
}: {
  projectId: number;
  fields: WbsTaskFields;
  attributes?: WbsTaskCreateAttributes;
  requestId: string;
  signal?: AbortSignal;
}) {
  const body = {
    requestId,
    ...fieldsBody(fields),
    estimatedHours: fields.estimatedHours,
    parentTaskId: null,
    phaseId: null,
    ...(attributes
      ? {
          taskType: TASK_TYPE_TO_DTO[attributes.taskType],
          priority: TASK_PRIORITY_TO_DTO[attributes.priority],
          completionCriteria: attributes.completionCriteria.trim() || null,
        }
      : {}),
  };
  const result = await apiRequest<WbsTaskChangeDto>({
    method: "POST",
    path: `/projects/${encodeURIComponent(String(projectId))}/calendar/tasks`,
    body,
    signal,
  });
  return mapResult(result, toChange);
};

/** PATCH /api/projects/{projectId}/wbs/tasks/{taskId} — 모든 필드를 덮어쓴다. 산출 기간이면 조회한 기간을 그대로 보낸다 */
export const updateWbsTask = async function ({
  projectId,
  taskId,
  phaseId,
  fields,
  version,
  signal,
}: {
  projectId: number;
  taskId: number;
  phaseId: number | null;
  fields: WbsTaskFields;
  version: number;
  signal?: AbortSignal;
}) {
  const body = { ...fieldsBody(fields), ...updateHoursBody(fields), phaseId, version };
  const result = await apiRequest<WbsTaskChangeDto>({ method: "PATCH", path: taskPath(projectId, taskId), body, signal });
  return mapResult(result, toChange);
};

/** PUT .../position — index는 옮길 곳의 형제 목록(자신 제외)에서 0부터 */
export const moveWbsTask = async function ({
  projectId,
  taskId,
  parentTaskId,
  index,
  version,
  signal,
}: {
  projectId: number;
  taskId: number;
  parentTaskId: number | null;
  index: number;
  version: number;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<WbsTaskChangeDto>({
    method: "PUT",
    path: `${taskPath(projectId, taskId)}/position`,
    body: { parentTaskId, index, version },
    signal,
  });
  return mapResult(result, toChange);
};

/** DELETE .../tasks/{taskId} — 하위작업·선후행·마일스톤 연결이 있으면 409 */
export const deleteWbsTask = async function ({ projectId, taskId, signal }: { projectId: number; taskId: number; signal?: AbortSignal }) {
  const result = await apiRequest<WbsTaskChangeDto>({ method: "DELETE", path: taskPath(projectId, taskId), signal });
  return mapResult(result, toChange);
};

/** PATCH /api/projects/{projectId}/tasks/{taskId}/progress — 하위작업이 없는 항목만. 응답은 업무 상세 */
export const updateTaskProgress = async function ({
  projectId,
  taskId,
  progress,
  version,
  signal,
}: {
  projectId: number;
  taskId: number;
  progress: number;
  version: number;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<TaskDetailDto>({
    method: "PATCH",
    path: `/projects/${encodeURIComponent(String(projectId))}/tasks/${encodeURIComponent(String(taskId))}/progress`,
    body: { progress, version },
    signal,
  });
  return mapResult(result, (dto): ProgressResult => ({ id: dto.id, progress: toProgress(dto.progress), status: toStatus(dto.status), version: dto.version }));
};

export interface DraftInput {
  projectPurpose: string;
  requirementsText: string;
  constraints: string[];
  userInstruction: string;
  /** 첨부할 노트 ID(개인·프로젝트 노트). 서버가 요청자의 열람 권한을 확인한 뒤 본문을 읽는다 */
  noteIds: number[];
  /** 첨부할 지식 허브 공개 문서의 등록 번호(registrationId) */
  knowledgeIds: number[];
  /** 첨부할 회사 문서(전사 공용 문서) ID. 노트·지식 허브 문서와 합쳐 5개까지 */
  companyNoteIds: number[];
}

/**
 * AI 초안 생성만 공통 10초보다 길게 기다린다.
 * 60초로 둔다. 30초에 끊기면 서버는 계속 만들어 ai_drafts에 남기므로, 같은 요청을 다시 보내면 서버가 저장된 초안을 돌려준다.
 */
export const AI_DRAFT_TIMEOUT_MS = 60_000;

/** POST .../wbs/ai-draft — WBS는 바뀌지 않는다. 재전송하면 새 초안·새 토큰 */
export const generateWbsDraft = async function ({ projectId, input, signal }: { projectId: number; input: DraftInput; signal?: AbortSignal }) {
  const body = {
    projectPurpose: input.projectPurpose.trim() || null,
    requirementsText: input.requirementsText.trim() || null,
    constraints: input.constraints.map((c) => c.trim()).filter(Boolean),
    userInstruction: input.userInstruction.trim() || null,
    noteIds: input.noteIds,
    knowledgeIds: input.knowledgeIds,
    companyNoteIds: input.companyNoteIds,
  };
  const result = await apiRequest<WbsDraftDto>({
    method: "POST",
    path: `${wbsPath(projectId)}/ai-draft`,
    body,
    signal,
    timeoutMs: AI_DRAFT_TIMEOUT_MS,
  });
  return mapResult(result, toDraft);
};

export interface ApplyDraftBody {
  draftToken: string;
  tasks: {
    tempId: string;
    phaseId: number | null;
    name: string;
    description: string | null;
    startDate: string;
    endDate: string;
    /** 예상 소요 시간(h). MD(estimatedPersonDays)는 보내지 않는다(SCRUM-89) */
    estimatedHours: number | null;
    assigneeUserId: number | null;
    dependencies: string[];
    subtasks: {
      tempId: string;
      name: string;
      description: string | null;
      startDate: null;
      endDate: null;
      estimatedHours: number | null;
      assigneeUserId: null;
    }[];
  }[];
  milestones: { tempId: string; name: string; targetDate: string; relatedTaskIds: string[] }[];
  rejectedCount: number;
}

/** POST /api/me/effort-preview — 저장 없이 시간을 MD로 환산한다(서버 계산식, SCRUM-89) */
export const previewEffort = async function ({ hours, signal }: { hours: number; signal?: AbortSignal }) {
  const result = await apiRequest<{ estimatedHours: number | string | null; estimatedEffort: number | string | null }>({
    method: "POST",
    path: "/me/effort-preview",
    body: { estimatedHours: hours },
    signal,
  });
  return mapResult(result, (dto) => ({ estimatedHours: toEffort(dto?.estimatedHours), estimatedEffort: toEffort(dto?.estimatedEffort) }));
};

/** POST .../wbs/ai-draft/apply — 토큰은 한 번만 쓴다. 응답은 tempId → 정식 ID */
export const applyWbsDraft = async function ({ projectId, body, signal }: { projectId: number; body: ApplyDraftBody; signal?: AbortSignal }) {
  const result = await apiRequest<ApplyWbsDraftDto>({ method: "POST", path: `${wbsPath(projectId)}/ai-draft/apply`, body, signal });
  return mapResult(result, (dto) => ({
    taskCount: Object.keys(dto?.taskIds ?? {}).length,
    milestoneCount: Object.keys(dto?.milestoneIds ?? {}).length,
  }));
};
