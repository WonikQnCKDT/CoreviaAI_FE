import { apiRequest, type ApiResult } from "@/shared/api/client";
import type { CursorPage } from "@/features/board/api/boardApi";

/**
 * 업무 코멘트·멘션 API(FR-TSK-06, SCRUM-144). 기준: BE develop TaskCommentController·SaveTaskCommentRequest·TaskCommentResponse.
 * 멘션은 본문 글자에서 찾지 않고 멘션할 사용자 ID 목록(mentionUserIds)으로 보낸다. 서버 값은 형태를 확인하고 쓴다.
 */

/** 서버 상한(TaskCommentContent): 본문 4,000자(코드 포인트), 멘션 20명 */
export const MAX_COMMENT_LENGTH = 4000;
export const MAX_COMMENT_MENTIONS = 20;

interface TaskCommentDto {
  id: number;
  taskId: number;
  authorUserId: number;
  authorName: string | null;
  content: string;
  mentionUserIds: number[] | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface CursorPageDto<T> {
  items: T[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

export interface TaskComment {
  id: number;
  authorUserId: number;
  authorName: string;
  /** 사용자 입력이라 화면은 텍스트로만 그린다 */
  content: string;
  mentionUserIds: number[];
  createdAt: string;
  updatedAt: string;
}

const positiveId = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);
const text = (value: unknown) => (typeof value === "string" ? value : "");

const toComment = (dto: TaskCommentDto): TaskComment | null => {
  const id = positiveId(dto?.id);
  const authorUserId = positiveId(dto?.authorUserId);
  if (id === null || authorUserId === null) return null;
  return {
    id,
    authorUserId,
    authorName: text(dto.authorName),
    content: text(dto.content),
    mentionUserIds: (Array.isArray(dto.mentionUserIds) ? dto.mentionUserIds : []).map(positiveId).filter((v): v is number => v !== null),
    createdAt: text(dto.createdAt),
    updatedAt: text(dto.updatedAt),
  };
};

const enc = (value: number) => encodeURIComponent(String(value));
const commentsPath = (projectId: number, taskId: number) => `/projects/${enc(projectId)}/tasks/${enc(taskId)}/comments`;

/** 응답에 형태가 맞는 코멘트가 없으면 서버 오류로 본다(빈 성공으로 넘기지 않는다) */
const commentResult = (result: ApiResult<TaskCommentDto>): ApiResult<TaskComment> => {
  if (result.ok === false) return result;
  const comment = toComment(result.data);
  return comment ? { ok: true, data: comment } : { ok: false, failure: { kind: "http", status: 502, code: null, message: null } };
};

/** GET .../tasks/{taskId}/comments — 오래된 순(id 오름차순) 커서 */
export const fetchTaskComments = async function ({
  projectId,
  taskId,
  cursor,
  size = 20,
  signal,
}: {
  projectId: number;
  taskId: number;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}): Promise<ApiResult<CursorPage<TaskComment>>> {
  const search = new URLSearchParams({ size: String(size) });
  if (cursor) search.set("cursor", cursor);
  const result = await apiRequest<CursorPageDto<TaskCommentDto>>({ path: `${commentsPath(projectId, taskId)}?${search}`, signal });
  if (result.ok === false) return result;
  const dto = result.data;
  return {
    ok: true,
    data: {
      items: (Array.isArray(dto?.items) ? dto.items : []).map(toComment).filter((c): c is TaskComment => c !== null),
      nextCursor: typeof dto?.nextCursor === "string" && dto.nextCursor ? dto.nextCursor : null,
      hasNext: dto?.hasNext === true,
    },
  };
};

interface SaveInput {
  projectId: number;
  taskId: number;
  content: string;
  mentionUserIds: number[];
  signal?: AbortSignal;
}

/** POST .../tasks/{taskId}/comments — 멘션 대상에게는 서버가 인앱 알림을 보낸다 */
export const createTaskComment = async function ({
  projectId,
  taskId,
  content,
  mentionUserIds,
  requestId,
  signal,
}: SaveInput & { requestId: string }) {
  const body = { requestId, content, mentionUserIds };
  return commentResult(await apiRequest<TaskCommentDto>({ method: "POST", path: commentsPath(projectId, taskId), body, signal }));
};

/** PATCH .../comments/{commentId} — 작성자만. 보낸 값으로 덮어쓰고, 새로 멘션된 사람에게만 알림 */
export const updateTaskComment = async function ({ projectId, taskId, commentId, content, mentionUserIds, signal }: SaveInput & { commentId: number }) {
  const body = { content, mentionUserIds };
  return commentResult(
    await apiRequest<TaskCommentDto>({ method: "PATCH", path: `${commentsPath(projectId, taskId)}/${enc(commentId)}`, body, signal }),
  );
};

/** DELETE .../comments/{commentId} — 작성자만(204) */
export const deleteTaskComment = async function ({ projectId, taskId, commentId, signal }: { projectId: number; taskId: number; commentId: number; signal?: AbortSignal }) {
  return apiRequest<unknown>({ method: "DELETE", path: `${commentsPath(projectId, taskId)}/${enc(commentId)}`, signal });
};
