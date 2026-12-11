import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { fail, isRecord, ok, parsePageSize, parsePositiveInt, type DemoContext, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import type { DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { Comment, DemoState, NotificationItem, Project, Task } from "@/types";

/**
 * 데모 업무 코멘트·멘션 API(FR-TSK-06) — BE TaskCommentController·TaskCommentService와 같은 규칙.
 * GET·POST .../tasks/{taskId}/comments, PATCH·DELETE .../comments/{commentId}. 데이터는 데모 저장소의 comments.
 * - 쓰기는 '코멘트 작성' 행위 권한(본인 범위면 담당 업무만), 수정·삭제는 작성자만.
 * - 본문 앞뒤 공백 제거 후 1~4,000자(코드 포인트), 멘션은 활성 프로젝트 멤버만 20명까지(중복은 한 번).
 * - 멘션된 사람에게 멘션 알림(본인 제외). 수정 때는 새로 멘션된 사람에게만.
 * - 삭제: 서버는 지운 시각만 남기고(soft delete) 목록에서 빼므로, 데모는 행을 지운다(화면에서 보이는 결과가 같다).
 */

const MAX_LENGTH = 4000;
const MAX_MENTIONS = 20;

interface CommentScope {
  bridge: DemoStoreBridge;
  state: DemoState;
  project: Project;
  me: string;
}

const uid = (prefix: string) => `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`;
const assigneesOf = (task: Task) => (task.assigneeIds && task.assigneeIds.length > 0 ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : []);
const isMember = (project: Project, userId: string) => project.pmId === userId || project.members.some((m) => m.userId === userId);

const commentDto = (state: DemoState, comment: Comment) => ({
  id: toDemoNumber("comment", comment.id),
  taskId: toDemoNumber("task", comment.taskId),
  authorUserId: toDemoNumber("user", comment.userId),
  authorName: state.users.find((u) => u.id === comment.userId)?.name ?? null,
  content: comment.content,
  mentionUserIds: (comment.mentionUserIds ?? []).map((id) => toDemoNumber("user", id)),
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt ?? comment.createdAt,
});

type Parsed<T> = { value: T } | { result: DemoResult };

const readContent = (body: Record<string, unknown>): Parsed<string> => {
  if (typeof body.content !== "string") return { result: fail(400, DEMO_TEXT.invalidTaskComment, "INVALID_TASK_COMMENT") };
  const content = body.content.trim();
  if (content === "" || [...content].length > MAX_LENGTH) return { result: fail(400, DEMO_TEXT.invalidTaskComment, "INVALID_TASK_COMMENT") };
  return { value: content };
};

const readMentions = (scope: CommentScope, body: Record<string, unknown>): Parsed<string[]> => {
  const invalid = { result: fail(400, DEMO_TEXT.invalidTaskMention, "INVALID_TASK_MENTION") };
  const raw = body.mentionUserIds;
  if (raw === undefined || raw === null) return { value: [] };
  if (!Array.isArray(raw)) return { result: fail(400, DEMO_TEXT.invalidRequest) };
  const ids: string[] = [];
  for (const value of raw) {
    if (!Number.isInteger(value) || (value as number) < 1) return invalid;
    const userId = fromDemoNumber("user", value as number);
    if (!userId) return invalid;
    if (!ids.includes(userId)) ids.push(userId);
  }
  if (ids.length > MAX_MENTIONS) return invalid;
  const allowed = ids.every((id) => {
    const user = scope.state.users.find((u) => u.id === id);
    return user !== undefined && user.active !== false && isMember(scope.project, id);
  });
  return allowed ? { value: ids } : invalid;
};

export const createTaskCommentRoutes = function (context: DemoContext) {
  const nowIso = () => context.now().toISOString();
  /** 쓰기 권한(BE writableTask). 막히면 그 응답, 통과하면 null */
  const writeDenied = (scope: CommentScope, task: Task): DemoResult | null => {
    const gate = demoActionGate(context, scope, "COMMENT_WRITE");
    if (gate.pass === false) return gate.result;
    if (!gate.isPm && !gate.all && !assigneesOf(task).includes(scope.me)) return fail(403, DEMO_TEXT.actionForbidden, "PROJECT_ACTION_FORBIDDEN");
    return null;
  };

  const mentionNotices = (scope: CommentScope, task: Task, userIds: string[]): NotificationItem[] =>
    userIds
      .filter((id) => id !== scope.me)
      .map((userId) => ({
        id: uid("n"),
        title: "",
        body: "",
        createdAt: nowIso(),
        read: false,
        projectId: scope.project.id,
        type: "mention",
        targetPath: null,
        taskId: task.id,
        taskName: task.name,
        userId,
      }));

  const list = (scope: CommentScope, task: Task, query: URLSearchParams): DemoResult => {
    const size = parsePageSize(query.get("size"));
    const cursorText = query.get("cursor");
    const cursor = cursorText === null ? 0 : parsePositiveInt(cursorText);
    if (size === null || cursor === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = scope.bridge.read();
    const items = state.comments
      .filter((c) => c.taskId === task.id)
      .map((c) => commentDto(state, c))
      .sort((a, b) => a.id - b.id)
      .filter((c) => c.id > cursor);
    const shown = items.slice(0, size);
    const hasNext = items.length > size;
    return ok({ items: shown, nextCursor: hasNext ? String(shown[shown.length - 1].id) : null, hasNext });
  };

  const create = (scope: CommentScope, task: Task, body: unknown): DemoResult => {
    const denied = writeDenied(scope, task);
    if (denied) return denied;
    if (!isRecord(body)) return fail(400, DEMO_TEXT.invalidRequest);
    const content = readContent(body);
    if ("result" in content) return content.result;
    const mentions = readMentions(scope, body);
    if ("result" in mentions) return mentions.result;
    const comment: Comment = { id: uid("c"), taskId: task.id, userId: scope.me, content: content.value, createdAt: nowIso(), mentionUserIds: mentions.value };
    const notices = mentionNotices(scope, task, mentions.value);
    const next = scope.bridge.update((state) => ({ ...state, comments: [...state.comments, comment], notifications: [...notices, ...state.notifications] }));
    return ok(commentDto(next, comment));
  };

  const findComment = (scope: CommentScope, task: Task, rawId: string): Comment | DemoResult => {
    const number = parsePositiveInt(rawId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const id = fromDemoNumber("comment", number);
    const comment = scope.bridge.read().comments.find((c) => c.id === id && c.taskId === task.id);
    return comment ?? fail(404, DEMO_TEXT.taskCommentNotFound, "TASK_COMMENT_NOT_FOUND");
  };

  const update = (scope: CommentScope, task: Task, rawId: string, body: unknown): DemoResult => {
    const denied = writeDenied(scope, task);
    if (denied) return denied;
    const comment = findComment(scope, task, rawId);
    if (!("taskId" in comment)) return comment;
    if (comment.userId !== scope.me) return fail(403, DEMO_TEXT.taskCommentForbidden, "TASK_COMMENT_FORBIDDEN");
    if (!isRecord(body)) return fail(400, DEMO_TEXT.invalidRequest);
    const content = readContent(body);
    if ("result" in content) return content.result;
    const mentions = readMentions(scope, body);
    if ("result" in mentions) return mentions.result;
    const previous = comment.mentionUserIds ?? [];
    // 같은 값이면 바꾸지 않는다(서버와 같이 수정 시각·알림 없음)
    if (content.value === comment.content && JSON.stringify(previous) === JSON.stringify(mentions.value)) return ok(commentDto(scope.bridge.read(), comment));
    const changed: Comment = { ...comment, content: content.value, mentionUserIds: mentions.value, updatedAt: nowIso() };
    const notices = mentionNotices(scope, task, mentions.value.filter((id) => !previous.includes(id)));
    const next = scope.bridge.update((state) => ({
      ...state,
      comments: state.comments.map((c) => (c.id === comment.id ? changed : c)),
      notifications: [...notices, ...state.notifications],
    }));
    return ok(commentDto(next, changed));
  };

  const remove = (scope: CommentScope, task: Task, rawId: string): DemoResult => {
    const denied = writeDenied(scope, task);
    if (denied) return denied;
    const comment = findComment(scope, task, rawId);
    if (!("taskId" in comment)) return comment;
    if (comment.userId !== scope.me) return fail(403, DEMO_TEXT.taskCommentForbidden, "TASK_COMMENT_FORBIDDEN");
    scope.bridge.update((state) => ({ ...state, comments: state.comments.filter((c) => c.id !== comment.id) }));
    return ok(null);
  };

  /** rest = 업무 경로 뒤('comments' 또는 'comments/{id}') */
  return function route(scope: CommentScope, task: Task, method: string, commentId: string | undefined, body: unknown, query: URLSearchParams): DemoResult {
    if (commentId === undefined) {
      if (method === "GET") return list(scope, task, query);
      if (method === "POST") return create(scope, task, body);
      return fail(404, DEMO_TEXT.notFound);
    }
    if (method === "PATCH") return update(scope, task, commentId, body);
    if (method === "DELETE") return remove(scope, task, commentId);
    return fail(404, DEMO_TEXT.notFound);
  };
};
