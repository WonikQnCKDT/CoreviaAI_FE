import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  BOARD_POST_BODY_MAX,
  BOARD_POST_TITLE_MAX,
  createBoardPost,
  deleteBoardPost,
  fetchBoardPosts,
  orderBoardPosts,
  updateBoardPost,
  type BoardPost,
  type BoardPostInput,
} from "@/features/board/api/boardPostApi";
import BoardAttachmentField from "@/features/board/components/BoardAttachmentField";
import BoardPostFiles from "@/features/board/components/BoardPostFiles";
import { acceptFiles, draftFromServer, uploadPending, type BoardDraftFile } from "@/features/board/utils/boardAttachments";
import { fetchAllProjectMembers, type ServerProjectMember } from "@/features/project/api/projectApi";
import ActionAccessAlert from "@/features/project/components/ActionAccessAlert";
import type { ActionAccess } from "@/features/project/hooks/useActionScopes";
import { useViewerAccess } from "@/features/project/hooks/useViewerAccess";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { canDo, canDoOn } from "@/features/project/utils/actionScopes";
import { useDemoStore } from "@/stores/DemoStore";
import type { Project } from "@/types";
import { canContributeToProject } from "@/utils/permission";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { useRequestKey } from "@/hooks/useRequestKey";

type ListState =
  | { phase: "loading" }
  | { phase: "forbidden"; message: string }
  | { phase: "unavailable"; message: string }
  | { phase: "error"; message: string }
  | {
      phase: "ready";
      items: BoardPost[];
      nextCursor: string | null;
      members: ServerProjectMember[];
    };

interface PostForm {
  id: number | null;
  title: string;
  body: string;
  pinned: boolean;
  files: BoardDraftFile[];
  version: number;
}

const EMPTY_FORM: PostForm = { id: null, title: "", body: "", pinned: false, files: [], version: 0 };

const messageOf = (failure: ApiFailure) => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);

const listFailure = function (failure: ApiFailure): ListState {
  const message = messageOf(failure);
  if (failure.kind === "http" && failure.status === 403) return { phase: "forbidden", message };
  if (failure.kind === "http" && failure.status === 404) return { phase: "unavailable", message };
  return { phase: "error", message };
};

const authorName = (members: readonly ServerProjectMember[], authorUserId: number) =>
  members.find((member) => member.userId === authorUserId)?.name || TEXT.alSuEopseum;

const iconClass = "flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 transition hover:bg-background-200 disabled:cursor-not-allowed";

function RowAction({ label, icon, disabled, pressed, danger, onClick }: { label: string; icon: string; disabled: boolean; pressed?: boolean; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={pressed} className={`${iconClass} ${danger ? "hover:text-rose-600" : "hover:text-foreground-900"}`}>
      <i className={icon} aria-hidden="true" />
    </button>
  );
}

