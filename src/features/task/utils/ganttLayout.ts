import { addDays, diffDays, parseDate } from "@/utils/date";
import type { GanttViewMode } from "@/features/task/components/GanttToolbar";

/**
 * 간트 차트 배치 계산(FR-WBS-02). 날짜는 모두 YYYY-MM-DD(한국 날짜) 문자열이고, 요일·월 경계는 그 달력 날짜로 센다.
 */

/** 화면 양끝 여백(일) */
export const RANGE_PADDING_DAYS = 7;

export const isDay = (value: string | undefined | null): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** 월요일(같은 주의 시작) */
export const mondayOf = function (date: string): string {
  const weekday = parseDate(date).getDay();
  return addDays(date, -((weekday + 6) % 7));
};

export interface GanttRange {
  start: string;
  end: string;
  totalDays: number;
}

/** 그 달의 마지막 날 */
const monthEndOf = function (date: string): string {
  const d = parseDate(date);
  return addDays(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate());
};

/**
 * 표시 범위: 넘긴 날짜 중 가장 이른 날 - 여백 ~ 가장 늦은 날 + 여백. 시작은 월요일로 맞춘다(주 칸이 월~일).
 * - minDays: 화면 폭을 채울 최소 일수. 일·주 보기는 날짜가 짧아도 차트 오른쪽이 비지 않고 다음 달·다음 해까지 이어 보인다
 * - 월 보기는 화면을 채우려고 빈 달을 늘어놓지 않는다. 마지막 날짜가 든 달 뒤로 한 달만 더 보이고, 남는 폭은 빈 바탕으로 둔다
 * - 끝은 보기 단위의 끝에 맞춘다(주 보기는 일요일, 월 보기는 그 달 마지막 날)
 */
export const ganttRange = function (dates: (string | undefined | null)[], today: string, view: GanttViewMode = "day", minDays = 0): GanttRange {
  const days = [today, ...dates].filter(isDay).sort();
  const start = mondayOf(addDays(days[0], -RANGE_PADDING_DAYS));
  let end = addDays(days[days.length - 1], RANGE_PADDING_DAYS);
  if (view === "month") {
    end = monthEndOf(addDays(monthEndOf(end), 1));
    return { start, end, totalDays: diffDays(start, end) + 1 };
  }
  if (minDays > 0 && diffDays(start, end) + 1 < minDays) end = addDays(start, Math.ceil(minDays) - 1);
  if (view === "week") end = addDays(mondayOf(end), 6);
  return { start, end, totalDays: diffDays(start, end) + 1 };
};

/** 월 보기에서 달 안에 그을 주 구분선 위치(범위 시작에서 며칠째). 범위가 월요일에서 시작하므로 7일마다 월요일이다 */
export const weekLineOffsets = function (range: GanttRange): number[] {
  const offsets: number[] = [];
  for (let offset = 7; offset < range.totalDays; offset += 7) offsets.push(offset);
  return offsets;
};

export interface HeaderCell {
  key: string;
  /** 범위 시작에서 며칠째부터 */
  offset: number;
  days: number;
  kind: "yearMonth" | "year" | "month" | "day" | "week";
  year: number;
  month: number;
  day: number;
  /** 주 칸만: 끝날(일) */
  endDay?: number;
  weekend?: boolean;
}

/** 달력 단위로 범위를 자른다(달 또는 해) */
const spans = function (range: GanttRange, unit: "month" | "year"): HeaderCell[] {
  const cells: HeaderCell[] = [];
  let cursor = range.start;
  while (cursor <= range.end) {
    const date = parseDate(cursor);
    const next =
      unit === "month"
        ? addDays(cursor, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() - date.getDate() + 1)
        : addDays(cursor, diffDays(cursor, `${date.getFullYear() + 1}-01-01`));
    const last = next > range.end ? range.end : addDays(next, -1);
    cells.push({
      key: `${unit}-${cursor}`,
      offset: diffDays(range.start, cursor),
      days: diffDays(cursor, last) + 1,
      kind: unit === "month" ? "yearMonth" : "year",
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
    });
    cursor = next;
  }
  return cells;
};

/** 머리 두 줄. 일·주 보기: 위 연·월 / 아래 일 또는 주(월~일). 월 보기: 위 연 / 아래 월 */
export const headerRows = function (range: GanttRange, view: GanttViewMode): { top: HeaderCell[]; bottom: HeaderCell[] } {
  if (view === "month") return { top: spans(range, "year"), bottom: spans(range, "month").map((cell) => ({ ...cell, kind: "month" })) };
  const top = spans(range, "month");
  const bottom: HeaderCell[] = [];
  const step = view === "day" ? 1 : 7;
  for (let offset = 0; offset < range.totalDays; offset += step) {
    const start = addDays(range.start, offset);
    const days = Math.min(step, range.totalDays - offset);
    const date = parseDate(start);
    const weekday = date.getDay();
    bottom.push({
      key: `${view}-${start}`,
      offset,
      days,
      kind: view === "day" ? "day" : "week",
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      endDay: view === "week" ? parseDate(addDays(start, days - 1)).getDate() : undefined,
      weekend: view === "day" && (weekday === 0 || weekday === 6),
    });
  }
  return { top, bottom };
};

/** 종료일이 지난 날 수. 지연이 아니거나 종료일이 오늘 이후면 0 */
export const lateDays = function (end: string | undefined, today: string, late: boolean | undefined): number {
  if (!late || !isDay(end) || end >= today) return 0;
  return diffDays(end, today);
};

interface SpanRow {
  key: string;
  type: "stage" | "task";
  /** 업무 줄만: 속한 단계 줄의 key. 단계가 없으면 비움 */
  stageKey?: string;
  start?: string;
  end?: string;
}

/** 단계마다 그 단계 업무들의 기간(가장 이른 시작 ~ 가장 늦은 종료). 날짜가 있는 업무가 없으면 없음 */
export const stageSpans = function (rows: readonly SpanRow[]): Map<string, { start: string; end: string }> {
  const result = new Map<string, { start: string; end: string }>();
  rows.forEach((row) => {
    if (row.type !== "task" || !row.stageKey || !isDay(row.start) || !isDay(row.end)) return;
    const prev = result.get(row.stageKey);
    result.set(row.stageKey, {
      start: prev && prev.start < row.start ? prev.start : row.start,
      end: prev && prev.end > row.end ? prev.end : row.end,
    });
  });
  return result;
};

/** 접힌 단계에 속한 업무 줄을 뺀 줄 목록. 단계 줄과 단계 없는 업무는 늘 보인다 */
export const visibleRows = function <T extends SpanRow>(rows: readonly T[], collapsed: ReadonlySet<string>): T[] {
  return rows.filter((row) => row.type === "stage" || !row.stageKey || !collapsed.has(row.stageKey));
};
