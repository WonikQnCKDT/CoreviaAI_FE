import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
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
} from "@/features/mywork/api/scheduleApi";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import CalendarDayDialog, { type DayItem } from "@/features/mywork/components/CalendarDayDialog";
import MonthYearPicker from "@/features/mywork/components/MonthYearPicker";
import ServerScheduleDialog from "@/features/mywork/components/ServerScheduleDialog";
import ServerTodoDialog from "@/features/mywork/components/ServerTodoDialog";
import { useTodoMutations } from "@/features/mywork/hooks/useTodoMutations";
import { SCHEDULE_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { coveredDates, emptyEventForm, formFromEvent, interpretScheduleFailure, kstDateOf, kstDayStart, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, formatDate, monthMatrix, startOfWeek, weekdayLabels, weekdayOf } from "@/utils/date";
import { projectColor, projectColorKeyOf } from "@/utils/ui";
import { useRequestKey } from "@/hooks/useRequestKey";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; events: PersonalEvent[]; items: CalendarProjectItem[]; notes: Set<string>; truncated: boolean };

/** 달력 칸에는 3개까지만 보이고 나머지는 '+n'으로 줄인다(날짜를 누르면 모두 보인다) */
const MAX_IN_CELL = 3;
/** monthMatrix가 월요일부터라 요일 머리글도 월요일부터 */
const mondayFirst = function () {
  const labels = weekdayLabels();
  return [...labels.slice(1), labels[0]];
};

/**
 * 할 일은 주황 점선, 개인 일정은 초록 실선 테두리, 프로젝트 업무는 프로젝트별 색 채움.
 * 프로젝트 색 목록에도 amber·emerald가 있어 색만이 아니라 테두리 모양으로도 구분한다(범례도 같은 모양).
 */
const TODO_CHIP = "border border-dashed border-amber-500 bg-surface text-amber-800";
const EVENT_CHIP = "border border-emerald-500 bg-surface text-emerald-700";

const itemChipClass = (item: DayItem) =>
  item.kind === "project" ? `border border-transparent ${projectColor(projectColorKeyOf(item.item.projectId)).chip}` : item.kind === "todo" ? TODO_CHIP : EVENT_CHIP;

const dayLabel = (date: string) => `${formatDate(date)} (${weekdayOf(date)})`;

const itemText = (item: DayItem) =>
  item.kind === "event" ? `${item.event.allDay ? SCHEDULE_TEXT.allDayBadge : kstTimeOf(item.event.startAt)} ${item.event.title}` : item.kind === "todo" ? item.todo.title : item.item.title;

interface Props {
  /** 기준일(api 모드 한국 날짜, 데모 모드 데모 기준일) */
  today: string;
  /** 처음 열 날짜(그 달을 연다) */
  initialDate?: string;
  /** 주소로 들어온 개인 일정(노트의 일정 연결). 처음 받은 목록에 있으면 수정 창을 한 번 연다 */
  initialEventId?: number;
  /** 이번 주를 강조해 연다(내 업무 현황의 '이번 주 마감') */
  focusWeek?: boolean;
  /** 완료하지 않은 개인 할 일. null이면 아직 받는 중 */
  todos: TodoItem[] | null;
  todosFailed: boolean;
  reloadTodos: () => void;
  projectName: (projectId: number) => string;
  /** 업무일지 화면을 그 날짜로 연다 */
  onOpenWorklog: (date: string) => void;
}

/**
 * 사이드바 캘린더(2026-12-09 결정). 월 보기만 둔다.
 * 할 일(마감일)·개인 일정(/me/events)·담당 업무(/me/calendar, 프로젝트별 색)를 함께 보이고, 업무일지를 쓴 날은 표시한다.
 * 날짜를 누르면 그날 항목 창이 열려 할 일·개인 일정을 고치거나 지우고, 업무는 프로젝트로 이동하고, 업무일지를 열거나 쓴다.
 * 일정·할 일 추가는 달력 위(오늘)와 날짜 창(고른 날) 두 곳에 둔다. 저장은 서버 성공 뒤 목록을 다시 받아 반영한다.
 */