/** 서버 게시판(FR-DOC-04). 첨부는 파일을 고르면 프로젝트 파일로 올린 뒤 그 id를 붙인다. */
export default function ServerBoardPostsView({ projectId, project, access }: { projectId: number; project: Project; access: ActionAccess }) {
  const createKey = useRequestKey();
  const { currentUser } = useDemoStore();
  const participant = canContributeToProject(project, currentUser);
  const { userId, readOnly } = useViewerAccess(projectId);
  const [filter, setFilter] = useState<"all" | "notice" | "share">("all");
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PostForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [detailId, setDetailId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const listController = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const alive = useRef(true);
  const uploadController = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    const { signal } = controller;
    setLoadingMore(false);
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([
      fetchBoardPosts({ projectId, signal }),
      fetchAllProjectMembers({ projectId, signal }),
    ]).then(([page, members]) => {
      if (signal.aborted) return;
      if (page.ok === false) {
        if (page.failure.kind === "aborted") return;
        setNotice(null);
        setList(listFailure(page.failure));
        return;
      }
      if (members.ok === false) {
        if (members.failure.kind === "aborted") return;
        setNotice(null);
        setList({ phase: "error", message: messageOf(members.failure) });
        return;
      }
      setList({ phase: "ready", items: page.data.items, nextCursor: page.data.nextCursor, members: members.data });
    });
  }, [projectId]);

  useEffect(() => {
    alive.current = true;
    if (!participant || access.failed) {
      setList({ phase: "ready", items: [], nextCursor: null, members: [] });
      return () => {
        alive.current = false;
        listController.current?.abort();
      };
    }
    load();
    return () => {
      alive.current = false;
      listController.current?.abort();
    };
  }, [load, participant, access.failed]);

  const posts = useMemo(() => (list.phase === "ready" ? orderBoardPosts(list.items) : []), [list]);
  const ready = list.phase === "ready" ? list : null;
  const canWrite = canDo(access.scopes, "boardPost");
  const canManage = (post: BoardPost) => !readOnly && canDoOn(access.scopes, "boardPost", userId !== null && post.authorUserId === userId);

  const closeDialogs = () => {
    uploadController.current?.abort();
    setFormOpen(false);
    setDetailId(null);
    setDeleteId(null);
  };

  const showFailure = (failure: ApiFailure) => {
    if (!alive.current || failure.kind === "aborted") return;
    setNotice(messageOf(failure));
    const status = failure.kind === "http" ? failure.status : null;
    if (status === 403 || status === 404 || status === 409) {
      closeDialogs();
      load();
    }
  };

  const mergePost = (post: BoardPost) => {
    setList((prev) => (prev.phase === "ready" ? { ...prev, items: [post, ...prev.items.filter((item) => item.id !== post.id)] } : prev));
  };

  const closeForm = () => {
    uploadController.current?.abort();
    setFormOpen(false);
  };

  const openNew = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (post: BoardPost) => {
    setForm({
      id: post.id,
      title: post.title,
      body: post.body ?? "",
      pinned: post.pinned,
      files: post.fileIds.map((id) => draftFromServer(id, null)),
      version: post.version,
    });
    setErrors({});
    setDetailId(null);
    setFormOpen(true);
  };

  const addFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const accepted = acceptFiles(form.files, Array.from(list));
    setForm({ ...form, files: accepted.files });
    setErrors((prev) => {
      const next = { ...prev };
      if (accepted.error) next.fileIds = accepted.error;
      else delete next.fileIds;
      return next;
    });
  };

  const persist = async (postId: number | null, version: number, input: BoardPostInput) => {
    if (writing.current) return;
    writing.current = true;
    setPending(true);
    setNotice(null);
    const result = postId === null
      ? await createBoardPost({ projectId, input, requestId: createKey.keyFor(JSON.stringify({ projectId, input })) })
      : await updateBoardPost({ projectId, postId, version, input });
    writing.current = false;
    if (!alive.current) return;
    setPending(false);
    if (result.ok === false) {
      showFailure(result.failure);
      return;
    }
    if (postId === null) createKey.done();
    mergePost(result.data);
    setFormOpen(false);
  };

  const submit = () => {
    const editing = form.id === null ? null : posts.find((post) => post.id === form.id) ?? null;
    if (form.id === null ? !canWrite : !editing || !canManage(editing) || writing.current) return;
    const nextErrors: Record<string, string> = {};
    if (!form.title.trim() || form.title.trim().length > BOARD_POST_TITLE_MAX) nextErrors.title = TEXT.jemokeulIpryeokhaeJuseyo;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const snapshot = form;
    const save = async () => {
      if (writing.current) return;
      writing.current = true;
      setPending(true);
      const controller = new AbortController();
      uploadController.current = controller;
      const uploaded = await uploadPending({ projectId, files: snapshot.files, signal: controller.signal });
      if (uploadController.current === controller) uploadController.current = null;
      if (!alive.current || controller.signal.aborted) {
        writing.current = false;
        setPending(false);
        return;
      }
      setForm((prev) => (prev.id === snapshot.id ? { ...prev, files: uploaded.files } : prev));
      if ("message" in uploaded) {
        writing.current = false;
        setPending(false);
        setErrors((prev) => ({ ...prev, fileIds: uploaded.message }));
        return;
      }
      const fileIds = uploaded.files.flatMap((file) => (file.id === null ? [] : [file.id]));
      writing.current = false;
      void persist(snapshot.id, snapshot.version, { title: snapshot.title, body: snapshot.body === "" ? null : snapshot.body, pinned: snapshot.pinned, fileIds });
    };
    void save();
  };

  const togglePin = (post: BoardPost) => {
    if (!canManage(post)) return;
    void persist(post.id, post.version, { title: post.title, body: post.body, pinned: !post.pinned, fileIds: post.fileIds });
  };

  const confirmDelete = async () => {
    const target = posts.find((post) => post.id === deleteId) ?? null;
    if (!target || !canManage(target) || writing.current) return;
    writing.current = true;
    setPending(true);
    setNotice(null);
    const result = await deleteBoardPost({ projectId, postId: target.id });
    writing.current = false;
    if (!alive.current) return;
    setPending(false);
    if (result.ok === false) {
      showFailure(result.failure);
      return;
    }
    setList((prev) => (prev.phase === "ready" ? { ...prev, items: prev.items.filter((post) => post.id !== target.id) } : prev));
    if (detailId === target.id) setDetailId(null);
    setDeleteId(null);
  };

  const loadMore = async () => {
    const signal = listController.current?.signal;
    if (list.phase !== "ready" || !list.nextCursor || loadingMore || pending || !signal || signal.aborted) return;
    setLoadingMore(true);
    const result = await fetchBoardPosts({ projectId, cursor: list.nextCursor, signal });
    if (!alive.current || signal.aborted) return;
    setLoadingMore(false);
    if (result.ok === false) {
      showFailure(result.failure);
      return;
    }
    const { items, nextCursor } = result.data;
    setList((prev) => {
      if (prev.phase !== "ready") return prev;
      const known = new Set(prev.items.map((post) => post.id));
      return { ...prev, items: [...prev.items, ...items.filter((post) => !known.has(post.id))], nextCursor };
    });
  };

  const detailPost = posts.find((post) => post.id === detailId) ?? null;
  const deleteTarget = posts.find((post) => post.id === deleteId) ?? null;
  const listMessage = list.phase === "ready" || list.phase === "loading" ? null : list.message;

  return (
    <div className="space-y-3">
      <ActionAccessAlert access={access} />
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold text-foreground-950">{TEXT.gesipan}</h3>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 rounded-full border border-background-300 bg-background-50 p-1">
            {(["all", "notice", "share"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-2.5 py-1 text-[11.5px] ${filter === key ? "bg-primary-500 text-background-50" : "text-foreground-600"}`}
              >
                {key === "all" ? BUTTON_TEXT.filterAll : key === "notice" ? BUTTON_TEXT.categoryNotice : BUTTON_TEXT.categoryShare}
              </button>
            ))}
          </div>
          {canWrite && (
            <button type="button" className="btn-primary py-1.5" onClick={openNew} disabled={pending}>
              <i className="ri-edit-line" aria-hidden="true" /> {BUTTON_TEXT.writePost}
            </button>
          )}
        </div>
      </div>

      {listMessage && <p role="status" className="text-xs text-rose-700">{listMessage}</p>}

      {notice && (
        <div role="status" className="flex items-start justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700">
          <span className="min-w-0 break-all">{notice}</span>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={() => setNotice(null)}>
            {BUTTON_TEXT.close}
          </button>
        </div>
      )}

      {posts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="ri-article-line"
            title={TEXT.gesigeuliEopsseupnida}
            description={canWrite ? TEXT.peurojekteuGongjinaJaryoGongyuGeuleulJak : undefined}
            action={canWrite ? (
              <button type="button" className="btn-primary" onClick={openNew}>
                <i className="ri-edit-line" aria-hidden="true" /> {BUTTON_TEXT.writePost}
              </button>
            ) : undefined}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-background-200">
            {posts.map((post) => {
              const manageable = canManage(post);
              const author = authorName(ready?.members ?? [], post.authorUserId);
              return (
                <li key={post.id} className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
                  <button type="button" onClick={() => setDetailId(post.id)} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 text-left sm:flex-row sm:items-center sm:gap-2">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      {post.pinned && (
                        <span className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[10.5px] text-foreground-500">
                          <i className="ri-pushpin-2-line" aria-hidden="true" />
                          {BUTTON_TEXT.pinTop}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground-950">{post.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-foreground-600">
                      <Avatar name={author} size="xs" />
                      <span className="max-w-[8rem] truncate">{author}</span>
                    </span>
                    {post.fileIds.length > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5 text-[10.5px] text-foreground-500" title={formatLabel(TEXT.cheombuP1Gae, { p1: post.fileIds.length })}>
                        <i className="ri-attachment-2" aria-hidden="true" />
                        <span className="tabular-nums">{post.fileIds.length}</span>
                        <span className="sr-only">{TEXT.cheombu}{post.fileIds.length}{TEXT.gae}</span>
                      </span>
                    )}
                  </button>
                  {manageable && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <RowAction label={post.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop} icon={post.pinned ? "ri-unpin-line" : "ri-pushpin-2-line"} disabled={pending} pressed={post.pinned} onClick={() => togglePin(post)} />
                      <RowAction label={BUTTON_TEXT.edit} icon="ri-edit-line" disabled={pending} onClick={() => openEdit(post)} />
                      <RowAction label={BUTTON_TEXT.delete} icon="ri-delete-bin-line" disabled={pending} danger onClick={() => setDeleteId(post.id)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {ready?.nextCursor && (
            <div className="border-t border-background-200 px-4 py-3 text-center">
              <button type="button" className="btn-outline" onClick={() => void loadMore()} disabled={loadingMore || pending} aria-busy={loadingMore}>
                {BUTTON_TEXT.expand}
              </button>
            </div>
          )}
        </div>
      )}

      <Modal
        open={formOpen}
        title={form.id === null ? TEXT.gesigeulJakseong : TEXT.gesigeulSujeong}
        onClose={closeForm}
        width="max-w-xl"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={closeForm}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={submit} disabled={pending} aria-busy={pending}>
              <i className="ri-save-line" aria-hidden="true" /> {BUTTON_TEXT.save}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.jemok}<span className="text-rose-500">*</span></span>
            <input className="field text-[12.5px]" value={form.title} maxLength={BOARD_POST_TITLE_MAX} aria-invalid={Boolean(errors.title)} disabled={pending} onChange={(event) => setForm({ ...form, title: event.target.value })} />
            {errors.title && <span className="mt-1 block text-[11px] text-rose-600">{errors.title}</span>}
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.naeyong}</span>
            <textarea className="field min-h-[140px] text-[12.5px]" value={form.body} maxLength={BOARD_POST_BODY_MAX} disabled={pending} onChange={(event) => setForm({ ...form, body: event.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-[12px] text-foreground-800">
            <input type="checkbox" className="h-3.5 w-3.5 accent-primary-600" checked={form.pinned} disabled={pending} onChange={(event) => setForm({ ...form, pinned: event.target.checked })} />
            {BUTTON_TEXT.pinTop}
          </label>
          <BoardAttachmentField
            projectId={projectId}
            files={form.files}
            error={errors.fileIds}
            disabled={pending}
            onAdd={addFiles}
            onRemove={(key) => setForm({ ...form, files: form.files.filter((file) => file.key !== key) })}
            onIdentify={(id, name, sizeBytes) => setForm((prev) => ({
              ...prev,
              files: prev.files.map((file) => (file.id === id && file.name === "" ? { ...file, name, sizeBytes } : file)),
            }))}
          />
        </div>
      </Modal>

      <Modal
        open={detailPost !== null}
        title={detailPost?.title || TEXT.gesigeul}
        onClose={() => setDetailId(null)}
        width="max-w-2xl"
        footer={
          <>
            {detailPost && canManage(detailPost) && (
              <>
                <button type="button" className="btn-outline" disabled={pending} onClick={() => togglePin(detailPost)}>
                  <i className={detailPost.pinned ? "ri-unpin-line" : "ri-pushpin-2-line"} aria-hidden="true" />
                  {detailPost.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop}
                </button>
                <button type="button" className="btn-outline" disabled={pending} onClick={() => openEdit(detailPost)}>
                  <i className="ri-edit-line" aria-hidden="true" /> {BUTTON_TEXT.edit}
                </button>
                <button type="button" className="btn-outline text-rose-600" disabled={pending} onClick={() => setDeleteId(detailPost.id)}>
                  <i className="ri-delete-bin-line" aria-hidden="true" /> {BUTTON_TEXT.delete}
                </button>
              </>
            )}
            <button type="button" className="btn-primary whitespace-nowrap" onClick={() => setDetailId(null)}>{BUTTON_TEXT.close}</button>
          </>
        }
      >
        {detailPost && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-foreground-600">
              {detailPost.pinned && (
                <span className="flex items-center gap-0.5 text-[10.5px] text-foreground-500">
                  <i className="ri-pushpin-2-line" aria-hidden="true" />
                  {TEXT.sangdanGojeong}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <Avatar name={authorName(ready?.members ?? [], detailPost.authorUserId)} size="xs" />
                {authorName(ready?.members ?? [], detailPost.authorUserId)}
              </span>
            </div>
            <div className="whitespace-pre-wrap rounded-lg border border-background-200 bg-background-100/60 px-3.5 py-3 text-[12.5px] leading-6 text-foreground-800">
              {detailPost.body}
            </div>
            <BoardPostFiles projectId={projectId} fileIds={detailPost.fileIds} />
          </div>
        )}
      </Modal>

      <Modal
        open={deleteTarget !== null}
        title={TEXT.gesigeuleulSakjehalkkayo}
        description={TEXT.sakjehanGesigeuleunBokguhalSuEopsseupnid}
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDeleteId(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={() => void confirmDelete()} disabled={pending}>{BUTTON_TEXT.delete}</button>
          </>
        }
      >
        <p className="text-[12.5px] text-foreground-800">{deleteTarget?.title}</p>
      </Modal>
    </div>
  );
}
