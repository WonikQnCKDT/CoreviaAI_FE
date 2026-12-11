import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import GanttChart, { type GanttChartRow } from "@/features/task/components/GanttChart";

const rows: GanttChartRow[] = [
  { key: "task-1", type: "task", label: "요구사항", progress: 40, start: "2026-12-01", end: "2026-12-03" },
  { key: "task-2", type: "task", label: "설계", progress: 0, start: "2026-12-04", end: "2026-12-08", predecessorKeys: ["task-1"] },
];

describe("GanttChart dependency connectors", () => {
  it("선행 작업 종료 지점에서 후행 작업 시작 지점까지 연결선을 그린다", () => {
    const { container } = render(
      <GanttChart rows={rows} milestones={[]} bounds={[]} today="2026-12-03" view="day" />,
    );

    const connector = container.querySelector('[data-testid="gantt-dependency"]');
    expect(connector).not.toBeNull();
    expect(connector?.getAttribute("d")).toContain(" C ");
  });

  it("화면에 없는 작업이나 날짜가 없는 작업은 연결하지 않는다", () => {
    const { container } = render(
      <GanttChart
        rows={[{ ...rows[1], predecessorKeys: ["missing"] }, { ...rows[0], start: "" }]}
        milestones={[]}
        bounds={[]}
        today="2026-12-03"
        view="week"
      />,
    );

    expect(container.querySelector('[data-testid="gantt-dependency"]')).toBeNull();
  });
});
