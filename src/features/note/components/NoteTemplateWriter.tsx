import { useEffect, useMemo, useRef, useState } from "react";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import type { NoteTemplate, WorklogFields } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePreview from "@/features/note/components/NoteTemplatePreview";
import { useTodayTasks } from "@/features/note/hooks/useTodayTasks";
import { NOTE_TEMPLATE_TEXT as T } from "@/features/note/i18n/ko";
import type { Note } from "@/features/note/types";
import { fillTemplate } from "@/features/note/utils/templateFill";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

interface NoteTemplateWriterProps {
  template: NoteTemplate;
  /** 처음 고른 저장 위치(지금 폴더). null이면 서버가 수신함에 넣는다 */
  folderId: string | null;
  folderOptions: { id: string; label: string }[];
  /** 템플릿 고르기 화면으로 돌아간다 */
  onPickOther: () => void;
  onNoteCreated: (note: Note) => void;
  notify: (message: string) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

interface WorklogForm {
  /** 고른 담당 업무(연결 안 함이면 null) */
  taskId: number | null;
  linkedTask: string;
  progress: string;
  durationMinutes: string;
  completed: boolean;
}

const EMPTY_WORKLOG: WorklogForm = { taskId: null, linkedTask: "", progress: "", durationMinutes: "", completed: false };

/** 0~max 정수만 받는다(빈 값·소수·음수는 null) */
const wholeNumber = (raw: string, max: number) => (/^\d{1,4}$/.test(raw.trim()) && Number(raw) <= max ? Number(raw) : null);

/** 업무일지 값. 진척률·소요 시간이 범위 안일 때만(서버 규칙: 둘 다 필수, 연결 업무는 선택) */
const worklogOf = (form: WorklogForm): WorklogFields | null => {
  const progress = wholeNumber(form.progress, templateApi.PROGRESS_MAX);
  const durationMinutes = wholeNumber(form.durationMinutes, templateApi.DURATION_MAX);
  if (progress === null || durationMinutes === null || form.linkedTask.trim().length > templateApi.LINKED_TASK_MAX) return null;
  return { linkedTask: form.linkedTask, progress, durationMinutes, completed: form.completed };
};

/** 연결 업무로 보낼 이름(서버 제한 200자) */
const linkedTaskName = (projectName: string, taskTitle: string) => `${projectName} · ${taskTitle}`.slice(0, templateApi.LINKED_TASK_MAX);

/**
 * 왼쪽 패널·템플릿 고르기 화면에서 고른 템플릿을 노트 자리("새 노트" 탭)에 보여 주고, 아래 "이 양식으로 작성"으로 바로 노트를 만든다(SCRUM-194).
 * 노트 제목은 템플릿 이름(서버 기본값), 자리표시자는 서버가 채운다. 화면 미리보기는 같은 형식으로 채워 원문({{date}})을 보이지 않는다.
 * 업무일지는 연결 업무(선택)·진척률·소요 시간·완료 상태를 버튼 바로 위에서 받는다.
 */
export default function NoteTemplateWriter({ template, folderId, folderOptions, onPickOther, onNoteCreated, notify, notifyFailure }: NoteTemplateWriterProps) {
  const [targetFolderId, setTargetFolderId] = useState<string | null>(folderId);
  const [worklog, setWorklog] = useState<WorklogForm>(EMPTY_WORKLOG);
  const [draftContent, setDraftContent] = useState(template.content);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const isWorklog = template.tags?.includes("WORKLOG") === true || template.kind === "WORKLOG";
  const worklogValue = useMemo(() => (isWorklog ? worklogOf(worklog) : null), [isWorklog, worklog]);
  const tasks = useTodayTasks(isWorklog);

  const preview = fillTemplate(template.content, {
    date: kstToday(),
    title: template.name,
    ...(isWorklog
      ? {
          linkedTask: worklog.linkedTask,
          progress: wholeNumber(worklog.progress, templateApi.PROGRESS_MAX),
          durationMinutes: wholeNumber(worklog.durationMinutes, templateApi.DURATION_MAX),
          completed: worklog.completed,
        }
      : {}),
  });

  useEffect(() => setDraftContent(preview), [preview]);

  /** 담당 업무를 고르면 연결 업무 이름을 정하고, 진척률이 비어 있으면 그 업무의 진척률로 채운다 */
  const chooseTask = (task: { id: number; title: string; progress: number } | null, projectName = "") =>
    setWorklog((prev) =>
      task === null
        ? { ...prev, taskId: null, linkedTask: "" }
        : { ...prev, taskId: task.id, linkedTask: linkedTaskName(projectName, task.title), progress: prev.progress.trim() ? prev.progress : String(task.progress) },
    );

  const create = async () => {
    if (busyRef.current || (isWorklog && !worklogValue)) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await templateApi.createNoteFromTemplate({ templateId: template.id, folderId: isWorklog ? null : targetFolderId, title: "", worklog: worklogValue ?? undefined, content: draftContent });
      if (result.ok === false) return notifyFailure(result.failure);
      onNoteCreated(result.data);
      notify(T.toastNoteCreated);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[880px] px-4 py-5 md:px-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-fg-subtle">
            <i className="ri-file-copy-2-line" aria-hidden="true" />
            <span className="truncate">{formatLabel(T.writerTitle, { name: template.name })}</span>
          </p>
          <button type="button" className="btn-outline h-7 shrink-0 px-2 text-[11.5px]" onClick={onPickOther}>
            <i className="ri-arrow-left-line" aria-hidden="true" /> {T.pickOther}
          </button>
        </div>

        <section aria-label={formatLabel(T.previewOf, { name: template.name })} className="space-y-3 rounded-lg border border-line bg-surface-subtle px-5 py-4">
          <textarea aria-label={`${template.name} 본문`} maxLength={50000} value={draftContent} onChange={(event) => setDraftContent(event.target.value)} className="min-h-56 w-full resize-y rounded-md border border-line bg-surface p-3 text-[13px] leading-6 text-fg outline-none focus:border-line-focus" />
          {draftContent.trim() ? <NoteTemplatePreview markdown={draftContent} /> : <p className="text-[12px] text-fg-subtle">{T.previewEmpty}</p>}
        </section>

        <div className="mt-4 space-y-3">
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
                  {tasks.status === "failed" ? (
                    <p role="alert" className="text-[11.5px] text-danger">
                      {T.linkedTaskFailed}
                    </p>
                  ) : tasks.status !== "ready" ? (
                    <p role="status" className="text-[11.5px] text-fg-subtle">
                      {T.linkedTaskLoading}
                    </p>
                  ) : tasks.groups.length === 0 ? (
                    <p className="text-[11.5px] text-fg-subtle">{T.linkedTaskEmpty}</p>
                  ) : (
                    tasks.groups.map((group) => {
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
                  onChange={(event) => setWorklog({ ...worklog, durationMinutes: event.target.value })}
                />
              </label>
              <label className="flex min-h-8 items-center gap-2 text-[12.5px] text-fg">
                <input type="checkbox" className="h-4 w-4 accent-[var(--color-action-primary)]" checked={worklog.completed} onChange={(event) => setWorklog({ ...worklog, completed: event.target.checked })} />
                {T.completed}
              </label>
              {!worklogValue && <p className="text-[11px] text-fg-subtle sm:col-span-2">{T.worklogRequired}</p>}
            </fieldset>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle pt-3">
            {!isWorklog && folderOptions.length > 0 && (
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
            <button type="button" className="btn-primary" disabled={busy || (isWorklog && !worklogValue)} onClick={() => void create()}>
              <i className="ri-file-add-line" aria-hidden="true" /> {T.createNote}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
