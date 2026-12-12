import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { everyOrNull, fail, isRecord, nextId, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 프로젝트 캘린더 API(FR-PRJ-06) — BE ProjectCalendarController·ProjectCalendarService와 같은 규칙.
 * - GET  /projects/{id}/calendar?from&to: [from, to)와 겹치는 직접 등록 일정(EVENT)과 업무 기간(TASK, 한국 날짜 종일)
 * - POST /projects/{id}/calendar/events: CALENDAR_EDIT 권한이 있으면 등록(없으면 403, 보관된 프로젝트는 409). 수정·삭제는 없다
 * - POST /projects/{id}/calendar/tasks(업무 등록)는 WBS 규칙을 함께 쓰므로 projects.ts가 처리한다
 * 볼 수 없는 프로젝트는 404 PROJECT_NOT_FOUND, 기능이 꺼지면 404 FEATURE_DISABLED(일정은 남긴다).
 */

export const DEMO_PROJECT_CALENDAR_STORAGE_KEY = "coreviaai-demo-api-project-calendar-v1";

const TITLE_MAX = 200;
const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/;

interface StoredEvent {
  id: number;
  /** 데모 프로젝트 ID(p1 등) */
  projectId: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  createdBy: string;
}

interface CalendarData {
  events: StoredEvent[];
}

/** BE Instant처럼 시각대(Z 또는 ±hh:mm)가 있는 ISO 8601만 받는다 */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
const isInstantText = (value: unknown): value is string => typeof value === "string" && ISO_INSTANT.test(value) && !Number.isNaN(Date.parse(value));
const isDateText = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const parse = (raw: unknown): CalendarData | null => {
  if (!isRecord(raw)) return null;
  const events = everyOrNull<StoredEvent>(
    raw.events,
    (e) => isRecord(e) && Number.isInteger(e.id) && typeof e.projectId === "string" && typeof e.title === "string" && isInstantText(e.startAt) && isInstantText(e.endAt),
  );
  return events ? { events } : null;
};

/** 한국 날짜 00:00(+09:00) → UTC ISO */
const kstDayStart = (date: string) => new Date(`${date}T00:00:00+09:00`).toISOString();
const addDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

const itemDto = (source: "EVENT" | "TASK", id: number, title: string, startAt: string, endAt: string, allDay: boolean) => ({ source, id, title, startAt, endAt, allDay });

export const createProjectCalendarHandler = function (context: DemoContext): DemoHandler {
  const store = storedData<CalendarData>(context.storage, DEMO_PROJECT_CALENDAR_STORAGE_KEY, parse, () => ({ events: [] }));

  const projectOf = (state: DemoState, rawProjectId: string): Project | DemoResult => {
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const projectId = fromDemoNumber("project", number);
    const project = state.projects.find((p) => p.id === projectId);
    if (!project || !canSeeDemoProject(context, state, project, state.currentUserId)) return fail(404, DEMO_TEXT.projectNotFound, "PROJECT_NOT_FOUND");
    if (!effectiveFeatures(project).includes("calendar")) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
    return project;
  };

  const list = (state: DemoState, project: Project, query: URLSearchParams): DemoResult => {
    const from = query.get("from");
    const to = query.get("to");
    if (!isInstantText(from) || !isInstantText(to)) return fail(400, DEMO_TEXT.invalidRequest);
    const fromMs = Date.parse(from);
    const toMs = Date.parse(to);
    if (fromMs >= toMs || toMs - fromMs > MAX_RANGE_DAYS * DAY_MS) return fail(400, DEMO_TEXT.invalidQueryRange, "INVALID_QUERY_RANGE");
    const overlaps = (startAt: string, endAt: string) => Date.parse(startAt) < toMs && Date.parse(endAt) > fromMs;

    const events = store
      .read()
      .events.filter((e) => e.projectId === project.id && overlaps(e.startAt, e.endAt))
      .map((e) => itemDto("EVENT", e.id, e.title, e.startAt, e.endAt, e.allDay));
    // 업무 기간: 시작일 00:00 ~ 종료일 다음 날 00:00(한국 날짜). 기간이 없는 업무·개인 업무는 뺀다
    const tasks = state.tasks
      .filter((t) => t.projectId === project.id && !t.personal && isDateText(t.startDate) && isDateText(t.endDate) && t.startDate <= t.endDate)
      .map((t) => itemDto("TASK", toDemoNumber("task", t.id), t.name, kstDayStart(t.startDate), kstDayStart(addDay(t.endDate)), true))
      .filter((item) => overlaps(item.startAt, item.endAt));
    const items = [...events, ...tasks].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.source.localeCompare(b.source) || a.id - b.id);
    return ok(items);
  };

  const create = (state: DemoState, project: Project, body: Record<string, unknown> | null): DemoResult => {
    // BE ProjectCalendarService: 프로젝트 권한 표의 CALENDAR_EDIT(기본 PM 전체, 현업 담당자 없음, 개발자·QA 본인)
    const allowed = demoActionGate(context, { state, project, me: state.currentUserId }, "CALENDAR_EDIT");
    if (allowed.pass === false) return allowed.result;
    if (project.archivedAt) return fail(409, DEMO_TEXT.projectArchivedReadOnly, "PROJECT_ARCHIVED_READ_ONLY");
    if (!body) return fail(400, DEMO_TEXT.invalidRequest);
    const { title, startAt, endAt, allDay } = body;
    if (typeof title !== "string" || !title.trim() || title.length > TITLE_MAX || CONTROL_CHARS.test(title)) return fail(400, DEMO_TEXT.invalidRequest);
    if (!isInstantText(startAt) || !isInstantText(endAt)) return fail(400, DEMO_TEXT.invalidRequest);
    if (allDay !== undefined && allDay !== null && typeof allDay !== "boolean") return fail(400, DEMO_TEXT.invalidRequest);
    if (Date.parse(startAt) >= Date.parse(endAt)) return fail(400, DEMO_TEXT.invalidSchedulePeriod, "INVALID_SCHEDULE_PERIOD");
    const data = store.read();
    const event: StoredEvent = {
      id: nextId(data.events.map((e) => e.id)),
      projectId: project.id,
      title: title.trim(),
      startAt: new Date(startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
      allDay: allDay === true,
      createdBy: state.currentUserId,
    };
    if (!store.write({ events: [...data.events, event] })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(itemDto("EVENT", event.id, event.title, event.startAt, event.endAt, event.allDay));
  };

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/calendar(\/events)?$/.exec(url.pathname);
    if (!match) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const project = projectOf(state, match[1]);
    if (!("id" in project)) return project;
    if (match[2] === undefined) return method === "GET" ? list(state, project, url.searchParams) : fail(404, DEMO_TEXT.notFound);
    return method === "POST" ? create(state, project, body) : fail(404, DEMO_TEXT.notFound);
  };
};
