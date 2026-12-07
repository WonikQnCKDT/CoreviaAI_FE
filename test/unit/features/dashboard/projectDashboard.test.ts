import { describe, expect, it } from "vitest";
import type { ProjectOverload } from "@/features/risk/api/overloadApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import { deptRows, overloadByDept, riskOf, scheduleRisks, upcomingMilestones, type ProjectSchedule } from "@/features/dashboard/utils/projectDashboard";

const milestone = (over: Partial<Milestone> = {}): Milestone => ({
  id: 1,
  name: "설계 완료",
  targetDate: "2026-11-10",
  source: "manual",
  dDay: 2,
  delayed: false,
  linkedTaskCount: 2,
  incompleteTaskCount: 1,
  tasks: [],
  version: 0,
  ...over,
});

const schedule = (id: string, milestones: Milestone[] | null, overload: ProjectOverload | null = null, dept = "개발팀"): ProjectSchedule => ({ id, name: `프로젝트${id}`, dept, milestones, overload });

describe("riskOf", () => {
  it("목표일이 지났고 미완료 작업이 있으면 지연", () => expect(riskOf(milestone({ dDay: -1 }))).toBe("overdue"));
  it("당일(D-day)과 7일 뒤까지는 사전 확인, 8일 뒤는 위험 아님", () => {
    expect(riskOf(milestone({ dDay: 0 }))).toBe("soon");
    expect(riskOf(milestone({ dDay: 7 }))).toBe("soon");
    expect(riskOf(milestone({ dDay: 8 }))).toBeNull();
  });
  it("미완료 작업이 없거나(연결 작업 없음 포함) dDay를 모르면 위험 아님", () => {
    expect(riskOf(milestone({ dDay: -3, incompleteTaskCount: 0 }))).toBeNull();
    expect(riskOf(milestone({ dDay: -3, linkedTaskCount: 0, incompleteTaskCount: 0 }))).toBeNull();
    expect(riskOf(milestone({ dDay: null }))).toBeNull();
  });
});

describe("scheduleRisks", () => {
  it("프로젝트마다 가장 급한 하나만, 오래 지난 순으로", () => {
    const risks = scheduleRisks([
      schedule("1", [milestone({ id: 1, dDay: 3 }), milestone({ id: 2, dDay: -2 })]),
      schedule("2", [milestone({ id: 3, dDay: -5 })]),
      schedule("3", [milestone({ id: 4, dDay: 9 })]),
      schedule("4", null),
    ]);
    expect(risks.map((risk) => [risk.id, risk.milestone.id, risk.kind])).toEqual([
      ["2", 3, "overdue"],
      ["1", 2, "overdue"],
    ]);
  });
  it("빈 목록이면 빈 결과", () => expect(scheduleRisks([])).toEqual([]));
});

describe("upcomingMilestones", () => {
  it("0~7일 안만, 완료 여부와 관계없이 가까운 순", () => {
    const rows = upcomingMilestones([schedule("1", [milestone({ id: 1, dDay: 7, incompleteTaskCount: 0 }), milestone({ id: 2, dDay: -1 }), milestone({ id: 3, dDay: 8 })]), schedule("2", [milestone({ id: 4, dDay: 0 })])]);
    expect(rows.map((row) => row.milestone.id)).toEqual([4, 1]);
  });
});

describe("overloadByDept", () => {
  const departments = (names: [string, number][]): ProjectOverload => ({ scope: "departments", thresholdPercent: 120, runDate: null, departments: names.map(([name, overloadedCount], index) => ({ departmentId: index, name, overloadedCount })) });
  it("부서 단위 응답만 모으고 한 프로젝트는 한 번만 센다", () => {
    const result = overloadByDept([
      schedule("1", [], departments([["개발팀", 2], ["기획팀", 0]])),
      schedule("2", [], departments([["개발팀", 1], ["품질팀", 1]])),
      schedule("3", [], null),
    ]);
    expect(result).toEqual({ available: true, rows: [{ name: "개발팀", projects: 2 }, { name: "품질팀", projects: 1 }] });
  });
  it("사람 단위 응답만 있으면 부서 집계를 할 수 없다", () => {
    expect(overloadByDept([schedule("1", [], { scope: "assignees", thresholdPercent: 120, runDate: null, assignees: [] })])).toEqual({ available: false, rows: [] });
  });
});

describe("deptRows", () => {
  it("부서별 진행 수·평균 진척률(모르는 값 제외)·위험·지연 일정", () => {
    const schedules = [schedule("1", [milestone({ dDay: -1 }), milestone({ id: 2, dDay: -4 })]), schedule("2", [milestone({ dDay: 3 })]), schedule("3", null, null, "기획팀")];
    const rows = deptRows(
      [
        { id: "1", dept: "개발팀", progress: 40 },
        { id: "2", dept: "개발팀", progress: null },
        { id: "3", dept: "기획팀", progress: null },
      ],
      schedules,
      scheduleRisks(schedules),
    );
    expect(rows).toEqual([
      { dept: "개발팀", ongoing: 2, averageProgress: 40, riskProjects: 2, delayedMilestones: 2 },
      { dept: "기획팀", ongoing: 1, averageProgress: null, riskProjects: 0, delayedMilestones: 0 },
    ]);
  });
});
