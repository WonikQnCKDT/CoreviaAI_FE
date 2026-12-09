import { describe, expect, it } from "vitest";
import { nextIssueStatusCode, toIssue } from "@/features/issue/api/issueApi";

describe("이슈 API 매핑", () => {
  it("다음 상태와 응답 한 건을 화면 모델로 만든다", () => {
    expect(nextIssueStatusCode("VERIFYING")).toBe("CLOSED");
    expect(nextIssueStatusCode("CLOSED")).toBe("REOPENED");
    expect(nextIssueStatusCode("REOPENED")).toBe("CONFIRMED");
    expect(nextIssueStatusCode("UNKNOWN")).toBeNull();
    expect(toIssue({
      id: 4,
      projectId: 1,
      issueType: "DEFECT",
      severity: "MAJOR",
      title: " 로그인 ",
      status: "REGISTERED",
      version: 0,
      reopenCount: 0,
    })).toMatchObject({ id: 4, title: "로그인", issueType: "DEFECT", assigneeUserId: null });
    expect(toIssue({ title: "없음" })).toBeNull();
  });
});
