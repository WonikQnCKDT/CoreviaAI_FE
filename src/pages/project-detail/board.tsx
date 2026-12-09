import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import ServerBoardPostsView from "@/features/board/components/ServerBoardPostsView";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import type { BoardPost } from "@/types";
import { formatDate } from "@/utils/date";
import ActionAccessAlert from "@/features/project/components/ActionAccessAlert";
import { useActionScopes } from "@/features/project/hooks/useActionScopes";
import { canDo, canDoOn } from "@/features/project/utils/actionScopes";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILBOARD_TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { formatLabel } from "@/shared/i18n/store";


interface PostForm {
  id: string | null;
  type: "notice" | "share";
  title: string;
  body: string;
  attachments: BoardPost["attachments"];
}

const EMPTY_FORM: PostForm = { id: null, type: "share", title: "", body: "", attachments: [] };

export default function BoardPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects, boardPosts, users, currentUser, addBoardPost, updateBoardPost, deleteBoardPost, togglePinPost } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const access = useActionScopes(project);
  const canWrite = canDo(access.scopes, "boardPost");
  const isPm = canWrite && project?.pmId === currentUser.id;
  const canManagePost = (post: BoardPost) => canDoOn(access.scopes, "boardPost", post.authorId === currentUser.id);

  const [filter, setFilter] = useState<"all" | "notice" | "share">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PostForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const posts = useMemo(() => {
    return boardPosts
      .filter((p) => p.projectId === projectId)
      .filter((p) => filter === "all" || p.type === filter)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.createdAt < b.createdAt ? 1 : -1;
      });
  }, [boardPosts, projectId, filter]);

  if (mode === "api") {
    const serverId = project ? projectNumberOf(project, mode) : undefined;
    if (!project || serverId === undefined) return null;
    return <ServerBoardPostsView key={`${serverId}-${currentUser.id}`} projectId={serverId} project={project} access={access} />;
  }
  if (!project) return null;

  const openNew = () => {
    setForm({ ...EMPTY_FORM });
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (post: BoardPost) => {
    setForm({ id: post.id, type: post.type, title: post.title, body: post.body, attachments: post.attachments });
    setErrors({});
    setFormOpen(true);
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next = Array.from(files).map((file, index) => ({
      id: `local-${Date.now()}-${index}`,
      name: file.name,
      size: file.size > 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)}MB` : `${Math.max(1, Math.round(file.size / 1024))}KB`,
      local: true,
    }));
    setForm({ ...form, attachments: [...form.attachments, ...next] });
  };

  const submit = () => {
    // 작성 창을 연 뒤 프로젝트에서 빠지거나 권한이 바뀌었을 수 있어 저장할 때도 확인한다
    const editing = boardPosts.find((p) => p.id === form.id);
    if (!canWrite || (editing && !canManagePost(editing))) return;
    const nextErrors: Record<string, string> = {};
    if (!form.title.trim()) nextErrors.title = PROJECT_PROJECTDETAILBOARD_TEXT.jemokeulIpryeokhaeJuseyo;
    if (!form.body.trim()) nextErrors.body = PROJECT_PROJECTDETAILBOARD_TEXT.naeyongeulIpryeokhaeJuseyo;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !projectId) return;

    if (form.id) {
      updateBoardPost(form.id, { type: form.type, title: form.title.trim(), body: form.body.trim(), attachments: form.attachments });
    } else {
      addBoardPost({ projectId, type: form.type, title: form.title.trim(), body: form.body.trim(), attachments: form.attachments });
    }
    setFormOpen(false);
  };

  const target = boardPosts.find((p) => p.id === deleteId);

  const confirmDelete = () => {
    if (!target || !canManagePost(target)) return;
    deleteBoardPost(target.id);
    if (detailId === target.id) setDetailId(null);
    setDeleteId(null);
  };

  const detailPost = boardPosts.find((p) => p.id === detailId) || null;
  const detailAuthor = detailPost ? users.find((u) => u.id === detailPost.authorId) : undefined;
  const canManageDetail = detailPost !== null && canManagePost(detailPost);

  return (
    <div className="space-y-3">
      <ActionAccessAlert access={access} />
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILBOARD_TEXT.gesipan}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILBOARD_TEXT.gongjiwaJaryoreulGongyuhapnidaPmiGongjir}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 rounded-full border border-background-300 bg-background-50 p-1">
            {(["all", "notice", "share"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-medium transition ${
                  filter === key ? "bg-primary-500 text-background-50" : "text-foreground-600 hover:bg-background-100"
                }`}
              >
                {key === "all" ? BUTTON_TEXT.filterAll : key === "notice" ? BUTTON_TEXT.categoryNotice : BUTTON_TEXT.categoryShare}
              </button>
            ))}
          </div>
          {canWrite && <button type="button" className="btn-primary py-1.5" onClick={openNew}><i className="ri-edit-line" /> {BUTTON_TEXT.writePost}</button>}
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="ri-article-line"
            title={PROJECT_PROJECTDETAILBOARD_TEXT.gesigeuliEopsseupnida}
            description={canWrite ? PROJECT_PROJECTDETAILBOARD_TEXT.peurojekteuGongjinaJaryoGongyuGeuleulJak : undefined}
            action={canWrite ? <button type="button" className="btn-primary" onClick={openNew}><i className="ri-edit-line" /> {BUTTON_TEXT.writePost}</button> : undefined}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-background-200">
            {posts.map((post) => {
              const canManage = canManagePost(post);
              return (
                <li key={post.id} className="flex items-center gap-2 px-3 py-2.5 transition hover:bg-background-100 sm:px-4">
                  <button
                    type="button"
                    onClick={() => setDetailId(post.id)}
                    className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 text-left sm:flex-row sm:items-center sm:gap-2"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      {post.type === "notice" && (
                        <span role="img" aria-label={BUTTON_TEXT.categoryNotice} title={BUTTON_TEXT.categoryNotice} className="shrink-0 text-[12px] leading-none">
                          📢
                        </span>
                      )}
                      {post.pinned && (
                        <span className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[10.5px] text-foreground-500">
                          <i className="ri-pushpin-2-line" aria-hidden="true" />
                          {BUTTON_TEXT.pinTop}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground-950">{post.title}</span>
                      {post.attachments.length > 0 && (
                        <span
                          className="flex shrink-0 items-center gap-0.5 text-[10.5px] text-foreground-500"
                          title={formatLabel(PROJECT_PROJECTDETAILBOARD_TEXT.cheombuP1Gae, { p1: post.attachments.length })}
                        >
                          <i className="ri-attachment-2" aria-hidden="true" />
                          <span className="tabular-nums">{post.attachments.length}</span>
                          <span className="sr-only">{PROJECT_PROJECTDETAILBOARD_TEXT.cheombu}{post.attachments.length}{PROJECT_PROJECTDETAILBOARD_TEXT.gae}</span>
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-foreground-500 sm:w-[84px] sm:text-right">
                      {formatDate(post.createdAt.slice(0, 10))}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {isPm && post.type === "notice" && (
                      <button
                        type="button"
                        onClick={() => togglePinPost(post.id)}
                        title={post.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop}
                        aria-label={post.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 transition hover:bg-background-200 hover:text-foreground-900"
                      >
                        <i className={post.pinned ? "ri-unpin-line" : "ri-pushpin-2-line"} />
                      </button>
                    )}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(post)}
                          title={BUTTON_TEXT.edit}
                          aria-label={BUTTON_TEXT.edit}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 transition hover:bg-background-200 hover:text-foreground-900"
                        >
                          <i className="ri-edit-line" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(post.id)}
                          title={BUTTON_TEXT.delete}
                          aria-label={BUTTON_TEXT.delete}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 transition hover:bg-background-200 hover:text-rose-600"
                        >
                          <i className="ri-delete-bin-line" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-[10.5px] leading-4 text-foreground-500">
        {PROJECT_PROJECTDETAILBOARD_TEXT.cheombuPaileunBeuraujeoMemoriemanPyosido}</p>

      <Modal
        open={formOpen}
        title={form.id ? PROJECT_PROJECTDETAILBOARD_TEXT.gesigeulSujeong : PROJECT_PROJECTDETAILBOARD_TEXT.gesigeulJakseong}
        onClose={() => setFormOpen(false)}
        width="max-w-xl"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={submit}><i className="ri-save-line" /> {BUTTON_TEXT.save}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            {(["notice", "share"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setForm({ ...form, type })}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-medium ${
                  form.type === type ? "border-primary-300 bg-primary-50 text-primary-700" : "border-background-300 bg-background-50 text-foreground-600"
                }`}
              >
                {type === "notice" ? BUTTON_TEXT.categoryNotice : BUTTON_TEXT.categoryShare}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILBOARD_TEXT.jemok}<span className="text-rose-500">*</span></span>
            <input className="field text-[12.5px]" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            {errors.title && <span className="mt-1 block text-[11px] text-rose-600">{errors.title}</span>}
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILBOARD_TEXT.naeyong}<span className="text-rose-500">*</span></span>
            <textarea className="field min-h-[140px] text-[12.5px]" value={form.body} maxLength={2000} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            {errors.body && <span className="mt-1 block text-[11px] text-rose-600">{errors.body}</span>}
          </label>
          <div>
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILBOARD_TEXT.cheombuPail}</span>
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-background-300 bg-background-100 px-3 py-3 text-[11.5px] text-foreground-600 hover:border-primary-300">
              <i className="ri-upload-2-line" /> {PROJECT_PROJECTDETAILBOARD_TEXT.pailSeontaekRokeolDemoSiljeEoprodeuEopse}<input type="file" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
            </label>
            {form.attachments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {form.attachments.map((file) => (
                  <li key={file.id} className="flex items-center gap-2 rounded-md border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className="ri-file-line text-foreground-500" />
                    <span className="min-w-0 flex-1 truncate text-foreground-800">{file.name}</span>
                    <span className="text-foreground-400">{file.size}</span>
                    <button type="button" className="cursor-pointer text-foreground-400 hover:text-rose-600" onClick={() => setForm({ ...form, attachments: form.attachments.filter((f) => f.id !== file.id) })}>
                      <i className="ri-close-line" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {form.type === "notice" && <p className="mt-1 text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILBOARD_TEXT.gongjineunPmiSangdanGojeonghalSuIssseupn}</p>}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detailPost)}
        title={detailPost?.title || PROJECT_PROJECTDETAILBOARD_TEXT.gesigeul}
        onClose={() => setDetailId(null)}
        width="max-w-2xl"
        footer={
          <>
            {detailPost && isPm && detailPost.type === "notice" && (
              <button type="button" className="btn-outline" onClick={() => togglePinPost(detailPost.id)}>
                <i className={detailPost.pinned ? "ri-unpin-line" : "ri-pushpin-2-line"} />
                {detailPost.pinned ? BUTTON_TEXT.unpin : BUTTON_TEXT.pinTop}
              </button>
            )}
            {detailPost && canManageDetail && (
              <>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setDetailId(null);
                    openEdit(detailPost);
                  }}
                >
                  <i className="ri-edit-line" /> {BUTTON_TEXT.edit}
                </button>
                <button type="button" className="btn-outline text-rose-600" onClick={() => setDeleteId(detailPost.id)}>
                  <i className="ri-delete-bin-line" /> {BUTTON_TEXT.delete}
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
              <span className="flex items-center gap-1 rounded-md bg-background-100 px-1.5 py-0.5 font-medium text-foreground-700">
                {detailPost.type === "notice" ? (
                  <>
                    <span role="img" aria-label={PROJECT_PROJECTDETAILBOARD_TEXT.gongji} title={PROJECT_PROJECTDETAILBOARD_TEXT.gongji}>📢</span> {PROJECT_PROJECTDETAILBOARD_TEXT.gongji}</>
                ) : (
                  <>
                    <i className="ri-file-text-line" aria-hidden="true" /> {PROJECT_PROJECTDETAILBOARD_TEXT.jaryoGongyu}</>
                )}
              </span>
              {detailPost.pinned && (
                <span className="flex items-center gap-0.5 text-[10.5px] text-foreground-500">
                  <i className="ri-pushpin-2-line" aria-hidden="true" />
                  {PROJECT_PROJECTDETAILBOARD_TEXT.sangdanGojeong}</span>
              )}
              <span className="flex items-center gap-1.5">
                <Avatar name={detailAuthor?.name || "?"} size="xs" />
                {detailAuthor?.name || PROJECT_PROJECTDETAILBOARD_TEXT.alSuEopseum}
              </span>
              <span className="tabular-nums text-foreground-500">
                {formatDate(detailPost.createdAt.slice(0, 10))} {detailPost.createdAt.slice(11, 16)}
              </span>
            </div>

            <div className="whitespace-pre-wrap rounded-lg border border-background-200 bg-background-100/60 px-3.5 py-3 text-[12.5px] leading-6 text-foreground-800">
              {detailPost.body}
            </div>

            <div>
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-foreground-800">
                <i className="ri-attachment-2" aria-hidden="true" />
                {PROJECT_PROJECTDETAILBOARD_TEXT.cheombuPail}{detailPost.attachments.length}{PROJECT_PROJECTDETAILBOARD_TEXT.gae}</p>
              {detailPost.attachments.length > 0 ? (
                <ul className="mt-1.5 space-y-1">
                  {detailPost.attachments.map((file) => (
                    <li key={file.id} className="flex items-center gap-2 rounded-md border border-background-200 px-2.5 py-1.5 text-[11.5px]">
                      <i className="ri-file-line text-foreground-500" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-foreground-800">{file.name}</span>
                      <span className="shrink-0 text-[10.5px] text-foreground-500">{file.size}</span>
                      {file.local && <span className="shrink-0 rounded bg-background-200 px-1 text-[9.5px] text-foreground-500">{PROJECT_PROJECTDETAILBOARD_TEXT.rokeolDemo}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILBOARD_TEXT.cheombudoenPailiEopsseupnida}</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteId)}
        title={PROJECT_PROJECTDETAILBOARD_TEXT.gesigeuleulSakjehalkkayo}
        description={PROJECT_PROJECTDETAILBOARD_TEXT.sakjehanGesigeuleunBokguhalSuEopsseupnid}
        onClose={() => setDeleteId(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDeleteId(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={confirmDelete}>{BUTTON_TEXT.delete}</button>
          </>
        }
      >
        <p className="text-[12.5px] text-foreground-800">{target?.title}</p>
      </Modal>
    </div>
  );
}