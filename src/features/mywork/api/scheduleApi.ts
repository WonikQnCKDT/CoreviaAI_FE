import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 06-2. 개인 일정·업무일지 (API) — 내 일정(FR-PSN-02, SCRUM-120), 업무일지(FR-PSN-03, SCRUM-121).
 * 기준: Confluence 06-2 v6, BE develop 50f96d2 (PersonalScheduleController·CalendarController·WorklogController·WorklogTaskController).
 * 모두 본인 것만 다룬다. 소유자는 서버가 세션으로 정하고 FE는 사용자 ID를 보내지 않는다.
 */

/* ===== 서버 DTO ===== */

interface ScheduleDto {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  memo: string | null;
}

interface SchedulePageDto {
  items: ScheduleDto[] | null;
  page: number;
  size: number;
  hasNext: boolean;
}

interface CalendarItemDto {
  id: number;
  source: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  projectId: number | null;
  taskStatus: string | null;
  progress: number | null;
  spentMinutes: number | null;
}

interface CalendarPageDto {
  items: CalendarItemDto[] | null;
  hasNext: boolean;
}

interface WorklogDto {
  logDate: string;
  content: string | null;
  projectId?: number | null;
}

interface WorklogTaskDto {
  id: number;
  taskId: number;
  logDate: string;
  content: string | null;
  progress: number;
  spentMinutes: number;
  completed: boolean;
  version: number;
}

interface WorklogTaskPageDto {
  items: WorklogTaskDto[] | null;
  hasNext: boolean;
}

/* ===== 화면 모델 ===== */

export interface PersonalEvent {
  id: number;
  title: string;
  /** UTC ISO 시각 */
  startAt: string;
  endAt: string;
  allDay: boolean;
  memo: string;
}

export type CalendarTaskStatus = "todo" | "progress" | "review" | "done";

/** 캘린더의 담당 업무(종일 항목: 한국 날짜 시작일 00:00 ~ 종료일 다음 날 00:00) */
export interface CalendarTask {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  projectId: number;
  status: CalendarTaskStatus;
  progress: number;
  spentMinutes: number;
}

/** 캘린더의 프로젝트 항목 종류. TASK는 담당 업무 기간, MILESTONE은 목표일 하루, MEETING은 회의 시각 한 점 */
export type ProjectItemSource = "TASK" | "MILESTONE" | "MEETING";

/** 캘린더에 그리는 프로젝트 항목(업무·마일스톤·회의). 업무 상태·진척률은 TASK에만 있다 */
export interface CalendarProjectItem {
  id: number;
  source: ProjectItemSource;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  projectId: number;
  status: CalendarTaskStatus | null;
  progress: number;
  spentMinutes: number;
}

export interface Worklog {
  logDate: string;
  content: string;
  /** null이면 개인 일지, 양수면 해당 프로젝트 노트 */
  projectId: number | null;
}

export interface WorklogTaskEntry {
  taskId: number;
  content: string;
  progress: number;
  spentMinutes: number;
  completed: boolean;
  /** 연결 기록 version(새 기록은 0) */
  version: number;
}

/* ===== 변환 ===== */

const STATUS_FROM_DTO: Record<string, CalendarTaskStatus> = { TODO: "todo", IN_PROGRESS: "progress", REVIEW: "review", DONE: "done" };
/** offset 페이지를 끝까지 받을 때의 상한(100 × 20 = 2,000건) */
const MAX_PAGES = 20;
const PAGE_SIZE = 100;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isInstant = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const positive = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;
const clamp = (value: unknown, max: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : 0);

const toEvent = (dto: ScheduleDto): PersonalEvent | null =>
  dto && positive(dto.id) && isInstant(dto.startAt) && isInstant(dto.endAt)
    ? { id: dto.id, title: text(dto.title), startAt: dto.startAt, endAt: dto.endAt, allDay: dto.allDay === true, memo: text(dto.memo) }
    : null;

const PROJECT_SOURCES: readonly string[] = ["TASK", "MILESTONE", "MEETING"];

/** 캘린더 항목 → 프로젝트 항목. 개인 일정(PERSONAL)이나 프로젝트 ID·기간이 없는 항목은 버린다 */
export const toCalendarItem = (dto: CalendarItemDto): CalendarProjectItem | null =>
  dto && PROJECT_SOURCES.includes(dto.source) && positive(dto.id) && positive(dto.projectId) && isInstant(dto.startAt) && isInstant(dto.endAt)
    ? {
        id: dto.id,
        source: dto.source as ProjectItemSource,
        title: text(dto.title),
        startAt: dto.startAt,
        endAt: dto.endAt,
        allDay: dto.allDay === true,
        projectId: dto.projectId,
        status: dto.source === "TASK" ? taskStatusOf(dto.taskStatus) : null,
        progress: clamp(dto.progress, 100),
        spentMinutes: clamp(dto.spentMinutes, Number.MAX_SAFE_INTEGER),
      }
    : null;

