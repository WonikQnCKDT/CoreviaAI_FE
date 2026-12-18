import { describe, expect, it } from "vitest";
import { toIssue, toIssueHistory } from "@/features/issue/api/issueApi";

const dto = {
  id: 15,
  projectId: 7,
  issueType: "DEFECT",
  severity: "CRITICAL",
  title: "  로그인 403  ",
  description: "  재현됨  ",
  reproduceSteps: " 1. 접근 ",
  environment: " Chrome ",
  status: "RESOLVING",
  assigneeUserId: 11,
  reporterUserId: 4,
  dueDate: "2026-12-20",
  relatedTaskId: 90,
  relatedTaskName: " 인증 ",
  phaseId: 3,
  phaseName: " 개발 ",
  reopenCount: 2,
  closedAt: "2026-12-01T01:00:00Z",
  version: 4,
  createdAt: "2026-12-10T10:20:30Z",
  knowledgeNoteId: 88,
};

describe("이슈 응답 매퍼", () => {
  it("목록 필드를 다듬고 모르는 상태 코드는 그대로 둔다", () => {
    expect(toIssue(dto)).toEqual({
      id: 15,
      projectId: 7,
      issueType: "DEFECT",
      severity: "CRITICAL",
      title: "로그인 403",
      description: "재현됨",
      reproduceSteps: "1. 접근",
      environment: "Chrome",
      status: "RESOLVING",
      assigneeUserId: 11,
      reporterUserId: 4,
      dueDate: "2026-12-20",
      relatedTaskId: 90,
      relatedTaskName: "인증",
      phaseId: 3,
      phaseName: "개발",
      reopenCount: 2,
      closedAt: "2026-12-01T01:00:00Z",
      version: 4,
      createdAt: "2026-12-10T10:20:30Z",
      knowledgeNoteId: 88,
    });
  });

  it("빈 문자열·잘못된 날짜·0 이하는 null, 재오픈 횟수와 버전은 0", () => {
    expect(toIssue({
      id: 1,
      description: "  ",
      reproduceSteps: null,
      environment: "",
      dueDate: "2026-12-01T00:00:00Z",
      relatedTaskName: "",
      phaseName: null,
      assigneeUserId: 0,
      knowledgeNoteId: -3,
      reopenCount: 1.5,
      version: "4",
      closedAt: "",
      status: "REOPENED",
      createdAt: "",
    })).toMatchObject({
      id: 1,
      description: null,
      reproduceSteps: null,
      environment: null,
      dueDate: null,
      relatedTaskName: null,
      phaseName: null,
      assigneeUserId: null,
      knowledgeNoteId: null,
      reopenCount: 0,
      version: 0,
      closedAt: null,
      status: "REOPENED",
    });
  });

  it("id가 없는 이슈와 이력은 버린다", () => {
    expect(toIssue({ title: "없음" })).toBeNull();
    expect(toIssue(null)).toBeNull();
    expect(toIssueHistory({ fromStatus: "REGISTERED", toStatus: "CONFIRMED" })).toBeNull();
  });

  it("이력은 상태 코드와 코멘트를 유지한다", () => {
    expect(toIssueHistory({
      id: 9,
      fromStatus: "CLOSED",
      toStatus: "REOPENED",
      comment: " 다시 확인 ",
      changedBy: 4,
      occurredAt: "2026-12-02T00:00:00Z",
    })).toEqual({
      id: 9,
      fromStatus: "CLOSED",
      toStatus: "REOPENED",
      comment: "다시 확인",
      changedBy: 4,
      occurredAt: "2026-12-02T00:00:00Z",
    });
    expect(toIssueHistory({ id: 3, fromStatus: null, toStatus: "REGISTERED", comment: "", changedBy: 0 })).toMatchObject({
      fromStatus: null,
      toStatus: "REGISTERED",
      comment: null,
      changedBy: null,
    });
  });
});
