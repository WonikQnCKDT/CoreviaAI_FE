import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { diffDays, formatShort } from "@/utils/date";
import { PROJECT_PROJECTDETAILGANTT_TEXT as T } from "@/features/project/i18n/literal/projectDetailGantt";
import { formatLabel } from "@/shared/i18n/store";
import GanttToolbar, { LATE_HATCH, type GanttViewMode } from "@/features/task/components/GanttToolbar";
import { taskColorOf } from "@/features/task/utils/taskColor";
import { ganttRange, headerRows, isDay, lateDays, stageSpans, visibleRows, type HeaderCell } from "@/features/task/utils/ganttLayout";

/**
 * 간트 차트(FR-WBS-02, 보기 전용). 데이터는 화면(서버·데모 WBS)이 줄로 만들어 넘긴다.
 * - 막대 색은 업무마다 고정(taskColorOf, 프로젝트 캘린더와 같음). 상태는 색이 아니라 표시로 알린다:
 *   지연은 종료일부터 오늘까지 빨간 빗금 꼬리와 지난 일수, 완료는 흐린 막대와 체크.
 * - 단계 줄은 그 단계 업무 전체 기간을 얇은 막대로 보이고, 눌러서 접고 편다.
 * - 날짜가 없는 업무는 막대 대신 '일정 없음'을 보인다.
 */

export interface GanttChartRow {
  key: string;
  type: "stage" | "task";
  label: string;
  /** 0~100. 단계 줄은 단계 진척률, 업무 줄은 업무 진척률 */
  progress: number;
  /** 업무 줄만: 속한 단계 줄의 key(접기·단계 기간 계산). 단계가 없으면 비움 */
  stageKey?: string;
  /** 업무 줄만. 날짜가 없으면 막대를 그리지 않는다 */
  start?: string;
  end?: string;
  indent?: 0 | 1;
  subLabel?: string;
  late?: boolean;
  done?: boolean;
  /** 업무 색을 정할 업무 번호 */
  colorId?: number | string;
  predecessorKeys?: string[];
  onOpen?: () => void;
}

export interface GanttChartMilestone {
  id: string;
  name: string;
  date: string;
}

const DAY_WIDTH: Record<GanttViewMode, number> = { day: 32, week: 14, month: 4 };
const ROW_HEIGHT = 40;
const STAGE_ROW_HEIGHT = 36;
const HEADER_LINE = 22;
/** 머리 셋째 줄: 마일스톤·오늘 표시 */
const MARK_LINE = 22;
const HEADER_HEIGHT = HEADER_LINE * 2 + MARK_LINE;
const NAME_COL_WIDTH = 300;
/** 오늘로 옮길 때 오늘 선 왼쪽에 남길 폭 */
const TODAY_LEAD = 160;

const headerLabel = (cell: HeaderCell) => {
  switch (cell.kind) {
    case "yearMonth":
      return formatLabel(T.yearMonth, { year: cell.year, month: cell.month });
    case "year":
      return formatLabel(T.year, { year: cell.year });
    case "month":
      return formatLabel(T.month, { month: cell.month });
    case "week":
      return formatLabel(T.weekRange, { start: cell.day, end: cell.endDay ?? cell.day });
    default:
      return String(cell.day);
  }
};

interface Props {
  rows: GanttChartRow[];
  milestones: GanttChartMilestone[];
  /** 표시 범위를 정할 날짜(프로젝트 시작·종료 등). 업무·마일스톤·오늘 날짜도 함께 본다 */
  bounds: (string | undefined)[];
  today: string;
  view: GanttViewMode;
  onChangeView: (view: GanttViewMode) => void;
}

