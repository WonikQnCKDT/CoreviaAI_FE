import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import type { NoteTemplate, TemplateKind, TemplateScope, WorklogFields } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePreview from "@/features/note/components/NoteTemplatePreview";
import { useAuth } from "@/features/auth/authContext";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { NOTE_TEMPLATE_TEXT as T, NOTE_TEXT } from "@/features/note/i18n/ko";
import type { Note } from "@/features/note/types";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { isSystemAdmin } from "@/utils/permission";

interface NoteTemplateDialogProps {
  open: boolean;
  onClose: () => void;
  /** 새 노트를 넣을 폴더(처음 고른 값). null이면 서버가 수신함에 넣는다 */
  folderId: string | null;
  /** 저장 위치로 고를 수 있는 내 폴더(경로 이름) */
  folderOptions: { id: string; label: string }[];
  /** 창을 열 때 보일 탭(왼쪽 패널의 템플릿 구역에서 고른 범위) */
  initialScope?: TemplateScope;
  onNoteCreated: (note: Note) => void;
  notify: (message: string) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

type ListState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: NoteTemplate[] };
type PreviewState = { status: "loading" } | { status: "failed" } | { status: "raw" } | { status: "ready"; markdown: string };
type Form = {
  templateId: string | null;
  name: string;
  kind: TemplateKind;
  content: string;
  error: string;
};
interface WorklogForm {
  linkedTask: string;
  progress: string;
  durationMinutes: string;
  completed: boolean;
}

const TABS: { scope: TemplateScope; label: () => string }[] = [
  { scope: "SYSTEM", label: () => T.tabSystem },
  { scope: "PERSONAL", label: () => T.tabPersonal },
  { scope: "PROJECT", label: () => T.tabProject },
];
const KIND_LABEL: Record<TemplateKind, () => string> = {
  CUSTOM: () => T.kindCustom,
  BLANK: () => T.kindBlank,
  WORKLOG: () => T.kindWorklog,
  MEETING: () => T.kindMeeting,
  WEEKLY_REPORT: () => T.kindWeeklyReport,
};
/** 종류 이름. 이름과 같으면(기본 템플릿) 겹쳐 보이지 않게 비운다 */
const kindNote = (template: NoteTemplate) => (KIND_LABEL[template.kind]() === template.name ? "" : KIND_LABEL[template.kind]());
const EMPTY_WORKLOG: WorklogForm = {
  linkedTask: "",
  progress: "",
  durationMinutes: "",
  completed: false,
};
/** 입력을 멈춘 뒤 미리보기를 다시 받기까지 기다리는 시간 */
const PREVIEW_DELAY_MS = 300;

/** 0~max 정수만 받는다(빈 값·소수·음수는 null) */
const wholeNumber = (raw: string, max: number) => (/^\d{1,4}$/.test(raw.trim()) && Number(raw) <= max ? Number(raw) : null);

/** 업무일지 값. 진척률·소요 시간이 범위 안이고 연결 업무가 길지 않을 때만 */
const worklogOf = (form: WorklogForm): WorklogFields | null => {
  const progress = wholeNumber(form.progress, templateApi.PROGRESS_MAX);
  const durationMinutes = wholeNumber(form.durationMinutes, templateApi.DURATION_MAX);
  if (progress === null || durationMinutes === null || form.linkedTask.trim().length > templateApi.LINKED_TASK_MAX) return null;
  return {
    linkedTask: form.linkedTask,
    progress,
    durationMinutes,
    completed: form.completed,
  };
};

/**
 * 노트 템플릿(FR-PSN-08, SCRUM-194): 기본·내·프로젝트 템플릿을 고르고 미리본 뒤 노트를 만든다.
 * 내 템플릿과(PM이면) 프로젝트 템플릿은 여기서 만들고 고치고 지운다. 권한은 서버가 다시 판정한다.
 */
