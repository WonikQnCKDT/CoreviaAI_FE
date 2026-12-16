import { useCallback, useEffect, useRef, useState } from "react";
import type { TaskDetail } from "@/features/board/api/boardApi";
import {
  createTaskComment,
  deleteTaskComment,
  fetchTaskComments,
  updateTaskComment,
  type TaskComment,
} from "@/features/board/api/taskCommentApi";
import CommentComposer from "@/features/board/components/CommentComposer";
import { TASK_COMMENT_TEXT, TASK_DETAIL_TEXT } from "@/features/board/i18n/ko";
import {
  canChangeComment,
  canWriteComment,
  commentInputError,
  commentSegments,
  interpretCommentFailure,
  mentionIdsIn,
  type MentionCandidate,
} from "@/features/board/utils/commentRules";
import type { WbsViewer } from "@/features/wbs/utils/wbsRules";
import { useRequestKey } from "@/hooks/useRequestKey";

interface Props {
  projectId: number;
  task: TaskDetail;
  viewer: WbsViewer;
  members: readonly MentionCandidate[];
}

type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; items: TaskComment[]; nextCursor: string | null; hasNext: boolean };

type Draft = { value: string; picked: number[] };
const EMPTY: Draft = { value: "", picked: [] };

const dateTime = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
};

/** 목록에 합친다. 같은 id는 새 값으로, 순서는 id 오름차순(서버와 같은 시간순) */
const merge = (current: TaskComment[], incoming: TaskComment[]) => {
  const byId = new Map(current.map((c) => [c.id, c]));
  incoming.forEach((c) => byId.set(c.id, c));
  return [...byId.values()].sort((a, b) => a.id - b.id);
};

/**
 * 업무 코멘트(FR-TSK-06): 목록(오래된 순, 더 보기), 등록·@멘션, 작성자 수정·삭제.
 * 본문은 사용자 입력이라 텍스트로만 그리고, 멘션된 사람의 '@이름'만 강조한다.
 */
