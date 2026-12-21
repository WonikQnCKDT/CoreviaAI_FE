import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AI_DRAFT_TIMEOUT_MS,
  applyWbsDraft,
  createCalendarTask,
  createWbsTask,
  deleteWbsTask,
  fetchWbsTree,
  generateWbsDraft,
  moveWbsTask,
  previewEffort,
  toDraft,
  toEffort,
  updateTaskProgress,
  updateWbsTask,
} from "@/features/wbs/api/wbsApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const TEST_REQUEST_ID = "5c1e1f0a-0000-4000-8000-000000000001";

/** BE WbsTaskResponse 모양 그대로 */
const taskDto = (overrides: Record<string, unknown> = {}) => ({
  id: 101,
  phaseId: 1,
  parentTaskId: null,
  sortOrder: 1,
  name: "요구사항 분석",
  description: null,
  assignee: { id: 11, name: "이개발" },
  startDate: "2026-12-01",
  endDate: "2026-12-10",
  scheduleDerived: false,
  estimatedEffort: 3.5,
  taskType: "TASK",
  priority: "MEDIUM",
  progress: 0,
  status: "TODO",
  source: "MANUAL",
  version: 0,
  predecessorTaskIds: [],
  subtasks: [],
  ...overrides,
});

const FIELDS = { name: "  설계  ", description: "  ", assigneeUserId: 11, assigneeUserIds: [11], startDate: "2026-12-01", endDate: "2026-12-05", estimatedHours: 16, hoursChanged: true };

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("fetchWbsTree", () => {
  it("트리를 화면 모델로 바꾼다(상태·출처·공수 문자열·하위작업)", async () => {
    stubFetch({
      "GET /api/projects/7/wbs/tasks": () =>
        jsonOk({
          tasks: [
            taskDto({
              scheduleDerived: true,
              estimatedEffort: "4.0",
              status: "IN_PROGRESS",
              source: "AI_DRAFT",
              predecessorTaskIds: [201, 201, "bad", 0, -1],
              subtasks: [taskDto({ id: 102, parentTaskId: 101, assignee: null, estimatedEffort: null, status: "DONE", progress: 100, predecessorTaskIds: [101] })],
            }),
          ],
        }),
    });
    const result = await fetchWbsTree({ projectId: 7 });
    expect(result.ok).toBe(true);
    if (result.ok !== true) return;
    const [task] = result.data;
    expect(task).toMatchObject({ id: 101, status: "progress", source: "aiDraft", scheduleDerived: true, estimatedEffort: 4, description: "" });
    expect(task.subtasks[0]).toMatchObject({ id: 102, assignee: null, estimatedEffort: null, status: "done", progress: 100, predecessorTaskIds: [101] });
    expect(task.predecessorTaskIds).toEqual([201]);
  });

  it("담당자 여러 명(assignees)은 중복·잘못된 ID를 빼고, 없으면 assignee 한 명으로 채운다", async () => {
    stubFetch({
      "GET /api/projects/7/wbs/tasks": () =>
        jsonOk({
          tasks: [
            taskDto({
              assignees: [{ id: 11, name: "이개발" }, { id: 12, name: "박QA" }, { id: 11, name: "이개발" }, { id: 0, name: "잘못" }],
            }),
            taskDto({ id: 103 }),
            taskDto({ id: 104, assignee: null }),
          ],
        }),
    });
    const result = await fetchWbsTree({ projectId: 7 });
    if (result.ok !== true) throw new Error("ok expected");
    expect(result.data[0].assignees).toEqual([{ id: 11, name: "이개발" }, { id: 12, name: "박QA" }]);
    expect(result.data[1].assignees).toEqual([{ id: 11, name: "이개발" }]);
    expect(result.data[2].assignees).toEqual([]);
  });

  it("모르는 상태는 todo, 진척률은 0~100으로 자르고, 하위작업 아래 단계는 버린다", async () => {
    stubFetch({
      "GET /api/projects/7/wbs/tasks": () =>
        jsonOk({
          tasks: [
            taskDto({
              status: "WEIRD",
              progress: 140,
              subtasks: [taskDto({ id: 102, parentTaskId: 101, progress: -3, subtasks: [taskDto({ id: 103 })] })],
            }),
          ],
        }),
    });
    const result = await fetchWbsTree({ projectId: 7 });
    if (result.ok !== true) throw new Error("성공해야 한다");
    expect(result.data[0].status).toBe("todo");
    expect(result.data[0].progress).toBe(100);
    expect(result.data[0].subtasks[0].progress).toBe(0);
    expect(result.data[0].subtasks[0].subtasks).toEqual([]);
  });

  it("tasks가 null이면 빈 트리, 실패는 그대로 돌려준다", async () => {
    stubFetch({ "GET /api/projects/7/wbs/tasks": () => jsonOk({ tasks: null }) });
    expect(await fetchWbsTree({ projectId: 7 })).toEqual({ ok: true, data: [] });
    stubFetch({ "GET /api/projects/7/wbs/tasks": () => jsonFail(404, "이 프로젝트에서 사용하지 않는 기능입니다") });
    expect(await fetchWbsTree({ projectId: 7 })).toMatchObject({ ok: false, failure: { status: 404 } });
  });
});

