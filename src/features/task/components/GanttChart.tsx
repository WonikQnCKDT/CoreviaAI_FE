import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { diffDays, formatShort } from "@/utils/date";
import { PROJECT_PROJECTDETAILGANTT_TEXT as T } from "@/features/project/i18n/literal/projectDetailGantt";
import { formatLabel } from "@/shared/i18n/store";
import GanttToolbar, { type GanttViewMode } from "@/features/task/components/GanttToolbar";
import { ganttRange, headerRows, isDay, lateDays, stageSpans, visibleRows, weekLineOffsets, type HeaderCell } from "@/features/task/utils/ganttLayout";

/**
 * 간트 차트(FR-WBS-02, 보기 전용). 데이터는 화면(서버·데모 WBS)이 줄로 만들어 넘긴다.
 * - 막대 색은 상태 세 가지(진행 파랑·완료 초록·지연 빨강)만 쓴다. 색이 많으면 눈이 피로해서 업무별 색은 쓰지 않는다.
 *   색만으로 알리지 않도록 지연은 이름 앞 경고와 막대 끝 지난 일수를, 완료는 흐린 이름(화면 낭독용 '완료')을 함께 쓴다.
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
  predecessorKeys?: string[];
  onOpen?: () => void;
}

export interface GanttChartMilestone {
  id: string;
  name: string;
  date: string;
}

/** 상태별 막대 색: 계획(연한 바탕·테두리)과 진척(진한 채움) */
const STATUS_BAR = {
  progress: { track: "border-primary-300 bg-primary-100", fill: "bg-primary-500" },
  done: { track: "border-emerald-300 bg-emerald-100", fill: "bg-emerald-500" },
  late: { track: "border-rose-300 bg-rose-100", fill: "bg-rose-500" },
} as const;

/** 하루 폭(px). 월 보기는 한 달이 약 240px이라 짧은 업무도 막대로 알아볼 수 있다 */
const DAY_WIDTH: Record<GanttViewMode, number> = { day: 32, week: 14, month: 8 };
/** 업무 막대 최소 폭. 하루짜리 업무도 눌러 열 수 있게 한다 */
const BAR_MIN_WIDTH: Record<GanttViewMode, number> = { day: 6, week: 10, month: 16 };
const ROW_HEIGHT = 40;
const STAGE_ROW_HEIGHT = 36;
const HEADER_LINE = 22;
/** 머리 셋째 줄: 마일스톤·오늘 표시 */
const MARK_LINE = 22;
const HEADER_HEIGHT = HEADER_LINE * 2 + MARK_LINE;
const NAME_COL_WIDTH = 300;
/** 마일스톤 이름 최대 폭. 이름이 다 들어가지 않으면 잘라 보이지 않고 깃발만 둔다(이름은 마우스를 올리면 보인다) */
const MILESTONE_LABEL_MAX = 140;
/** 마일스톤 이름(11px) 한 글자 폭 어림값. 한글 기준이라 영문·숫자는 넉넉하게 잡힌다 */
const MILESTONE_CHAR_WIDTH = 11;
/** 업무가 없을 때 빈 차트 몸통 높이 */
const EMPTY_HEIGHT = 220;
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
  /** 업무 줄이 하나도 없을 때 안내 아래 둘 동작(예: WBS로 가기) */
  emptyAction?: ReactNode;
}

