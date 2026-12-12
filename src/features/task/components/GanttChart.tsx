import { useEffect, useMemo, useRef } from "react";
import { addDays, diffDays, formatShort, parseDate } from "@/utils/date";
import { PROJECT_PROJECTDETAILGANTT_TEXT } from "@/features/project/i18n/literal/projectDetailGantt";
import { formatLabel } from "@/shared/i18n/store";
import type { GanttViewMode } from "@/features/task/components/GanttToolbar";

/**
 * 간트 차트 그리기(FR-WBS-02, 보기 전용). 데이터는 화면(데모 업무·서버 WBS)이 행으로 만들어 넘긴다.
 * 진척률·기간 변경은 WBS에서 하고, 간트는 받은 값을 그대로 보여 준다.
 */

export interface GanttChartRow {
  key: string;
  type: "stage" | "task";
  label: string;
  /** 0~100. 단계 행은 단계 진척률, 업무 행은 업무 진척률 */
  progress: number;
  /** 업무 행만. 날짜가 없으면 막대를 그리지 않는다 */
  start?: string;
  end?: string;
  indent?: 0 | 1;
  subLabel?: string;
  late?: boolean;
  done?: boolean;
  linked?: boolean;
  predecessorKeys?: string[];
  onOpen?: () => void;
}

export interface GanttChartMilestone {
  id: string;
  name: string;
  date: string;
}

/** 범례: 계획·진척·지연·마일스톤·오늘·선행 관계 */
export function GanttLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-foreground-600">
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded border border-primary-300 bg-primary-100" /> {PROJECT_PROJECTDETAILGANTT_TEXT.gyehoek}</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded bg-primary-500" /> {PROJECT_PROJECTDETAILGANTT_TEXT.jincheok}</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded bg-rose-400" /> {PROJECT_PROJECTDETAILGANTT_TEXT.jiyeon}</span>
      <span className="flex items-center gap-1.5"><i className="ri-flag-2-fill text-amber-500" /> {PROJECT_PROJECTDETAILGANTT_TEXT.mailseuton}</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-rose-500" /> {PROJECT_PROJECTDETAILGANTT_TEXT.oneul}</span>
      <span className="flex items-center gap-1.5"><i className="ri-link-m" /> {PROJECT_PROJECTDETAILGANTT_TEXT.seonhaengGwangye}</span>
    </div>
  );
}

const DAY_WIDTH: Record<GanttViewMode, number> = { day: 32, week: 12, month: 4 };
const ROW_HEIGHT = 38;
const STAGE_ROW_HEIGHT = 34;
const HEADER_HEIGHT = 44;
const NAME_COL_WIDTH = 300;
/** 화면 양끝 여백(일) */
const RANGE_PADDING_DAYS = 7;

const isDay = (value: string | undefined): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

interface Props {
  rows: GanttChartRow[];
  milestones: GanttChartMilestone[];
  /** 표시 범위를 정할 날짜(프로젝트 시작·종료 등). 업무·마일스톤·오늘 날짜도 함께 본다 */
  bounds: (string | undefined)[];
  today: string;
  view: GanttViewMode;
}