export default function NoteTemplateDialog({ open, onClose, folderId, folderOptions, initialScope = "SYSTEM", onNoteCreated, notify, notifyFailure }: NoteTemplateDialogProps) {
  const [scope, setScope] = useState<TemplateScope>(initialScope);
  const [targetFolderId, setTargetFolderId] = useState<string | null>(folderId);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState("");
  const [worklog, setWorklog] = useState<WorklogForm>(EMPTY_WORKLOG);
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const projects = useTemplateProjects(open && scope === "PROJECT");
  const projectList = projects.status === "ready" ? projects.projects : [];
  const project = projectList.find((item) => item.id === projectId) ?? null;
  const { mode, account } = useAuth();
  const { currentUser } = useDemoStore();
  // 기본(시스템) 템플릿은 시스템 관리자만 관리 API(/admin/note-templates)로 고친다. 권한은 서버가 다시 판정한다
  const systemAdmin = mode === "api" ? account?.systemRole === "admin" : isSystemAdmin(currentUser);
  const writable = scope === "PERSONAL" || (scope === "PROJECT" && Boolean(project?.canManage)) || (scope === "SYSTEM" && systemAdmin);
  const items = list.status === "ready" ? list.items : [];
  const selected = items.find((item) => item.id === selectedId) ?? null;

  // 창을 열 때마다 고른 범위의 탭과 지금 폴더(저장 위치)로 시작한다
  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setSelectedId(null);
    setForm(null);
    setTargetFolderId(folderId);
  }, [open, initialScope, folderId]);

  // 프로젝트 탭을 열면 첫 프로젝트를 고른다
  useEffect(() => {
    if (scope !== "PROJECT" || projects.status !== "ready") return;
    if (projectId === null || !projects.projects.some((item) => item.id === projectId)) setProjectId(projects.projects[0]?.id ?? null);
  }, [scope, projects, projectId]);

  const loadList = useCallback(
    (signal?: AbortSignal) => {
      if (scope === "PROJECT" && projectId === null) {
        setList({ status: "ready", items: [] });
        return;
      }
      setList({ status: "loading" });
      void templateApi.fetchTemplates({ scope, projectId: projectId ?? undefined, signal }).then((result) => {
        if (signal?.aborted) return;
        if (result.ok === false) {
          if (result.failure.kind !== "aborted") setList({ status: "failed" });
          return;
        }
        setList({ status: "ready", items: result.data });
        setSelectedId((prev) => (prev && result.data.some((item) => item.id === prev) ? prev : (result.data[0]?.id ?? null)));
      });
    },
    [scope, projectId],
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    loadList(controller.signal);
    return () => controller.abort();
  }, [open, loadList]);

  // 고른 템플릿이 바뀌면 입력값을 비운다
  useEffect(() => {
    setTitle("");
    setWorklog(EMPTY_WORKLOG);
    setConfirmDelete(false);
  }, [selectedId]);

  const isWorklog = selected?.kind === "WORKLOG";
  const worklogValue = useMemo(() => (isWorklog ? worklogOf(worklog) : null), [isWorklog, worklog]);
  const titleTooLong = title.trim().length > templateApi.NOTE_TITLE_FROM_TEMPLATE_MAX;

  // 미리보기: 서버가 자리표시자를 채운 결과. 업무일지는 값이 다 있어야 받을 수 있어 그전에는 원문을 보여 준다
  useEffect(() => {
    if (!open || !selected || form) return;
    if (isWorklog && !worklogValue) {
      setPreview({ status: "raw" });
      return;
    }
    const controller = new AbortController();
    setPreview({ status: "loading" });
    const timer = window.setTimeout(() => {
      void templateApi
        .previewTemplate({
          templateId: selected.id,
          title: titleTooLong ? undefined : title,
          worklog: worklogValue ?? undefined,
          signal: controller.signal,
        })
        .then((result) => {
          if (controller.signal.aborted) return;
          setPreview(result.ok === true ? { status: "ready", markdown: result.data } : { status: "failed" });
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, selected, form, isWorklog, worklogValue, title, titleTooLong]);

  const runOnce = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const changeScope = (next: TemplateScope) => {
    if (next === scope) return;
    setScope(next);
    setSelectedId(null);
    setForm(null);
  };

  const createNote = () =>
    void runOnce(async () => {
      if (!selected || titleTooLong || (isWorklog && !worklogValue)) return;
      const result = await templateApi.createNoteFromTemplate({
        templateId: selected.id,
        folderId: targetFolderId,
        title,
        worklog: worklogValue ?? undefined,
      });
      if (result.ok === false) return notifyFailure(result.failure);
      onNoteCreated(result.data);
      notify(T.toastNoteCreated);
      onClose();
    });

  // 입력 검사는 요청 잠금(runOnce) 밖에서 한다. 잘못 입력해 막힌 뒤 바로 고쳐 다시 눌러도 받는다
  const saveForm = () => {
    if (!form) return;
    const name = form.name.trim();
    if (!name || name.length > templateApi.TEMPLATE_NAME_MAX) return setForm({ ...form, error: T.nameInvalid });
    if (form.content.length > templateApi.TEMPLATE_CONTENT_MAX) return setForm({ ...form, error: T.contentTooLong });
    void runOnce(async () => {
      const input = { name, content: form.content };
      const result =
        form.templateId === null
          ? scope === "SYSTEM"
            ? await templateApi.createSystemTemplate({ ...input, kind: form.kind })
            : await templateApi.createTemplate({ ...input, scope: scope === "PROJECT" ? "PROJECT" : "PERSONAL", projectId: projectId ?? undefined, kind: form.kind })
          : scope === "SYSTEM"
            ? await templateApi.updateSystemTemplate({ ...input, templateId: form.templateId })
            : await templateApi.updateTemplate({ ...input, templateId: form.templateId });
      if (result.ok === false) return notifyFailure(result.failure);
      const saved = result.data;
      setList((prev) =>
        prev.status === "ready"
          ? {
              status: "ready",
              items: form.templateId === null ? [saved, ...prev.items] : prev.items.map((item) => (item.id === saved.id ? saved : item)),
            }
          : prev,
      );
      setSelectedId(saved.id);
      setForm(null);
      notify(form.templateId === null ? T.toastCreated : T.toastUpdated);
    });
  };

  const remove = () =>
    void runOnce(async () => {
      if (!selected) return;
      const remover = selected.scope === "SYSTEM" ? templateApi.deleteSystemTemplate : templateApi.deleteTemplate;
      const result = await remover({ templateId: selected.id });
      if (result.ok === false) return notifyFailure(result.failure);
      const rest = items.filter((item) => item.id !== selected.id);
      setList({ status: "ready", items: rest });
      setSelectedId(rest[0]?.id ?? null);
      notify(T.toastDeleted);
    });

  // 프로젝트 탭에서 프로젝트를 고를 수 없으면(불러오는 중·실패·없음) 목록 자리는 비워 두고 위의 안내만 보인다
  const projectBlocked = scope === "PROJECT" && (projects.status !== "ready" || projectId === null);

  return (
    <Modal open={open} title={T.dialogTitle} onClose={onClose} width="max-w-4xl">
      <div role="tablist" aria-label={T.dialogTitle} className="mb-3 flex gap-1 border-b border-line-subtle">
        {TABS.map((tab) => (
          <button
            key={tab.scope}
            type="button"
            role="tab"
            aria-selected={scope === tab.scope}
            onClick={() => changeScope(tab.scope)}
            className={`-mb-px min-h-8 cursor-pointer border-b-2 px-3 text-[12.5px] ${scope === tab.scope ? "border-action-primary font-semibold text-fg-strong" : "border-transparent text-fg-subtle hover:text-fg"}`}
          >
            {tab.label()}
          </button>
        ))}
      </div>

      {scope === "PROJECT" && (
        <div className="mb-3">
          {projects.status === "ready" && projects.projects.length > 0 ? (
            <label className="flex items-center gap-2 text-[12px] text-fg-muted">
              {T.project}
              <select
                className="field max-w-xs text-[12.5px]"
                value={projectId ?? ""}
                onChange={(event) => {
                  setProjectId(Number(event.target.value));
                  setSelectedId(null);
                  setForm(null);
                }}
              >
                {projects.projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          ) : projects.status === "failed" ? (
            <p role="alert" className="text-[12px] text-danger">
              {T.projectsFailed}
            </p>
          ) : projects.status === "ready" ? (
            <p className="text-[12px] text-fg-subtle">{T.noProjects}</p>
          ) : (
            <p role="status" className="text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="min-w-0">
          {writable && (
            <button
              type="button"
              className="btn-outline mb-2 w-full"
              disabled={busy}
              onClick={() => {
                setForm({
                  templateId: null,
                  name: "",
                  kind: "CUSTOM",
                  content: "",
                  error: "",
                });
                setConfirmDelete(false);
              }}
            >
              <i className="ri-add-line" aria-hidden="true" /> {T.newTemplate}
            </button>
          )}
          {projectBlocked ? null : list.status === "loading" ? (
            <p role="status" className="px-1 py-4 text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          ) : list.status === "failed" ? (
            <div role="alert" className="flex flex-col items-start gap-2 px-1 py-4">
              <p className="text-[12px] text-fg">{T.listFailed}</p>
              <button type="button" className="btn-outline" onClick={() => loadList()}>
                {NOTE_TEXT.retry}
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="px-1 py-4 text-[12px] text-fg-subtle">{T.empty}</p>
          ) : (
            <ul aria-label={T.dialogTitle} className="max-h-[46vh] space-y-0.5 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={item.id === selectedId && !form ? "true" : undefined}
                    onClick={() => {
                      setSelectedId(item.id);
                      setForm(null);
                    }}
                    className={`flex min-h-9 w-full cursor-pointer flex-col items-start rounded-md px-2 py-1.5 text-left ${item.id === selectedId && !form ? "bg-surface-strong" : "hover:bg-surface-hover"}`}
                  >
                    <span className="w-full truncate text-[12.5px] font-medium text-fg">{item.name}</span>
                    {kindNote(item) && <span className="text-[10.5px] text-fg-subtle">{kindNote(item)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0">
          {form ? (
            <div className="space-y-3">
              <div>
                <label htmlFor="note-template-name" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
                  {T.name}
                </label>
                <input
                  id="note-template-name"
                  autoFocus
                  className="field text-[12.5px]"
                  value={form.name}
                  maxLength={templateApi.TEMPLATE_NAME_MAX + 1}
                  aria-invalid={Boolean(form.error)}
                  aria-describedby={form.error ? "note-template-error" : undefined}
                  onChange={(event) => setForm({ ...form, name: event.target.value, error: "" })}
                />
              </div>
              {form.templateId === null && (
                <div>
                  <label htmlFor="note-template-kind" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
                    {T.kind}
                  </label>
                  <select
                    id="note-template-kind"
                    className="field text-[12.5px]"
                    value={form.kind}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        kind: event.target.value as TemplateKind,
                      })
                    }
                  >
                    {templateApi.TEMPLATE_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {KIND_LABEL[kind]()}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="note-template-content" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
                  {T.content}
                </label>
                <textarea
                  id="note-template-content"
                  className="field min-h-[240px] font-mono text-[12px] leading-5"
                  value={form.content}
                  aria-describedby="note-template-content-hint"
                  onChange={(event) => setForm({ ...form, content: event.target.value, error: "" })}
                />
                <p id="note-template-content-hint" className="mt-1 text-[11px] text-fg-subtle">
                  {T.placeholderHint}
                </p>
              </div>
              {form.error && (
                <p id="note-template-error" role="alert" className="text-[11.5px] text-danger">
                  {form.error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-outline" onClick={() => setForm(null)}>
                  {T.cancel}
                </button>
                <button type="button" className="btn-primary" disabled={busy} onClick={saveForm}>
                  {T.save}
                </button>
              </div>
            </div>
          ) : selected ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-fg-strong">{selected.name}</p>
                  {kindNote(selected) && <p className="text-[11px] text-fg-subtle">{kindNote(selected)}</p>}
                </div>
                {writable && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="btn-outline"
                      disabled={busy}
                      onClick={() =>
                        setForm({
                          templateId: selected.id,
                          name: selected.name,
                          kind: selected.kind,
                          content: selected.content,
                          error: "",
                        })
                      }
                    >
                      <i className="ri-edit-line" aria-hidden="true" /> {T.edit}
                    </button>
                    <button type="button" className="btn-outline" disabled={busy} onClick={() => setConfirmDelete(true)}>
                      <i className="ri-delete-bin-line" aria-hidden="true" /> {T.delete}
                    </button>
                  </div>
                )}
              </div>
              {!writable && <p className="text-[11px] text-fg-subtle">{scope === "SYSTEM" ? T.readOnlySystem : T.readOnlyProject}</p>}
              {confirmDelete && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-subtle px-3 py-2">
                  <p className="text-[12px] text-fg">{formatLabel(T.deleteConfirm, { name: selected.name })}</p>
                  <div className="flex gap-1">
                    <button type="button" className="btn-outline" onClick={() => setConfirmDelete(false)}>
                      {T.cancel}
                    </button>
                    <button type="button" className="btn-primary" disabled={busy} onClick={remove}>
                      {T.confirmDelete}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="note-template-title" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
                  {T.noteTitle}
                </label>
                <input
                  id="note-template-title"
                  className="field text-[12.5px]"
                  value={title}
                  placeholder={selected.name}
                  maxLength={templateApi.NOTE_TITLE_FROM_TEMPLATE_MAX + 1}
                  aria-invalid={titleTooLong}
                  aria-describedby="note-template-title-hint"
                  onChange={(event) => setTitle(event.target.value)}
                />
                <p id="note-template-title-hint" className={`mt-1 text-[11px] ${titleTooLong ? "text-danger" : "text-fg-subtle"}`}>
                  {titleTooLong ? T.noteTitleTooLong : T.noteTitleHint}
                </p>
              </div>

              {isWorklog && (
                <fieldset className="grid gap-2 sm:grid-cols-2">
                  <legend className="sr-only">{T.kindWorklog}</legend>
                  <label className="text-[11.5px] font-medium text-fg-muted sm:col-span-2">
                    {T.linkedTask}
                    <input
                      className="field mt-1 text-[12.5px]"
                      value={worklog.linkedTask}
                      maxLength={templateApi.LINKED_TASK_MAX}
                      onChange={(event) =>
                        setWorklog({
                          ...worklog,
                          linkedTask: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="text-[11.5px] font-medium text-fg-muted">
                    {T.progress}
                    <input
                      className="field mt-1 text-[12.5px]"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={templateApi.PROGRESS_MAX}
                      step={1}
                      value={worklog.progress}
                      onChange={(event) => setWorklog({ ...worklog, progress: event.target.value })}
                    />
                  </label>
                  <label className="text-[11.5px] font-medium text-fg-muted">
                    {T.durationMinutes}
                    <input
                      className="field mt-1 text-[12.5px]"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={templateApi.DURATION_MAX}
                      step={1}
                      value={worklog.durationMinutes}
                      onChange={(event) =>
                        setWorklog({
                          ...worklog,
                          durationMinutes: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="flex min-h-8 items-center gap-2 text-[12.5px] text-fg">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-action-primary)]"
                      checked={worklog.completed}
                      onChange={(event) =>
                        setWorklog({
                          ...worklog,
                          completed: event.target.checked,
                        })
                      }
                    />
                    {T.completed}
                  </label>
                  {!worklogValue && <p className="text-[11px] text-fg-subtle sm:col-span-2">{T.worklogRequired}</p>}
                </fieldset>
              )}

              <section aria-label={T.preview} className="rounded-lg border border-line bg-surface-subtle px-4 py-3">
                <p className="mb-2 text-[11px] font-semibold text-fg-muted">{T.preview}</p>
                {preview.status === "loading" ? (
                  <p role="status" className="text-[12px] text-fg-subtle">
                    {T.previewLoading}
                  </p>
                ) : preview.status === "failed" ? (
                  <p role="alert" className="text-[12px] text-fg">
                    {T.previewFailed}
                  </p>
                ) : preview.status === "raw" ? (
                  <>
                    <p className="mb-2 text-[11px] text-fg-subtle">{T.previewRaw}</p>
                    <NoteTemplatePreview markdown={selected.content} />
                  </>
                ) : preview.markdown.trim() ? (
                  <NoteTemplatePreview markdown={preview.markdown} />
                ) : (
                  <p className="text-[12px] text-fg-subtle">{T.previewEmpty}</p>
                )}
              </section>

              <div className="flex flex-wrap items-end justify-end gap-2">
                {folderOptions.length > 0 && (
                  <label className="mr-auto flex min-w-0 items-center gap-2 text-[12px] text-fg-muted">
                    {T.saveLocation}
                    <select className="field max-w-[240px] text-[12.5px]" value={targetFolderId ?? ""} onChange={(event) => setTargetFolderId(event.target.value || null)}>
                      {folderOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" className="btn-primary" disabled={busy || titleTooLong || (isWorklog && !worklogValue)} onClick={createNote}>
                  <i className="ri-file-add-line" aria-hidden="true" /> {T.createNote}
                </button>
              </div>
            </div>
          ) : (
            !projectBlocked && list.status === "ready" && items.length > 0 && <p className="px-1 py-4 text-[12px] text-fg-subtle">{T.selectHint}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
