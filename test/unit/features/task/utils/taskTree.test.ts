import { describe, expect, it } from "vitest";
import type { Task } from "@/types";
import { displayProjectProgress, effortWeight, projectProgress, rollupMap, stageProgress, weightedProgress } from "@/features/task/utils/taskTree";

const task = (overrides: Partial<Task>): Task => ({
  id: "t1",
  projectId: "p1",
  parentId: null,
  level: 2,
  stage: "analysis",
  name: "업무",
  type: "task",
  assigneeId: null,
  startDate: "2026-12-01",
  endDate: "2026-12-05",
  estimate: 1,
  progress: 0,
  status: "todo",
  priority: "normal",
  description: "",
  doneCondition: "",
  predecessors: [],
  order: 1,
  ...overrides,
});

// 데모 프로젝트 p1: 공수 3인일 100% + 1인일 0% → 75%
const demoTasks = [task({ id: "a", estimate: 3, progress: 100 }), task({ id: "b", estimate: 1, progress: 0 })];

describe("displayProjectProgress (PR #2 P2)", () => {
  it("서버 프로젝트는 서버 값을 쓴다(데모 업무가 있어도 계산값을 쓰지 않는다)", () => {
    expect(displayProjectProgress(demoTasks, { id: "p1", serverId: 77, serverProgress: 70 })).toBe(70);
  });

  it("서버 값 0은 0으로 보인다('모름'이 아니다)", () => {
    expect(displayProjectProgress([], { id: "77", serverId: 77, serverProgress: 0 })).toBe(0);
  });

  it("서버 프로젝트인데 아직 상세를 받지 않았으면 null('-' 표시). 데모 계산 0%로 대신하지 않는다", () => {
    expect(displayProjectProgress([], { id: "77", serverId: 77 })).toBeNull();
    expect(projectProgress([], "77")).toBe(0);
  });

  it("데모 프로젝트는 지금처럼 데모 업무로 계산한다", () => {
    expect(displayProjectProgress(demoTasks, { id: "p1" })).toBe(75);
  });
});

describe("예상 공수 가중 진척률 (FR-TSK-04, BE ProgressCalculator와 같은 규칙)", () => {
  it("공수가 없거나 0 이하인 작업은 1 MD로 센다", () => {
    expect(effortWeight({ estimate: 0 })).toBe(1);
    expect(effortWeight({ estimate: -2 })).toBe(1);
    expect(effortWeight({ estimate: 2.5 })).toBe(2.5);
  });

  it("빈 목록은 0, 한 작업이면 그 진척률, 경계값 0·100을 그대로 쓴다", () => {
    expect(weightedProgress([])).toBe(0);
    expect(weightedProgress([{ estimate: 3, progress: 100 }])).toBe(100);
    expect(weightedProgress([{ estimate: 3, progress: 0 }, { estimate: 0, progress: 0 }])).toBe(0);
  });

  it("공수 없는 작업도 1 MD로 빠짐없이 반영한다(예전처럼 0으로 빼지 않는다)", () => {
    // 2 MD 100% + 공수 없음 0% → 200 / 3 = 67%
    expect(weightedProgress([{ estimate: 2, progress: 100 }, { estimate: 0, progress: 0 }])).toBe(67);
  });

  it("상위 작업·단계·프로젝트가 같은 규칙으로 집계된다", () => {
    const tasks = [
      task({ id: "p", level: 2, estimate: 10, progress: 0 }),
      task({ id: "c1", parentId: "p", level: 3, estimate: 2, progress: 100 }),
      task({ id: "c2", parentId: "p", level: 3, estimate: 0, progress: 0 }),
      task({ id: "s", level: 2, estimate: 1, progress: 0, stage: "design" }),
    ];
    expect(rollupMap(tasks).p.progress).toBe(67);
    expect(stageProgress(tasks, "p1", "analysis")).toBe(67);
    // 리프 c1(2 MD 100%)·c2(1 MD 0%)·s(1 MD 0%) → 200 / 4 = 50%
    expect(projectProgress(tasks, "p1")).toBe(50);
  });
});
