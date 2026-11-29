import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchTaskPredecessors, MAX_PREDECESSORS, replaceTaskPredecessors, toTaskDependencies } from "@/features/wbs/api/dependencyApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

/** BE TaskDependenciesResponse.PredecessorResponse 모양 그대로 */
const predecessorDto = (overrides: Record<string, unknown> = {}) => ({
  id: 101,
  parentTaskId: null,
  name: "요구사항 분석",
  status: "IN_PROGRESS",
  endDate: "2026-11-25",
  delayed: true,
  delayDays: 4,
  impactsSuccessor: true,
  ...overrides,
});

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("toTaskDependencies", () => {
  it("서버가 계산한 지연·영향을 그대로 화면 모델로 옮긴다", () => {
    const result = toTaskDependencies({ taskId: 102, predecessors: [predecessorDto(), predecessorDto({ id: 103, parentTaskId: 101, status: "DONE", delayed: false, delayDays: 0, impactsSuccessor: false })] }, 102);
    expect(result).toEqual({
      taskId: 102,
      predecessors: [
        { id: 101, parentTaskId: null, name: "요구사항 분석", status: "progress", endDate: "2026-11-25", delayed: true, delayDays: 4, impactsSuccessor: true },
        { id: 103, parentTaskId: 101, name: "요구사항 분석", status: "done", endDate: "2026-11-25", delayed: false, delayDays: 0, impactsSuccessor: false },
      ],
    });
  });

  it("predecessors가 null·배열이 아니면 빈 목록이고, taskId가 없으면 요청한 ID를 쓴다", () => {
    expect(toTaskDependencies({ taskId: 0, predecessors: null } as never, 102)).toEqual({ taskId: 102, predecessors: [] });
    expect(toTaskDependencies(null as never, 102)).toEqual({ taskId: 102, predecessors: [] });
  });

  it("ID가 0 이하·정수 아님·빈 행은 버린다", () => {
    const result = toTaskDependencies(
      { taskId: 102, predecessors: [predecessorDto({ id: 0 }), predecessorDto({ id: -1 }), predecessorDto({ id: 1.5 }), null as never, predecessorDto({ id: 104 })] },
      102,
    );
    expect(result.predecessors.map((p) => p.id)).toEqual([104]);
  });

  it("모르는 상태는 todo, 깨진 날짜는 빈 문자열, 음수·소수 지연 일수는 0으로 바꾼다", () => {
    const [p] = toTaskDependencies({ taskId: 102, predecessors: [predecessorDto({ status: "BLOCKED", endDate: "2026/11/25", delayDays: -3 })] }, 102).predecessors;
    expect(p.status).toBe("todo");
    expect(p.endDate).toBe("");
    expect(p.delayDays).toBe(0);
    const [q] = toTaskDependencies({ taskId: 102, predecessors: [predecessorDto({ delayDays: 2.5 })] }, 102).predecessors;
    expect(q.delayDays).toBe(0);
  });

  it("지연이 아니면 지연 일수와 후행 영향은 서버 값과 관계없이 없다고 본다", () => {
    const [p] = toTaskDependencies({ taskId: 102, predecessors: [predecessorDto({ delayed: false, delayDays: 5, impactsSuccessor: true })] }, 102).predecessors;
    expect(p).toMatchObject({ delayed: false, delayDays: 0, impactsSuccessor: false });
  });

  it("delayed가 true가 아닌 값(문자열 등)은 지연이 아니다", () => {
    const [p] = toTaskDependencies({ taskId: 102, predecessors: [predecessorDto({ delayed: "true" })] }, 102).predecessors;
    expect(p.delayed).toBe(false);
  });

  it("선행 작업은 상한 200개까지만 받는다", () => {
    const many = Array.from({ length: MAX_PREDECESSORS + 1 }, (_, i) => predecessorDto({ id: i + 1 }));
    expect(toTaskDependencies({ taskId: 9999, predecessors: many }, 9999).predecessors).toHaveLength(MAX_PREDECESSORS);
  });
});

describe("fetchTaskPredecessors", () => {
  it("GET .../wbs/tasks/{taskId}/predecessors 로 받는다", async () => {
    const { calls } = stubFetch({ "GET /api/projects/7/wbs/tasks/102/predecessors": () => jsonOk({ taskId: 102, predecessors: [predecessorDto()] }) });
    const result = await fetchTaskPredecessors({ projectId: 7, taskId: 102 });
    expect(calls[0].method).toBe("GET");
    expect(result.ok === true && result.data.predecessors[0].id).toBe(101);
  });

  it("404면 실패를 그대로 돌려준다", async () => {
    stubFetch({ "GET /api/projects/7/wbs/tasks/102/predecessors": () => jsonFail(404, "WBS 작업을 찾을 수 없습니다") });
    expect(await fetchTaskPredecessors({ projectId: 7, taskId: 102 })).toMatchObject({ ok: false, failure: { kind: "http", status: 404 } });
  });
});

describe("replaceTaskPredecessors", () => {
  it("선행 작업 전체를 중복 없이 순서대로 PUT으로 보낸다", async () => {
    const { calls } = stubFetch({ "PUT /api/projects/7/wbs/tasks/102/predecessors": () => jsonOk({ taskId: 102, predecessors: [predecessorDto()] }) });
    const result = await replaceTaskPredecessors({ projectId: 7, taskId: 102, predecessorTaskIds: [105, 101, 105] });
    expect(calls[0].body).toEqual({ predecessorTaskIds: [105, 101] });
    expect(result.ok).toBe(true);
  });

  it("모두 해제하면 빈 배열을 보낸다", async () => {
    const { calls } = stubFetch({ "PUT /api/projects/7/wbs/tasks/102/predecessors": () => jsonOk({ taskId: 102, predecessors: [] }) });
    const result = await replaceTaskPredecessors({ projectId: 7, taskId: 102, predecessorTaskIds: [] });
    expect(calls[0].body).toEqual({ predecessorTaskIds: [] });
    expect(result.ok === true && result.data.predecessors).toEqual([]);
  });

  it("순환(400)이면 서버 메시지와 함께 실패를 돌려준다", async () => {
    stubFetch({ "PUT /api/projects/7/wbs/tasks/102/predecessors": () => jsonFail(400, "선후행 관계에 순환이 있습니다") });
    expect(await replaceTaskPredecessors({ projectId: 7, taskId: 102, predecessorTaskIds: [103] })).toMatchObject({
      ok: false,
      failure: { kind: "http", status: 400, message: "선후행 관계에 순환이 있습니다" },
    });
  });
});
