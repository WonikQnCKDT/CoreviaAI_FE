import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/ui/Badge";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import EmptyState from "@/components/ui/EmptyState";
import WorklogNotesCard from "@/features/mywork/components/WorklogNotesCard";
import ProgressBar from "@/components/ui/ProgressBar";
import { fetchTaskDetail } from "@/features/board/api/boardApi";
import {
  fetchCalendarTasks,
  fetchWorklogTasks,
  saveWorklogTask,
  type CalendarTask,
  type WorklogTaskEntry,
} from "@/features/mywork/api/scheduleApi";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { interpretScheduleFailure, kstDayStart, kstToday, validateTaskLog, WORKLOG_MAX, type TaskLogForm } from "@/features/mywork/utils/scheduleRules";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, weekdayOf } from "@/utils/date";

type DayState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; tasks: CalendarTask[]; entries: Map<number, WorklogTaskEntry> };

type Notice = { tone: "success" | "error"; text: string } | null;

const formOf = (task: CalendarTask, entry: WorklogTaskEntry | undefined): TaskLogForm => ({
  content: entry?.content ?? "",
  progress: String(entry?.progress ?? task.progress),
  spentMinutes: String(entry?.spentMinutes ?? 0),
  completed: entry?.completed ?? task.status === "done",
});

/**
 * 업무일지(FR-PSN-03): 위에 날짜 이동, 넓은 왼쪽에 그날 기간에 걸친 담당 업무별 기록(진척률·소요 시간·완료),
 * 오른쪽에 업무일지 태그 노트 목록(WorklogNotesCard). 업무일지 본문은 노트에서 쓰고, AI 요약은 보고서 탭이 맡는다(SCRUM-126).
 * 업무 기록은 저장 직전에 업무 상세로 최신 업무 version을 받아 보낸다(서버가 진척·완료를 업무에 반영).
 */
export default function ServerJournalTab({
  today = kstToday(),
  initialDate,
  onOpenCalendar,
}: {
  today?: string;
  initialDate?: string;
  onOpenCalendar?: (date: string) => void;
}) {
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [date, setDate] = useState(initialDate ?? today);
  const [day, setDay] = useState<DayState>({ phase: "loading" });
  const [forms, setForms] = useState<Record<number, TaskLogForm>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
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
      fetchWorklogTasks({ logDate: date, signal }),
      fetchCalendarTasks({ from: kstDayStart(date), to: kstDayStart(addDays(date, 1)), signal }),
    ]).then(([entries, tasks]) => {
      if (signal.aborted) return;
      const failed = entries.ok === false ? entries : tasks.ok === false ? tasks : null;
      if (failed) {
        setDay({ phase: "error", message: interpretScheduleFailure("load", failed.failure).message });
        return;
      }
      if (entries.ok !== true || tasks.ok !== true) return;
      const entryMap = new Map(entries.data.items.map((e) => [e.taskId, e]));
      setDay({ phase: "ready", tasks: tasks.data.items, entries: entryMap });
      setForms(Object.fromEntries(tasks.data.items.map((t) => [t.id, formOf(t, entryMap.get(t.id))])));
    });
  }, [date]);

  useEffect(() => {
    loadDay();
    return () => controllerRef.current?.abort();
  }, [loadDay]);

  const dayReady = day.phase === "ready";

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

  const changeDate = (next: string) => {
    if (next === date) return;
    setNotice(null);
    setDate(next);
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

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-2 px-4 py-3">
        <button type="button" className="btn-outline px-2 py-1" aria-label={WORKLOG_TEXT.prevDay} onClick={() => changeDate(addDays(date, -1))}>
          <i className="ri-arrow-left-s-line" aria-hidden="true" />
        </button>
        <input type="date" className="field w-auto text-[13px]" aria-label={WORKLOG_TEXT.date} value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        <span className="text-[13px] text-foreground-600" aria-hidden="true">
          {weekdayOf(date)}
        </span>
        <button type="button" className="btn-outline px-2 py-1" aria-label={WORKLOG_TEXT.nextDay} onClick={() => changeDate(addDays(date, 1))}>
          <i className="ri-arrow-right-s-line" aria-hidden="true" />
        </button>
        <button type="button" className="btn-ghost px-2 py-1 text-[12.5px]" disabled={date === today} onClick={() => changeDate(today)}>
          {WORKLOG_TEXT.today}
        </button>
        {onOpenCalendar && (
          <button type="button" className="btn-ghost ml-auto px-2 py-1 text-[12.5px]" onClick={() => onOpenCalendar(date)}>
            <i className="ri-calendar-line" aria-hidden="true" /> {WORKLOG_TEXT.openCalendar}
          </button>
        )}
      </div>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12.5px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          {day.phase === "loading" && <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{WORKLOG_TEXT.loading}</p>}
          {day.phase === "error" && (
            <EmptyState tone="danger" icon="ri-error-warning-line" title={WORKLOG_TEXT.loadFailed} description={day.message}
              action={<button type="button" className="btn-outline" onClick={loadDay}>{WORKLOG_TEXT.retry}</button>} />
          )}
          {day.phase === "ready" && (
            <>
              <section className="card space-y-3 p-4" aria-label={WORKLOG_TEXT.tasksTitle}>
                <h2 className="text-[14px] font-semibold text-foreground-950">{WORKLOG_TEXT.tasksTitle}</h2>
                <p className="text-[12px] leading-5 text-foreground-500">{WORKLOG_TEXT.tasksHint}</p>
                {day.tasks.length === 0 && <p className="text-[12px] text-foreground-500">{WORKLOG_TEXT.tasksEmpty}</p>}
                <ul className="space-y-3">
                  {day.tasks.map((task) => {
                    const form = forms[task.id] ?? formOf(task, undefined);
                    const doneLocked = task.status === "done";
                    return (
                      <li key={task.id} className="rounded-lg border border-background-300 p-3">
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

        <div className="lg:col-span-2">
          <WorklogNotesCard />
        </div>
      </div>
    </div>
  );
}