describe("toEffort", () => {
  it.each([
    [3.5, 3.5],
    ["0.1", 0.1],
    [0, null],
    [-1, null],
    ["abc", null],
    [null, null],
  ])("%s → %s", (input, expected) => {
    expect(toEffort(input)).toBe(expected);
  });
});

describe("변경 요청 본문", () => {
  it("최상위 작업 등록은 phaseId를 보내고 이름을 다듬고 빈 설명은 null", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/tasks": () => jsonOk({ taskId: 200, tasks: [] }) });
    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7, parentTaskId: null, phaseId: 3, fields: FIELDS });
    expect(calls[0].body).toEqual({
      requestId: TEST_REQUEST_ID,
      name: "설계",
      description: null,
      assigneeUserId: 11,
      startDate: "2026-12-01",
      endDate: "2026-12-05",
      estimatedHours: 16,
      parentTaskId: null,
      phaseId: 3,
    });
  });

  it("담당자가 두 명 이상이면 첫 사람을 assigneeUserId로, 전체를 assigneeUserIds로 보낸다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/tasks": () => jsonOk({ taskId: 201, tasks: [] }) });
    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7, parentTaskId: null, phaseId: 3, fields: { ...FIELDS, assigneeUserId: 12, assigneeUserIds: [12, 11] } });
    expect(calls[0].body).toMatchObject({ assigneeUserId: 12, assigneeUserIds: [12, 11] });
  });

  it("담당자가 없으면 assigneeUserId는 null이고 assigneeUserIds는 보내지 않는다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/tasks": () => jsonOk({ taskId: 203, tasks: [] }) });
    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7, parentTaskId: null, phaseId: 3, fields: { ...FIELDS, assigneeUserId: null, assigneeUserIds: [] } });
    expect(calls[0].body).toMatchObject({ assigneeUserId: null });
    expect(calls[0].body).not.toHaveProperty("assigneeUserIds");
  });

  it("작업 등록 시 유형·우선순위·완료 조건을 서버 코드로 보내고 빈 완료 조건은 null", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/tasks": () => jsonOk({ taskId: 202, tasks: [] }) });
    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7,
      parentTaskId: null,
      phaseId: 3,
      fields: FIELDS,
      attributes: { taskType: "defect", priority: "high", completionCriteria: "  통합 테스트 통과  " },
    });
    expect(calls[0].body).toMatchObject({
      taskType: "DEFECT",
      priority: "HIGH",
      completionCriteria: "통합 테스트 통과",
    });

    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7,
      parentTaskId: null,
      phaseId: 3,
      fields: FIELDS,
      attributes: { taskType: "task", priority: "low", completionCriteria: "   " },
    });
    expect(calls[1].body).toMatchObject({
      taskType: "TASK",
      priority: "LOW",
      completionCriteria: null,
    });
  });

  it("하위작업 등록은 단계를 상위에서 물려받으므로 phaseId를 null로 보낸다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/tasks": () => jsonOk({ taskId: 201, tasks: [] }) });
    await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: 7, parentTaskId: 101, phaseId: 3, fields: FIELDS });
    expect(calls[0].body).toMatchObject({ parentTaskId: 101, phaseId: null });
  });

  it("캘린더 업무 등록은 WBS 경로를 쓰지 않고 단계 없는 최상위 업무를 보낸다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/calendar/tasks": () => jsonOk({ taskId: 204, tasks: [taskDto({ phaseId: null, name: "설계" })] }) });
    const result = await createCalendarTask({ requestId: TEST_REQUEST_ID, projectId: 7,
      fields: FIELDS,
      attributes: { taskType: "task", priority: "medium", completionCriteria: "완료" },
    });
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/api/projects/7/calendar/tasks",
      body: { parentTaskId: null, phaseId: null, taskType: "TASK", priority: "MEDIUM" },
    });
    expect(result).toMatchObject({ ok: true, data: { taskId: 204, tasks: [{ phaseId: null, name: "설계" }] } });
  });

  it("수정: 시간을 바꾸지 않으면 시간 필드를 보내지 않고, 비우면 clearEstimatedHours, 새 값은 estimatedHours만", async () => {
    const { calls } = stubFetch({ "PATCH /api/projects/7/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [taskDto()] }) });
    await updateWbsTask({ projectId: 7, taskId: 101, phaseId: 1, fields: { ...FIELDS, hoursChanged: false }, version: 4 });
    await updateWbsTask({ projectId: 7, taskId: 101, phaseId: 1, fields: { ...FIELDS, estimatedHours: null, hoursChanged: true }, version: 4 });
    await updateWbsTask({ projectId: 7, taskId: 101, phaseId: 1, fields: FIELDS, version: 4 });
    const [keep, clear, set] = calls.map((c) => c.body as Record<string, unknown>);
    expect(keep).not.toHaveProperty("estimatedHours");
    expect(keep).not.toHaveProperty("clearEstimatedHours");
    expect(clear).toMatchObject({ clearEstimatedHours: true });
    expect(clear).not.toHaveProperty("estimatedHours");
    expect(set).toMatchObject({ estimatedHours: 16 });
    expect(set).not.toHaveProperty("clearEstimatedHours");
    // MD는 응답 전용이라 어느 요청에도 보내지 않는다
    for (const body of [keep, clear, set]) expect(body).not.toHaveProperty("estimatedEffort");
  });

  it("미리보기는 POST /me/effort-preview로 시간을 보내고 MD 문자열을 숫자로 바꾼다", async () => {
    const { calls } = stubFetch({ "POST /api/me/effort-preview": () => jsonOk({ estimatedHours: "5.111554", estimatedEffort: "0.7" }) });
    const result = await previewEffort({ hours: 5.111554 });
    expect(calls[0].body).toEqual({ estimatedHours: 5.111554 });
    expect(result).toEqual({ ok: true, data: { estimatedHours: 5.111554, estimatedEffort: 0.7 } });
  });

  it("트리 응답의 estimatedHours를 읽고, 예전 MD만 있는 업무는 시간을 비운다", async () => {
    stubFetch({ "GET /api/projects/7/wbs/tasks": () => jsonOk({ tasks: [taskDto({ estimatedHours: "28", subtasks: [taskDto({ id: 102, parentTaskId: 101 })] })] }) });
    const tree = await fetchWbsTree({ projectId: 7 });
    if (tree.ok !== true) throw new Error("tree");
    expect(tree.data[0]).toMatchObject({ estimatedEffort: 3.5, estimatedHours: 28 });
    expect(tree.data[0].subtasks[0]).toMatchObject({ estimatedEffort: 3.5, estimatedHours: null });
  });

  it("수정은 version과 phaseId를 함께 보낸다", async () => {
    const { calls } = stubFetch({ "PATCH /api/projects/7/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [taskDto()] }) });
    const result = await updateWbsTask({ projectId: 7, taskId: 101, phaseId: 1, fields: FIELDS, version: 4 });
    expect(calls[0].body).toMatchObject({ phaseId: 1, version: 4, name: "설계" });
    expect(result).toMatchObject({ ok: true, data: { taskId: 101, tasks: [{ id: 101 }] } });
  });

  it("이동·삭제·진척률 경로와 본문", async () => {
    const { calls } = stubFetch({
      "PUT /api/projects/7/wbs/tasks/101/position": () => jsonOk({ taskId: 101, tasks: [] }),
      "DELETE /api/projects/7/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [] }),
      "PATCH /api/projects/7/tasks/101/progress": () => jsonOk({ id: 101, progress: 60, status: "IN_PROGRESS", version: 5 }),
    });
    await moveWbsTask({ projectId: 7, taskId: 101, parentTaskId: null, index: 0, version: 2 });
    await deleteWbsTask({ projectId: 7, taskId: 101 });
    const progress = await updateTaskProgress({ projectId: 7, taskId: 101, progress: 60, version: 4 });
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ["PUT", "/api/projects/7/wbs/tasks/101/position", { parentTaskId: null, index: 0, version: 2 }],
      ["DELETE", "/api/projects/7/wbs/tasks/101", undefined],
      ["PATCH", "/api/projects/7/tasks/101/progress", { progress: 60, version: 4 }],
    ]);
    expect(progress).toEqual({ ok: true, data: { id: 101, progress: 60, status: "progress", version: 5 } });
  });
});