export default function TaskCommentSection({ projectId, task, viewer, members }: Props) {
  const createKey = useRequestKey();
  const taskId = task.id;
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<{ id: number } & Draft | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [busy, setBusy] = useState<"create" | number | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  /** 등록·수정·삭제·더 보기 요청. 창이 닫히면 함께 취소해 닫힌 뒤 상태를 바꾸지 않는다 */
  const actionsRef = useRef(new AbortController());

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setList({ phase: "loading" });
    void fetchTaskComments({ projectId, taskId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) setList({ phase: "ready", ...result.data });
      else setList({ phase: "error", message: interpretCommentFailure(result.failure)?.message ?? TASK_COMMENT_TEXT.loadFailed });
    });
  }, [projectId, taskId]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  useEffect(() => {
    const actions = new AbortController();
    actionsRef.current = actions;
    return () => actions.abort();
  }, []);

  const loadMore = async () => {
    if (list.phase !== "ready" || !list.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const result = await fetchTaskComments({ projectId, taskId, cursor: list.nextCursor, signal: actionsRef.current.signal });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setLoadingMore(false);
    if (result.ok === false) {
      setNotice({ tone: "error", text: interpretCommentFailure(result.failure)?.message ?? TASK_COMMENT_TEXT.loadFailed });
      return;
    }
    setList((current) => (current.phase === "ready" ? { phase: "ready", items: merge(current.items, result.data.items), nextCursor: result.data.nextCursor, hasNext: result.data.hasNext } : current));
  };

  const fail = (failure: Parameters<typeof interpretCommentFailure>[0]) => {
    const view = interpretCommentFailure(failure);
    if (!view) return;
    setNotice({ tone: "error", text: view.message });
    if (view.reload) load();
  };

  /** 보내기 전 확인. 문제가 있으면 안내하고 false */
  const checked = (value: string, picked: number[]) => {
    const mentionUserIds = mentionIdsIn(value, picked, members);
    const error = commentInputError(value, mentionUserIds);
    if (error) {
      setNotice({ tone: "error", text: error });
      return null;
    }
    return { content: value.trim(), mentionUserIds };
  };

  const create = async () => {
    if (busy !== null) return;
    const input = checked(draft.value, draft.picked);
    if (!input) return;
    setBusy("create");
    setNotice(null);
    const requestId = createKey.keyFor(JSON.stringify({ taskId, ...input }));
    const result = await createTaskComment({ projectId, taskId, ...input, requestId, signal: actionsRef.current.signal });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setBusy(null);
    if (result.ok === false) return fail(result.failure);
    createKey.done();
    setDraft(EMPTY);
    setList((current) => (current.phase === "ready" ? { ...current, items: merge(current.items, [result.data]) } : current));
    setNotice({ tone: "success", text: TASK_COMMENT_TEXT.created });
  };

  const saveEdit = async () => {
    if (!editing || busy !== null) return;
    const input = checked(editing.value, editing.picked);
    if (!input) return;
    setBusy(editing.id);
    setNotice(null);
    const result = await updateTaskComment({ projectId, taskId, commentId: editing.id, ...input, signal: actionsRef.current.signal });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setBusy(null);
    if (result.ok === false) return fail(result.failure);
    setEditing(null);
    setList((current) => (current.phase === "ready" ? { ...current, items: merge(current.items, [result.data]) } : current));
    setNotice({ tone: "success", text: TASK_COMMENT_TEXT.updated });
  };

  const remove = async (commentId: number) => {
    if (busy !== null) return;
    setBusy(commentId);
    setNotice(null);
    const result = await deleteTaskComment({ projectId, taskId, commentId, signal: actionsRef.current.signal });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setBusy(null);
    setConfirmingId(null);
    if (result.ok === false) return fail(result.failure);
    setList((current) => (current.phase === "ready" ? { ...current, items: current.items.filter((c) => c.id !== commentId) } : current));
    setNotice({ tone: "success", text: TASK_COMMENT_TEXT.deleted });
  };

  const nameOf = (userId: number) => members.find((m) => m.userId === userId)?.name ?? "";
  const writable = canWriteComment(viewer, task);

  const item = (comment: TaskComment) => {
    const mine = canChangeComment(viewer, task, comment);
    const rowBusy = busy === comment.id;
    if (editing?.id === comment.id) {
      return (
        <CommentComposer
          label={TASK_COMMENT_TEXT.editLabel}
          value={editing.value}
          picked={editing.picked}
          onChange={(value, picked) => setEditing({ id: comment.id, value, picked })}
          members={members}
          selfId={viewer.userId}
          busy={rowBusy}
          submitLabel={TASK_COMMENT_TEXT.saveEdit}
          busyLabel={TASK_COMMENT_TEXT.saving}
          onSubmit={() => void saveEdit()}
          onCancel={() => setEditing(null)}
          autoFocus
        />
      );
    }
    const edited = comment.updatedAt && comment.createdAt && comment.updatedAt !== comment.createdAt;
    return (
      <>
        <div className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-foreground-600">
          <span className="font-medium text-foreground-900">{comment.authorName || `#${comment.authorUserId}`}</span>
          <span>{dateTime(comment.createdAt)}</span>
          {edited && <span className="text-foreground-500">({TASK_COMMENT_TEXT.edited})</span>}
          {mine && confirmingId !== comment.id && (
            <span className="ml-auto flex gap-0.5">
              <button
                type="button"
                className="btn-ghost px-1.5 py-0.5 text-[11.5px]"
                disabled={busy !== null}
                onClick={() => {
                  setConfirmingId(null);
                  setEditing({ id: comment.id, value: comment.content, picked: comment.mentionUserIds });
                }}
              >
                {TASK_COMMENT_TEXT.edit}
              </button>
              <button type="button" className="btn-ghost px-1.5 py-0.5 text-[11.5px] text-rose-700" disabled={busy !== null} onClick={() => setConfirmingId(comment.id)}>
                {TASK_COMMENT_TEXT.delete}
              </button>
            </span>
          )}
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-[12.5px] text-foreground-800">
          {commentSegments(comment.content, comment.mentionUserIds.map(nameOf)).map((segment, index) =>
            segment.mention ? (
              <span key={index} className="rounded bg-primary-50 px-0.5 font-medium text-primary-800">{segment.text}</span>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </p>
        {confirmingId === comment.id && (
          <div role="group" aria-label={TASK_COMMENT_TEXT.deleteConfirm} className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md bg-rose-50 px-2.5 py-1.5 text-[12px] text-rose-800">
            <span>{TASK_COMMENT_TEXT.deleteConfirm}</span>
            <span className="ml-auto flex gap-1">
              <button type="button" className="btn-ghost py-0.5 text-[12px]" disabled={rowBusy} onClick={() => setConfirmingId(null)}>
                {TASK_COMMENT_TEXT.cancel}
              </button>
              <button type="button" className="btn-primary bg-rose-600 py-0.5 text-[12px] hover:bg-rose-700" disabled={rowBusy} onClick={() => void remove(comment.id)}>
                {rowBusy ? TASK_COMMENT_TEXT.deleting : TASK_COMMENT_TEXT.deleteConfirmButton}
              </button>
            </span>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="space-y-3">
      {list.phase === "loading" && <p role="status" className="text-[12px] text-foreground-500">{TASK_COMMENT_TEXT.loading}</p>}
      {list.phase === "error" && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-[12px] text-rose-700">{list.message}</p>
          <button type="button" className="btn-outline py-1 text-[12px]" onClick={load}>{TASK_COMMENT_TEXT.retry}</button>
        </div>
      )}
      {list.phase === "ready" && list.items.length === 0 && <p className="text-[12px] text-foreground-500">{TASK_COMMENT_TEXT.empty}</p>}
      {list.phase === "ready" && list.items.length > 0 && (
        <ol className="space-y-2" aria-label={TASK_DETAIL_TEXT.tabComments}>
          {list.items.map((comment) => (
            <li key={comment.id} className="rounded-md border border-background-200 px-2.5 py-2">
              {item(comment)}
            </li>
          ))}
        </ol>
      )}
      {list.phase === "ready" && list.hasNext && list.nextCursor && (
        <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => void loadMore()} disabled={loadingMore}>
          {TASK_COMMENT_TEXT.more}
        </button>
      )}

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}

      {writable ? (
        <CommentComposer
          label={TASK_COMMENT_TEXT.inputLabel}
          value={draft.value}
          picked={draft.picked}
          onChange={(value, picked) => setDraft({ value, picked })}
          members={members}
          selfId={viewer.userId}
          busy={busy === "create"}
          submitLabel={TASK_COMMENT_TEXT.submit}
          busyLabel={TASK_COMMENT_TEXT.submitting}
          onSubmit={() => void create()}
        />
      ) : (
        <p className="text-[12px] text-foreground-500">{TASK_COMMENT_TEXT.noPermission}</p>
      )}
    </div>
  );
}
