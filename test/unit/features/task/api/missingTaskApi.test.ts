import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptTaskElaboration, buildElaborationAcceptBody, fetchMissingTasks, missingTargetPath, toMissingFinding } from "@/features/task/api/missingTaskApi";
import { jsonOk, stubFetch } from "@test/support/appHarness";

const findingDto = {
  id: 9,
  projectId: 3,
  reason: "OVERDUE",
  targetType: "TASK",
  targetId: 41,
  assigneeUserId: 7,
  detectedOn: "2026-12-08",
};

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("누락 업무 탐지 매핑", () => {
  it("탐지 항목을 화면 모델로 바꾼다", async () => {
    expect(toMissingFinding(findingDto)).toEqual({
      id: 9,
      projectId: 3,
      reason: "OVERDUE",
      targetType: "TASK",
      targetId: 41,
      assigneeUserId: 7,
      detectedOn: "2026-12-08",
      meetingId: null,
    });
    expect(toMissingFinding({ ...findingDto, assigneeUserId: null, reason: "ACTION_ITEM_UNREGISTERED", targetType: "ACTION_ITEM", meetingId: 15 })).toMatchObject({
      assigneeUserId: null,
      reason: "ACTION_ITEM_UNREGISTERED",
      targetType: "ACTION_ITEM",
      meetingId: 15,
    });
    expect(missingTargetPath("3", { targetType: "TASK", targetId: 41, meetingId: null })).toBe("/projects/3/kanban?task=41");
    expect(missingTargetPath("3", { targetType: "ACTION_ITEM", targetId: 8, meetingId: 15 })).toBe("/projects/3/collab/meetings?meeting=15&actionItem=8");
    expect(missingTargetPath("3", { targetType: "ACTION_ITEM", targetId: 8, meetingId: null })).toBe("/projects/3/collab/meetings");

    stubFetch({
      "GET /api/projects/3/missing-tasks": () => jsonOk({ items: [findingDto, { ...findingDto, id: 0 }], nextCursor: "c2", hasNext: true }),
    });
    const result = await fetchMissingTasks({ projectId: 3 });
    expect(result).toMatchObject({
      ok: true,
      data: { items: [toMissingFinding(findingDto)], nextCursor: "c2", hasNext: true },
    });
  });
});

describe("업무 구체화 수락 본문", () => {
  it("null과 빈 문자열은 빼고 수락한 칸만 보낸다", async () => {
    expect(buildElaborationAcceptBody({ description: "  정리된 설명  ", completionCriteria: null })).toEqual({ description: "정리된 설명" });
    expect(buildElaborationAcceptBody({ description: null, completionCriteria: "조건" })).toEqual({ completionCriteria: "조건" });
    expect(buildElaborationAcceptBody({ description: "  ", completionCriteria: "" })).toEqual({});
    expect(buildElaborationAcceptBody({ description: null, completionCriteria: null })).toEqual({});

    const draft = {
      id: 8,
      projectId: 3,
      taskId: 41,
      goal: "목표",
      deliverable: "결과물",
      completionConditions: "조건",
      questions: ["일정은?"],
      status: "ACCEPTED",
    };
    const { calls } = stubFetch({
      "POST /api/projects/3/tasks/41/elaborations/8/accept": () => jsonOk(draft),
    });
    const result = await acceptTaskElaboration({
      projectId: 3,
      taskId: 41,
      draftId: 8,
      description: null,
      completionCriteria: "  조건  ",
    });
    expect(calls[0].body).toEqual({ completionCriteria: "조건" });
    expect(result).toMatchObject({ ok: true, data: { id: 8, status: "ACCEPTED", questions: ["일정은?"] } });
  });
});