export default function GanttChart({ rows, milestones, bounds, today, view, onChangeView, emptyAction }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // 차트 칸 폭(이름 칸 제외). 범위가 짧아도 화면 폭을 채워 오른쪽이 비지 않게 한다
  const [viewportWidth, setViewportWidth] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setViewportWidth(Math.max(el.clientWidth - NAME_COL_WIDTH, 0)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // 처음에는 끝난 단계(100%)를 접어 둔다. 지나간 업무 막대는 화면 왼쪽 밖이라 빈 줄만 길게 보여서
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set(rows.filter((row) => row.type === "stage" && row.progress >= 100).map((row) => row.key)));
  // 선행 관계 선은 여러 줄을 가로질러 산만해서 기본은 숨기고, 도구 모음에서 켠다
  const [showDependencies, setShowDependencies] = useState(false);

  const range = useMemo(
    () => ganttRange([...bounds, ...rows.flatMap((row) => [row.start, row.end]), ...milestones.map((m) => m.date)], today, view, viewportWidth / DAY_WIDTH[view]),
    [bounds, rows, milestones, today, view, viewportWidth],
  );
  const header = useMemo(() => headerRows(range, view), [range, view]);
  const spans = useMemo(() => stageSpans(rows), [rows]);
  const shown = useMemo(() => visibleRows(rows, collapsed), [rows, collapsed]);

  const dayWidth = DAY_WIDTH[view];
  const chartWidth = range.totalDays * dayWidth;
  const x = (date: string) => diffDays(range.start, date) * dayWidth;
  const bar = (start: string, end: string) => ({ left: x(start), width: Math.max((diffDays(start, end) + 1) * dayWidth, BAR_MIN_WIDTH[view]) });
  const todayX = x(today) + dayWidth / 2;
  const empty = shown.length === 0;
  // 월 보기는 범위가 화면보다 짧을 수 있다. 줄·머리는 화면 끝까지 이어 그리고, 칸선은 범위 안에만 둔다
  const canvasWidth = Math.max(chartWidth, viewportWidth);
  const weekLines = view === "month" ? weekLineOffsets(range) : [];
  const bodyHeight = empty ? EMPTY_HEIGHT : shown.reduce((sum, row) => sum + (row.type === "stage" ? STAGE_ROW_HEIGHT : ROW_HEIGHT), 0);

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
  const dependencies = !showDependencies ? [] : shown.flatMap((to) => {
    const toY = centers.get(to.key);
    if (to.type !== "task" || toY === undefined || !isDay(to.start) || !isDay(to.end)) return [];
    return (to.predecessorKeys ?? []).flatMap((fromKey) => {
      const from = byKey.get(fromKey);
      const fromY = centers.get(fromKey);
      if (!from || fromY === undefined || !isDay(from.start) || !isDay(from.end)) return [];
      const fromBar = bar(from.start, from.end);
      const fromX = fromBar.left + fromBar.width;
      const toX = bar(to.start, to.end).left;
      // 사선 대신 꺾인 직각선: 앞 업무 줄을 따라 가다 뒤 업무 바로 앞에서 내려간다. 뒤 업무가 더 앞에서 시작하면 줄 사이로 돌아간다
      const gap = 8;
      const path =
        toX - gap >= fromX + gap
          ? `M ${fromX} ${fromY} H ${toX - gap} V ${toY} H ${toX - 2}`
          : `M ${fromX} ${fromY} H ${fromX + gap} V ${toY - Math.sign(toY - fromY) * (ROW_HEIGHT / 2)} H ${toX - gap} V ${toY} H ${toX - 2}`;
      return [{ key: `${fromKey}->${to.key}`, path }];
    });
  });

  const datedMilestones = milestones.filter((milestone) => isDay(milestone.date)).sort((a, b) => a.date.localeCompare(b.date));
  // 이름 폭: 다음 마일스톤까지의 간격만큼만(최대 140px). 너무 가까우면 깃발만 두고 이름은 마우스를 올리면 보인다
  const milestoneLabelWidth = (index: number) => {
    const next = datedMilestones[index + 1];
    const room = next ? x(next.date) - x(datedMilestones[index].date) - 18 : MILESTONE_LABEL_MAX;
    return Math.min(room, MILESTONE_LABEL_MAX);
  };

  return (
    <div className="space-y-2.5">
      <GanttToolbar
        view={view}
        onChangeView={onChangeView}
        onScrollToday={scrollToToday}
        showDependencies={showDependencies}
        onToggleDependencies={() => setShowDependencies((value) => !value)}
      />

      <div className="overflow-hidden rounded-lg border border-background-300 bg-background-50">
        <div ref={scrollRef} className="max-h-[calc(100vh-280px)] overflow-auto">
          <div className="relative" style={{ width: NAME_COL_WIDTH + canvasWidth }}>
            {/* 세로 칸선·주말 음영 */}
            <div className="pointer-events-none absolute z-0" style={{ left: NAME_COL_WIDTH, top: HEADER_HEIGHT, width: chartWidth, height: bodyHeight }}>
              {header.bottom.map((cell) => (
                <div
                  key={`grid-${cell.key}`}
                  className={`absolute inset-y-0 border-l ${cell.weekend ? "border-background-200 bg-background-100/70" : "border-background-200/70"}`}
                  style={{ left: cell.offset * dayWidth, width: cell.days * dayWidth }}
                />
              ))}
              {weekLines.map((offset) => (
                <div key={`week-${offset}`} data-testid="gantt-week-line" className="absolute inset-y-0 border-l border-dotted border-background-200" style={{ left: offset * dayWidth }} />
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
                    className={`absolute flex items-center justify-center border-l border-background-200 tabular-nums ${view === "month" ? "text-[12px] font-medium" : "text-[10px]"} ${
                      cell.weekend ? "bg-background-200/60 text-foreground-400" : "text-foreground-600"
                    }`}
                    style={{ left: cell.offset * dayWidth, width: cell.days * dayWidth, top: HEADER_LINE, height: HEADER_LINE }}
                  >
                    {cell.days * dayWidth >= 18 ? headerLabel(cell) : ""}
                  </div>
                ))}
                <div className="absolute inset-x-0 border-t border-background-200" style={{ top: HEADER_LINE * 2, height: MARK_LINE }}>
                  {datedMilestones.map((milestone, index) => {
                    const labelWidth = milestoneLabelWidth(index);
                    const showName = milestone.name.length * MILESTONE_CHAR_WIDTH <= labelWidth;
                    return (
                      <span
                        key={milestone.id}
                        className="absolute top-1/2 flex -translate-y-1/2 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-amber-700"
                        style={{ left: x(milestone.date) + dayWidth / 2 - 6 }}
                        title={`${milestone.name} · ${formatShort(milestone.date)}`}
                      >
                        <i className="ri-flag-2-fill text-[12px] text-amber-500" aria-hidden="true" />
                        <span className={showName ? "truncate" : "sr-only"} style={showName ? { maxWidth: labelWidth } : undefined}>
                          {milestone.name}
                        </span>
                      </span>
                    );
                  })}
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

            {empty ? (
              <div className="relative flex" style={{ height: EMPTY_HEIGHT }}>
                <div className="sticky left-0 z-[40] shrink-0 border-r border-background-200 bg-background-50" style={{ width: NAME_COL_WIDTH }} />
                <div className="relative shrink-0" style={{ width: canvasWidth }}>
                  <div
                    role="status"
                    className="sticky top-0 z-[8] flex h-full flex-col items-center justify-center gap-2 px-6 text-center"
                    style={{ left: NAME_COL_WIDTH, width: Math.min(viewportWidth || canvasWidth, canvasWidth) }}
                  >
                    <div className="flex max-w-[460px] flex-col items-center gap-2 rounded-lg border border-background-300 bg-background-50 px-6 py-5 shadow-sm">
                      <i className="ri-bar-chart-horizontal-line text-[22px] text-foreground-400" aria-hidden="true" />
                      <p className="text-[13px] font-semibold text-foreground-800">{T.emptyTitle}</p>
                      <p className="text-[12px] leading-5 text-foreground-500">{T.emptyBody}</p>
                      {emptyAction}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              shown.map((row) => (row.type === "stage" ? renderStage(row) : renderTask(row)))
            )}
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
          className="sticky left-0 z-[40] -mb-px flex shrink-0 items-center gap-1.5 border-b border-r border-background-200 bg-background-100 px-2 text-left hover:bg-background-200/70"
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
    const color = STATUS_BAR[row.late ? "late" : row.done ? "done" : "progress"];
    const position = isDay(row.start) && isDay(row.end) ? bar(row.start, row.end) : null;
    const overdue = lateDays(row.end, today, row.late);
    const progress = Math.min(Math.max(row.progress, 0), 100);
    const barLabel = position ? formatLabel(T.barLabel, { name: row.label, start: row.start, end: row.end, progress: row.progress }) : row.label;
    return (
      <div key={row.key} className="relative flex border-b border-background-200" style={{ height: ROW_HEIGHT }}>
        <button
          type="button"
          onClick={row.onOpen}
          className="sticky left-0 z-[40] -mb-px flex shrink-0 items-center gap-2 border-b border-r border-background-200 bg-background-50 px-3 text-left hover:bg-background-100"
          style={{ width: NAME_COL_WIDTH }}
        >
          <span className={`flex min-w-0 flex-1 items-center gap-2 ${row.indent ? "pl-4" : "pl-1"}`}>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1">
                {row.late && <i className="ri-error-warning-fill shrink-0 text-[12px] text-danger" aria-hidden="true" />}
                <span className={`truncate text-[12px] ${row.indent ? "text-foreground-700" : "font-medium text-foreground-900"} ${row.done ? "text-foreground-500" : ""}`}>
                  {row.label}
                </span>
                {row.late && <span className="sr-only">({T.late})</span>}
                {row.done && !row.late && <span className="sr-only">({T.done})</span>}
              </span>
              {row.subLabel ? (
                <span className="block truncate text-[10.5px] text-foreground-500">{row.subLabel}</span>
              ) : (
                <span className="block truncate text-[10.5px] font-medium text-amber-700">{T.unassigned}</span>
              )}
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
                className={`absolute top-1/2 z-10 h-5 -translate-y-1/2 overflow-hidden rounded-md border ${color.track} hover:brightness-95`}
                style={{ left: position.left, width: position.width }}
              >
                <span className={`block h-full ${color.fill}`} style={{ width: `${progress}%` }} />
              </button>
              {overdue > 0 && (
                <span
                  data-testid="gantt-late-days"
                  className="absolute top-1/2 z-[9] ml-1 -translate-y-1/2 whitespace-nowrap rounded bg-background-50 px-1 text-[10.5px] font-semibold text-danger"
                  style={{ left: position.left + position.width }}
                  title={formatLabel(T.daysLateLong, { days: overdue })}
                >
                  {formatLabel(T.daysLateLong, { days: overdue })}
                </span>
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
