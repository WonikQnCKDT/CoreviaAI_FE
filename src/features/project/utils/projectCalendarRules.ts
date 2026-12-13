import type { ApiFailure } from "@/shared/api/client";
import type { ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { PROJECT_CALENDAR_TEXT } from "@/features/project/i18n/ko";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { coveredDates, kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { addDays, monthMatrix } from "@/utils/date";

/**
 * 프로젝트 캘린더 규칙(FR-PRJ-06). 날짜는 서버와 같은 한국 날짜(Asia/Seoul) 기준이다.
 */

/** 그 달을 그리는 6주(월요일 시작)와 조회 범위 [from, to) */
export const calendarGrid = function (year: number, month: number) {
  const cells = monthMatrix(year, month + 1);
  const firstDate = cells[0];
  const nextDate = addDays(cells[cells.length - 1], 1);
  return { cells, firstDate, nextDate, from: kstDayStart(firstDate), to: kstDayStart(nextDate) };
};

/** 날짜별 항목. 여러 날에 걸친 항목은 걸친 날마다 넣는다(범위 밖 날짜는 뺀다) */
export const itemsByDate = function (items: readonly ProjectCalendarItem[], firstDate: string, nextDate: string): Map<string, ProjectCalendarItem[]> {
  const map = new Map<string, ProjectCalendarItem[]>();
  items.forEach((item) => {
    coveredDates(item, firstDate, nextDate).forEach((date) => map.set(date, [...(map.get(date) ?? []), item]));
  });
  return map;
};

/**
 * 업무별 색 번호(0 ~ colorCount-1). 시작 순서로 보면서 기간이 겹치는 업무가 쓰지 않은 색을 고른다.
 * 그래서 같은 날 보이는 업무끼리는 색 수만큼까지 서로 다르다. 다 쓰였으면 겹치는 업무 중 가장 적게 쓴 색.
 * 같은 응답이면 결과가 같다(정렬 기준: 시작, 종료, 번호).
 */
export const taskColorIndexes = function (items: readonly ProjectCalendarItem[], colorCount: number): Map<number, number> {
  const tasks = items
    .filter((item) => item.source === "task")
    .map((item) => ({ id: item.id, start: Date.parse(item.startAt), end: Date.parse(item.endAt) }))
    .sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id);
  const colors = new Map<number, number>();
  const placed: { start: number; end: number; color: number }[] = [];
  tasks.forEach((task) => {
    if (colors.has(task.id)) return;
    const used = placed.filter((p) => p.start < task.end && p.end > task.start).map((p) => p.color);
    let color = Array.from({ length: colorCount }, (_, i) => i).find((i) => !used.includes(i));
    if (color === undefined) {
      const count = (i: number) => used.filter((c) => c === i).length;
      color = Array.from({ length: colorCount }, (_, i) => i).reduce((best, i) => (count(i) < count(best) ? i : best), 0);
    }
    colors.set(task.id, color);
    placed.push({ start: task.start, end: task.end, color });
  });
  return colors;
};

export type ProjectCalendarFailureView = {
  message: string;
  /** 화면 전체를 이 상태로 바꿔야 하는지(기능 꺼짐·프로젝트 없음) */
  blocked: boolean;
};

/** 실패를 화면 문구로. 취소한 요청은 null(아무것도 보여 주지 않는다) */
export const interpretProjectCalendarFailure = function (failure: ApiFailure): ProjectCalendarFailureView | null {
  if (failure.kind === "aborted") return null;
  if (failure.kind === "network") return { message: SCHEDULE_TEXT.network, blocked: false };
  if (failure.kind === "timeout") return { message: SCHEDULE_TEXT.timeout, blocked: false };
  const { status, code } = failure;
  if (status === 404) return { message: code === "FEATURE_DISABLED" ? PROJECT_CALENDAR_TEXT.disabled : PROJECT_CALENDAR_TEXT.notFound, blocked: true };
  if (status === 409 && code === "PROJECT_ARCHIVED_READ_ONLY") return { message: PROJECT_CALENDAR_TEXT.archived, blocked: false };
  if (status === 400) return { message: code === "INVALID_QUERY_RANGE" ? PROJECT_CALENDAR_TEXT.rangeInvalid : failure.message || SCHEDULE_TEXT.invalid, blocked: false };
  if (status >= 500) return { message: SCHEDULE_TEXT.serverError, blocked: false };
  return { message: failure.message || SCHEDULE_TEXT.unknown, blocked: false };
};
