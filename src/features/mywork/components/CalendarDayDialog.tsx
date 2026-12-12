import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { fetchWorklog, type CalendarProjectItem, type PersonalEvent } from "@/features/mywork/api/scheduleApi";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { projectItemLink } from "@/features/mywork/utils/calendarLinks";
import { kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate, weekdayOf } from "@/utils/date";
import { projectColor, projectColorKeyOf } from "@/utils/ui";

export type DayItem =
  | { key: string; kind: "event"; event: PersonalEvent }
  | { key: string; kind: "project"; item: CalendarProjectItem }
  | { key: string; kind: "todo"; todo: TodoItem };

type WorklogState = { phase: "none" } | { phase: "loading" } | { phase: "failed" } | { phase: "ready"; preview: string };

/** 업무일지 미리보기는 Markdown 기호를 걷어 낸 앞부분만 글자 그대로 보인다(HTML로 해석하지 않는다) */
const PREVIEW_MAX = 80;
const previewOf = (markdown: string) => {
  const plain = markdown.replace(/[#>*_`~[\]()-]+/g, " ").replace(/\s+/g, " ").trim();
  return plain.length > PREVIEW_MAX ? `${plain.slice(0, PREVIEW_MAX)}…` : plain;
};

const badgeClass = (item: DayItem) =>
  item.kind === "project"
    ? `${projectColor(projectColorKeyOf(item.item.projectId)).border} ${projectColor(projectColorKeyOf(item.item.projectId)).chip}`
    : item.kind === "todo"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

interface Props {
  date: string;
  items: DayItem[];
  /** 그 날짜에 업무일지를 썼는지(/me/worklogs 날짜 목록) */
  hasWorklog: boolean;
  busy: boolean;
  canDeleteEvent: boolean;
  projectName: (projectId: number) => string;
  onClose: () => void;
  onAddEvent: () => void;
  onAddTodo: () => void;
  onEditEvent: (event: PersonalEvent) => void;
  onDeleteEvent: (event: PersonalEvent) => void;
  onEditTodo: (todo: TodoItem) => void;
  onDeleteTodo: (todo: TodoItem) => void;
  onOpenWorklog: (date: string) => void;
}

/**
 * 캘린더에서 고른 날의 항목 창(2026-12-09 결정).
 * 위에 일정·할 일 추가(그 날짜 기본값), 할 일·개인 일정은 수정·삭제, 담당 업무는 프로젝트로 이동만 둔다.
 * 아래 업무일지: 쓴 날은 미리보기와 열기, 안 쓴 날은 작성하기. 일반 노트 연결은 서버 API가 생길 때까지 비활성으로 안내만 한다
 * (작성·수정일을 일정 날짜로 쓰지 않는다).
 */
export default function CalendarDayDialog({ date, items, hasWorklog, busy, canDeleteEvent, projectName, onClose, onAddEvent, onAddTodo, onEditEvent, onDeleteEvent, onEditTodo, onDeleteTodo, onOpenWorklog }: Props) {
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [worklog, setWorklog] = useState<WorklogState>({ phase: "none" });

  useEffect(() => {
    if (!hasWorklog) {
      setWorklog({ phase: "none" });
      return;
    }
    const controller = new AbortController();
    setWorklog({ phase: "loading" });
    void fetchWorklog({ logDate: date, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setWorklog(result.ok === true ? { phase: "ready", preview: previewOf(result.data.content) } : { phase: "failed" });
    });
    return () => controller.abort();
  }, [date, hasWorklog]);

  const rowButton = "btn-ghost px-2 py-0.5 text-[12px]";

  return (
    <Modal open title={formatLabel(SCHEDULE_TEXT.dayDialogTitle, { date: formatDate(date), weekday: weekdayOf(date) })} onClose={onClose} width="max-w-xl">
      <div className="space-y-3">
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onAddEvent}>
            <i className="ri-calendar-event-line" aria-hidden="true" /> {SCHEDULE_TEXT.add}
          </button>
          <button type="button" className="btn-primary" onClick={onAddTodo}>
            <i className="ri-add-line" aria-hidden="true" /> {SCHEDULE_TEXT.addTodo}
          </button>
        </div>

        {items.length === 0 ? (
          <p className="rounded-md bg-background-100 px-3 py-4 text-center text-[12.5px] text-foreground-500">{SCHEDULE_TEXT.dayEmpty}</p>
        ) : (
          <ul className="divide-y divide-background-200 rounded-lg border border-background-200">
            {items.map((item) => (
              <li key={item.key} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[12.5px]">
                <Badge className={badgeClass(item)}>{item.kind === "project" ? SCHEDULE_TEXT.task : item.kind === "todo" ? SCHEDULE_TEXT.todo : SCHEDULE_TEXT.personal}</Badge>
                {item.kind === "todo" && (
                  <>
                    <span className="min-w-0 flex-1 break-words text-foreground-900">{item.todo.title}</span>
                    <button type="button" className={rowButton} disabled={busy} aria-label={`${SCHEDULE_TEXT.editTodo}: ${item.todo.title}`} onClick={() => onEditTodo(item.todo)}>
                      {SCHEDULE_TEXT.edit}
                    </button>
                    <button type="button" className={`${rowButton} text-rose-600`} disabled={busy} aria-label={`${SCHEDULE_TEXT.deleteTodo}: ${item.todo.title}`} onClick={() => onDeleteTodo(item.todo)}>
                      {SCHEDULE_TEXT.remove}
                    </button>
                  </>
                )}
                {item.kind === "event" && (
                  <>
                    <span className="min-w-0 flex-1 break-words text-foreground-900">
                      {item.event.allDay ? SCHEDULE_TEXT.allDayBadge : kstTimeOf(item.event.startAt)} {item.event.title}
                    </span>
                    <button type="button" className={rowButton} disabled={busy} aria-label={`${SCHEDULE_TEXT.edit}: ${item.event.title}`} onClick={() => onEditEvent(item.event)}>
                      {SCHEDULE_TEXT.edit}
                    </button>
                    <button
                      type="button"
                      className={`${rowButton} text-rose-600`}
                      disabled={busy || !canDeleteEvent}
                      title={canDeleteEvent ? undefined : SCHEDULE_TEXT.noDelete}
                      aria-label={`${SCHEDULE_TEXT.delete}: ${item.event.title}`}
                      onClick={() => onDeleteEvent(item.event)}
                    >
                      {SCHEDULE_TEXT.remove}
                    </button>
                    {item.event.memo && <span className="w-full whitespace-pre-wrap pl-1 text-[11.5px] text-foreground-500">{item.event.memo}</span>}
                  </>
                )}
                {item.kind === "project" && (
                  <>
                    <span className="min-w-0 flex-1 break-words text-foreground-900">
                      {item.item.title}
                      <span className="ml-1.5 text-[11.5px] text-foreground-500">{projectName(item.item.projectId)}</span>
                    </span>
                    {item.item.source === "TASK" && item.item.status && <StatusBadge status={item.item.status} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[item.item.status])} />}
                    <Link className={rowButton} to={projectItemLink(item.item)} aria-label={`${SCHEDULE_TEXT.goProject}: ${item.item.title}`}>
                      {SCHEDULE_TEXT.goProject}
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {!canDeleteEvent && items.some((item) => item.kind === "event") && <p className="text-[11px] text-foreground-500">{SCHEDULE_TEXT.noDelete}</p>}

        <section aria-label={SCHEDULE_TEXT.worklog} className="flex flex-wrap items-center gap-2 border-t border-background-200 pt-3 text-[12.5px]">
          <i className="ri-sticky-note-line text-amber-600" aria-hidden="true" />
          <span className="font-semibold text-foreground-900">{SCHEDULE_TEXT.worklog}</span>
          <span className="min-w-0 flex-1 truncate text-foreground-600">
            {worklog.phase === "none" && SCHEDULE_TEXT.worklogEmpty}
            {worklog.phase === "loading" && SCHEDULE_TEXT.worklogLoading}
            {worklog.phase === "failed" && SCHEDULE_TEXT.worklogFailed}
            {worklog.phase === "ready" && worklog.preview}
          </span>
          <button type="button" className="btn-outline px-2.5 py-1 text-[12px]" onClick={() => onOpenWorklog(date)}>
            {hasWorklog ? SCHEDULE_TEXT.worklogOpen : SCHEDULE_TEXT.worklogWrite}
          </button>
        </section>

        {/* 일반 노트 연결(FR-PSN-02): 노트에 날짜를 저장하는 서버 API가 없어 두 모드 모두 비활성 + 안내 */}
        <section aria-label={SCHEDULE_TEXT.noteLinkTitle} className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <i className="ri-file-text-line text-foreground-500" aria-hidden="true" />
          <span className="font-semibold text-foreground-900">{SCHEDULE_TEXT.noteLinkTitle}</span>
          <span id="calendar-note-link-pending" className="min-w-0 flex-1 text-foreground-600">
            {SCHEDULE_TEXT.noteLinkPending}
          </span>
          <button type="button" className="btn-outline px-2.5 py-1 text-[12px]" disabled aria-describedby="calendar-note-link-pending">
            <i className="ri-link" aria-hidden="true" /> {SCHEDULE_TEXT.noteLinkAdd}
          </button>
        </section>
      </div>
    </Modal>
  );
}