/** 담당 업무만 골라 업무일지 화면의 모델로 바꾼다 */
export const toCalendarTask = (dto: CalendarItemDto): CalendarTask | null => {
  const item = toCalendarItem(dto);
  return item && item.source === "TASK"
    ? { id: item.id, title: item.title, startAt: item.startAt, endAt: item.endAt, projectId: item.projectId, status: item.status ?? "todo", progress: item.progress, spentMinutes: item.spentMinutes }
    : null;
};

const taskStatusOf = (value: unknown): CalendarTaskStatus => (typeof value === "string" && Object.hasOwn(STATUS_FROM_DTO, value) ? STATUS_FROM_DTO[value] : "todo");

const toEntry = (dto: WorklogTaskDto): WorklogTaskEntry | null =>
  dto && positive(dto.taskId)
    ? {
        taskId: dto.taskId,
        content: text(dto.content),
        progress: clamp(dto.progress, 100),
        spentMinutes: clamp(dto.spentMinutes, 1440),
        completed: dto.completed === true,
        version: typeof dto.version === "number" && dto.version >= 0 ? dto.version : 0,
      }
    : null;

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

/** offset 페이지를 끝까지(상한까지) 이어 받는다 */
const collectPages = async function <D, T>(
  fetchPage: (page: number) => Promise<ApiResult<{ items: D[] | null; hasNext: boolean }>>,
  transform: (dto: D) => T | null,
): Promise<ApiResult<{ items: T[]; truncated: boolean }>> {
  const items: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(page);
    if (result.ok === false) return result;
    (Array.isArray(result.data?.items) ? result.data.items : []).forEach((dto) => {
      const item = transform(dto);
      if (item !== null) items.push(item);
    });
    if (!result.data?.hasNext) return { ok: true, data: { items, truncated: false } };
  }
  return { ok: true, data: { items, truncated: true } };
};

const query = (params: Record<string, string | number>) => new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
const enc = (value: string | number) => encodeURIComponent(String(value));

/* ===== 개인 일정 ===== */

/** GET /api/me/events — [from, to)와 겹치는 본인 일정(UTC 시각, 366일 이내) */
export const fetchEvents = function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }) {
  return collectPages(
    (page) => apiRequest<SchedulePageDto>({ path: `/me/events?${query({ from, to, page, size: PAGE_SIZE })}`, signal }),
    toEvent,
  );
};

/** GET /api/me/calendar — 본인이 볼 수 있는 프로젝트 항목(업무·마일스톤·회의). 개인 일정은 메모가 있는 /me/events로 받는다 */
export const fetchCalendarItems = function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }) {
  return collectPages(
    (page) => apiRequest<CalendarPageDto>({ path: `/me/calendar?${query({ from, to, page, size: PAGE_SIZE })}`, signal }),
    toCalendarItem,
  );
};

/** GET /api/me/calendar 중 담당 업무만(업무일지 화면) */
export const fetchCalendarTasks = function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }) {
  return collectPages(
    (page) => apiRequest<CalendarPageDto>({ path: `/me/calendar?${query({ from, to, page, size: PAGE_SIZE })}`, signal }),
    toCalendarTask,
  );
};

export interface EventInput {
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  memo: string;
}

const eventBody = (input: EventInput) => ({
  title: input.title.trim(),
  startAt: input.startAt,
  endAt: input.endAt,
  allDay: input.allDay,
  memo: input.memo.trim() || null,
});

/** POST /api/me/events (201) */
export const createEvent = async function ({ input, signal }: { input: EventInput; signal?: AbortSignal }) {
  const result = await apiRequest<ScheduleDto>({ method: "POST", path: "/me/events", body: eventBody(input), signal });
  return mapResult(result, (dto) => toEvent(dto));
};

/** PATCH /api/me/events/{eventId} — 보낸 값으로 덮어쓴다. 삭제 API는 없다(보류) */
export const updateEvent = async function ({ eventId, input, signal }: { eventId: number; input: EventInput; signal?: AbortSignal }) {
  const result = await apiRequest<ScheduleDto>({ method: "PATCH", path: `/me/events/${enc(eventId)}`, body: eventBody(input), signal });
  return mapResult(result, (dto) => toEvent(dto));
};

/**
 * DELETE /api/me/events/{eventId} — 06-2 명세에 없다(삭제 정책 보류, docs/backend-requests.md 14-1).
 * 데모 API만 받는다. 화면은 데모 모드에서만 이 함수를 쓴다(api 모드는 삭제 버튼을 꺼 둔다).
 */
export const deleteEvent = async function ({ eventId, signal }: { eventId: number; signal?: AbortSignal }) {
  const result = await apiRequest<null>({ method: "DELETE", path: `/me/events/${enc(eventId)}`, signal });
  return mapResult(result, () => null);
};

/* ===== 업무일지 ===== */

