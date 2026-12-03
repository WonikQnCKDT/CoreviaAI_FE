import { describe, expect, it } from "vitest";
import { canMoveIssue, canReopenIssue, type IssueViewer } from "@/features/issue/utils/issue";
import { createInitialState } from "@/stores/DemoStore";
import type { Issue, RoleKey } from "@/types";
import { viewerOf } from "@test/support/actionPermissions";

const seed = createInitialState().issues[0];
const issue = (overrides: Partial<Issue>): Issue => ({ ...seed, assigneeId: "u5", reporterId: "u3", ...overrides });
const viewer = (userId: string, roles: RoleKey[], changes: Parameters<typeof viewerOf>[2] = {}): IssueViewer => ({ userId, roles, scopes: viewerOf(0, roles, changes).scopes });

describe("이슈 상태 처리 권한", () => {
  it("본인 범위는 담당하거나 등록한 이슈만, 전체는 모두, 없음은 담당이어도 못 바꾼다", () => {
    const target = issue({ kind: "issue", status: "registered" });
    expect(canMoveIssue(target, viewer("u5", ["dev"])).allowed).toBe(true);
    expect(canMoveIssue(target, viewer("u3", ["dev"])).allowed).toBe(true);
    expect(canMoveIssue(target, viewer("u2", ["dev"])).allowed).toBe(false);
    expect(canMoveIssue(target, viewer("u2", ["dev"], { "dev:issueWorkflow": "all" })).allowed).toBe(true);
    expect(canMoveIssue(target, viewer("u5", ["dev"], { "dev:issueWorkflow": "none" })).allowed).toBe(false);
    expect(canMoveIssue(target, viewer("u5", [])).allowed).toBe(false);
  });

  it("권한이 전체여도 결함 검증·종결은 QA, 일반 이슈 종결은 PM만. 역할이 여러 개면 하나만 맞아도 된다", () => {
    const all = { "dev:issueWorkflow": "all" } as const;
    expect(canMoveIssue(issue({ kind: "defect", status: "fixing" }), viewer("u5", ["dev"], all)).allowed).toBe(false);
    expect(canMoveIssue(issue({ kind: "defect", status: "verifying" }), viewer("u1", ["pm"])).allowed).toBe(false);
    expect(canMoveIssue(issue({ kind: "defect", status: "verifying" }), viewer("u5", ["dev", "qa"])).allowed).toBe(true);
    expect(canMoveIssue(issue({ kind: "issue", status: "verifying" }), viewer("u3", ["qa"])).allowed).toBe(false);
    expect(canMoveIssue(issue({ kind: "issue", status: "verifying" }), viewer("u1", ["pm"])).allowed).toBe(true);
    expect(canMoveIssue(issue({ status: "closed" }), viewer("u1", ["pm"])).allowed).toBe(false);
  });

  it("재오픈: 결함은 QA·PM, 일반 이슈는 PM. 종결되지 않았거나 권한이 없으면 안 된다", () => {
    const defect = issue({ kind: "defect", status: "closed" });
    expect(canReopenIssue(defect, viewer("u3", ["qa"]))).toBe(true);
    expect(canReopenIssue(defect, viewer("u5", ["dev"]))).toBe(false);
    expect(canReopenIssue(defect, viewer("u3", ["qa"], { "qa:issueWorkflow": "none" }))).toBe(false);
    expect(canReopenIssue(issue({ kind: "issue", status: "closed" }), viewer("u3", ["qa"]))).toBe(false);
    expect(canReopenIssue(issue({ kind: "issue", status: "closed" }), viewer("u1", ["pm"]))).toBe(true);
    expect(canReopenIssue(issue({ kind: "issue", status: "fixing" }), viewer("u1", ["pm"]))).toBe(false);
  });
});