describe("AI 초안", () => {
  it("생성 요청은 노트 ID·지식 허브 등록 번호·회사 문서 ID를 따로 보낸다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/ai-draft": () => jsonFail(503, "AI 기능을 준비 중입니다") });
    await generateWbsDraft({
      projectId: 7,
      input: { projectPurpose: "목적", requirementsText: "", constraints: [], userInstruction: "", noteIds: [3, 5], knowledgeIds: [46], companyNoteIds: [45] },
    });
    expect(calls[0].body).toMatchObject({ noteIds: [3, 5], knowledgeIds: [46], companyNoteIds: [45] });
  });

  it("생성 요청은 빈 값을 null로, 빈 제약조건 줄은 뺀다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/7/wbs/ai-draft": () => jsonFail(503, "AI 기능을 준비 중입니다") });
    const result = await generateWbsDraft({
      projectId: 7,
      input: { projectPurpose: " 발주 전산화 ", requirementsText: "", constraints: ["12월 오픈", " ", ""], userInstruction: " ", noteIds: [], knowledgeIds: [], companyNoteIds: [] },
    });
    expect(calls[0].body).toEqual({ projectPurpose: "발주 전산화", requirementsText: null, constraints: ["12월 오픈"], userInstruction: null, noteIds: [], knowledgeIds: [], companyNoteIds: [] });
    expect(result).toMatchObject({ ok: false, failure: { status: 503 } });
  });

  it("생성 요청은 30초가 되기 전에는 끊기지 않고, 30초에 시간 초과가 된다", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn((...args: Parameters<typeof fetch>) => {
          const init = args[1];
          return new Promise((_resolve, reject) => {
            const abort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
            if (init?.signal?.aborted) abort();
            init?.signal?.addEventListener("abort", abort, { once: true });
          });
        }),
      );
      let settled = false;
      const pending = generateWbsDraft({
        projectId: 7,
        input: { projectPurpose: "목적", requirementsText: "요구", constraints: [], userInstruction: "", noteIds: [], knowledgeIds: [], companyNoteIds: [] },
      }).then((result) => {
        settled = true;
        return result;
      });

      await vi.advanceTimersByTimeAsync(10_000);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(AI_DRAFT_TIMEOUT_MS - 10_000 - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toEqual({ ok: false, failure: { kind: "timeout" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("AI 초안 생성 제한 시간은 60초다", () => {
    expect(AI_DRAFT_TIMEOUT_MS).toBe(60_000);
  });

  it("toDraft: 단계별 작업을 펼치고 단계 ID를 붙이며 잘못된 항목은 버린다", () => {
    const draft = toDraft({
      status: "AI_DRAFT",
      draftToken: "tok",
      expiresAt: "2026-11-27T01:00:00Z",
      stages: [
        {
          phaseId: 1,
          phaseName: "분석",
          tasks: [
            {
              tempId: "T-001",
              name: "요구사항 분석",
              description: null,
              estimatedPersonDays: "3.5",
              estimatedHours: "28",
              suggestedAssigneeId: 11,
              suggestedRole: "DEVELOPER",
              startDate: "2026-12-01",
              endDate: "bad-date",
              dependencies: ["T-000", 3 as unknown as string],
              subtasks: [{ tempId: "ST-1", name: "정리", description: null, estimatedPersonDays: null }, { tempId: "", name: "x", description: null, estimatedPersonDays: null }],
              reason: "근거",
            },
            { tempId: "", name: "임시 ID 없음", description: null, estimatedPersonDays: null, suggestedAssigneeId: null, suggestedRole: null, startDate: null, endDate: null, dependencies: null, subtasks: null, reason: null },
          ],
        },
        { phaseId: null, phaseName: null, tasks: null },
      ],
      milestones: [{ tempId: "M-1", name: "설계 완료", targetDate: "2026-12-20", relatedTaskIds: ["T-001"], reason: null }],
      feasibility: { status: "AT_RISK", reason: "기간 부족" },
      warnings: ["주의"],
      suggestions: null,
      assumptions: null,
      clarificationQuestions: null,
    });
    expect(draft.tasks).toHaveLength(1);
    expect(draft.tasks[0]).toMatchObject({ tempId: "T-001", phaseId: 1, estimatedPersonDays: 3.5, estimatedHours: 28, startDate: "2026-12-01", endDate: "", dependencies: ["T-000"] });
    expect(draft.tasks[0].subtasks.map((s) => s.tempId)).toEqual(["ST-1"]);
    expect(draft.feasibility).toEqual({ status: "atRisk", reason: "기간 부족" });
    expect(draft.suggestions).toEqual([]);
  });

  it("반영 응답은 반영 건수로 바꾼다", async () => {
    stubFetch({ "POST /api/projects/7/wbs/ai-draft/apply": () => jsonOk({ taskIds: { "T-001": 101, "ST-1": 102 }, milestoneIds: { "M-1": 7 } }) });
    const result = await applyWbsDraft({ projectId: 7, body: { draftToken: "tok", tasks: [], milestones: [], rejectedCount: 0 } });
    expect(result).toEqual({ ok: true, data: { taskCount: 2, milestoneCount: 1 } });
  });
});
