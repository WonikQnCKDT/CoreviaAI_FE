import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import EmptyState from "@/components/ui/EmptyState";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import { useAuth } from "@/features/auth/authContext";
import {
  createEvent,
  deleteEvent,
  fetchCalendarItems,
  fetchEvents,
  fetchWorklogDates,
  updateEvent,
  type CalendarProjectItem,
  type EventInput,
  type PersonalEvent,
  type ProjectItemSource,
} from "@/features/mywork/api/scheduleApi";
import ServerScheduleDialog from "@/features/mywork/components/ServerScheduleDialog";
import { SCHEDULE_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { projectItemLink } from "@/features/mywork/utils/calendarLinks";
import {
  calendarPeriod,
  coveredDates,
  emptyEventForm,
  formFromEvent,
  interpretScheduleFailure,
  kstTimeOf,
  kstToday,
  type CalendarView,
} from "@/features/mywork/utils/scheduleRules";
import { MILESTONE_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, formatDate, monthMatrix, weekdayLabels, weekdayOf } from "@/utils/date";
import { projectColor, projectColorKeyOf } from "@/utils/ui";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; events: PersonalEvent[]; items: CalendarProjectItem[]; notes: Set<string>; truncated: boolean };

type DayItem =
  | { key: string; kind: "event"; event: PersonalEvent }
  | { key: string; kind: "project"; item: CalendarProjectItem }
  | { key: string; kind: "todo"; todo: TodoItem };

/** 월 칸에는 3개까지만 보여 주고, 주 칸은 모두 보여 준다 */
const MAX_IN_MONTH_CELL = 3;
/** monthMatrix가 월요일부터라 요일 머리글도 월요일부터 */
const mondayFirst = function () {
  const labels = weekdayLabels();
  return [...labels.slice(1), labels[0]];
};

/** 프로젝트 항목 종류별 배지 문구(화면 호출 시점에 읽는다) */
const sourceLabel = (source: ProjectItemSource) =>
  source === "TASK" ? SCHEDULE_TEXT.task : source === "MILESTONE" ? MILESTONE_TEXT.title : MEETING_TEXT.title;

/** 프로젝트 항목은 프로젝트 색, 개인 일정은 초록, 할 일은 주황 */
const itemChipClass = (item: DayItem) =>
  item.kind === "project" ? projectColor(projectColorKeyOf(item.item.projectId)).chip : item.kind === "todo" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700";

const itemBadgeClass = (item: DayItem) =>
  item.kind === "project"
    ? `${projectColor(projectColorKeyOf(item.item.projectId)).border} ${itemChipClass(item)}`
    : item.kind === "todo"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

/**
 * api 모드 내 일정(FR-PSN-02): 월·주·일 보기 + 선택한 날의 목록.
 * 개인 일정은 /me/events(메모 포함), 프로젝트 항목(업무·마일스톤·회의)은 /me/calendar, 업무 노트 날짜는 /me/worklogs로 받는다(한국 날짜 기준).
 * 프로젝트 항목은 프로젝트별 색으로 구분하고, 날짜를 고르면 그 날의 항목과 업무 노트를 보여 준다.
 * 저장은 서버 성공 뒤 보고 있는 범위를 다시 받아 반영한다.
 * initialDate가 있으면 그 날짜가 포함된 달·주·날을 연다(업무일지에서 돌아올 때).
 * 직접 추가한 할 일(마감일이 있는 개인 TODO)은 내 업무 화면이 받은 목록을 마감일에 보여 준다. 배정 업무는 /me/calendar의 업무로 보인다.
 * 업무·마일스톤·회의는 제목을 누르면 그 화면으로, 프로젝트 이름을 누르면 프로젝트로, 할 일은 할 일 탭의 그 항목으로 간다.
 */
