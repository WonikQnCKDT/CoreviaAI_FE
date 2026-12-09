import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  createBoardPost,
  deleteBoardPost,
  fetchBoardPosts,
  parseFileIds,
  updateBoardPost,
  type BoardPost,
} from "@/features/board/api/boardPostApi";
import { fetchAllProjectMembers, type ServerProjectMember } from "@/features/project/api/projectApi";
import { PROJECT_PROJECTDETAILBOARD_TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";

const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);

/** api 모드 게시글. 서버가 고정 글을 앞에 둔다. */
export default function ServerBoardPostsView({ projectId }: { projectId: number }) {
  const [items, setItems] = useState<BoardPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [members, setMembers] = useState<ServerProjectMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BoardPost | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [fileText, setFileText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback((cursor?: string | null) => {
    const controller = new AbortController();
    Promise.all([
      fetchBoardPosts({ projectId, cursor, signal: controller.signal }),
      cursor ? Promise.resolve(null) : fetchAllProjectMembers({ projectId, signal: controller.signal }),
    ]).then(([page, memberPage]) => {
      if (controller.signal.aborted) return;
      if (page.ok === false) {
        setError(failureText(page.failure));
        return;
      }
      setError(null);
      setItems((prev) => (cursor ? [...prev, ...page.data.items] : page.data.items));
      setNextCursor(page.data.nextCursor);
      if (memberPage && memberPage.ok === true) setMembers(memberPage.data);
    });
    return () => controller.abort();
  }, [projectId]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setBody("");
    setPinned(false);
    setFileText("");
    setOpen(true);
  };

  const openEdit = (post: BoardPost) => {
    setEditing(post);
    setTitle(post.title);
    setBody(post.body ?? "");
    setPinned(post.pinned);
    setFileText(post.fileIds.join(","));
    setOpen(true);
  };

  const save = async () => {
    if (!title.trim() || !body.trim()) {
      setError(PROJECT_PROJECTDETAILBOARD_TEXT.jemokeulIpryeokhaeJuseyo);
      return;
    }
    const fileIds = parseFileIds(fileText);
    if (fileIds === null) return;
    const input = { title: title.trim(), body: body.trim() || null, pinned, fileIds };
    setBusy(true);
    const result = editing
      ? await updateBoardPost({ projectId, postId: editing.id, version: editing.version, input })
      : await createBoardPost({ projectId, input });
    setBusy(false);
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setItems((prev) => {
      const rest = prev.filter((item) => item.id !== result.data.id);
      return result.data.pinned ? [result.data, ...rest] : [...rest, result.data];
    });
    setOpen(false);
  };

  const remove = async (post: BoardPost) => {
    const result = await deleteBoardPost({ projectId, postId: post.id });
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== post.id));
  };

  const togglePin = async (post: BoardPost) => {
    const result = await updateBoardPost({
      projectId,
      postId: post.id,
      version: post.version,
      input: { title: post.title, body: post.body, pinned: !post.pinned, fileIds: post.fileIds },
    });
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setItems((prev) => prev.map((item) => (item.id === result.data.id ? result.data : item)));
  };

  const authorOf = (userId: number) => members.find((member) => member.userId === userId)?.name ?? PROJECT_PROJECTDETAILBOARD_TEXT.alSuEopseum;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILBOARD_TEXT.gesipan}</h3>
        <button type="button" className="btn-primary" onClick={openNew}>{PROJECT_PROJECTDETAILBOARD_TEXT.gesigeulJakseong}</button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      {items.length === 0 ? (
        <EmptyState icon="ri-article-line" title={PROJECT_PROJECTDETAILBOARD_TEXT.gesigeuliEopsseupnida} description={PROJECT_PROJECTDETAILBOARD_TEXT.peurojekteuGongjinaJaryoGongyuGeuleulJak} />
      ) : (
        <ul className="space-y-2">
          {items.map((post) => (
            <li key={post.id} className="card space-y-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{post.pinned ? `${BUTTON_TEXT.pinTop} · ` : ""}{post.title}</p>
                  <p className="text-xs text-foreground-600">{authorOf(post.authorUserId)} · {formatLabel(PROJECT_PROJECTDETAILBOARD_TEXT.cheombuP1Gae, { p1: String(post.fileIds.length) })}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={() => void togglePin(post)}>{post.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop}</button>
                  <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={() => openEdit(post)}>{BUTTON_TEXT.edit}</button>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs text-rose-600" onClick={() => void remove(post)}>{BUTTON_TEXT.delete}</button>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm">{post.body}</p>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && <button type="button" className="btn-outline" onClick={() => load(nextCursor)}>{BUTTON_TEXT.add}</button>}
      <Modal
        open={open}
        title={editing ? PROJECT_PROJECTDETAILBOARD_TEXT.gesigeulSujeong : PROJECT_PROJECTDETAILBOARD_TEXT.gesigeulJakseong}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{BUTTON_TEXT.save}</button>
          </>
        }
      >
        <div className="space-y-2 text-sm">
          <input className="input w-full" aria-label={PROJECT_PROJECTDETAILBOARD_TEXT.jemok} value={title} onChange={(event) => setTitle(event.target.value)} />
          <textarea className="input w-full" aria-label={PROJECT_PROJECTDETAILBOARD_TEXT.naeyong} value={body} onChange={(event) => setBody(event.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} />
            {PROJECT_PROJECTDETAILBOARD_TEXT.sangdanGojeong}
          </label>
          <input className="input w-full" aria-label={PROJECT_PROJECTDETAILBOARD_TEXT.cheombuPail} value={fileText} onChange={(event) => setFileText(event.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