export default function GanttChart({ rows, milestones, bounds, today, view }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const days = [today, ...bounds, ...rows.flatMap((row) => [row.start, row.end]), ...milestones.map((m) => m.date)].filter(isDay).sort();
  const rangeStart = addDays(days[0], -RANGE_PADDING_DAYS);
  const rangeEnd = addDays(days[days.length - 1], RANGE_PADDING_DAYS);
  const totalDays = Math.max(diffDays(rangeStart, rangeEnd) + 1, 1);
  const dayWidth = DAY_WIDTH[view];
  const chartWidth = totalDays * dayWidth;
  const bodyHeight = rows.reduce((sum, row) => sum + (row.type === "stage" ? STAGE_ROW_HEIGHT : ROW_HEIGHT), 0);

  useEffect(() => {
    if (!scrollRef.current) return;
    const offset = diffDays(rangeStart, today) * dayWidth;
    scrollRef.current.scrollLeft = Math.max(offset - 240, 0);
  }, [rangeStart, today, dayWidth, view]);

  const headerCells = useMemo(() => {
    const cells: { label: string; width: number; start: string }[] = [];
    if (view === "day") {
      for (let i = 0; i < totalDays; i += 1) {
        const date = addDays(rangeStart, i);
        cells.push({ label: `${Number(date.split("-")[2])}`, width: dayWidth, start: date });
      }
      return cells;
    }
    if (view === "week") {
      for (let i = 0; i < totalDays; i += 7) {
        const date = addDays(rangeStart, i);
        const span = Math.min(7, totalDays - i);
        cells.push({ label: formatShort(date), width: dayWidth * span, start: date });
      }
      return cells;
    }
    let cursor = rangeStart;
    while (cursor <= rangeEnd) {
      const date = parseDate(cursor);
      const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      const remaining = daysInMonth - date.getDate() + 1;
      const width = Math.min(remaining, diffDays(cursor, rangeEnd) + 1) * dayWidth;
      cells.push({ label: formatLabel(PROJECT_PROJECTDETAILGANTT_TEXT.p1Wol, { p1: date.getMonth() + 1 }), width, start: cursor });
      cursor = addDays(cursor, remaining);
    }
    return cells;
  }, [view, totalDays, rangeStart, rangeEnd, dayWidth]);

  const columnLines = useMemo(() => {
    const lines: number[] = [];
    let left = 0;
    headerCells.slice(0, -1).forEach((cell) => {
      left += cell.width;
      if (left > 0 && left < chartWidth) lines.push(left);
    });
    return lines;
  }, [headerCells, chartWidth]);

  const position = (start: string, end: string) => {
    const left = diffDays(rangeStart, start) * dayWidth;
    const width = (diffDays(start, end) + 1) * dayWidth;
    return { left, width: Math.max(width, 6) };
  };

  const todayLeft = diffDays(rangeStart, today) * dayWidth;

  const taskRowsByKey = new Map<string, GanttChartRow>(rows.filter((row) => row.type === "task").map((row): [string, GanttChartRow] => [row.key, row]));
  const rowCenterByKey = new Map<string, number>();
  let rowTop = 0;
  rows.forEach((row) => {
    const height = row.type === "stage" ? STAGE_ROW_HEIGHT : ROW_HEIGHT;
    if (row.type === "task") rowCenterByKey.set(row.key, rowTop + height / 2);
    rowTop += height;
  });
  const dependencyLines = rows.flatMap((successor) => {
    if (successor.type !== "task" || !isDay(successor.start) || !isDay(successor.end)) return [];
    const successorCenter = rowCenterByKey.get(successor.key);
    if (successorCenter === undefined) return [];
    return (successor.predecessorKeys ?? []).flatMap((predecessorKey) => {
      const predecessor = taskRowsByKey.get(predecessorKey);
      const predecessorCenter = rowCenterByKey.get(predecessorKey);
      if (!predecessor || predecessorCenter === undefined || !isDay(predecessor.start) || !isDay(predecessor.end)) return [];
      const fromX = position(predecessor.start, predecessor.end).left + position(predecessor.start, predecessor.end).width;
      const toX = position(successor.start, successor.end).left;
      const handle = Math.max(12, Math.min(64, Math.abs(toX - fromX) / 2));
      return [{
        key: `${predecessorKey}->${successor.key}`,
        path: `M ${fromX} ${predecessorCenter} C ${fromX + handle} ${predecessorCenter}, ${toX - handle} ${successorCenter}, ${toX} ${successorCenter}`,
      }];
    });
  });

  return (
    <div className="overflow-hidden rounded-lg border border-background-300 bg-background-50">
      <div ref={scrollRef} className="max-h-[calc(100vh-300px)] overflow-auto">
        <div className="relative" style={{ width: NAME_COL_WIDTH + chartWidth }}>
          <div className="pointer-events-none absolute z-0" style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}>
            {columnLines.map((left) => (
              <div key={`grid-${left}`} className="absolute inset-y-0 w-px bg-background-200" style={{ left }} />
            ))}
            {view === "day" &&
              Array.from({ length: totalDays }, (_, i) => addDays(rangeStart, i)).map((date, index) => {
                const weekend = [0, 6].includes(parseDate(date).getDay());
                return weekend ? <div key={`weekend-${date}`} className="absolute inset-y-0 bg-background-100/70" style={{ left: index * dayWidth, width: dayWidth }} /> : null;
              })}
          </div>

          <div className="sticky top-0 z-20 flex border-b border-background-300 bg-background-100" style={{ height: HEADER_HEIGHT }}>
            <div
              className="sticky left-0 z-[40] flex shrink-0 items-center gap-2 border-r border-background-300 bg-background-100 px-3 text-[11px] font-medium text-foreground-600"
              style={{ width: NAME_COL_WIDTH }}
            >
              <span className="flex-1">{PROJECT_PROJECTDETAILGANTT_TEXT.dangyeEopmu}</span>
              <span className="w-[52px] text-right">{PROJECT_PROJECTDETAILGANTT_TEXT.jincheok}</span>
            </div>
            {headerCells.map((cell, index) => {
              const weekend = view === "day" && [0, 6].includes(parseDate(cell.start).getDay());
              return (
                <div
                  key={`${cell.label}-${index}`}
                  style={{ width: cell.width }}
                  className={`flex shrink-0 items-center justify-center border-r border-background-200 text-[10px] ${weekend ? "bg-background-200/60 text-foreground-400" : "text-foreground-600"}`}
                >
                  {cell.label}
                </div>
              );
            })}
            <div className="min-w-0 flex-1" />
          </div>

          <svg
            aria-hidden="true"
            className="pointer-events-none absolute z-[5] overflow-visible text-foreground-400"
            style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}
          >
            <defs>
              <marker id="gantt-dependency-arrowhead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M 0 0 L 6 3 L 0 6 z" fill="currentColor" />
              </marker>
            </defs>
            {dependencyLines.map((line) => (
              <path
                key={line.key}
                data-testid="gantt-dependency"
                d={line.path}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                markerEnd="url(#gantt-dependency-arrowhead)"
              />
            ))}
          </svg>

          {rows.map((row) => {
            if (row.type === "stage") {
              return (
                <div key={row.key} className="relative flex border-b border-background-200" style={{ height: STAGE_ROW_HEIGHT }}>
                  <div
                    className="sticky left-0 z-[40] flex shrink-0 items-center gap-2 border-r border-background-200 bg-background-100 px-3"
                    style={{ width: NAME_COL_WIDTH }}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-400" />
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-foreground-900">{row.label}</span>
                    <span className="w-[52px] shrink-0 text-right text-[10.5px] tabular-nums text-foreground-500">{row.progress}%</span>
                  </div>
                  <div className="relative flex-1" style={{ width: chartWidth, minWidth: chartWidth }}>
                    <div className="absolute inset-0 bg-background-100/60" />
                  </div>
                </div>
              );
            }

            const bar = isDay(row.start) && isDay(row.end) ? position(row.start, row.end) : null;
            const progress = row.progress;
            return (
              <div key={row.key} className="relative flex border-b border-background-200" style={{ height: ROW_HEIGHT }}>
                <button
                  type="button"
                  onClick={row.onOpen}
                  className="sticky left-0 z-[40] flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-background-200 bg-background-50 px-3 text-left hover:bg-background-100"
                  style={{ width: NAME_COL_WIDTH }}
                >
                  <span className={`min-w-0 flex-1 ${row.indent ? "pl-3" : ""}`}>
                    <span className={`block truncate text-[11.5px] ${row.indent ? "text-foreground-600" : "font-medium text-foreground-900"}`}>{row.label}</span>
                    <span className="block truncate text-[9.5px] text-foreground-400">{row.subLabel || PROJECT_PROJECTDETAILGANTT_TEXT.mijijeong}</span>
                  </span>
                  <span className={`w-[52px] shrink-0 text-right text-[10.5px] tabular-nums ${row.late ? "text-rose-600" : "text-foreground-500"}`}>{progress}%</span>
                </button>
                <div className="relative flex-1" style={{ width: chartWidth, minWidth: chartWidth }}>
                  {bar && (
                    <button
                      type="button"
                      onClick={row.onOpen}
                      title={formatLabel(PROJECT_PROJECTDETAILGANTT_TEXT.p1GyehoekP2P3JincheokP4, { p1: row.label, p2: row.start, p3: row.end, p4: progress })}
                      className={`absolute top-1/2 z-10 flex h-3.5 -translate-y-1/2 cursor-pointer items-center rounded-sm border transition hover:brightness-95 ${
                        row.late ? "border-rose-300 bg-rose-100" : row.done ? "border-emerald-300 bg-emerald-100" : "border-primary-300 bg-primary-100"
                      }`}
                      style={{ left: bar.left, width: bar.width }}
                    >
                      <span
                        className={`h-full rounded-sm ${row.late ? "bg-rose-400" : row.done ? "bg-emerald-500" : "bg-primary-500"}`}
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                      {row.linked && <i className="ri-link-m absolute -left-1 -top-3 text-[10px] text-foreground-400" />}
                    </button>
                  )}
                  {bar && bar.width > 76 && (
                    <span
                      className="pointer-events-none absolute top-1/2 z-0 -translate-y-1/2 truncate pl-1 text-[9.5px] text-foreground-500"
                      style={{ left: bar.left + bar.width + 4 }}
                    >
                      {progress}%
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {milestones.filter((milestone) => isDay(milestone.date)).map((milestone) => {
            const left = diffDays(rangeStart, milestone.date) * dayWidth;
            return (
              <div
                key={milestone.id}
                className="absolute z-30 -translate-x-1/2"
                style={{ left: NAME_COL_WIDTH + left, top: HEADER_HEIGHT + 2 }}
                title={`${milestone.name} · ${milestone.date}`}
              >
                <span className="flex h-4 w-4 items-center justify-center text-amber-500">
                  <i className="ri-flag-2-fill text-[13px]" />
                </span>
              </div>
            );
          })}

          <div className="pointer-events-none absolute z-20 w-[2px] -translate-x-1/2 bg-rose-500" style={{ left: NAME_COL_WIDTH + todayLeft, top: 0, height: HEADER_HEIGHT + bodyHeight }} />
          <div
            className="pointer-events-none absolute top-0 z-30 -translate-x-1/2 rounded-b-full bg-rose-500 px-1.5 py-[2px] text-[9px] font-medium text-background-50"
            style={{ left: NAME_COL_WIDTH + todayLeft }}
          >
            TODAY
          </div>
        </div>
      </div>
    </div>
  );
}
