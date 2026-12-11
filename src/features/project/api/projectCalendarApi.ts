import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 캘린더 API(FR-PRJ-06, BE ProjectCalendarController).
 * - GET  /api/projects/{projectId}/calendar?from&to — [from, to)와 겹치는 직접 등록 일정(EVENT)과 업무 기간(TASK). 366일 이내
 * - POST /api/projects/{projectId}/calendar/events — 일정 등록. 수정·삭제는 권한 정책이 정해질 때까지 없다
 * 기능이 꺼진 프로젝트는 404 FEATURE_DISABLED, 볼 수 없는 프로젝트는 404 PROJECT_NOT_FOUND.
 */

interface ProjectCalendarItemDto {
  source: string;
  id: number;
  title: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
}

export type ProjectCalendarSource = "event" | "task";

export interface ProjectCalendarItem {
  source: ProjectCalendarSource;
  id: number;
  title: string;
  /** UTC ISO. 종일 항목은 한국 날짜 00:00 */
  startAt: string;
  /** UTC ISO, 배타적(종일이면 마지막 날의 다음 날 00:00) */
  endAt: string;
  allDay: boolean;
}

export interface ProjectEventInput {
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
}

const SOURCE_FROM_DTO: Record<string, ProjectCalendarSource> = { EVENT: "event", TASK: "task" };

const isInstant = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

/** 모르는 출처·잘못된 시각은 버린다(화면이 그릴 수 없는 값) */
export const toProjectCalendarItem = function (dto: ProjectCalendarItemDto | null | undefined): ProjectCalendarItem | null {
  if (!dto || typeof dto.source !== "string" || !Object.hasOwn(SOURCE_FROM_DTO, dto.source)) return null;
  if (!Number.isInteger(dto.id) || dto.id < 1 || !isInstant(dto.startAt) || !isInstant(dto.endAt)) return null;
  return { source: SOURCE_FROM_DTO[dto.source], id: dto.id, title: typeof dto.title === "string" ? dto.title : "", startAt: dto.startAt, endAt: dto.endAt, allDay: dto.allDay === true };
};

const malformed = (): ApiResult<never> => ({ ok: false, failure: { kind: "http", status: 502, code: null, message: "" } });

export const fetchProjectCalendar = async function ({ projectId, from, to, signal }: { projectId: number; from: string; to: string; signal?: AbortSignal }): Promise<ApiResult<ProjectCalendarItem[]>> {
  const params = new URLSearchParams({ from, to });
  const result = await apiRequest<ProjectCalendarItemDto[]>({ path: `/projects/${projectId}/calendar?${params.toString()}`, signal });
  if (result.ok === false) return result;
  if (!Array.isArray(result.data)) return malformed();
  return { ok: true, data: result.data.map(toProjectCalendarItem).filter((item): item is ProjectCalendarItem => item !== null) };
};

export const createProjectCalendarEvent = async function ({ projectId, input, signal }: { projectId: number; input: ProjectEventInput; signal?: AbortSignal }): Promise<ApiResult<ProjectCalendarItem>> {
  const body = { title: input.title.trim(), startAt: input.startAt, endAt: input.endAt, allDay: input.allDay };
  const result = await apiRequest<ProjectCalendarItemDto>({ method: "POST", path: `/projects/${projectId}/calendar/events`, body, signal });
  if (result.ok === false) return result;
  const item = toProjectCalendarItem(result.data);
  return item ? { ok: true, data: item } : malformed();
};