export default function GanttChart({ rows, milestones, bounds, today, view, onChangeView }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const range = useMemo(
    () => ganttRange([...bounds, ...rows.flatMap((row) => [row.start, row.end]), ...milestones.map((m) => m.date)], today),
    [bounds, rows, milestones, today],
  );
  const header = useMemo(() => headerRows(range, view), [range, view]);
  const spans = useMemo(() => stageSpans(rows), [rows]);
  const shown = useMemo(() => visibleRows(rows, collapsed), [rows, collapsed]);

  const dayWidth = DAY_WIDTH[view];
  const chartWidth = range.totalDays * dayWidth;
  const x = (date: string) => diffDays(range.start, date) * dayWidth;
  const bar = (start: string, end: string) => ({ left: x(start), width: Math.max((diffDays(start, end) + 1) * dayWidth, 6) });
  const todayX = x(today) + dayWidth / 2;
  const bodyHeight = shown.reduce((sum, row) => sum + (row.type === "stage" ? STAGE_ROW_HEIGHT : ROW_HEIGHT), 0);

  const scrollToToday = useCallback(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(todayX - TODAY_LEAD, 0);
  }, [todayX]);
  useEffect(scrollToToday, [scrollToToday]);

  const toggleStage = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 선행 관계 연결선: 앞 업무 막대 끝 → 뒤 업무 막대 시작(보이는 줄끼리만)
  const centers = new Map<string, number>();
  let top = 0;
  shown.forEach((row) => {
    const height = row.type === "stage" ? STAGE_ROW_HEIGHT : ROW_HEIGHT;
    if (row.type === "task") centers.set(row.key, top + height / 2);
    top += height;
  });
  const byKey = new Map(shown.map((row) => [row.key, row]));
  const dependencies = shown.flatMap((to) => {
    const toY = centers.get(to.key);
    if (to.type !== "task" || toY === undefined || !isDay(to.start) || !isDay(to.end)) return [];
    return (to.predecessorKeys ?? []).flatMap((fromKey) => {
      const from = byKey.get(fromKey);
      const fromY = centers.get(fromKey);
      if (!from || fromY === undefined || !isDay(from.start) || !isDay(from.end)) return [];
      const fromBar = bar(from.start, from.end);
      const fromX = fromBar.left + fromBar.width;
      const toX = bar(to.start, to.end).left;
      const handle = Math.max(12, Math.min(64, Math.abs(toX - fromX) / 2));
      return [{ key: `${fromKey}->${to.key}`, path: `M ${fromX} ${fromY} C ${fromX + handle} ${fromY}, ${toX - handle} ${toY}, ${toX - 2} ${toY}` }];
    });
  });

  const datedMilestones = milestones.filter((milestone) => isDay(milestone.date));

  return (
    <div className="space-y-2.5">
      <GanttToolbar view={view} onChangeView={onChangeView} onScrollToday={scrollToToday} />

      <div className="overflow-hidden rounded-lg border border-background-300 bg-background-50">
        <div ref={scrollRef} className="max-h-[calc(100vh-280px)] overflow-auto">
          <div className="relative" style={{ width: NAME_COL_WIDTH + chartWidth }}>
            {/* 세로 칸선·주말 음영 */}
            <div className="pointer-events-none absolute z-0" style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}>
              {header.bottom.map((cell) => (
                <div
                  key={`grid-${cell.key}`}
                  className={`absolute inset-y-0 border-l ${cell.weekend ? "border-background-200 bg-background-100/70" : "border-background-200/70"}`}
                  style={{ left: cell.offset * dayWidth, width: cell.days * dayWidth }}
                />
              ))}
            </div>

            {/* 머리: 연·월 / 일·주 / 마일스톤·오늘 */}
            <div className="sticky top-0 z-30 flex border-b border-background-300 bg-background-100" style={{ height: HEADER_HEIGHT }}>
              <div
                className="sticky left-0 z-[45] flex shrink-0 items-end gap-2 border-r border-background-300 bg-background-100 px-3 pb-1.5 text-[11px] font-medium text-foreground-600"
                style={{ width: NAME_COL_WIDTH }}
              >
                <span className="flex-1">{T.nameColumn}</span>
                <span className="w-[44px] text-right">{T.progressColumn}</span>
              </div>
              <div className="relative shrink-0" style={{ width: chartWidth }}>
                {header.top.map((cell) => (
                  <div
                    key={cell.key}
                    className="absolute top-0 flex items-center border-l border-background-300 px-1.5 text-[11px] font-semibold text-foreground-800"
                    style={{ left: cell.offset * dayWidth, width: cell.days * dayWidth, height: HEADER_LINE }}
                  >
                    <span className="sticky left-[308px] truncate">{headerLabel(cell)}</span>
                  </div>
                ))}
                {header.bottom.map((cell) => (
                  <div
                    key={cell.key}
                    className={`absolute flex items-center justify-center border-l border-background-200 text-[10px] tabular-nums ${
                      cell.weekend ? "bg-background-200/60 text-foreground-400" : "text-foreground-600"
                    }`}
                    style={{ left: cell.offset * dayWidth, width: cell.days * dayWidth, top: HEADER_LINE, height: HEADER_LINE }}
                  >
                    {cell.days * dayWidth >= 18 ? headerLabel(cell) : ""}
                  </div>
                ))}
                <div className="absolute inset-x-0 border-t border-background-200" style={{ top: HEADER_LINE * 2, height: MARK_LINE }}>
                  {datedMilestones.map((milestone) => (
                    <span
                      key={milestone.id}
                      className="absolute top-1/2 flex max-w-[140px] -translate-y-1/2 items-center gap-0.5 whitespace-nowrap text-[10px] font-medium text-amber-700"
                      style={{ left: x(milestone.date) + dayWidth / 2 - 6 }}
                      title={`${milestone.name} · ${formatShort(milestone.date)}`}
                    >
                      <i className="ri-flag-2-fill text-[12px] text-amber-500" aria-hidden="true" />
                      <span className="truncate">{milestone.name}</span>
                    </span>
                  ))}
                  <span
                    className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-danger px-1.5 py-px text-[9.5px] font-semibold text-fg-on-action"
                    style={{ left: todayX }}
                  >
                    {T.today}
                  </span>
                </div>
              </div>
            </div>

            {/* 마일스톤 세로 점선·오늘 선 */}
            <div className="pointer-events-none absolute z-[6]" style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}>
              {datedMilestones.map((milestone) => (
                <div key={`line-${milestone.id}`} className="absolute inset-y-0 border-l border-dashed border-amber-400" style={{ left: x(milestone.date) + dayWidth / 2 }} />
              ))}
              <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-danger" style={{ left: todayX }} />
            </div>

            <svg
              aria-hidden="true"
              className="pointer-events-none absolute z-[7] overflow-visible text-foreground-400"
              style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}
            >
              <defs>
                <marker id="gantt-dependency-arrowhead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M 0 0 L 6 3 L 0 6 z" fill="currentColor" />
                </marker>
              </defs>
              {dependencies.map((line) => (
                <path key={line.key} data-testid="gantt-dependency" d={line.path} fill="none" stroke="currentColor" strokeWidth="1.25" markerEnd="url(#gantt-dependency-arrowhead)" />
              ))}
            </svg>

            {shown.map((row) => (row.type === "stage" ? renderStage(row) : renderTask(row)))}
          </div>
        </div>
      </div>
    </div>
  );

  function renderStage(row: GanttChartRow) {
    const open = !collapsed.has(row.key);
    const span = spans.get(row.key);
    const spanBar = span ? bar(span.start, span.end) : null;
    return (
      <div key={row.key} className="relative flex border-b border-background-200 bg-background-100/60" style={{ height: STAGE_ROW_HEIGHT }}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={formatLabel(open ? T.collapseStage : T.expandStage, { stage: row.label })}
          onClick={() => toggleStage(row.key)}
          className="sticky left-0 z-[40] flex shrink-0 items-center gap-1.5 border-r border-background-200 bg-background-100 px-2 text-left hover:bg-background-200/70"
          style={{ width: NAME_COL_WIDTH }}
        >
          <i className={`text-[14px] text-foreground-500 ${open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground-900">{row.label}</span>
          <span className="w-[44px] shrink-0 text-right text-[11px] tabular-nums text-foreground-600">{row.progress}%</span>
        </button>
        <div className="relative shrink-0" style={{ width: chartWidth }}>
          {span && spanBar && (
            <div
              className="absolute top-1/2 z-10 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-background-300"
              style={{ left: spanBar.left, width: spanBar.width }}
              title={`${row.label} · ${formatShort(span.start)} ~ ${formatShort(span.end)} · ${row.progress}%`}
            >
              <div className="h-full bg-foreground-500" style={{ width: `${Math.min(Math.max(row.progress, 0), 100)}%` }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderTask(row: GanttChartRow) {
    const color = taskColorOf(row.colorId ?? row.key);
    const position = isDay(row.start) && isDay(row.end) ? bar(row.start, row.end) : null;
    const overdue = lateDays(row.end, today, row.late);
    const progress = Math.min(Math.max(row.progress, 0), 100);
    const barLabel = position ? formatLabel(T.barLabel, { name: row.label, start: row.start, end: row.end, progress: row.progress }) : row.label;
    return (
      <div key={row.key} className="relative flex border-b border-background-200" style={{ height: ROW_HEIGHT }}>
        <button
          type="button"
          onClick={row.onOpen}
          className="sticky left-0 z-[40] flex shrink-0 items-center gap-2 border-r border-background-200 bg-background-50 px-3 text-left hover:bg-background-100"
          style={{ width: NAME_COL_WIDTH }}
        >
          <span className={`flex min-w-0 flex-1 items-center gap-2 ${row.indent ? "pl-4" : "pl-1"}`}>
            <span className={`h-6 w-1 shrink-0 rounded-full ${color.swatch} ${row.done ? "opacity-40" : ""}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1">
                {row.late && <i className="ri-error-warning-fill shrink-0 text-[12px] text-danger" aria-hidden="true" />}
                {row.done && !row.late && <i className="ri-checkbox-circle-fill shrink-0 text-[12px] text-success" aria-hidden="true" />}
                <span className={`truncate text-[12px] ${row.indent ? "text-foreground-700" : "font-medium text-foreground-900"} ${row.done ? "text-foreground-500" : ""}`}>
                  {row.label}
                </span>
                {row.late && <span className="sr-only">({T.late})</span>}
                {row.done && !row.late && <span className="sr-only">({T.done})</span>}
              </span>
              <span className="block truncate text-[10.5px] text-foreground-500">{row.subLabel || T.unassigned}</span>
            </span>
          </span>
          <span className={`w-[44px] shrink-0 text-right text-[11px] tabular-nums ${row.late ? "font-semibold text-danger" : "text-foreground-600"}`}>{row.progress}%</span>
        </button>
        <div className="relative shrink-0" style={{ width: chartWidth }}>
          {position ? (
            <>
              {/* 이름 칸 버튼과 같은 동작이라 키보드 Tab 순서에서는 뺀다(같은 업무에서 Tab 두 번 방지) */}
              <button
                type="button"
                tabIndex={-1}
                onClick={row.onOpen}
                aria-label={barLabel}
                title={barLabel}
                className={`absolute top-1/2 z-10 h-5 -translate-y-1/2 overflow-hidden rounded-md border ${color.track} ${row.done ? "opacity-45" : ""} hover:brightness-95`}
                style={{ left: position.left, width: position.width }}
              >
                <span className={`block h-full ${color.fill}`} style={{ width: `${progress}%` }} />
              </button>
              {overdue > 0 && (
                <>
                  <span
                    data-testid="gantt-late-tail"
                    className={`absolute top-1/2 z-[9] h-3 -translate-y-1/2 rounded-r-sm opacity-70 ${LATE_HATCH}`}
                    style={{ left: position.left + position.width, width: overdue * dayWidth }}
                    aria-hidden="true"
                  />
                  <span
                    className="absolute top-1/2 z-[9] -translate-y-1/2 whitespace-nowrap pl-1 text-[10.5px] font-semibold text-danger"
                    style={{ left: position.left + position.width + overdue * dayWidth }}
                    title={formatLabel(T.daysLateLong, { days: overdue })}
                  >
                    {formatLabel(T.daysLate, { days: overdue })}
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="sticky top-0 flex h-full items-center pl-3 text-[11px] italic text-foreground-400" style={{ left: NAME_COL_WIDTH }}>
              {T.noSchedule}
            </span>
          )}
        </div>
      </div>
    );
  }
}
