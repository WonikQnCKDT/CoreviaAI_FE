import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 누락 의심 목록과 요청형 업무 구체화(FR-TSK-11, SCRUM-146).
 * 경로는 /api를 붙이지 않는다. 클라이언트가 API_BASE_URL을 붙인다.
 * 사유·대상 종류는 서버 enum 그대로 둔다. 화면이 문구로 다시 판정하지 않는다.
 */

const REASONS = ["ACTION_ITEM_UNREGISTERED", "MISSING_ASSIGNEE_OR_DUE", "OVERDUE", "STALE_IN_PROGRESS"] as const;
const TARGETS = ["TASK", "ACTION_ITEM"] as const;
const STATUSES = ["DRAFT", "ACCEPTED", "REJECTED"] as const;
const MAX_CURSOR = 512;
const TEXT_MAX = 2000;

export type MissingReason = (typeof REASONS)[number];
export type MissingTargetType = (typeof TARGETS)[number];
export type ElaborationStatus = (typeof STATUSES)[number];

export interface MissingFinding {
  id: number;
  projectId: number;
  reason: MissingReason;
  targetType: MissingTargetType;
  targetId: number;
  assigneeUserId: number | null;
  detectedOn: string;
  /** 액션아이템이 속한 회의. 업무이거나 회의를 못 찾으면 null. */
  meetingId: number | null;
}

export interface MissingFindingPage {
  items: MissingFinding[];
  nextCursor: string | null;
  hasNext: boolean;
}

export interface TaskElaboration {
  id: number;
  projectId: number;
  taskId: number;
  goal: string;
  deliverable: string;
  completionConditions: string;
  questions: string[];
  status: ElaborationStatus;
}

/** 수락한 칸만. null·공백은 거절로 보고 키 자체를 빼 빈 문자열을 보내지 않는다. */
export interface ElaborationAcceptInput {
  description: string | null;
  completionCriteria: string | null;
}

export type ElaborationAcceptBody = {
  description?: string;
  completionCriteria?: string;
};

interface MissingFindingDto {
  id?: unknown;
  projectId?: unknown;
  reason?: unknown;
  targetType?: unknown;
  targetId?: unknown;
  assigneeUserId?: unknown;
  detectedOn?: unknown;
  meetingId?: unknown;
}

interface CursorPageDto<T> {
  items?: T[] | null;
  nextCursor?: unknown;
  hasNext?: unknown;
}

interface TaskElaborationDto {
  id?: unknown;
  projectId?: unknown;
  taskId?: unknown;
  goal?: unknown;
  deliverable?: unknown;
  completionConditions?: unknown;
  questions?: unknown;
  status?: unknown;
}

const positiveId = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

const isReason = (value: unknown): value is MissingReason =>
  typeof value === "string" && (REASONS as readonly string[]).includes(value);

const isTarget = (value: unknown): value is MissingTargetType =>
  typeof value === "string" && (TARGETS as readonly string[]).includes(value);

const isStatus = (value: unknown): value is ElaborationStatus =>
  typeof value === "string" && (STATUSES as readonly string[]).includes(value);

const dateOf = (value: unknown): string | null =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

const textOf = (value: unknown): string => (typeof value === "string" ? value.slice(0, TEXT_MAX) : "");

/** 서버 탐지 한 건. 계약에 없는 값은 목록에서 뺀다. */
export const toMissingFinding = function (dto: MissingFindingDto | null | undefined): MissingFinding | null {
  if (!dto) return null;
  const id = positiveId(dto.id);
  const projectId = positiveId(dto.projectId);
  const targetId = positiveId(dto.targetId);
  const detectedOn = dateOf(dto.detectedOn);
  if (id === null || projectId === null || targetId === null || detectedOn === null) return null;
  if (!isReason(dto.reason) || !isTarget(dto.targetType)) return null;
  const assigneeUserId = dto.assigneeUserId == null ? null : positiveId(dto.assigneeUserId);
  if (dto.assigneeUserId != null && assigneeUserId === null) return null;
  const rawMeetingId = dto.targetType === "ACTION_ITEM" ? dto.meetingId : null;
  const meetingId = rawMeetingId == null ? null : positiveId(rawMeetingId);
  if (rawMeetingId != null && meetingId === null) return null;
  return { id, projectId, reason: dto.reason, targetType: dto.targetType, targetId, assigneeUserId, detectedOn, meetingId };
};

const acceptedText = (value: string | null): string | null => {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, TEXT_MAX);
};

/** 수락 본문. 거절한 칸(null)과 공백만 있는 칸은 키를 넣지 않는다. */
export const buildElaborationAcceptBody = function (input: ElaborationAcceptInput): ElaborationAcceptBody {
  const body: ElaborationAcceptBody = {};
  const description = acceptedText(input.description);
  const completionCriteria = acceptedText(input.completionCriteria);
  if (description !== null) body.description = description;
  if (completionCriteria !== null) body.completionCriteria = completionCriteria;
  return body;
};

