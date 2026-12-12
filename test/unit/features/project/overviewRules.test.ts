import { describe, expect, it } from "vitest";
import { elapsedPercent, lateTasks, milestoneTimeline, visibleTimeline, weeklyTrend } from "@/features/project/utils/overviewRules";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";

const item = (id: number, endDate: string, status: WbsItem["status"] = "progress", subtasks: WbsItem[] = []): WbsItem => ({
  id, phaseId: null, parentTaskId: null, sortOrder: id, name: `업무${id}`, description: "", assignee: null, assignees: [],
  startDate: "2026-12-01", endDate, scheduleDerived: false, estimatedEffort: null, progress: 0, status, source: "manual", version: 0, subtasks,
});
const ms = (id: number, targetDate: string, incompleteTaskCount: number, delayed = false): Milestone => ({
  id, name: `M${id}`, targetDate, source: "manual", dDay: null, delayed, linkedTaskCount: 1, incompleteTaskCount, tasks: [], version: 0,
});

describe("elapsedPercent (기간 경과율)", () => {
  it("시작 전·시작일은 0, 종료일·종료 후는 100, 중간은 반올림", () => {
    expect(elapsedPercent("2026-12-01", "2026-12-11", "2026-11-30")).toBe(0);
    expect(elapsedPercent("2026-12-01", "2026-12-11", "2026-12-01")).toBe(0);
    expect(elapsedPercent("2026-12-01", "2026-12-11", "2026-12-06")).toBe(50);
    expect(elapsedPercent("2026-12-01", "2026-12-11", "2026-12-11")).toBe(100);
    expect(elapsedPercent("2026-12-01", "2026-12-11", "2027-01-01")).toBe(100);
  });
  it("기간이 없거나 거꾸로면 null, 하루짜리 기간은 그날 100", () => {
    expect(elapsedPercent(null, "2026-12-11", "2026-12-05")).toBeNull();
    expect(elapsedPercent("2026-12-01", "", "2026-12-05")).toBeNull();
    expect(elapsedPercent("2026-12-11", "2026-12-01", "2026-12-05")).toBeNull();
    expect(elapsedPercent("2026-12-05", "2026-12-05", "2026-12-05")).toBe(0);
    expect(elapsedPercent("2026-12-05", "2026-12-05", "2026-12-06")).toBe(100);
  });
});

describe("lateTasks (지연 업무)", () => {
  it("완료되지 않은 최하위 업무 중 종료일이 기준일 전인 것만, 많이 지난 순", () => {
    const tree = [item(1, "2026-12-10"), item(2, "2026-12-12"), item(3, "2026-12-01", "done"), item(4, "2026-12-01", "progress", [item(5, "2026-12-05"), item(6, "2026-12-01", "done")])];
    expect(lateTasks(tree, "2026-12-12").map((t) => [t.id, t.daysLate])).toEqual([[5, 7], [1, 2]]);
  });
  it("빈 트리는 빈 목록", () => {
    expect(lateTasks([], "2026-12-12")).toEqual([]);
  });
});

describe("milestoneTimeline (일정 흐름 마일스톤)", () => {
  it("목표일 순으로, 지났고 미완료가 있으면 위험·없으면 완료, 오늘과 미래는 예정, 서버 지연 표시는 위험", () => {
    const timeline = milestoneTimeline([ms(3, "2026-12-20", 1), ms(1, "2026-12-01", 0), ms(2, "2026-12-11", 2), ms(4, "2026-12-12", 1), ms(5, "2026-12-15", 1, true)], "2026-12-12");
    expect(timeline.map((m) => [m.id, m.state, m.dDay])).toEqual([
      [1, "done", -11],
      [2, "late", -1],
      [4, "upcoming", 0],
      [5, "late", 3],
      [3, "upcoming", 8],
    ]);
  });
  it("많으면 위험은 모두 남기고 다가오는 것 → 최근 지난 것 순으로 채운다", () => {
    const timeline = milestoneTimeline([1, 2, 3, 4, 5, 6, 7, 8].map((n) => ms(n, `2026-12-${String(n * 3).padStart(2, "0")}`, n === 2 ? 1 : 0)), "2026-12-13");
    // 지난 것: 1(3일)·2(6일, 위험)·3(9일)·4(12일), 예정: 5~8
    const { items, hidden } = visibleTimeline(timeline, 6);
    expect(items.map((m) => m.id)).toEqual([2, 3, 4, 5, 6, 7, 8].filter((id) => id !== 3));
    expect(hidden).toBe(2);
    expect(visibleTimeline(timeline.slice(0, 3), 6)).toEqual({ items: timeline.slice(0, 3), hidden: 0 });
  });
});

describe("weeklyTrend (최근 4주 등록 추이)", () => {
  it("기준일 포함 7일씩 끊고 오래된 주가 앞, 범위 밖은 세지 않는다", () => {
    const dates = ["2026-12-12", "2026-12-06", "2026-12-05", "2026-11-15", "2026-11-14", "2026-12-13"];
    expect(weeklyTrend(dates, "2026-12-12")).toEqual([
      { weeksAgo: 3, count: 1 },
      { weeksAgo: 2, count: 0 },
      { weeksAgo: 1, count: 1 },
      { weeksAgo: 0, count: 2 },
    ]);
    expect(weeklyTrend([], "2026-12-12").every((b) => b.count === 0)).toBe(true);
  });
});
