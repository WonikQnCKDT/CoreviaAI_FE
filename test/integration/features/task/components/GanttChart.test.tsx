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

const showDependencies = () => fireEvent.click(screen.getByRole("button", { name: new RegExp(T.legendDependency) }));

describe("GanttChart 선행 관계", () => {
  it("선 연결은 기본으로 숨기고, 도구 모음에서 켜면 앞 업무 끝에서 뒤 업무 시작까지 꺾인 직각선으로 잇는다", () => {
    const { container } = renderChart({
      rows: [
        { key: "task-1", type: "task", label: "앞", progress: 0, start: "2026-12-01", end: "2026-12-03" },
        { key: "task-2", type: "task", label: "뒤", progress: 0, start: "2026-12-07", end: "2026-12-09", predecessorKeys: ["task-1"] },
      ],
    });
    const toggle = screen.getByRole("button", { name: new RegExp(T.legendDependency) });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector('[data-testid="gantt-dependency"]')).toBeNull();
    showDependencies();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    const d = container.querySelector('[data-testid="gantt-dependency"]')?.getAttribute("d") ?? "";
    expect(d).toMatch(/^M [\d.]+ [\d.]+ H [\d.]+ V [\d.]+ H [\d.]+$/);
    expect(d).not.toContain(" C ");
  });

  it("뒤 업무가 앞 업무 끝 바로 다음이나 더 앞에서 시작하면 줄 사이로 돌아가는 선을 그린다", () => {
    const { container } = renderChart({
      rows: [
        { key: "task-1", type: "task", label: "앞", progress: 0, start: "2026-12-05", end: "2026-12-09" },
        { key: "task-2", type: "task", label: "뒤", progress: 0, start: "2026-12-01", end: "2026-12-03", predecessorKeys: ["task-1"] },
      ],
    });
    showDependencies();
    const d = container.querySelector('[data-testid="gantt-dependency"]')?.getAttribute("d") ?? "";
    expect(d.match(/V/g)).toHaveLength(2);
  });

  it("화면에 없는 작업이나 날짜가 없는 작업은 연결하지 않는다", () => {
    const { container } = renderChart({ rows: [{ ...rows[2], predecessorKeys: ["missing"] }, { ...rows[1], start: "" }], view: "week" });
    showDependencies();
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

  it("완료 업무는 화면 낭독용 '완료'를 붙이고, 날짜 없는 업무는 막대 대신 '일정 없음'을 보인다", () => {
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

describe("GanttChart 마일스톤 이름 겹침", () => {
  it("다음 마일스톤과 너무 가까우면 이름은 숨기고(화면 낭독용은 남김) 깃발에 마우스를 올리면 보인다", () => {
    renderChart({
      view: "month",
      milestones: [
        { id: "ms-1", name: "개발 완료", date: "2026-11-27" },
        { id: "ms-2", name: "통합 테스트 완료", date: "2026-12-01" },
        { id: "ms-3", name: "서비스 오픈", date: "2026-12-18" },
      ],
    });
    // 월 보기 하루 8px: 11-27 → 12-01은 32px라 이름이 다 들어가지 않아 숨긴다
    expect(screen.getByText("개발 완료").className).toContain("sr-only");
    expect(screen.getByText("개발 완료").parentElement?.getAttribute("title")).toContain("개발 완료");
    // 마지막 마일스톤은 뒤에 겹칠 것이 없어 이름을 보인다
    expect(screen.getByText("서비스 오픈").className).toContain("truncate");
  });
  it("이름이 다음 마일스톤까지 다 들어가지 않으면 잘라 보이지 않고 깃발만 두며, 다 들어가는 짧은 이름은 보인다", () => {
    renderChart({
      view: "month",
      milestones: [
        // 다음까지 10일(80px): 9글자 이름은 넘쳐서 숨기고, 2글자 이름은 보인다
        { id: "ms-1", name: "통합 테스트 완료", date: "2026-12-01" },
        { id: "ms-2", name: "오픈", date: "2026-12-11" },
        { id: "ms-3", name: "검수", date: "2026-12-21" },
      ],
    });
    expect(screen.getByText("통합 테스트 완료").className).toContain("sr-only");
    expect(screen.getByText("오픈").className).toContain("truncate");
  });
});

describe("GanttChart 월 보기 읽기 쉽게", () => {
  it("월 보기는 달 안에 주 구분 점선을 긋고, 일 보기에는 긋지 않는다", () => {
    const { container, rerender, onChangeView } = renderChart({ view: "month" });
    expect(container.querySelectorAll('[data-testid="gantt-week-line"]').length).toBeGreaterThan(0);
    rerender(<GanttChart rows={rows} milestones={[]} bounds={[]} today="2026-12-03" view="day" onChangeView={onChangeView} />);
    expect(container.querySelectorAll('[data-testid="gantt-week-line"]')).toHaveLength(0);
  });

  it("월 보기에서 하루짜리 업무도 최소 16px 막대로 보이고, 긴 업무는 하루 8px로 그린다", () => {
    renderChart({
      view: "month",
      rows: [
        { key: "task-1", type: "task", label: "하루 업무", progress: 0, start: "2026-12-02", end: "2026-12-02" },
        { key: "task-2", type: "task", label: "열흘 업무", progress: 0, start: "2026-12-01", end: "2026-12-10" },
      ],
    });
    const barOf = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name} ·`) }) as HTMLElement;
    expect(barOf("하루 업무").style.width).toBe("16px");
    expect(barOf("열흘 업무").style.width).toBe("80px");
  });
});

describe("GanttChart 빈 상태·담당자 없음", () => {
  it("업무 줄이 없으면 안내와 넘긴 동작을 보이고, 머리줄·마일스톤·오늘은 그대로 그린다", () => {
    renderChart({ rows: [], milestones: [{ id: "ms-1", name: "킥오프", date: "2026-12-02" }], emptyAction: <a href="/wbs">{T.goWbs}</a> });
    expect(screen.getByRole("status").textContent).toContain(T.emptyTitle);
    expect(screen.getByRole("link", { name: T.goWbs })).toBeTruthy();
    expect(screen.getByText("킥오프")).toBeTruthy();
    expect(screen.getAllByText(T.today).length).toBeGreaterThan(0);
  });

  it("담당자가 없는 업무는 '담당자 미지정'으로 눈에 띄게 보인다", () => {
    renderChart({ rows: [{ key: "task-1", type: "task", label: "배정 전 업무", progress: 0, start: "2026-12-01", end: "2026-12-02" }] });
    expect(within(nameButton("배정 전 업무")).getByText(T.unassigned).className).toContain("text-amber-700");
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

  it("처음에는 끝난 단계(100%)만 접어 두고, 눌러서 펼 수 있다", () => {
    renderChart({
      rows: [
        { key: "stage-done", type: "stage", label: "분석", progress: 100 },
        { key: "task-a", type: "task", label: "끝난 업무", progress: 100, start: "2026-11-01", end: "2026-11-05", stageKey: "stage-done", done: true },
        ...rows,
      ],
    });
    expect(screen.queryByText("끝난 업무")).toBeNull();
    expect(screen.getByText("요구사항")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: formatLabel(T.expandStage, { stage: "분석" }) }));
    expect(screen.getByText("끝난 업무")).toBeTruthy();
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
