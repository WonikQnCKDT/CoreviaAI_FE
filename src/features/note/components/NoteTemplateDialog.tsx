import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import type { NoteTemplate, TemplateScope, WorklogFields } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePreviewHint from "@/features/note/components/NoteTemplatePreviewHint";
import { useAuth } from "@/features/auth/authContext";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { useTodayTasks } from "@/features/note/hooks/useTodayTasks";
import { fillTemplate } from "@/features/note/utils/templateFill";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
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
type Form = {
  templateId: string | null;
  name: string;
  content: string;
  error: string;
};
interface WorklogForm {
  /** 고른 담당 업무(연결 안 함이면 null) */
  taskId: number | null;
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
const EMPTY_WORKLOG: WorklogForm = {
  taskId: null,
  linkedTask: "",
  progress: "",
  durationMinutes: "",
  completed: false,
};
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

/** 연결 업무로 보낼 이름(서버 제한 200자) */
const linkedTaskName = (projectName: string, taskTitle: string) => `${projectName} · ${taskTitle}`.slice(0, templateApi.LINKED_TASK_MAX);

/**
 * 노트 템플릿(FR-PSN-08, SCRUM-194): 기본·내·프로젝트 템플릿을 고르고 노트를 만든다. 미리보기는 이름 옆 물음표로 본다.
 * 노트 제목은 템플릿 이름이 되고(서버 기본값), 자리표시자는 서버가 채운다.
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
  const [worklog, setWorklog] = useState<WorklogForm>(EMPTY_WORKLOG);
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
    setWorklog(EMPTY_WORKLOG);
    setConfirmDelete(false);
  }, [selectedId]);

  const isWorklog = selected?.kind === "WORKLOG";
  const worklogValue = useMemo(() => (isWorklog ? worklogOf(worklog) : null), [isWorklog, worklog]);
  const todayTasks = useTodayTasks(open && isWorklog && !form);
  const today = kstToday();

  /** 물음표 미리보기: 오늘 날짜·템플릿 이름(노트 제목)과, 고른 업무일지라면 지금 입력값으로 채운다. 자리표시자 원문은 보이지 않는다 */
  const previewOf = (item: NoteTemplate) =>
    fillTemplate(item.content, {
      date: today,
      title: item.name,
      ...(item.id === selectedId && item.kind === "WORKLOG"
        ? {
            linkedTask: worklog.linkedTask,
            progress: wholeNumber(worklog.progress, templateApi.PROGRESS_MAX),
            durationMinutes: wholeNumber(worklog.durationMinutes, templateApi.DURATION_MAX),
            completed: worklog.completed,
          }
        : {}),
    });

  /** 담당 업무를 고르면 연결 업무 이름을 정하고, 진척률이 비어 있으면 그 업무의 진척률로 채운다 */
  const chooseTask = (task: { id: number; title: string; progress: number } | null, projectName = "") =>
    setWorklog((prev) =>
      task === null
        ? { ...prev, taskId: null, linkedTask: "" }
        : { ...prev, taskId: task.id, linkedTask: linkedTaskName(projectName, task.title), progress: prev.progress.trim() ? prev.progress : String(task.progress) },
    );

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
      if (!selected || (isWorklog && !worklogValue)) return;
      const result = await templateApi.createNoteFromTemplate({
        templateId: selected.id,
        folderId: targetFolderId,
        title: "",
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
            ? await templateApi.createSystemTemplate(input)
            : await templateApi.createTemplate({ ...input, scope: scope === "PROJECT" ? "PROJECT" : "PERSONAL", projectId: projectId ?? undefined })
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
                <li key={item.id} className={`flex items-center gap-1 rounded-md pr-1 ${item.id === selectedId && !form ? "bg-surface-strong" : "hover:bg-surface-hover"}`}>
                  <button
                    type="button"
                    aria-current={item.id === selectedId && !form ? "true" : undefined}
                    onClick={() => {
                      setSelectedId(item.id);
                      setForm(null);
                    }}
                    className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center px-2 py-1.5 text-left"
                  >
                    <span className="w-full truncate text-[12.5px] font-medium text-fg">{item.name}</span>
                  </button>
                  <NoteTemplatePreviewHint name={item.name} markdown={previewOf(item)} />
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
                <p className="min-w-0 truncate text-[14px] font-semibold text-fg-strong">{selected.name}</p>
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

              {isWorklog && (
                <fieldset className="grid gap-2 sm:grid-cols-2">
                  <legend className="sr-only">{T.worklogFields}</legend>
                  <fieldset className="min-w-0 sm:col-span-2">
                    <legend className="mb-1 text-[11.5px] font-medium text-fg-muted">{T.linkedTask}</legend>
                    <p className="mb-1 text-[11px] text-fg-subtle">{T.linkedTaskHint}</p>
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-line px-2 py-1.5">
                      <label className="flex min-h-7 cursor-pointer items-center gap-2 text-[12.5px] text-fg">
                        <input type="radio" name="note-template-linked-task" className="h-4 w-4 accent-[var(--color-action-primary)]" checked={worklog.taskId === null} onChange={() => chooseTask(null)} />
                        {T.linkedTaskNone}
                      </label>
                      {todayTasks.status === "failed" ? (
                        <p role="alert" className="text-[11.5px] text-danger">
                          {T.linkedTaskFailed}
                        </p>
                      ) : todayTasks.status !== "ready" ? (
                        <p role="status" className="text-[11.5px] text-fg-subtle">
                          {T.linkedTaskLoading}
                        </p>
                      ) : todayTasks.groups.length === 0 ? (
                        <p className="text-[11.5px] text-fg-subtle">{T.linkedTaskEmpty}</p>
                      ) : (
                        todayTasks.groups.map((group) => {
                          const projectName = group.projectName ?? formatLabel(T.projectFallback, { id: group.projectId });
                          return (
                            <div key={group.projectId} role="group" aria-label={projectName}>
                              <p className="mt-1 truncate text-[11px] font-semibold text-fg-muted">{projectName}</p>
                              {group.tasks.map((task) => (
                                <label key={task.id} className="flex min-h-7 cursor-pointer items-center gap-2 pl-2 text-[12.5px] text-fg">
                                  <input
                                    type="radio"
                                    name="note-template-linked-task"
                                    className="h-4 w-4 shrink-0 accent-[var(--color-action-primary)]"
                                    checked={worklog.taskId === task.id}
                                    onChange={() => chooseTask(task, projectName)}
                                  />
                                  <span className="min-w-0 flex-1 truncate">{task.title}</span>
                                  <span className="shrink-0 text-[11px] text-fg-subtle">{task.progress}%</span>
                                </label>
                              ))}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </fieldset>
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


              <div className="flex flex-wrap items-end justify-end gap-2">
                {folderOptions.length > 0 && (
                  <label className="mr-auto flex min-w-0 items-center gap-2 text-[12px] text-fg-muted">
                    <span className="shrink-0 whitespace-nowrap">{T.saveLocation}</span>
                    <select className="field max-w-[240px] text-[12.5px]" value={targetFolderId ?? ""} onChange={(event) => setTargetFolderId(event.target.value || null)}>
                      {folderOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" className="btn-primary" disabled={busy || (isWorklog && !worklogValue)} onClick={createNote}>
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