const toElaboration = function (dto: TaskElaborationDto | null | undefined): TaskElaboration | null {
  if (!dto || !isStatus(dto.status)) return null;
  const id = positiveId(dto.id);
  const projectId = positiveId(dto.projectId);
  const taskId = positiveId(dto.taskId);
  if (id === null || projectId === null || taskId === null) return null;
  const questions = Array.isArray(dto.questions) ? dto.questions.filter((item): item is string => typeof item === "string") : [];
  return {
    id,
    projectId,
    taskId,
    goal: textOf(dto.goal),
    deliverable: textOf(dto.deliverable),
    completionConditions: textOf(dto.completionConditions),
    questions,
    status: dto.status,
  };
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B | null): ApiResult<B> {
  if (result.ok === false) return result;
  const data = transform(result.data);
  if (data === null) return { ok: false, failure: { kind: "http", status: 200, code: null, message: null } };
  return { ok: true, data };
};

const missingPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/missing-tasks`;

const taskPath = (projectId: number, taskId: number) =>
  `/projects/${encodeURIComponent(String(projectId))}/tasks/${encodeURIComponent(String(taskId))}`;

/** GET /projects/{projectId}/missing-tasks — 커서 페이지 */
export const fetchMissingTasks = async function ({
  projectId,
  cursor,
  size = 20,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}): Promise<ApiResult<MissingFindingPage>> {
  const search = new URLSearchParams({ size: String(size) });
  if (cursor) search.set("cursor", cursor);
  const result = await apiRequest<CursorPageDto<MissingFindingDto>>({ path: `${missingPath(projectId)}?${search}`, signal });
  return mapResult(result, (dto) => ({
    items: (Array.isArray(dto?.items) ? dto.items : []).map(toMissingFinding).filter((item): item is MissingFinding => item !== null),
    nextCursor: typeof dto?.nextCursor === "string" && dto.nextCursor.length > 0 && dto.nextCursor.length <= MAX_CURSOR ? dto.nextCursor : null,
    hasNext: dto?.hasNext === true,
  }));
};

/** POST /projects/{projectId}/tasks/{taskId}/elaboration — 업무일 때만. 저장 시 자동 실행하지 않는다. */
export const requestTaskElaboration = async function ({
  projectId,
  taskId,
  signal,
}: {
  projectId: number;
  taskId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<TaskElaboration>> {
  const result = await apiRequest<TaskElaborationDto>({ method: "POST", path: `${taskPath(projectId, taskId)}/elaboration`, signal });
  return mapResult(result, toElaboration);
};

/** POST .../elaborations/{draftId}/accept — 수락한 칸만 보낸다. */
export const acceptTaskElaboration = async function ({
  projectId,
  taskId,
  draftId,
  description,
  completionCriteria,
  signal,
}: {
  projectId: number;
  taskId: number;
  draftId: number;
  description: string | null;
  completionCriteria: string | null;
  signal?: AbortSignal;
}): Promise<ApiResult<TaskElaboration>> {
  const body = buildElaborationAcceptBody({ description, completionCriteria });
  const result = await apiRequest<TaskElaborationDto>({
    method: "POST",
    path: `${taskPath(projectId, taskId)}/elaborations/${encodeURIComponent(String(draftId))}/accept`,
    body,
    signal,
  });
  return mapResult(result, toElaboration);
};

/** POST .../elaborations/{draftId}/reject — 업무 설명·완료 조건은 바꾸지 않는다. */
export const rejectTaskElaboration = async function ({
  projectId,
  taskId,
  draftId,
  signal,
}: {
  projectId: number;
  taskId: number;
  draftId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<TaskElaboration>> {
  const result = await apiRequest<TaskElaborationDto>({
    method: "POST",
    path: `${taskPath(projectId, taskId)}/elaborations/${encodeURIComponent(String(draftId))}/reject`,
    signal,
  });
  return mapResult(result, toElaboration);
};

/** 기존 라우트. TASK는 칸반 업무 상세, ACTION_ITEM은 그 회의의 액션아이템. 새 화면은 만들지 않는다. */
export const missingTargetPath = function (
  routeProjectId: string,
  finding: Pick<MissingFinding, "targetType" | "targetId" | "meetingId">,
): string {
  const project = encodeURIComponent(routeProjectId);
  if (finding.targetType === "TASK") return `/projects/${project}/kanban?task=${finding.targetId}`;
  if (finding.meetingId !== null) {
    return `/projects/${project}/collab/meetings?meeting=${finding.meetingId}&actionItem=${finding.targetId}`;
  }
  return `/projects/${project}/collab/meetings`;
};
