import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import EmptyState from "@/components/ui/EmptyState";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import {
  createEvent,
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
import { projectItemLink } from "@/features/mywork/utils/calendarLinks";
import {
  coveredDates,
  emptyEventForm,
  formFromEvent,
  interpretScheduleFailure,
  kstTimeOf,
  kstToday,
  monthRange,
} from "@/features/mywork/utils/scheduleRules";
import { MILESTONE_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, monthMatrix, weekdayLabels } from "@/utils/date";
import { projectColor, projectColorKeyOf } from "@/utils/ui";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; events: PersonalEvent[]; items: CalendarProjectItem[]; notes: Set<string>; truncated: boolean };

type DayItem = { key: string; kind: "event"; event: PersonalEvent } | { key: string; kind: "project"; item: CalendarProjectItem };

const MAX_IN_CELL = 3;
/** monthMatrix가 월요일부터라 요일 머리글도 월요일부터 */
const mondayFirst = function () {
  const labels = weekdayLabels();
  return [...labels.slice(1), labels[0]];
};

/** 프로젝트 항목 종류별 배지 문구(화면 호출 시점에 읽는다) */
const sourceLabel = (source: ProjectItemSource) =>
  source === "TASK" ? SCHEDULE_TEXT.task : source === "MILESTONE" ? MILESTONE_TEXT.title : MEETING_TEXT.title;

/** 프로젝트 항목은 프로젝트 색, 개인 일정은 초록 */
const itemChipClass = (item: DayItem) =>
  item.kind === "project" ? projectColor(projectColorKeyOf(item.item.projectId)).chip : "bg-emerald-50 text-emerald-700";

/**
 * api 모드 내 일정(FR-PSN-02): 월 보기 + 선택한 날의 목록.
 * 개인 일정은 /me/events(메모 포함), 프로젝트 항목(업무·마일스톤·회의)은 /me/calendar, 업무 노트 날짜는 /me/worklogs로 받는다(한국 날짜 기준).
 * 프로젝트 항목은 프로젝트별 색으로 구분하고, 날짜를 고르면 그 날의 항목과 업무 노트를 보여 준다.
 * 저장은 서버 성공 뒤 그 달을 다시 받아 반영한다.
 */