export default function ServerCalendarTab({
  today = kstToday(),
  initialDate,
  initialEventId,
  onOpenNote,
  todos = null,
  todosFailed = false,
  onOpenTodo,
  projectName = (projectId: number) => `#${projectId}`,
}: {
  today?: string;
  initialDate?: string;
  /** 주소로 들어온 일정(노트의 일정 연결). 처음 받은 목록에 있으면 수정 창을 한 번 연다 */
  initialEventId?: number;
  onOpenNote?: (date: string) => void;
  /** 표시할 할 일(완료하지 않은 개인 TODO). null이면 아직 받는 중 */
  todos?: TodoItem[] | null;
  todosFailed?: boolean;
  onOpenTodo?: (todo: TodoItem) => void;
  projectName?: (projectId: number) => string;
}) {
  const { mode } = useAuth();
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [view, setView] = useState<CalendarView>("month");
  const [selected, setSelected] = useState(initialDate ?? today);
  const [cursor, setCursor] = useState(() => {
    const base = initialDate ?? today;
    return { year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 };
  });
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [dialog, setDialog] = useState<{ mode: "create"; date: string } | { mode: "edit"; event: PersonalEvent } | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const openedEventRef = useRef(false);

  const range = calendarPeriod(view, selected, cursor);
  const { from, to, firstDate, nextDate } = range;

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    // 노트 표시는 보고 있는 범위 전체에 맞춘다(월 보기는 달력 격자의 앞뒤 달 날짜 포함)
    const grid = view === "month" ? monthMatrix(cursor.year, cursor.month + 1) : [];
    const gridFrom = grid[0] ?? firstDate;
    const gridTo = grid.length > 0 ? addDays(grid[grid.length - 1], 1) : nextDate;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([
      fetchEvents({ from, to, signal }),
      fetchCalendarItems({ from, to, signal }),
      fetchWorklogDates({ from: gridFrom, to: gridTo, signal }),
    ]).then(([events, items, notes]) => {
      if (signal.aborted) return;
      const failed = events.ok === false ? events : items.ok === false ? items : notes.ok === false ? notes : null;
      if (failed) {
        setState({ phase: "error", message: interpretScheduleFailure("load", failed.failure).message });
        return;
      }
      if (events.ok !== true || items.ok !== true || notes.ok !== true) return;
      setState({
        phase: "ready",
        events: events.data.items,
        items: items.data.items,
        notes: new Set(notes.data),
        truncated: events.data.truncated || items.data.truncated,
      });
    });
  }, [view, from, to, firstDate, nextDate, cursor.year, cursor.month]);

  // 다른 화면·탭에서 업무 기간·마일스톤·회의가 바뀌었을 수 있으므로, 창이 다시 활성화될 때 최신 목록을 받는다
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [load]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  // 주소로 지정한 일정은 처음 받은 목록에서 한 번만 연다(없거나 남의 일정이면 열지 않는다)
  useEffect(() => {
    if (openedEventRef.current || initialEventId === undefined || state.phase !== "ready") return;
    openedEventRef.current = true;
    const event = state.events.find((item) => item.id === initialEventId);
    if (event) setDialog({ mode: "edit", event });
  }, [state, initialEventId]);

  const moveMonth = (delta: number) => {
    setCursor((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
    });
  };

  /** 주·일 보기는 기준 날짜를 옮기고, 월 보기는 달만 옮긴다 */
  const movePeriod = (delta: number) => {
    if (view === "month") {
      moveMonth(delta);
      return;
    }
    const next = addDays(selected, delta * (view === "week" ? 7 : 1));
    setSelected(next);
    setCursor({ year: Number(next.slice(0, 4)), month: Number(next.slice(5, 7)) - 1 });
  };

  const changeView = (next: CalendarView) => {
    setView(next);
    setCursor({ year: Number(selected.slice(0, 4)), month: Number(selected.slice(5, 7)) - 1 });
  };

  const goToday = () => {
    setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
    setSelected(today);
  };

  /** 개인 일정 삭제. 서버 API가 없어(06-2 보류) 데모 모드에서만 쓰고, api 모드는 버튼을 꺼 둔다 */
  const canDelete = mode !== "api";
  const remove = async () => {
    if (!dialog || dialog.mode !== "edit" || busyRef.current) return;
    const { event } = dialog;
    if (!window.confirm(formatLabel(SCHEDULE_TEXT.confirmDelete, { name: event.title }))) return;
    busyRef.current = true;
    setBusy(true);
    setDialogError("");
    const result = await deleteEvent({ eventId: event.id });
    busyRef.current = false;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: formatLabel(SCHEDULE_TEXT.deleted, { name: event.title }) });
      setDialog(null);
      load();
      return;
    }
    const failure = interpretScheduleFailure("saveEvent", result.failure);
    if (failure.reload) {
      setDialog(null);
      setNotice({ tone: "error", text: failure.message });
      load();
    } else setDialogError(failure.message);
  };

  const submit = async (input: EventInput) => {
    if (!dialog || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setDialogError("");
    const result = dialog.mode === "create" ? await createEvent({ input }) : await updateEvent({ eventId: dialog.event.id, input });
    busyRef.current = false;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: formatLabel(dialog.mode === "create" ? SCHEDULE_TEXT.created : SCHEDULE_TEXT.updated, { name: input.title }) });
      setDialog(null);
      load();
      return;
    }
    const failure = interpretScheduleFailure("saveEvent", result.failure);
    if (failure.reload) {
      setDialog(null);
      setNotice({ tone: "error", text: failure.message });
      load();
    } else setDialogError(failure.message);
  };

  // 날짜별 항목(보고 있는 범위의 날짜별로 모은다)
  const byDate = new Map<string, DayItem[]>();
  if (state.phase === "ready") {
    const push = (date: string, item: DayItem) => byDate.set(date, [...(byDate.get(date) ?? []), item]);
    state.events.forEach((event) => coveredDates(event, firstDate, nextDate).forEach((d) => push(d, { key: `e-${event.id}`, kind: "event", event })));
    state.items.forEach((item) =>
      coveredDates(item, firstDate, nextDate).forEach((d) => push(d, { key: `p-${item.source}-${item.id}`, kind: "project", item })),
    );
    (todos ?? []).forEach((todo) => {
      // 보고 있는 범위 안의 마감일만(월 보기는 앞뒤 달 칸도 같은 범위 규칙을 따른다)
      if (todo.dueDate && todo.dueDate >= firstDate && todo.dueDate < nextDate) push(todo.dueDate, { key: `t-${todo.key}`, kind: "todo", todo });
    });
  }
  const dayItems = byDate.get(selected) ?? [];
  const hasNote = state.phase === "ready" && state.notes.has(selected);
  // 월 보기는 달력 격자(앞뒤 달 날짜 포함), 주 보기는 그 주의 7일
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(firstDate, i));
  const cells = view === "month" ? monthMatrix(cursor.year, cursor.month + 1) : weekDates;
  const inRange = (date: string) => view !== "month" || (date >= firstDate && date < nextDate);
  const perCell = view === "month" ? MAX_IN_MONTH_CELL : Number.POSITIVE_INFINITY;

  const periodTitle =
    view === "month"
      ? formatLabel(SCHEDULE_TEXT.monthTitle, { year: cursor.year, month: cursor.month + 1 })
      : view === "week"
        ? `${formatDate(firstDate)} ~ ${formatDate(addDays(firstDate, 6))}`
        : `${formatDate(selected)} (${weekdayOf(selected)})`;

  const viewOptions: { key: CalendarView; label: string }[] = [
    { key: "month", label: SCHEDULE_TEXT.viewMonth },
    { key: "week", label: SCHEDULE_TEXT.viewWeek },
    { key: "day", label: SCHEDULE_TEXT.viewDay },
  ];

  const itemLabel = (item: DayItem) =>
    item.kind === "event" ? `${item.event.allDay ? SCHEDULE_TEXT.allDayBadge : kstTimeOf(item.event.startAt)} ${item.event.title}` : item.kind === "todo" ? item.todo.title : item.item.title;
  const badgeLabel = (item: DayItem) => (item.kind === "project" ? sourceLabel(item.item.source) : item.kind === "todo" ? SCHEDULE_TEXT.todo : SCHEDULE_TEXT.personal);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-outline px-2 py-1" aria-label={view === "month" ? SCHEDULE_TEXT.prevMonth : SCHEDULE_TEXT.prevPeriod} onClick={() => movePeriod(-1)}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <h2 className="min-w-[120px] text-center text-[14px] font-semibold text-foreground-950">{periodTitle}</h2>
          <button type="button" className="btn-outline px-2 py-1" aria-label={view === "month" ? SCHEDULE_TEXT.nextMonth : SCHEDULE_TEXT.nextPeriod} onClick={() => movePeriod(1)}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
          <button type="button" className="btn-ghost px-2 py-1 text-[12px]" onClick={goToday}>{view === "month" ? SCHEDULE_TEXT.thisMonth : SCHEDULE_TEXT.today}</button>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={SCHEDULE_TEXT.viewLabel} className="flex gap-1">
            {viewOptions.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={view === option.key}
                className={`px-2.5 py-1 text-[12px] ${view === option.key ? "btn-primary" : "btn-ghost"}`}
                onClick={() => changeView(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => { setDialogError(""); setDialog({ mode: "create", date: selected }); }}>
            <i className="ri-add-line" /> {SCHEDULE_TEXT.add}
          </button>
        </div>
      </div>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}

      {state.phase === "loading" && <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{SCHEDULE_TEXT.loading}</p>}
      {state.phase === "error" && (
        <EmptyState tone="danger" icon="ri-error-warning-line" title={SCHEDULE_TEXT.loadFailed} description={state.message}
          action={<button type="button" className="btn-outline" onClick={load}>{SCHEDULE_TEXT.retry}</button>} />
      )}
      {state.phase === "ready" && (
        <>
          {state.truncated && <p className="text-[11.5px] text-amber-700">{SCHEDULE_TEXT.truncated}</p>}
          {todosFailed && <p role="status" className="text-[11.5px] text-amber-700">{SCHEDULE_TEXT.todosFailed}</p>}
          {view !== "day" && (
            <div className="card overflow-hidden">
              <div className="grid grid-cols-7 border-b border-background-200 bg-background-100 text-center text-[11px] font-medium text-foreground-600">
                {mondayFirst().map((w) => <div key={w} className="py-1.5">{w}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((date) => {
                  const items = byDate.get(date) ?? [];
                  const isSelected = date === selected;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-label={formatLabel(SCHEDULE_TEXT.selectDay, { date })}
                      aria-pressed={isSelected}
                      onClick={() => setSelected(date)}
                      className={`min-h-[84px] border-b border-r border-background-200 p-1 text-left align-top ${inRange(date) ? "" : "bg-background-100/60 text-foreground-400"} ${isSelected ? "ring-2 ring-inset ring-primary-400" : ""}`}
                    >
                      <span className="flex items-center gap-1">
                        <span className={`text-[11px] ${date === today ? "rounded bg-primary-500 px-1 text-background-50" : ""}`}>{Number(date.slice(8, 10))}</span>
                        {state.notes.has(date) && <i className="ri-sticky-note-line text-[10px] text-amber-600" title={formatLabel(WORKLOG_TEXT.noteTitle, { date })} aria-hidden="true" />}
                      </span>
                      <ul className="mt-0.5 space-y-0.5">
                        {items.slice(0, perCell).map((item) => (
                          <li key={item.key} className={`truncate rounded px-1 text-[10.5px] ${itemChipClass(item)}`}>
                            {itemLabel(item)}
                          </li>
                        ))}
                        {items.length > perCell && <li className="px-1 text-[10px] text-foreground-500">{formatLabel(SCHEDULE_TEXT.more, { count: items.length - perCell })}</li>}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <section className="card p-3" aria-label={formatLabel(SCHEDULE_TEXT.dayTitle, { date: selected })}>
            <h3 className="mb-2 text-[13px] font-semibold text-foreground-950">{formatLabel(SCHEDULE_TEXT.dayTitle, { date: selected })}</h3>
            {dayItems.length === 0 && !hasNote ? (
              <p className="text-[12px] text-foreground-500">{SCHEDULE_TEXT.dayEmpty}</p>
            ) : (
              <ul className="space-y-1.5">
                {dayItems.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                    <Badge className={itemBadgeClass(item)}>{badgeLabel(item)}</Badge>
                    {item.kind === "project" ? (
                      <Link className="min-w-0 flex-1 break-words text-foreground-900 underline-offset-2 hover:underline" to={projectItemLink(item.item)}>
                        {itemLabel(item)}
                      </Link>
                    ) : item.kind === "todo" && onOpenTodo ? (
                      <button type="button" className="min-w-0 flex-1 break-words text-left text-foreground-900 underline-offset-2 hover:underline" onClick={() => onOpenTodo(item.todo)}>
                        {itemLabel(item)}
                      </button>
                    ) : (
                      <span className="min-w-0 flex-1 break-words text-foreground-900">{itemLabel(item)}</span>
                    )}
                    {item.kind === "project" && (
                      <Link
                        className="text-[11.5px] text-foreground-500 underline-offset-2 hover:text-foreground-900 hover:underline"
                        to={`/projects/${item.item.projectId}`}
                        aria-label={formatLabel(SCHEDULE_TEXT.openProjectOf, { name: projectName(item.item.projectId) })}
                      >
                        {projectName(item.item.projectId)}
                      </Link>
                    )}
                    {item.kind === "event" && item.event.memo && <span className="w-full whitespace-pre-wrap pl-1 text-[11.5px] text-foreground-500">{item.event.memo}</span>}
                    {item.kind === "project" && item.item.source === "TASK" && item.item.status && (
                      <StatusBadge status={item.item.status} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[item.item.status])} />
                    )}
                    {item.kind === "event" ? (
                      <button type="button" className="btn-ghost px-2 py-0.5 text-[12px]" disabled={busy} aria-label={`${SCHEDULE_TEXT.edit}: ${item.event.title}`}
                        onClick={() => { setDialogError(""); setDialog({ mode: "edit", event: item.event }); }}>
                        {SCHEDULE_TEXT.edit}
                      </button>
                    ) : item.kind === "todo" ? (
                      onOpenTodo && (
                        <button type="button" className="btn-ghost px-2 py-0.5 text-[12px]" aria-label={`${SCHEDULE_TEXT.openTodo}: ${item.todo.title}`} onClick={() => onOpenTodo(item.todo)}>
                          {SCHEDULE_TEXT.openTodo}
                        </button>
                      )
                    ) : (
                      <Link className="btn-ghost px-2 py-0.5 text-[12px]" to={projectItemLink(item.item)} aria-label={`${SCHEDULE_TEXT.openProject}: ${item.item.title}`}>
                        {SCHEDULE_TEXT.openProject}
                      </Link>
                    )}
                  </li>
                ))}
                {hasNote && (
                  <li className="flex flex-wrap items-center gap-2 text-[12.5px]">
                    <i className="ri-sticky-note-line text-amber-600" aria-hidden="true" />
                    {onOpenNote ? (
                      <button type="button" className="min-w-0 flex-1 break-words text-left text-foreground-900 underline-offset-2 hover:underline" onClick={() => onOpenNote(selected)}>
                        {formatLabel(WORKLOG_TEXT.noteTitle, { date: selected })}
                      </button>
                    ) : (
                      <span className="min-w-0 flex-1 break-words text-foreground-900">{formatLabel(WORKLOG_TEXT.noteTitle, { date: selected })}</span>
                    )}
                  </li>
                )}
              </ul>
            )}
          </section>
        </>
      )}

      {dialog && (
        <ServerScheduleDialog
          mode={dialog.mode}
          initial={dialog.mode === "create" ? emptyEventForm(dialog.date) : formFromEvent(dialog.event)}
          submitting={busy}
          error={dialogError}
          onClose={() => setDialog(null)}
          onSubmit={submit}
          onDelete={canDelete ? () => void remove() : undefined}
        />
      )}
    </div>
  );
}
