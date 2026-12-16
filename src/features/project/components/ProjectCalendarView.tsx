import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import ServerTaskDetailDialog from "@/features/board/components/ServerTaskDetailDialog";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import ServerScheduleDialog from "@/features/mywork/components/ServerScheduleDialog";
import type { EventInput } from "@/features/mywork/api/scheduleApi";
import { emptyEventForm, kstDateOf, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import { fetchActionPermissions, type ActionPermission } from "@/features/project/api/actionPermissionApi";
import { createProjectCalendarEvent, fetchProjectCalendar, type ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { fetchAllProjectMembers, type ServerProjectMember } from "@/features/project/api/projectApi";
import { useViewerAccess } from "@/features/project/hooks/useViewerAccess";
import { PROJECT_CALENDAR_TEXT } from "@/features/project/i18n/ko";
import MonthYearPicker from "@/features/mywork/components/MonthYearPicker";
import { calendarGrid, interpretProjectCalendarFailure, itemsByDate, taskColorIndexes } from "@/features/project/utils/projectCalendarRules";
import { wbsViewerOf } from "@/features/wbs/utils/wbsRules";
import WbsTaskFormDialog from "@/features/wbs/components/WbsTaskFormDialog";
import { createCalendarTask } from "@/features/wbs/api/wbsApi";
import { formatLabel } from "@/shared/i18n/store";
import { weekdayLabels } from "@/utils/date";
import { useRequestKey } from "@/hooks/useRequestKey";

interface Props {
  /** 서버 프로젝트 번호 */
  projectId: number;
  /** 오늘(한국 날짜). 처음 보이는 달과 [일정 추가]의 기본 날짜 */
  today: string;
  /** 일정을 추가할 수 있는지(보관된 프로젝트면 false). 최종 판정은 서버가 한다 */
  canAdd: boolean;
}

type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string; blocked: boolean }
  | { phase: "ready"; items: ProjectCalendarItem[] };

/** 업무 상세창에 필요한 멤버·권한. 업무를 처음 열 때 한 번 받는다 */
type TaskContext = { phase: "idle" } | { phase: "loading" } | { phase: "ready"; members: ServerProjectMember[]; permissions: ActionPermission[] };

const MAX_IN_CELL = 3;
const EVENT_CHIP = "border border-emerald-500 bg-surface text-emerald-700";
const TASK_CREATED = "업무를 추가했습니다.";
/**
 * 업무는 연한 회색 칸 + 왼쪽 색 막대. 칸 전체를 색으로 채우면 달력이 온통 색이라 눈이 피로해서, 색은 막대에만 쓴다.
 * 같은 업무는 걸친 날마다 같은 막대 색이고, 어떤 색인지는 taskColorIndexes가 기간이 겹치는 업무끼리 다르게 정한다.
 * 비슷해 보이는 색(노랑·주황, 파랑·하늘)은 함께 두지 않고, 초록은 프로젝트 일정(테두리)과 헷갈려 뺀다.
 */
const TASK_CHIP = "border-l-[3px] bg-background-100 text-foreground-800";
const TASK_BARS = [
  "border-l-primary-500",
  "border-l-amber-500",
  "border-l-violet-500",
  "border-l-rose-500",
  "border-l-accent-500",
  "border-l-lime-600",
  "border-l-fuchsia-500",
  "border-l-slate-500",
] as const;

const mondayFirst = function () {
  const labels = weekdayLabels();
  return [...labels.slice(1), labels[0]];
};

/** 종일이면 '종일', 아니면 한국 시각 시작~종료 */
const timeText = (item: ProjectCalendarItem) => (item.allDay ? PROJECT_CALENDAR_TEXT.allDay : `${kstTimeOf(item.startAt)}~${kstTimeOf(item.endAt)}`);
/** 종일 항목의 마지막 날(종료는 배타적이라 하루 전) */
const lastDate = (item: ProjectCalendarItem) => kstDateOf(new Date(Date.parse(item.endAt) - 1).toISOString());
const periodText = (item: ProjectCalendarItem) => {
  const first = kstDateOf(item.startAt);
  const last = lastDate(item);
  return first === last ? timeText(item) : `${first} ~ ${last}`;
};

/**
 * 프로젝트 캘린더(FR-PRJ-06): 월 달력에 직접 등록한 일정과 업무 기간을 함께 보여 준다.
 * 날짜를 누르면 그날 항목과 [일정 추가], 업무를 누르면 업무 상세창(코멘트·이력)이 열린다.
 * 일정 수정·삭제는 서버 권한 정책이 정해지기 전까지 없다. 제목은 다른 사람이 입력한 값이라 텍스트로만 그린다.
 */
export default function ProjectCalendarView({ projectId, today, canAdd }: Props) {
  const createKey = useRequestKey();
  const [cursor, setCursor] = useState({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [eventBusy, setEventBusy] = useState(false);
  const [eventError, setEventError] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [taskId, setTaskId] = useState<number | null>(null);
  const [taskContext, setTaskContext] = useState<TaskContext>({ phase: "idle" });
  const [taskFormDate, setTaskFormDate] = useState<string | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState("");
  const { userId, readOnly } = useViewerAccess(projectId);
  const loadRef = useRef<AbortController | null>(null);
  const actionsRef = useRef(new AbortController());

  const grid = calendarGrid(cursor.year, cursor.month);
  const { from, to } = grid;

  const load = useCallback(() => {
    loadRef.current?.abort();
    const controller = new AbortController();
    loadRef.current = controller;
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    void fetchProjectCalendar({ projectId, from, to, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) {
        setList({ phase: "ready", items: result.data });
        return;
      }
      const view = interpretProjectCalendarFailure(result.failure);
      if (view) setList({ phase: "error", message: view.message, blocked: view.blocked });
    });
  }, [projectId, from, to]);

  useEffect(() => {
    load();
    return () => loadRef.current?.abort();
  }, [load]);

  useEffect(() => {
    const actions = new AbortController();
    actionsRef.current = actions;
    return () => actions.abort();
  }, []);

  const moveMonth = (delta: number) => {
    setList({ phase: "loading" });
    setCursor((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: index % 12 };
    });
  };
  /** 연·월로 바로 옮긴다(제목의 연·월 선택, 이번 달). 같은 달이면 다시 부르지 않는다 */
  const goTo = (year: number, month: number) => {
    if (year === cursor.year && month === cursor.month) return;
    setList({ phase: "loading" });
    setCursor({ year, month });
  };
  const goThisMonth = () => goTo(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1);

  const openAdd = (date: string) => {
    setNotice(null);
    setEventError("");
    setEventDate(date);
  };

  const openAddTask = async (date: string) => {
    setNotice(null);
    setOpenDay(null);
    setTaskError("");
    setTaskFormDate(date);
    if (taskContext.phase === "ready") return;
    setTaskContext({ phase: "loading" });
    const { signal } = actionsRef.current;
    const [members, permissions] = await Promise.all([fetchAllProjectMembers({ projectId, signal }), fetchActionPermissions({ projectId, signal })]);
    if (signal.aborted) return;
    if (members.ok === false || permissions.ok === false) {
      setTaskContext({ phase: "idle" });
      setTaskFormDate(null);
      setNotice({ tone: "error", text: PROJECT_CALENDAR_TEXT.taskLoadFailed });
      return;
    }
    setTaskContext({ phase: "ready", members: members.data, permissions: permissions.data });
  };

  const submitTask = async (input: { fields: Parameters<typeof createCalendarTask>[0]["fields"]; attributes: NonNullable<Parameters<typeof createCalendarTask>[0]["attributes"]> }) => {
    if (taskBusy) return;
    setTaskBusy(true);
    setTaskError("");
    const result = await createCalendarTask({
      projectId,
      fields: input.fields,
      attributes: input.attributes,
      requestId: createKey.keyFor(JSON.stringify(input)),
      signal: actionsRef.current.signal,
    });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setTaskBusy(false);
    if (result.ok === true) createKey.done();
    if (result.ok === false) {
      const view = interpretProjectCalendarFailure(result.failure);
      if (!view) return;
      if (view.blocked) {
        setTaskFormDate(null);
        setList({ phase: "error", message: view.message, blocked: true });
        return;
      }
      setTaskError(view.message);
      return;
    }
    setTaskFormDate(null);
    setNotice({ tone: "success", text: TASK_CREATED });
    load();
  };

  const submitEvent = async (input: EventInput) => {
    if (eventBusy) return;
    setEventBusy(true);
    setEventError("");
    const result = await createProjectCalendarEvent({
      projectId,
      input: { title: input.title, startAt: input.startAt, endAt: input.endAt, allDay: input.allDay },
      signal: actionsRef.current.signal,
    });
    if (result.ok === false && result.failure.kind === "aborted") return;
    setEventBusy(false);
    if (result.ok === false) {
      const view = interpretProjectCalendarFailure(result.failure);
      if (!view) return;
      if (view.blocked) {
        setEventDate(null);
        setOpenDay(null);
        setList({ phase: "error", message: view.message, blocked: true });
        return;
      }
      setEventError(view.message);
      return;
    }
    setEventDate(null);
    setNotice({ tone: "success", text: PROJECT_CALENDAR_TEXT.created });
    load();
  };

  const openTask = (id: number) => {
    setNotice(null);
    setOpenDay(null);
    setTaskId(id);
    if (taskContext.phase === "ready" || taskContext.phase === "loading") return;
    setTaskContext({ phase: "loading" });
    const { signal } = actionsRef.current;
    void Promise.all([fetchAllProjectMembers({ projectId, signal }), fetchActionPermissions({ projectId, signal })]).then(([members, permissions]) => {
      if (signal.aborted) return;
      if (members.ok === false || permissions.ok === false) {
        setTaskContext({ phase: "idle" });
        setTaskId(null);
        setNotice({ tone: "error", text: PROJECT_CALENDAR_TEXT.taskLoadFailed });
        return;
      }
      setTaskContext({ phase: "ready", members: members.data, permissions: permissions.data });
    });
  };

  if (list.phase === "error" && list.blocked) {
    return <EmptyState tone="danger" icon="ri-calendar-close-line" title={PROJECT_CALENDAR_TEXT.loadFailed} description={list.message} />;
  }

  const byDate = list.phase === "ready" ? itemsByDate(list.items, grid.firstDate, grid.nextDate) : new Map<string, ProjectCalendarItem[]>();
  const taskColors = list.phase === "ready" ? taskColorIndexes(list.items, TASK_BARS.length) : new Map<number, number>();
  const chipOf = (item: ProjectCalendarItem) => (item.source === "event" ? EVENT_CHIP : `${TASK_CHIP} ${TASK_BARS[taskColors.get(item.id) ?? 0]}`);
  const inMonth = (date: string) => Number(date.slice(5, 7)) - 1 === cursor.month;
  const dayItems = openDay ? (byDate.get(openDay) ?? []) : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.prevMonth} onClick={() => moveMonth(-1)}>
            <i className="ri-arrow-left-s-line" aria-hidden="true" />
          </button>
          <h2>
            <MonthYearPicker year={cursor.year} month={cursor.month} today={today} onChange={goTo} />
          </h2>
          <button type="button" className="btn-outline px-2 py-1" aria-label={SCHEDULE_TEXT.nextMonth} onClick={() => moveMonth(1)}>
            <i className="ri-arrow-right-s-line" aria-hidden="true" />
          </button>
          <button type="button" className="btn-ghost px-2 py-1 text-[12px]" onClick={goThisMonth}>
            {SCHEDULE_TEXT.thisMonth}
          </button>
        </div>
        {canAdd && (
          <button type="button" className="btn-primary" onClick={() => openAdd(today)}>
            <i className="ri-add-line" aria-hidden="true" /> {PROJECT_CALENDAR_TEXT.add}
          </button>
        )}
      </div>

      <ul aria-label={PROJECT_CALENDAR_TEXT.legendLabel} className="flex flex-wrap items-center gap-3 text-[11.5px] text-foreground-600">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-emerald-500" aria-hidden="true" />{PROJECT_CALENDAR_TEXT.legendEvent}</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border-l-[3px] border-l-primary-500 bg-background-200" aria-hidden="true" />{PROJECT_CALENDAR_TEXT.legendTask}</li>
      </ul>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}

      {list.phase === "loading" && <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{SCHEDULE_TEXT.loading}</p>}
      {list.phase === "error" && (
        <EmptyState
          tone="danger"
          icon="ri-error-warning-line"
          title={PROJECT_CALENDAR_TEXT.loadFailed}
          description={list.message}
          action={<button type="button" className="btn-outline" onClick={() => { setList({ phase: "loading" }); load(); }}>{SCHEDULE_TEXT.retry}</button>}
        />
      )}
      {list.phase === "ready" && (
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-background-200 bg-background-100 text-center text-[11px] font-medium text-foreground-600">
            {mondayFirst().map((weekday) => <div key={weekday} className="py-1.5">{weekday}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {grid.cells.map((date) => {
              const items = byDate.get(date) ?? [];
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={formatLabel(SCHEDULE_TEXT.openDay, { date })}
                  aria-haspopup="dialog"
                  aria-current={date === today ? "date" : undefined}
                  onClick={() => setOpenDay(date)}
                  className={`min-h-[96px] cursor-pointer border-b border-r border-background-200 p-1 text-left align-top hover:bg-background-100 ${inMonth(date) ? "" : "bg-background-100/60 text-foreground-400"}`}
                >
                  <span className={`text-[11px] ${date === today ? "rounded bg-primary-500 px-1 text-background-50" : ""}`}>{Number(date.slice(8, 10))}</span>
                  <ul className="mt-0.5 space-y-0.5">
                    {items.slice(0, MAX_IN_CELL).map((item) => (
                      <li key={`${item.source}-${item.id}`} className={`truncate rounded px-1 text-[10.5px] ${chipOf(item)}`}>
                        {item.title}
                      </li>
                    ))}
                    {items.length > MAX_IN_CELL && <li className="px-1 text-[10px] text-foreground-500">{formatLabel(SCHEDULE_TEXT.more, { count: items.length - MAX_IN_CELL })}</li>}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {openDay && (
        <Modal open title={formatLabel(PROJECT_CALENDAR_TEXT.dayTitle, { date: openDay })} onClose={() => setOpenDay(null)} width="max-w-md">
          <div className="space-y-3">
            {canAdd && <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => openAdd(openDay)}>
                <i className="ri-add-line" aria-hidden="true" /> {PROJECT_CALENDAR_TEXT.add}
              </button>
              <button type="button" className="btn-outline" onClick={() => void openAddTask(openDay)}>
                <i className="ri-add-line" aria-hidden="true" /> 업무 추가
              </button>
            </div>}
            {dayItems.length === 0 ? (
              <p className="text-[12.5px] text-foreground-500">{PROJECT_CALENDAR_TEXT.dayEmpty}</p>
            ) : (
              <ul className="space-y-1.5">
                {dayItems.map((item) => (
                  <li key={`${item.source}-${item.id}`} className={`rounded-md px-2.5 py-1.5 text-[12.5px] ${chipOf(item)}`}>
                    {item.source === "task" ? (
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 text-left hover:underline"
                        aria-label={formatLabel(PROJECT_CALENDAR_TEXT.openTask, { title: item.title })}
                        onClick={() => openTask(item.id)}
                      >
                        <span className="truncate font-medium">{item.title}</span>
                        <span className="shrink-0 text-[11px]">{periodText(item)}</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{item.title}</span>
                        <span className="shrink-0 text-[11px]">{periodText(item)}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {dayItems.some((item) => item.source === "event") && <p className="text-[11px] text-foreground-500">{PROJECT_CALENDAR_TEXT.noEdit}</p>}
          </div>
        </Modal>
      )}

      {eventDate && (
        <ServerScheduleDialog
          mode="create"
          title={PROJECT_CALENDAR_TEXT.addTitle}
          withMemo={false}
          initial={emptyEventForm(eventDate)}
          submitting={eventBusy}
          error={eventError}
          onClose={() => setEventDate(null)}
          onSubmit={(input) => void submitEvent(input)}
        />
      )}

      {taskFormDate && taskContext.phase === "ready" && (
        <WbsTaskFormDialog
          target={{ kind: "createTask", phaseId: null }}
          phases={[]}
          members={taskContext.members}
          viewer={wbsViewerOf({ members: taskContext.members, permissions: taskContext.permissions, userId, readOnly })}
          initialDates={{ startDate: taskFormDate, endDate: taskFormDate }}
          submitting={taskBusy}
          error={taskError}
          onClose={() => setTaskFormDate(null)}
          onSubmit={(input) => void submitTask(input)}
        />
      )}

      {taskId !== null && taskContext.phase === "ready" && (
        <ServerTaskDetailDialog
          projectId={projectId}
          taskId={taskId}
          viewer={wbsViewerOf({ members: taskContext.members, permissions: taskContext.permissions, userId, readOnly })}
          members={taskContext.members}
          onClose={() => setTaskId(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}