/** GET /api/me/worklogs?from&to — 저장한 날짜만, 날짜 오름차순 */
export const fetchWorklogDates = async function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }) {
  const result = await apiRequest<WorklogDto[]>({ path: `/me/worklogs?${query({ from, to })}`, signal });
  return mapResult(result, (list) => (Array.isArray(list) ? list : []).map((w) => text(w?.logDate)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
};

/** GET /api/me/worklogs?from&to — 저장한 날짜의 일지(본문 포함), 날짜 오름차순. 양끝 날짜 포함, 최대 366일 */
export const fetchWorklogs = async function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }): Promise<ApiResult<Worklog[]>> {
  const result = await apiRequest<WorklogDto[]>({ path: `/me/worklogs?${query({ from, to })}`, signal });
  return mapResult(result, (list) =>
    (Array.isArray(list) ? list : [])
      .map((w) => ({ logDate: text(w?.logDate), content: text(w?.content), projectId: positive(w?.projectId) ? w.projectId : null }))
      .filter((w) => /^\d{4}-\d{2}-\d{2}$/.test(w.logDate)),
  );
};

/** GET /api/me/worklogs/{logDate} — 그날 일지가 없으면 404를 빈 일지로 바꾼다 */
export const fetchWorklog = async function ({ logDate, signal }: { logDate: string; signal?: AbortSignal }): Promise<ApiResult<Worklog>> {
  const result = await apiRequest<WorklogDto>({ path: `/me/worklogs/${enc(logDate)}`, signal });
  if (result.ok === false && result.failure.kind === "http" && result.failure.status === 404) return { ok: true, data: { logDate, content: "", projectId: null } };
  return mapResult(result, (dto) => ({ logDate, content: text(dto?.content), projectId: positive(dto?.projectId) ? dto.projectId : null }));
};

/** PUT /api/me/worklogs/{logDate} — 없으면 만들고 있으면 덮어쓴다(같은 내용 재전송은 변화 없음) */
export const saveWorklog = async function ({ logDate, content, projectId = null, signal }: { logDate: string; content: string; projectId?: number | null; signal?: AbortSignal }) {
  const result = await apiRequest<WorklogDto>({ method: "PUT", path: `/me/worklogs/${enc(logDate)}`, body: { content, projectId }, signal });
  return mapResult(result, (dto) => ({ logDate, content: text(dto?.content), projectId: positive(dto?.projectId) ? dto.projectId : null }));
};

/** GET /api/projects/{projectId}/worklog-notes?from&to — 해당 프로젝트 PM 전용. 개인 일지 원문은 포함하지 않는다. */
export interface ProjectWorklog {
  userId: number;
  logDate: string;
  content: string;
  updatedAt: string;
}

export const fetchProjectWorklogs = async function ({ projectId, from, to, signal }: { projectId: number; from: string; to: string; signal?: AbortSignal }): Promise<ApiResult<ProjectWorklog[]>> {
  const result = await apiRequest<{ userId: number; logDate: string; content: string | null; updatedAt: string }[]>({
    path: `/projects/${enc(projectId)}/worklog-notes?${query({ from, to })}`,
    signal,
  });
  return mapResult(result, (items) => (Array.isArray(items) ? items : []).filter((item) => item && positive(item.userId) && /^\d{4}-\d{2}-\d{2}$/.test(text(item.logDate)))
    .map((item) => ({ userId: item.userId, logDate: item.logDate, content: text(item.content), updatedAt: text(item.updatedAt) })));
};

/** GET /api/me/worklogs/{date}/tasks — 그날 본인의 업무별 기록 */
export const fetchWorklogTasks = function ({ logDate, signal }: { logDate: string; signal?: AbortSignal }) {
  return collectPages(
    (page) => apiRequest<WorklogTaskPageDto>({ path: `/me/worklogs/${enc(logDate)}/tasks?${query({ page, size: PAGE_SIZE })}`, signal }),
    toEntry,
  );
};

export interface WorklogTaskInput {
  projectId: number;
  content: string;
  progress: number;
  spentMinutes: number;
  completed: boolean;
  /** 업무 version(업무 상세에서 저장 직전에 받는다) */
  taskVersion: number;
  /** 연결 기록 version(새 기록은 0) */
  version: number;
}

/** PUT /api/me/worklogs/{date}/tasks/{taskId} — 본인 담당 업무만. 진척률·완료가 업무에 반영된다 */
export const saveWorklogTask = async function ({ logDate, taskId, input, signal }: { logDate: string; taskId: number; input: WorklogTaskInput; signal?: AbortSignal }) {
  const result = await apiRequest<WorklogTaskDto>({
    method: "PUT",
    path: `/me/worklogs/${enc(logDate)}/tasks/${enc(taskId)}`,
    body: { ...input, content: input.content.trim() || null },
    signal,
  });
  return mapResult(result, (dto) => toEntry(dto));
};
