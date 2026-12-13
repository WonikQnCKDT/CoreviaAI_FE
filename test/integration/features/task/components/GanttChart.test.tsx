import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GanttChart, { type GanttChartRow } from "@/features/task/components/GanttChart";
import { PROJECT_PROJECTDETAILGANTT_TEXT as T } from "@/features/project/i18n/literal/projectDetailGantt";
import { VIEW_MODE_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";

const stage: GanttChartRow = { key: "stage-1", type: "stage", label: "설계", progress: 45 };
const rows: GanttChartRow[] = [
  stage,
  { key: "task-1", type: "task", label: "요구사항", progress: 40, start: "2026-12-01", end: "2026-12-03", stageKey: "stage-1" },
  { key: "task-2", type: "task", label: "화면 설계", progress: 0, start: "2026-12-04", end: "2026-12-08", predecessorKeys: ["task-1"], stageKey: "stage-1" },
];

const renderChart = (props: Partial<Parameters<typeof GanttChart>[0]> = {}) => {
  const onChangeView = vi.fn();
  const view = render(<GanttChart rows={rows} milestones={[]} bounds={[]} today="2026-12-03" view="day" onChangeView={onChangeView} {...props} />);
  return { ...view, onChangeView };
};
afterEach(cleanup);

const nameButton = (name: string) => screen.getAllByRole("button", { name: new RegExp(`^${name}`) })[0];

describe("GanttChart 선행 관계", () => {
  it("선행 작업 종료 지점에서 후행 작업 시작 지점까지 연결선을 그린다", () => {
    const { container } = renderChart();
    const connector = container.querySelector('[data-testid="gantt-dependency"]');
    expect(connector?.getAttribute("d")).toContain(" C ");
  });

  it("화면에 없는 작업이나 날짜가 없는 작업은 연결하지 않는다", () => {
    const { container } = renderChart({ rows: [{ ...rows[2], predecessorKeys: ["missing"] }, { ...rows[1], start: "" }], view: "week" });
    expect(container.querySelector('[data-testid="gantt-dependency"]')).toBeNull();
  });
});

describe("GanttChart 상태 색(진행·완료·지연 세 가지)", () => {
  const barOf = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name} ·`) });

  it("진행 중 업무는 파랑, 완료는 초록, 지연은 빨강 막대이고 그 밖의 색은 쓰지 않는다", () => {
    renderChart({
      rows: [
        { key: "task-1", type: "task", label: "진행 업무", progress: 40, start: "2026-12-01", end: "2026-12-09" },
        { key: "task-2", type: "task", label: "완료 업무", progress: 100, start: "2026-12-01", end: "2026-12-02", done: true },
        { key: "task-3", type: "task", label: "지연 업무", progress: 20, start: "2026-12-01", end: "2026-12-02", late: true },
      ],
    });
    expect(barOf("진행 업무").className).toContain("bg-primary-100");
    expect(barOf("완료 업무").className).toContain("bg-emerald-100");
    expect(barOf("지연 업무").className).toContain("bg-rose-100");
    const used = [barOf("진행 업무"), barOf("완료 업무"), barOf("지연 업무")].map((bar) => bar.className + bar.innerHTML).join(" ");
    expect(used).not.toMatch(/-(violet|amber|fuchsia|lime|slate|accent)-/);
  });

  it("막대는 이름 칸과 같은 동작이라 Tab 순서에서 빠지고, 이름 칸 버튼만 Tab으로 간다", () => {
    renderChart();
    expect(barOf("요구사항").getAttribute("tabindex")).toBe("-1");
    expect(nameButton("요구사항").getAttribute("tabindex")).toBeNull();
  });

  it("지연 업무는 이름 앞 경고(화면 낭독용 '지연')와 막대 끝에 지난 일수를 붙인다", () => {
    const late: GanttChartRow = { key: "task-9", type: "task", label: "API 정의", progress: 20, start: "2026-12-01", end: "2026-12-05", late: true };
    renderChart({ rows: [late], today: "2026-12-08" });
    expect(screen.getByText(formatLabel(T.daysLateLong, { days: 3 }))).toBeTruthy();
    expect(within(nameButton("API 정의")).getByText(`(${T.late})`)).toBeTruthy();
  });

  it("종료일 당일은 아직 지난 일수를 붙이지 않는다(경계)", () => {
    const dueToday: GanttChartRow = { key: "task-9", type: "task", label: "API 정의", progress: 20, start: "2026-12-01", end: "2026-12-08", late: true };
    const { container } = renderChart({ rows: [dueToday], today: "2026-12-08" });
    expect(container.querySelector('[data-testid="gantt-late-days"]')).toBeNull();
  });

  it("완료 업무는 체크 표시를 하고, 날짜 없는 업무는 막대 대신 '일정 없음'을 보인다", () => {
    renderChart({
      rows: [
        { key: "task-3", type: "task", label: "요구사항", progress: 100, start: "2026-12-01", end: "2026-12-02", done: true },
        { key: "task-4", type: "task", label: "DB 설계", progress: 0 },
      ],
    });
    expect(within(nameButton("요구사항")).getByText(`(${T.done})`)).toBeTruthy();
    expect(screen.getByText(T.noSchedule)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^DB 설계 ·/ })).toBeNull();
  });
});

describe("GanttChart 단계·머리·도구 모음", () => {
  it("단계 줄을 누르면 그 단계 업무를 접고, 다시 누르면 편다", () => {
    renderChart();
    const toggle = screen.getByRole("button", { name: formatLabel(T.collapseStage, { stage: "설계" }) });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.queryByText("요구사항")).toBeNull();
    const reopen = screen.getByRole("button", { name: formatLabel(T.expandStage, { stage: "설계" }) });
    expect(reopen.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(reopen);
    expect(screen.getByText("요구사항")).toBeTruthy();
  });

  it("단계 없는 업무는 단계를 접어도 남는다", () => {
    renderChart({ rows: [...rows, { key: "task-5", type: "task", label: "단계 밖 업무", progress: 0, start: "2026-12-02", end: "2026-12-04" }] });
    fireEvent.click(screen.getByRole("button", { name: formatLabel(T.collapseStage, { stage: "설계" }) }));
    expect(screen.getByText("단계 밖 업무")).toBeTruthy();
  });

  it("머리에 연·월을 보이고, 마일스톤은 이름과 함께, 오늘은 '오늘'로 표시한다", () => {
    renderChart({ milestones: [{ id: "ms-1", name: "설계 완료", date: "2026-12-09" }] });
    expect(screen.getAllByText(formatLabel(T.yearMonth, { year: 2026, month: 12 })).length).toBeGreaterThan(0);
    expect(screen.getByText("설계 완료")).toBeTruthy();
    // 범례의 '오늘'과 차트 머리의 '오늘' 표시
    expect(screen.getAllByText(T.today)).toHaveLength(2);
    expect(screen.queryByText("TODAY")).toBeNull();
  });

  it("주 보기는 월~일 범위를, 월 보기는 위에 연도·아래에 월을 보인다", () => {
    const { rerender, onChangeView } = renderChart({ view: "week" });
    // 2026-12-07(월) ~ 12-13(일)
    expect(screen.getByText(formatLabel(T.weekRange, { start: 7, end: 13 }))).toBeTruthy();
    rerender(<GanttChart rows={rows} milestones={[]} bounds={[]} today="2026-12-03" view="month" onChangeView={onChangeView} />);
    expect(screen.getByText(formatLabel(T.year, { year: 2026 }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.month, { month: 12 }))).toBeTruthy();
  });

  it("도구 모음은 보기 단위를 바꾸고(선택 상태 표시), 오늘로 버튼과 범례를 둔다", () => {
    const { onChangeView } = renderChart({ view: "day" });
    const toolbar = screen.getByRole("toolbar", { name: T.toolbar });
    expect(within(toolbar).getByRole("button", { name: VIEW_MODE_TEXT.day }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(toolbar).getByRole("button", { name: VIEW_MODE_TEXT.month }));
    expect(onChangeView).toHaveBeenCalledWith("month");
    fireEvent.click(within(toolbar).getByRole("button", { name: new RegExp(T.scrollToday) }));
    expect(within(toolbar).getByRole("list", { name: T.legend })).toBeTruthy();
  });
});