export default function ServerCalendarTab({ today = kstToday(), onOpenNote }: { today?: string; onOpenNote?: (date: string) => void }) {
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState(today);
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [dialog, setDialog] = useState<{ mode: "create"; date: string } | { mode: "edit"; event: PersonalEvent } | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  const range = monthRange(cursor.year, cursor.month);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const { from, to, firstDate, nextDate } = monthRange(cursor.year, cursor.month);
    // 노트 표시는 달력 격자(앞뒤 달 날짜 포함) 전체에 맞춘다
    const grid = monthMatrix(cursor.year, cursor.month + 1);
    const gridFrom = grid[0] ?? firstDate;
    const gridTo = addDays(grid[grid.length - 1] ?? nextDate, 1);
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
  }, [cursor.year, cursor.month]);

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

  const moveMonth = (delta: number) => {
    setCursor((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
    });
  };

  const goToday = () => {
    setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
    setSelected(today);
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
    const view = interpretScheduleFailure("saveEvent", result.failure);
    if (view.reload) {
      setDialog(null);
      setNotice({ tone: "error", text: view.message });
      load();
    } else setDialogError(view.message);
  };

  // 날짜별 항목(이 달 격자의 날짜별로 모은다)
  const byDate = new Map<string, DayItem[]>();
  if (state.phase === "ready") {
    const push = (date: string, item: DayItem) => byDate.set(date, [...(byDate.get(date) ?? []), item]);
    state.events.forEach((event) => coveredDates(event, range.firstDate, range.nextDate).forEach((d) => push(d, { key: `e-${event.id}`, kind: "event", event })));
    state.items.forEach((item) =>
      coveredDates(item, range.firstDate, range.nextDate).forEach((d) => push(d, { key: `p-${item.source}-${item.id}`, kind: "project", item })),
    );
  }
  const dayItems = byDate.get(selected) ?? [];
  const hasNote = state.phase === "ready" && state.notes.has(selected);
  // monthMatrix는 월을 1부터 받고 월요일부터 시작한다
  const cells = monthMatrix(cursor.year, cursor.month + 1);
  const inMonth = (date: string) => date >= range.firstDate && date < range.nextDate;

  const itemLabel = (item: DayItem) =>
    item.kind === "event" ? `${item.event.allDay ? SCHEDULE_TEXT.allDayBadge : kstTimeOf(item.event.startAt)} ${item.event.title}` : item.item.title;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.prevMonth} onClick={() => moveMonth(-1)}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <h2 className="min-w-[120px] text-center text-[14px] font-semibold text-foreground-950">
            {formatLabel(SCHEDULE_TEXT.monthTitle, { year: cursor.year, month: cursor.month + 1 })}
          </h2>
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.nextMonth} onClick={() => moveMonth(1)}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
          <button type="button" className="btn-ghost px-2 py-1 text-[12px]" onClick={goToday}>{SCHEDULE_TEXT.thisMonth}</button>
        </div>
        <button type="button" className="btn-primary" onClick={() => { setDialogError(""); setDialog({ mode: "create", date: selected }); }}>
          <i className="ri-add-line" /> {SCHEDULE_TEXT.add}
        </button>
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
                    className={`min-h-[84px] border-b border-r border-background-200 p-1 text-left align-top ${inMonth(date) ? "" : "bg-background-100/60 text-foreground-400"} ${isSelected ? "ring-2 ring-inset ring-primary-400" : ""}`}
                  >
                    <span className="flex items-center gap-1">
                      <span className={`text-[11px] ${date === today ? "rounded bg-primary-500 px-1 text-background-50" : ""}`}>{Number(date.slice(8, 10))}</span>
                      {state.notes.has(date) && <i className="ri-sticky-note-line text-[10px] text-amber-600" title={formatLabel(WORKLOG_TEXT.noteTitle, { date })} aria-hidden="true" />}
                    </span>
                    <ul className="mt-0.5 space-y-0.5">
                      {items.slice(0, MAX_IN_CELL).map((item) => (
                        <li key={item.key} className={`truncate rounded px-1 text-[10.5px] ${itemChipClass(item)}`}>
                          {itemLabel(item)}
                        </li>
                      ))}
                      {items.length > MAX_IN_CELL && <li className="px-1 text-[10px] text-foreground-500">{formatLabel(SCHEDULE_TEXT.more, { count: items.length - MAX_IN_CELL })}</li>}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>

          <section className="card p-3" aria-label={formatLabel(SCHEDULE_TEXT.dayTitle, { date: selected })}>
            <h3 className="mb-2 text-[13px] font-semibold text-foreground-950">{formatLabel(SCHEDULE_TEXT.dayTitle, { date: selected })}</h3>
            {dayItems.length === 0 && !hasNote ? (
              <p className="text-[12px] text-foreground-500">{SCHEDULE_TEXT.dayEmpty}</p>
            ) : (
              <ul className="space-y-1.5">
                {dayItems.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                    <Badge className={item.kind === "project" ? `${projectColor(projectColorKeyOf(item.item.projectId)).border} ${itemChipClass(item)}` : "border-emerald-200 bg-emerald-50 text-emerald-700"}>
                      {item.kind === "project" ? sourceLabel(item.item.source) : SCHEDULE_TEXT.personal}
                    </Badge>
                    <span className="min-w-0 flex-1 break-words text-foreground-900">{itemLabel(item)}</span>
                    {item.kind === "event" && item.event.memo && <span className="w-full whitespace-pre-wrap pl-1 text-[11.5px] text-foreground-500">{item.event.memo}</span>}
                    {item.kind === "project" && item.item.source === "TASK" && item.item.status && (
                      <StatusBadge status={item.item.status} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[item.item.status])} />
                    )}
                    {item.kind === "event" ? (
                      <button type="button" className="btn-ghost px-2 py-0.5 text-[12px]" disabled={busy} aria-label={`${SCHEDULE_TEXT.edit}: ${item.event.title}`}
                        onClick={() => { setDialogError(""); setDialog({ mode: "edit", event: item.event }); }}>
                        {SCHEDULE_TEXT.edit}
                      </button>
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
        />
      )}
    </div>
  );
}
