import { describe, expect, it } from "vitest";
import { canMoveIssue, canReopenIssue } from "@/features/issue/utils/issue";
import type { Issue, IssueKind, IssueStatus } from "@/types";

const issueOf = (kind: IssueKind, status: IssueStatus): Issue => ({ id: "i1", projectId: "p1", kind, status }) as Issue;

describe("이슈 이동 권한 (FR-PRJ-04: 여러 역할은 권한 합집합)", () => {
  it("결함을 검증 단계로 넘기려면 QA 역할이 있어야 한다", () => {
    const fixing = issueOf("defect", "fixing");
    expect(canMoveIssue(fixing, ["dev"]).allowed).toBe(false);
    expect(canMoveIssue(fixing, ["dev", "qa"]).allowed).toBe(true);
    expect(canMoveIssue(fixing, ["biz", "qa"]).allowed).toBe(true);
  });

  it("결함을 종결하려면 QA 역할이 있어야 한다(개발자 + 현업만으로는 막힌다)", () => {
    const verifying = issueOf("defect", "verifying");
    expect(canMoveIssue(verifying, ["biz", "dev"]).allowed).toBe(false);
    expect(canMoveIssue(verifying, ["dev", "qa"]).allowed).toBe(true);
  });

  it("일반 이슈를 종결하려면 PM 역할이 있어야 한다", () => {
    const verifying = issueOf("issue", "verifying");
    expect(canMoveIssue(verifying, ["dev", "qa"]).allowed).toBe(false);
    expect(canMoveIssue(verifying, ["pm", "biz"]).allowed).toBe(true);
  });

  it("역할이 없으면 막히고 이유를 함께 준다", () => {
    const closing = canMoveIssue(issueOf("defect", "verifying"), []);
    expect(closing.allowed).toBe(false);
    expect(closing.reason).not.toBe("");
  });
});

describe("이슈 재오픈 권한", () => {
  it("결함은 QA 또는 PM 역할이 있으면 다시 열 수 있다", () => {
    const closed = issueOf("defect", "closed");
    expect(canReopenIssue(closed, ["dev"])).toBe(false);
    expect(canReopenIssue(closed, ["dev", "qa"])).toBe(true);
    expect(canReopenIssue(closed, ["pm"])).toBe(true);
  });

  it("일반 이슈는 PM 역할이 있어야 다시 열 수 있다", () => {
    const closed = issueOf("issue", "closed");
    expect(canReopenIssue(closed, ["qa"])).toBe(false);
    expect(canReopenIssue(closed, ["biz", "pm"])).toBe(true);
  });

  it("종결 상태가 아니면 누구도 재오픈할 수 없다", () => {
    expect(canReopenIssue(issueOf("defect", "fixing"), ["pm", "qa"])).toBe(false);
  });
});
