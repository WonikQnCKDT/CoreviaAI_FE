import { describe, expect, it } from "vitest";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { summarizeMyWork } from "@/features/dashboard/utils/myWorkDashboard";

let seq = 0;
const todo = (dueDate: string | null, over: Partial<TodoItem> = {}): TodoItem => {
  seq += 1;
  return { id: seq, source: "task", key: `task-${seq}`, title: `업무${seq}`, dueDate, done: false, projectId: null, taskStatus: "todo", urgency: 0, overdue: false, ...over };
};

// 2026-11-11(수) 기준 이번 주는 11-09(월) ~ 11-15(일)
const TODAY = "2026-11-11";

describe("summarizeMyWork", () => {
  it("빈 목록이면 0과 빈 주간(7일)", () => {
    const summary = summarizeMyWork([], [], TODAY);
    expect(summary.status).toEqual({ done: 0, onTime: 0, late: 0, noDue: 0, total: 0, percent: 0 });
    expect(summary.week.map((day) => day.date)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
    expect(summary.week.find((day) => day.isToday)?.date).toBe(TODAY);
  });

  it("지연은 오래된 순, 오늘 마감은 따로", () => {
    const a = todo("2026-11-10");
    const b = todo("2026-11-01");
    const c = todo(TODAY);
    const d = todo(TODAY);
    const summary = summarizeMyWork([a, b, c, d, todo(null)], [], TODAY);
    expect(summary.overdue).toEqual([b, a]);
    expect(summary.dueToday).toHaveLength(2);
  });

  it("이번 주 경계(월요일·일요일 포함, 전후 제외)와 완료 수", () => {
    const active = [todo("2026-11-09"), todo("2026-11-15"), todo("2026-11-08"), todo("2026-11-16")];
    const done = [todo("2026-11-12", { done: true }), todo("2026-11-16", { done: true })];
    const summary = summarizeMyWork(active, done, TODAY);
    expect(summary.weekRemaining).toBe(2);
    expect(summary.weekDone).toBe(1);
    expect(summary.weekTotal).toBe(3);
    expect(summary.week.map((day) => day.count)).toEqual([1, 0, 0, 1, 0, 0, 1]);
  });

  it("마감일 없는 할 일은 기한 남음에 들고 noDue로 따로 센다(완료한 것은 빼고)", () => {
    const summary = summarizeMyWork([todo(null), todo(null), todo("2026-11-01")], [todo(null, { done: true })], TODAY);
    expect(summary.status).toMatchObject({ onTime: 2, late: 1, noDue: 2, done: 1, total: 4 });
  });

  it("상태 비율, 프로젝트 번호는 중복 없이", () => {
    const active = [todo("2026-11-01", { projectId: 2 }), ...["2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-20", "2026-11-30"].map((date) => todo(date, { projectId: 1 }))];
    const done = [todo("2026-11-02", { done: true }), todo(null, { done: true })];
    const summary = summarizeMyWork(active, done, TODAY);
    expect(summary.status).toEqual({ done: 2, onTime: 6, late: 1, noDue: 0, total: 9, percent: 22 });
    expect(summary.projectIds).toEqual([2, 1]);
  });
});
