import { describe, expect, it } from "vitest";
import {
  elapsedPercent,
  lateTasks,
  milestoneTimeline,
  myTasks,
  notStartedTasks,
  projectVerdict,
  toAgendaEvents,
  unassignedTasks,
  upcomingAgenda,
  weeklyTrend,
} from "@/features/project/utils/overviewRules";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";

const item = (id: number, endDate: string, status: WbsItem["status"] = "progress", subtasks: WbsItem[] = []): WbsItem => ({
  id, phaseId: null, parentTaskId: null, sortOrder: id, name: `업무${id}`, description: "", assignee: null, assignees: [],
  startDate: "2026-12-01", endDate, scheduleDerived: false, estimatedEffort: null, estimatedHours: null, progress: 0, status, source: "manual", version: 0, subtasks,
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

const person = (id: number) => ({ id, name: `사람${id}` });
const assigned = (base: WbsItem, ...ids: number[]): WbsItem => ({ ...base, assignees: ids.map(person), assignee: ids.length > 0 ? person(ids[0]) : null });

describe("projectVerdict (지금 상태 판정)", () => {
  const base = { startDate: "2026-12-01", endDate: "2026-12-21", done: false, today: "2026-12-11" }; // 경과 50%
  it("뒤처짐 20%p 이상은 위험, 10%p 이상은 주의, 그 아래는 정상(경계값 포함)", () => {
    expect(projectVerdict({ ...base, progress: 30, lateCount: 0 }).level).toBe("risk");
    expect(projectVerdict({ ...base, progress: 31, lateCount: 0 }).level).toBe("caution");
    expect(projectVerdict({ ...base, progress: 40, lateCount: 0 }).level).toBe("caution");
    expect(projectVerdict({ ...base, progress: 41, lateCount: 0 }).level).toBe("ok");
    expect(projectVerdict({ ...base, progress: 41, lateCount: 0 }).gap).toBe(9);
  });
  it("앞서 있어도 지연 업무가 있으면 주의, 종료일이 지나면 위험", () => {
    expect(projectVerdict({ ...base, progress: 80, lateCount: 1 }).level).toBe("caution");
    const over = projectVerdict({ ...base, progress: 99, lateCount: 0, today: "2026-12-22" });
    expect(over).toEqual({ level: "risk", gap: 1, daysLeft: -1, aiDelayDays: null });
    // 종료일 당일은 지난 것이 아니다
    expect(projectVerdict({ ...base, progress: 100, lateCount: 0, today: "2026-12-21" }).level).toBe("ok");
  });
  it("AI가 종료 지연을 예상하면(1영업일 이상) 주의. 0·음수·모름(null)은 반영하지 않고, 더 무거운 판정은 그대로", () => {
    expect(projectVerdict({ ...base, progress: 80, lateCount: 0, aiDelayDays: 1 })).toEqual({ level: "caution", gap: -30, daysLeft: 10, aiDelayDays: 1 });
    expect(projectVerdict({ ...base, progress: 80, lateCount: 0, aiDelayDays: 0 })).toEqual({ level: "ok", gap: -30, daysLeft: 10, aiDelayDays: null });
    expect(projectVerdict({ ...base, progress: 80, lateCount: 0, aiDelayDays: -2 }).level).toBe("ok");
    expect(projectVerdict({ ...base, progress: 80, lateCount: 0, aiDelayDays: null }).level).toBe("ok");
    expect(projectVerdict({ ...base, progress: 30, lateCount: 0, aiDelayDays: 3 }).level).toBe("risk");
    expect(projectVerdict({ ...base, progress: 100, lateCount: 0, aiDelayDays: 3, done: true }).level).toBe("done");
    // 판정할 다른 값이 없어도 AI 지연 예상이 있으면 보류하지 않는다
    expect(projectVerdict({ progress: null, startDate: null, endDate: null, lateCount: null, aiDelayDays: 2, done: false, today: "2026-12-11" }).level).toBe("caution");
  });
  it("완료된 프로젝트는 완료, 판단할 값이 없으면 보류", () => {
    expect(projectVerdict({ ...base, progress: 10, lateCount: 3, done: true }).level).toBe("done");
    expect(projectVerdict({ progress: null, startDate: null, endDate: null, lateCount: null, done: false, today: "2026-12-11" }).level).toBe("unknown");
    // 기간이 없어도 지연 수를 알면 판정한다
    expect(projectVerdict({ progress: null, startDate: null, endDate: null, lateCount: 0, done: false, today: "2026-12-11" }).level).toBe("ok");
  });
});

describe("myTasks (내 할 일)", () => {
  it("내가 맡은 미완료 최하위 업무를 지연 → 오늘 → 마감 가까운 순 → 종료일 없음으로", () => {
    const tree = [
      assigned(item(1, "2026-12-20"), 5),
      assigned(item(2, "2026-12-12"), 7, 5),
      assigned(item(3, "2026-12-08"), 5),
      assigned(item(4, "2026-12-01", "done"), 5),
      assigned(item(5, "2026-12-01"), 7),
      item(6, "2026-12-30", "progress", [assigned(item(7, ""), 5), assigned(item(8, "2026-12-13"), 5)]),
    ];
    expect(myTasks(tree, 5, "2026-12-12").map((t) => [t.id, t.tone, t.dDay])).toEqual([
      [3, "late", -4],
      [2, "today", 0],
      [8, "upcoming", 1],
      [1, "upcoming", 8],
      [7, "noDue", null],
    ]);
  });
  it("내 번호를 모르거나 맡은 업무가 없으면 빈 목록", () => {
    expect(myTasks([assigned(item(1, "2026-12-20"), 5)], null, "2026-12-12")).toEqual([]);
    expect(myTasks([assigned(item(1, "2026-12-20"), 7)], 5, "2026-12-12")).toEqual([]);
  });
});

describe("unassignedTasks (담당자 없음)", () => {
  it("담당자가 없는 미완료 최하위 업무만, 종료일 가까운 순이고 종료일 없는 것은 뒤", () => {
    const tree = [item(1, "2026-12-20"), assigned(item(2, "2026-12-10"), 5), item(3, ""), item(4, "2026-12-15"), item(5, "2026-12-01", "done"), item(9, "2026-12-30", "progress", [item(10, "2026-12-11")])];
    expect(unassignedTasks(tree).map((t) => t.id)).toEqual([10, 4, 1, 3]);
  });
});

describe("notStartedTasks (시작 안 됨)", () => {
  const todo = (id: number, startDate: string, progress = 0, status: WbsItem["status"] = "todo"): WbsItem => ({ ...item(id, "2026-12-30", status), startDate, progress });
  it("시작일이 기준일보다 앞서고 할 일·0%인 업무만, 오래된 순. 시작일 당일은 아직 아니다", () => {
    const tree = [todo(1, "2026-12-10"), todo(2, "2026-12-12"), todo(3, "2026-12-01"), todo(4, "2026-12-01", 10), todo(5, "2026-12-01", 0, "progress"), todo(6, "")];
    expect(notStartedTasks(tree, "2026-12-12").map((t) => [t.id, t.daysSinceStart])).toEqual([[3, 11], [1, 2]]);
  });
});

describe("upcomingAgenda (다가오는 것)", () => {
  const today = "2026-12-12";
  it("2주(기준일 포함 14일) 안의 마일스톤·일정·마감을 날짜 → 마일스톤·일정·마감 → 시각 순으로, 지난 미완료 마일스톤은 맨 앞", () => {
    const milestones = milestoneTimeline([ms(1, "2026-12-09", 1), ms(2, "2026-12-05", 0), ms(3, "2026-12-16", 2), ms(4, "2026-12-26", 0), ms(5, "2026-12-25", 0)], today);
    const items = [item(11, "2026-12-16"), item(12, "2026-12-11"), item(13, "2026-12-25", "done"), item(14, "2026-12-12")];
    const events = [
      { id: 21, title: "주간회의", startDate: "2026-12-16", endDate: "2026-12-16", time: "10:00" },
      { id: 22, title: "아침 점검", startDate: "2026-12-16", endDate: "2026-12-16", time: "09:00" },
      { id: 23, title: "워크숍", startDate: "2026-12-10", endDate: "2026-12-13", time: "13:00" },
      { id: 24, title: "지난 일정", startDate: "2026-12-01", endDate: "2026-12-11", time: null },
      { id: 25, title: "먼 일정", startDate: "2026-12-26", endDate: "2026-12-26", time: null },
    ];
    const agenda = upcomingAgenda({ milestones, items, events, today });
    expect(agenda.map((a) => [a.key, a.date, a.time, a.late])).toEqual([
      ["m1", "2026-12-09", null, true],
      ["e23", today, null, false],
      ["t14", today, null, false],
      ["m3", "2026-12-16", null, false],
      ["e22", "2026-12-16", "09:00", false],
      ["e21", "2026-12-16", "10:00", false],
      ["t11", "2026-12-16", null, false],
      ["m5", "2026-12-25", null, false],
    ]);
  });
  it("아무것도 없으면 빈 목록", () => {
    expect(upcomingAgenda({ milestones: [], items: [], events: [], today })).toEqual([]);
  });
});

describe("toAgendaEvents (캘린더 응답 → 일정)", () => {
  it("직접 등록 일정만, 한국 날짜로 바꾸고 종일 일정의 배타적 끝은 하루 당긴다", () => {
    const events = toAgendaEvents([
      { source: "event", id: 1, title: "회의", startAt: "2026-12-16T01:00:00Z", endAt: "2026-12-16T02:00:00Z", allDay: false },
      { source: "event", id: 2, title: "워크숍", startAt: "2026-12-14T15:00:00Z", endAt: "2026-12-16T15:00:00Z", allDay: true },
      { source: "task", id: 3, title: "업무", startAt: "2026-12-14T15:00:00Z", endAt: "2026-12-15T15:00:00Z", allDay: true },
      // 자정 직전(한국 23:30) 시작은 그날
      { source: "event", id: 4, title: "야간 점검", startAt: "2026-12-16T14:30:00Z", endAt: "2026-12-16T15:30:00Z", allDay: false },
    ]);
    expect(events).toEqual([
      { id: 1, title: "회의", startDate: "2026-12-16", endDate: "2026-12-16", time: "10:00" },
      { id: 2, title: "워크숍", startDate: "2026-12-15", endDate: "2026-12-16", time: null },
      { id: 4, title: "야간 점검", startDate: "2026-12-16", endDate: "2026-12-17", time: "23:30" },
    ]);
  });
});

describe("projectVerdict (업무가 없는 새 프로젝트)", () => {
  const base = { progress: 0, startDate: "2026-12-01", endDate: "2026-12-21", lateCount: 0, done: false };
  it("업무가 0건이면 뒤처져 보여도 '준비 중'이고, 업무를 모르면(null) 원래 판정을 쓴다", () => {
    expect(projectVerdict({ ...base, taskCount: 0, today: "2026-12-15" })).toEqual({ level: "preparing", gap: null, daysLeft: 6, aiDelayDays: null });
    expect(projectVerdict({ ...base, taskCount: null, today: "2026-12-15" }).level).toBe("risk");
    expect(projectVerdict({ ...base, taskCount: 1, today: "2026-12-02" }).level).toBe("ok");
  });
  it("업무가 없어도 종료일이 지났으면 위험, 완료된 프로젝트는 완료", () => {
    expect(projectVerdict({ ...base, taskCount: 0, today: "2026-12-22" }).level).toBe("risk");
    expect(projectVerdict({ ...base, taskCount: 0, done: true, today: "2026-12-22" }).level).toBe("done");
  });
});