export default function PersonalCalendar({ today, initialDate, initialEventId, focusWeek = false, todos, todosFailed, reloadTodos, projectName, onOpenWorklog }: Props) {
  const createKey = useRequestKey();
  const { mode } = useAuth();
  const [cursor, setCursor] = useState(() => {
    const base = initialDate ?? today;
    return { year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 };
  });
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [eventDialog, setEventDialog] = useState<{ mode: "create"; date: string } | { mode: "edit"; event: PersonalEvent } | null>(null);
  const [eventError, setEventError] = useState("");
  const [eventBusy, setEventBusy] = useState(false);
  const [eventNotice, setEventNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const todoActions = useTodoMutations(reloadTodos);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const openedEventRef = useRef(false);

  // 달력 격자(앞뒤 달 날짜 포함) 전체를 받는다. 이번 주가 달을 걸쳐도 그대로 보인다
  const cells = monthMatrix(cursor.year, cursor.month + 1);
  const gridFrom = cells[0];
  const gridNext = addDays(cells[cells.length - 1], 1);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const range = { from: kstDayStart(gridFrom), to: kstDayStart(gridNext), signal };
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    void Promise.all([fetchEvents(range), fetchCalendarItems(range), fetchWorklogDates({ from: gridFrom, to: gridNext, signal })]).then(([events, items, notes]) => {
      if (signal.aborted) return;
      if (events.ok === false || items.ok === false || notes.ok === false) {
        const failure = events.ok === false ? events.failure : items.ok === false ? items.failure : notes.ok === false ? notes.failure : null;
        if (failure) setState({ phase: "error", message: interpretScheduleFailure("load", failure).message });
        return;
      }
      setState({ phase: "ready", events: events.data.items, items: items.data.items, notes: new Set(notes.data), truncated: events.data.truncated || items.data.truncated });
    });
  }, [gridFrom, gridNext]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  // 다른 화면에서 업무 기간이 바뀌었을 수 있어, 창이 다시 보이면 최신 목록을 받는다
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

  // 주소로 지정한 일정은 처음 받은 목록에서 한 번만 연다(없거나 남의 일정이면 열지 않는다)
  useEffect(() => {
    if (openedEventRef.current || initialEventId === undefined || state.phase !== "ready") return;
    openedEventRef.current = true;
    const event = state.events.find((item) => item.id === initialEventId);
    if (event) setEventDialog({ mode: "edit", event });
  }, [state, initialEventId]);

  const moveMonth = (delta: number) =>
    setCursor((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
    });
  const goThisMonth = () => setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });

  /** 안내는 마지막 작업 하나만 보인다(일정 안내가 남아 뒤의 할 일 안내를 가리지 않게) */
  const showEventNotice = (next: { tone: "success" | "error"; text: string }) => {
    todoActions.setNotice(null);
    setEventNotice(next);
  };
  const todoAction = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
    setEventNotice(null);
    action(...args);
  };

  const finishEvent = (ok: boolean, message: string, reload: boolean) => {
    if (ok || reload) {
      setEventDialog(null);
      showEventNotice({ tone: ok ? "success" : "error", text: message });
      load();
    } else setEventError(message);
  };

  const submitEvent = async (input: EventInput) => {
    if (!eventDialog || busyRef.current) return;
    busyRef.current = true;
    setEventBusy(true);
    setEventError("");
    const isCreate = eventDialog.mode === "create";
    const result = isCreate
      ? await createEvent({ input, requestId: createKey.keyFor(JSON.stringify(input)) })
      : await updateEvent({ eventId: eventDialog.event.id, input });
    busyRef.current = false;
    setEventBusy(false);
    if (result.ok === true) {
      if (isCreate) createKey.done();
      return finishEvent(true, formatLabel(isCreate ? SCHEDULE_TEXT.created : SCHEDULE_TEXT.updated, { name: input.title }), false);
    }
    const failure = interpretScheduleFailure("saveEvent", result.failure);
    finishEvent(false, failure.message, failure.reload);
  };

  /** 개인 일정 삭제. 서버 API가 없어(06-2 보류) 데모 모드에서만 쓰고, api 모드는 버튼을 꺼 두고 이유를 보인다 */
  const canDeleteEvent = mode !== "api";
  const removeEvent = async (event: PersonalEvent) => {
    if (!canDeleteEvent || busyRef.current) return;
    if (!window.confirm(formatLabel(SCHEDULE_TEXT.confirmDelete, { name: event.title }))) return;
    busyRef.current = true;
    setEventBusy(true);
    const result = await deleteEvent({ eventId: event.id });
    busyRef.current = false;
    setEventBusy(false);
    if (result.ok === true) return finishEvent(true, formatLabel(SCHEDULE_TEXT.deleted, { name: event.title }), true);
    const failure = interpretScheduleFailure("saveEvent", result.failure);
    showEventNotice({ tone: "error", text: failure.message });
    if (failure.reload) load();
  };

  // 날짜별 항목(격자 범위 안)
  const byDate = new Map<string, DayItem[]>();
  if (state.phase === "ready") {
    const push = (date: string, item: DayItem) => byDate.set(date, [...(byDate.get(date) ?? []), item]);
    (todos ?? []).forEach((todo) => {
      if (todo.dueDate && todo.dueDate >= gridFrom && todo.dueDate < gridNext) push(todo.dueDate, { key: `t-${todo.key}`, kind: "todo", todo });
    });
    state.events.forEach((event) => coveredDates(event, gridFrom, gridNext).forEach((date) => push(date, { key: `e-${event.id}`, kind: "event", event })));
    state.items.forEach((item) => coveredDates(item, gridFrom, gridNext).forEach((date) => push(date, { key: `p-${item.source}-${item.id}`, kind: "project", item })));
  }

  const weekFrom = startOfWeek(today);
  const weekNext = addDays(weekFrom, 7);
  // 이번 주가 지금 격자 안에 있을 때만 강조·건수를 보인다(다른 달로 가면 받은 범위가 달라 건수가 맞지 않는다)
  const showWeek = focusWeek && weekFrom >= gridFrom && weekNext <= gridNext;
  const inFocusWeek = (date: string) => showWeek && date >= weekFrom && date < weekNext;
  // 이번 주 마감: 할 일 마감일과 담당 업무 종료일이 이번 주인 것
  const weekDeadlines =
    state.phase === "ready"
      ? (todos ?? []).filter((todo) => todo.dueDate !== null && todo.dueDate >= weekFrom && todo.dueDate < weekNext).length +
        state.items.filter((item) => {
          // 종료 시각은 그 시각 직전까지라 1ms 앞의 한국 날짜가 마감일이다
          const last = kstDateOf(new Date(Date.parse(item.endAt) - 1).toISOString());
          return last >= weekFrom && last < weekNext;
        }).length
      : 0;
  const inMonth = (date: string) => Number(date.slice(5, 7)) - 1 === cursor.month;
  const notice = eventNotice ?? todoActions.notice;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.prevMonth} onClick={() => moveMonth(-1)}>
            <i className="ri-arrow-left-s-line" aria-hidden="true" />
          </button>
          <h2>
            <MonthYearPicker year={cursor.year} month={cursor.month} today={today} onChange={(year, month) => setCursor({ year, month })} />
          </h2>
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.nextMonth} onClick={() => moveMonth(1)}>
            <i className="ri-arrow-right-s-line" aria-hidden="true" />
          </button>
          <button type="button" className="btn-ghost px-2 py-1 text-[12px]" onClick={goThisMonth}>
            {SCHEDULE_TEXT.thisMonth}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-outline" onClick={() => { setEventError(""); setEventDialog({ mode: "create", date: today }); }}>
            <i className="ri-calendar-event-line" aria-hidden="true" /> {SCHEDULE_TEXT.add}
          </button>
          <button type="button" className="btn-primary" onClick={() => todoAction(todoActions.openCreate)(today)}>
            <i className="ri-add-line" aria-hidden="true" /> {SCHEDULE_TEXT.addTodo}
          </button>
        </div>
      </div>

      <ul aria-label={SCHEDULE_TEXT.legendLabel} className="flex flex-wrap items-center gap-3 text-[11.5px] text-foreground-600">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-amber-500" aria-hidden="true" />{SCHEDULE_TEXT.todo}</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-emerald-500" aria-hidden="true" />{SCHEDULE_TEXT.personal}</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary-300" aria-hidden="true" />{SCHEDULE_TEXT.legendProject}</li>
        <li className="flex items-center gap-1.5"><i className="ri-sticky-note-line text-amber-600" aria-hidden="true" />{SCHEDULE_TEXT.worklog}</li>
      </ul>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
      {showWeek && state.phase === "ready" && (
        <p role="status" className="rounded-md border border-primary-200 bg-primary-50 px-3 py-2 text-[12px] text-primary-800">
          {formatLabel(SCHEDULE_TEXT.weekFocus, { from: dayLabel(weekFrom), to: dayLabel(addDays(weekNext, -1)), count: weekDeadlines })}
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
          <div className="card overflow-hidden">
            <div className="grid grid-cols-7 border-b border-background-200 bg-background-100 text-center text-[11px] font-medium text-foreground-600">
              {mondayFirst().map((weekday) => <div key={weekday} className="py-1.5">{weekday}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((date) => {
                const items = byDate.get(date) ?? [];
                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={formatLabel(SCHEDULE_TEXT.openDay, { date })}
                    aria-haspopup="dialog"
                    aria-current={date === today ? "date" : undefined}
                    data-week={inFocusWeek(date) ? "focus" : undefined}
                    onClick={() => setOpenDay(date)}
                    className={`min-h-[96px] cursor-pointer border-b border-r border-background-200 p-1 text-left align-top hover:bg-background-100 ${inMonth(date) ? "" : "bg-background-100/60 text-foreground-400"} ${inFocusWeek(date) ? "bg-primary-50/70 ring-1 ring-inset ring-primary-300" : ""}`}
                  >
                    <span className="flex items-center gap-1">
                      <span className={`text-[11px] ${date === today ? "rounded bg-primary-500 px-1 text-background-50" : ""}`}>{Number(date.slice(8, 10))}</span>
                      {state.notes.has(date) && <i className="ri-sticky-note-line text-[10px] text-amber-600" title={formatLabel(WORKLOG_TEXT.noteTitle, { date })} aria-hidden="true" />}
                    </span>
                    <ul className="mt-0.5 space-y-0.5">
                      {items.slice(0, MAX_IN_CELL).map((item) => (
                        <li key={item.key} className={`truncate rounded px-1 text-[10.5px] ${itemChipClass(item)}`}>{itemText(item)}</li>
                      ))}
                      {items.length > MAX_IN_CELL && <li className="px-1 text-[10px] text-foreground-500">{formatLabel(SCHEDULE_TEXT.more, { count: items.length - MAX_IN_CELL })}</li>}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {openDay && state.phase === "ready" && (
        <CalendarDayDialog
          date={openDay}
          items={byDate.get(openDay) ?? []}
          hasWorklog={state.notes.has(openDay)}
          busy={eventBusy || todoActions.busy}
          canDeleteEvent={canDeleteEvent}
          projectName={projectName}
          onClose={() => setOpenDay(null)}
          onAddEvent={() => { setEventError(""); setEventDialog({ mode: "create", date: openDay }); }}
          onAddTodo={() => todoAction(todoActions.openCreate)(openDay)}
          onEditEvent={(event) => { setEventError(""); setEventDialog({ mode: "edit", event }); }}
          onDeleteEvent={(event) => void removeEvent(event)}
          onEditTodo={todoAction(todoActions.openEdit)}
          onDeleteTodo={todoAction(todoActions.remove)}
          onOpenWorklog={onOpenWorklog}
        />
      )}

      {eventDialog && (
        <ServerScheduleDialog
          mode={eventDialog.mode}
          initial={eventDialog.mode === "create" ? emptyEventForm(eventDialog.date) : formFromEvent(eventDialog.event)}
          submitting={eventBusy}
          error={eventError}
          onClose={() => setEventDialog(null)}
          onSubmit={submitEvent}
          onDelete={canDeleteEvent && eventDialog.mode === "edit" ? () => void removeEvent(eventDialog.event) : undefined}
        />
      )}
      {todoActions.dialog && (
        <ServerTodoDialog
          mode={todoActions.dialog.kind}
          initial={todoActions.dialog.kind === "edit" ? { title: todoActions.dialog.item.title, dueDate: todoActions.dialog.item.dueDate } : { title: "", dueDate: todoActions.dialog.dueDate ?? null }}
          submitting={todoActions.busy}
          error={todoActions.dialogError}
          onClose={todoActions.closeDialog}
          onSubmit={todoActions.submitDialog}
        />
      )}
    </div>
  );
}
