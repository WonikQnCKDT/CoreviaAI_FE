import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/ui/Badge";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import EmptyState from "@/components/ui/EmptyState";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import NoteEditor from "@/features/note/components/NoteEditor";
import type { Note } from "@/features/note/types";
import { fetchAllNotes } from "@/features/note/api/noteApi";
import type { NoteTemplate } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePicker from "@/features/note/components/NoteTemplatePicker";
import NoteTemplateWriter from "@/features/note/components/NoteTemplateWriter";
import ServerWorklogSummaryPanel from "@/features/mywork/components/ServerWorklogSummaryPanel";
import ProgressBar from "@/components/ui/ProgressBar";
import { fetchTaskDetail } from "@/features/board/api/boardApi";
import {
  fetchCalendarTasks,
  fetchWorklog,
  fetchWorklogTasks,
  saveWorklog,
  saveWorklogTask,
  type CalendarTask,
  type WorklogTaskEntry,
} from "@/features/mywork/api/scheduleApi";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { interpretScheduleFailure, kstDayStart, kstToday, validateTaskLog, WORKLOG_MAX, type TaskLogForm } from "@/features/mywork/utils/scheduleRules";
import { formatLabel } from "@/shared/i18n/store";
import { addDays } from "@/utils/date";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { NOTE_TEXT } from "@/features/note/i18n/ko";

type DayState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; savedContent: string; projectId: number | null; tasks: CalendarTask[]; entries: Map<number, WorklogTaskEntry> };

type Notice = { tone: "success" | "error"; text: string } | null;
type NoteView = "edit" | "preview";

const formOf = (task: CalendarTask, entry: WorklogTaskEntry | undefined): TaskLogForm => ({
  content: entry?.content ?? "",
  progress: String(entry?.progress ?? task.progress),
  spentMinutes: String(entry?.spentMinutes ?? 0),
  completed: entry?.completed ?? task.status === "done",
});

/**
 * api 모드 업무일지(FR-PSN-03·04): 왼쪽은 날짜별 노트(본인만) + 그날 기간에 걸친 담당 업무별 기록(진척률·소요 시간·완료),
 * 오른쪽은 Figma '업무일지 AI 요약 화면'의 조회 기간·일지 목록·AI 요약(ServerWorklogSummaryPanel).
 * 노트 원문은 브라우저 저장소에 남기지 않는다. Markdown 미리보기는 MarkdownPreview가 노드를 React 요소로 그리며(HTML 문자열 사용 안 함), 입력칸은 텍스트로만 다룬다.
 * 업무 기록은 저장 직전에 업무 상세로 최신 업무 version을 받아 보낸다(서버가 진척·완료를 업무에 반영).
 */
export default function ServerJournalTab({
  today = kstToday(),
  initialDate,
  focusRequest = 0,
  onOpenCalendar,
}: {
  today?: string;
  initialDate?: string;
  /**
   * 값이 바뀔 때마다(내 업무 상단 [업무일지 작성]) 노트 입력칸에 커서를 둔다.
   * 탭을 다시 그리지 않으므로 저장하지 않은 노트는 그대로 남는다.
   */
  focusRequest?: number;
  onOpenCalendar?: (date: string) => void;
}) {
  const { projects } = useDemoStore();
  const { mode } = useAuth();
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [date, setDate] = useState(initialDate ?? today);
  const [day, setDay] = useState<DayState>({ phase: "loading" });
  const [content, setContent] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [noteView, setNoteView] = useState<NoteView>("edit");
  const tabIdBase = useId();
  const [forms, setForms] = useState<Record<number, TaskLogForm>>({});
  /** 노트를 저장하면 올려 오른쪽 일지 목록을 다시 받는다 */
  const [listRevision, setListRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [worklogNotes, setWorklogNotes] = useState<Note[]>([]);
  const [worklogTemplate, setWorklogTemplate] = useState<NoteTemplate | null>(null);
  const [choosingWorklogTemplate, setChoosingWorklogTemplate] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const editorRef = useRef<Editor | null>(null);
  // 저장 응답이 늦게 와도 그 사이 다른 날짜로 옮겼으면 화면에 반영하지 않는다
  const dateRef = useRef(date);
  dateRef.current = date;

  const loadDay = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    setDay({ phase: "loading" });
    Promise.all([
      fetchWorklog({ logDate: date, signal }),
      fetchWorklogTasks({ logDate: date, signal }),
      fetchCalendarTasks({ from: kstDayStart(date), to: kstDayStart(addDays(date, 1)), signal }),
    ]).then(([log, entries, tasks]) => {
      if (signal.aborted) return;
      const failed = log.ok === false ? log : entries.ok === false ? entries : tasks.ok === false ? tasks : null;
      if (failed) {
        setDay({ phase: "error", message: interpretScheduleFailure("load", failed.failure).message });
        return;
      }
      if (log.ok !== true || entries.ok !== true || tasks.ok !== true) return;
      const entryMap = new Map(entries.data.items.map((e) => [e.taskId, e]));
      setDay({ phase: "ready", savedContent: log.data.content, projectId: log.data.projectId, tasks: tasks.data.items, entries: entryMap });
      setContent(log.data.content);
      setProjectId(log.data.projectId);
      setForms(Object.fromEntries(tasks.data.items.map((t) => [t.id, formOf(t, entryMap.get(t.id))])));
    });
  }, [date]);

  useEffect(() => {
    loadDay();
    return () => controllerRef.current?.abort();
  }, [loadDay]);

  // 커서 요청이 있으면 노트가 준비됐을 때 입력칸으로 옮긴다(편집 보기로 돌려 둔다)
  const dayReady = day.phase === "ready";
  useEffect(() => {
    if (focusRequest <= 0 || !dayReady) return;
    setNoteView("edit");
    window.requestAnimationFrame(() => editorRef.current?.chain().focus().run());
  }, [focusRequest, dayReady]);

  const begin = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    return true;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
  };

  /** 저장하지 않은 노트가 있으면 확인한 뒤 날짜를 바꾼다(입력이 사라지지 않게) */
  const changeDate = (next: string) => {
    if (next === date) return;
    if (day.phase === "ready" && (content !== day.savedContent || projectId !== day.projectId) && !window.confirm(WORKLOG_TEXT.confirmLeave)) return;
    setNotice(null);
    setDate(next);
  };

  const saveNote = async () => {
    if (day.phase !== "ready") return;
    const savingDate = date;
    const markdown = noteView === "edit" ? editorRef.current?.getMarkdown() ?? content : content;
    if (markdown.length > WORKLOG_MAX) {
      setNotice({ tone: "error", text: WORKLOG_TEXT.contentTooLong });
      return;
    }
    if (!begin()) return;
    const result = await saveWorklog({ logDate: savingDate, content: markdown, projectId });
    end();
    if (dateRef.current !== savingDate) return;
    if (result.ok === true) {
      setDay((prev) => (prev.phase === "ready" ? { ...prev, savedContent: result.data.content, projectId: result.data.projectId } : prev));
      setContent(result.data.content);
      setProjectId(result.data.projectId);
      setNotice({ tone: "success", text: formatLabel(WORKLOG_TEXT.noteSaved, { date: savingDate }) });
      setListRevision((value) => value + 1);
      return;
    }
    const view = interpretScheduleFailure("saveWorklog", result.failure);
    setNotice({ tone: "error", text: view.message });
  };

  const saveTask = async (task: CalendarTask) => {
    if (day.phase !== "ready") return;
    const form = forms[task.id];
    if (!form) return;
    const checked = validateTaskLog(form);
    if (checked.ok === false) {
      setNotice({ tone: "error", text: checked.message });
      return;
    }
    if (!begin()) return;
    const savingDate = date;
    // 업무 version은 칸반·WBS 변경으로 바뀌므로 저장 직전에 다시 받는다
    const detail = await fetchTaskDetail({ projectId: task.projectId, taskId: task.id });
    if (detail.ok === false) {
      end();
      const view = interpretScheduleFailure("saveTaskLog", detail.failure);
      setNotice({ tone: "error", text: view.message });
      if (view.reload) loadDay();
      return;
    }
    const result = await saveWorklogTask({
      logDate: savingDate,
      taskId: task.id,
      input: {
        projectId: task.projectId,
        content: form.content,
        progress: checked.progress,
        spentMinutes: checked.spentMinutes,
        completed: form.completed,
        taskVersion: detail.data.version,
        version: day.entries.get(task.id)?.version ?? 0,
      },
    });
    end();
    if (dateRef.current !== savingDate) return;
    if (result.ok === true) {
      setNotice({ tone: "success", text: formatLabel(WORKLOG_TEXT.taskSaved, { name: task.title }) });
      // 업무 진척률·누적 시간·연결 기록 version이 바뀌었다
      loadDay();
      return;
    }
    const view = interpretScheduleFailure("saveTaskLog", result.failure);
    setNotice({ tone: "error", text: view.message });
    if (view.reload) loadDay();
  };

  const setForm = (taskId: number, patch: Partial<TaskLogForm>) =>
    setForms((prev) => {
      const current = prev[taskId];
      if (!current) return prev;
      const next = { ...current, ...patch };
      // 완료는 진척률 100을 요구한다
      if (patch.completed === true) next.progress = "100";
      return { ...prev, [taskId]: next };
    });

  const fieldClass = "field mt-1 w-full text-[13px]";
  const projectOptions = day.phase === "ready"
    ? [...new Set([...projects.map((project) => projectNumberOf(project, mode)).filter((id): id is number => id !== undefined), ...day.tasks.map((task) => task.projectId), ...(projectId === null ? [] : [projectId])])]
    : [];

  useEffect(() => {
    const controller = new AbortController();
    void fetchAllNotes({ signal: controller.signal, tag: "WORKLOG" }).then((result) => {
      if (!controller.signal.aborted && result.ok) setWorklogNotes(result.data.notes);
    });
    return () => controller.abort();
  }, [listRevision]);

  const worklogTemplateUi = worklogTemplate ? (
    <NoteTemplateWriter
      template={worklogTemplate}
      folderId={null}
      folderOptions={[]}
      onPickOther={() => setWorklogTemplate(null)}
      onNoteCreated={() => { setWorklogTemplate(null); setChoosingWorklogTemplate(false); setListRevision((value) => value + 1); }}
      notify={(text) => setNotice({ tone: "success", text })}
      notifyFailure={() => setNotice({ tone: "error", text: "업무일지를 만들지 못했습니다." })}
    />
  ) : choosingWorklogTemplate ? (
    <NoteTemplatePicker tag="WORKLOG" reloadKey={listRevision} onPick={setWorklogTemplate} />
  ) : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-2">
        <section className="card space-y-2 p-3" aria-label="내 업무일지">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-foreground-950">내 업무일지</h2>
            <button type="button" className="btn-primary px-2 py-1 text-[12px]" onClick={() => { setWorklogTemplate(null); setChoosingWorklogTemplate(true); }}>
              <i className="ri-add-line" aria-hidden="true" /> 템플릿으로 작성
            </button>
          </div>
          {worklogTemplateUi}
          {!worklogTemplateUi && worklogNotes.length === 0 && <p className="text-[12px] text-foreground-500">업무일지 태그가 있는 노트가 없습니다.</p>}
          {!worklogTemplateUi && worklogNotes.length > 0 && <ul className="divide-y divide-background-200">{worklogNotes.map((note) => <li key={note.id} className="py-2"><Link className="block truncate text-[12.5px] font-medium text-foreground-800 hover:underline" to={`/notes?note=${encodeURIComponent(note.id)}`}>{note.title || "제목 없음"}</Link><time className="text-[10.5px] text-foreground-500">{note.updatedAt.slice(0, 10)}</time></li>)}</ul>}
        </section>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn-outline px-2 py-1" aria-label={WORKLOG_TEXT.prevDay} onClick={() => changeDate(addDays(date, -1))}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <input type="date" className="field w-auto text-[13px]" aria-label={WORKLOG_TEXT.date} value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
          <button type="button" className="btn-outline px-2 py-1" aria-label={WORKLOG_TEXT.nextDay} onClick={() => changeDate(addDays(date, 1))}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
          <button type="button" className="btn-ghost px-2 py-1 text-[12px]" onClick={() => changeDate(today)}>{WORKLOG_TEXT.today}</button>
        </div>

        {notice && (
          <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
            {notice.text}
          </p>
        )}

        {day.phase === "loading" && <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{WORKLOG_TEXT.loading}</p>}
        {day.phase === "error" && (
          <EmptyState tone="danger" icon="ri-error-warning-line" title={WORKLOG_TEXT.loadFailed} description={day.message}
            action={<button type="button" className="btn-outline" onClick={loadDay}>{WORKLOG_TEXT.retry}</button>} />
        )}
        {day.phase === "ready" && (
          <>
            <section className="card space-y-2 p-3" aria-label={formatLabel(WORKLOG_TEXT.noteTitle, { date })}>
              <h3 className="text-[13px] font-semibold text-foreground-950">{formatLabel(WORKLOG_TEXT.noteTitle, { date })}</h3>
              <p className="text-[11.5px] text-foreground-500">{WORKLOG_TEXT.noteHint}</p>
              <label className="block text-[11.5px] font-medium text-foreground-700">
                {WORKLOG_TEXT.noteTitle}
                <select className={fieldClass} value={projectId ?? ""} onChange={(event) => setProjectId(event.target.value ? Number(event.target.value) : null)}>
                  <option value="">{NOTE_TEXT.privateOnly}</option>
                  {projectOptions.map((id) => {
                    const project = projects.find((item) => projectNumberOf(item, mode) === id);
                    return <option key={id} value={id}>{`${PROJECT_FEATURE_LABEL.note}: ${project?.name ?? `#${id}`}`}</option>;
                  })}
                </select>
              </label>
              {onOpenCalendar && (
                <button
                  type="button"
                  className="btn-ghost self-start px-2 py-1 text-[12px]"
                  onClick={() => {
                    const current = noteView === "edit" ? editorRef.current?.getMarkdown() ?? content : content;
                    if ((current !== day.savedContent || projectId !== day.projectId) && !window.confirm(WORKLOG_TEXT.confirmLeave)) return;
                    onOpenCalendar(date);
                  }}
                >
                  <i className="ri-calendar-line" aria-hidden="true" /> {WORKLOG_TEXT.openCalendar}
                </button>
              )}
              <div role="tablist" aria-label={formatLabel(WORKLOG_TEXT.noteTitle, { date })} className="flex gap-1">
                {(["edit", "preview"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    role="tab"
                    id={`${tabIdBase}-${view}-tab`}
                    aria-selected={noteView === view}
                    aria-controls={`${tabIdBase}-panel`}
                    className={`px-2.5 py-1 text-[12px] ${noteView === view ? "btn-primary" : "btn-ghost"}`}
                    onClick={() => setNoteView(view)}
                  >
                    {view === "edit" ? WORKLOG_TEXT.editTab : WORKLOG_TEXT.previewTab}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id={`${tabIdBase}-panel`} aria-labelledby={`${tabIdBase}-${noteView}-tab`}>
                {noteView === "edit" ? (
                  <NoteEditor
                    key={date}
                    note={{ id: `worklog-${date}`, ownerId: "", title: formatLabel(WORKLOG_TEXT.noteTitle, { date }), markdown: content, folderId: null, order: 0, tags: [], links: [], createdAt: "", updatedAt: "" } satisfies Note}
                    hideTitle
                    bodyLabel={formatLabel(WORKLOG_TEXT.noteTitle, { date })}
                    onTitleChange={() => undefined}
                    onMarkdownChange={setContent}
                    onDirty={() => {
                      const markdown = editorRef.current?.getMarkdown();
                      if (markdown !== undefined) setContent(markdown);
                    }}
                    onEditorReady={(editor) => { editorRef.current = editor; }}
                  />
                ) : content.trim() === "" ? (
                  <p className="rounded-md border border-background-300 p-3 text-[12px] text-foreground-500">{WORKLOG_TEXT.previewEmpty}</p>
                ) : (
                  <div className="rounded-md border border-background-300 p-3">
                    <MarkdownPreview source={content} />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-foreground-500">
                <span>
                  {formatLabel(WORKLOG_TEXT.counter, { count: content.length.toLocaleString() })}
                  {(content !== day.savedContent || projectId !== day.projectId) && <span className="ml-2 text-amber-700">{WORKLOG_TEXT.unsaved}</span>}
                </span>
                <button type="button" className="btn-primary" disabled={busy || (content === day.savedContent && projectId === day.projectId)} onClick={saveNote}>
                  {busy ? WORKLOG_TEXT.saving : WORKLOG_TEXT.saveNote}
                </button>
              </div>
            </section>

            <section className="card space-y-2 p-3" aria-label={WORKLOG_TEXT.tasksTitle}>
              <h3 className="text-[13px] font-semibold text-foreground-950">{WORKLOG_TEXT.tasksTitle}</h3>
              <p className="text-[11.5px] text-foreground-500">{WORKLOG_TEXT.tasksHint}</p>
              {day.tasks.length === 0 && <p className="text-[12px] text-foreground-500">{WORKLOG_TEXT.tasksEmpty}</p>}
              <ul className="space-y-2">
                {day.tasks.map((task) => {
                  const form = forms[task.id] ?? formOf(task, undefined);
                  const doneLocked = task.status === "done";
                  return (
                    <li key={task.id} className="rounded-lg border border-background-300 p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 flex-1 break-words text-[13px] font-medium text-foreground-950">{task.title}</span>
                        <StatusBadge status={task.status} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[task.status])} />
                        <span className="text-[11px] text-foreground-500">{formatLabel(WORKLOG_TEXT.totalMinutes, { minutes: task.spentMinutes })}</span>
                        <Link className="btn-ghost px-2 py-0.5 text-[12px]" to={`/projects/${task.projectId}/kanban`} aria-label={`${WORKLOG_TEXT.openProject}: ${task.title}`}>
                          {WORKLOG_TEXT.openProject}
                        </Link>
                      </div>
                      <ProgressBar value={task.progress} showLabel className="mt-1" />
                      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_96px_110px_auto]">
                        <label className="block text-[11.5px] font-medium text-foreground-700">
                          {WORKLOG_TEXT.taskContent}
                          <input className={fieldClass} maxLength={WORKLOG_MAX} aria-label={`${WORKLOG_TEXT.taskContent}: ${task.title}`} value={form.content} onChange={(e) => setForm(task.id, { content: e.target.value })} />
                        </label>
                        <label className="block text-[11.5px] font-medium text-foreground-700">
                          {WORKLOG_TEXT.progress}
                          <input className={fieldClass} inputMode="numeric" aria-label={`${WORKLOG_TEXT.progress}: ${task.title}`} value={form.progress} disabled={form.completed} onChange={(e) => setForm(task.id, { progress: e.target.value })} />
                        </label>
                        <label className="block text-[11.5px] font-medium text-foreground-700">
                          {WORKLOG_TEXT.spentMinutes}
                          <input className={fieldClass} inputMode="numeric" aria-label={`${WORKLOG_TEXT.spentMinutes}: ${task.title}`} value={form.spentMinutes} onChange={(e) => setForm(task.id, { spentMinutes: e.target.value })} />
                        </label>
                        <div className="flex items-end gap-2">
                          <label className="flex items-center gap-1 pb-2 text-[12px] text-foreground-700" title={doneLocked ? WORKLOG_TEXT.completedLocked : undefined}>
                            <input type="checkbox" checked={form.completed} disabled={doneLocked} aria-label={`${WORKLOG_TEXT.completed}: ${task.title}`} onChange={(e) => setForm(task.id, { completed: e.target.checked })} />
                            {WORKLOG_TEXT.completed}
                          </label>
                          <button type="button" className="btn-outline mb-0.5 px-2 py-1 text-[12px]" disabled={busy} aria-label={`${WORKLOG_TEXT.saveTask}: ${task.title}`} onClick={() => saveTask(task)}>
                            {WORKLOG_TEXT.saveTask}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}
      </div>

      <div className="lg:col-span-3">
        <ServerWorklogSummaryPanel today={today} selectedDate={date} onSelectDate={changeDate} refreshKey={listRevision} />
      </div>
    </div>
  );
}
