import { describe, expect, it } from "vitest";
import { approvalRequestsForUser, gateApproverUsers } from "@/features/gate/utils/gate";
import { createInitialState } from "@/stores/DemoStore";
import type { Deliverable, Project, User } from "@/types";
import { canReviewDeliverable } from "@/utils/permission";

/** 데모 게이트 승인 규칙(FR-PRJ-05): 승인 역할을 맡은 활성 멤버만 승인한다. PM 본인과 제출자는 승인하지 못한다 */
const { users, projects } = createInitialState();
const user = (id: string) => users.find((item) => item.id === id) as User;
const project = (overrides: Partial<Project> = {}): Project => ({
  ...(projects.find(({ id }) => id === "p1") as Project),
  pmId: "u1",
  gateApproverRole: "qa",
  members: [
    { userId: "u1", role: "pm", roles: ["pm", "qa"] },
    { userId: "u2", role: "dev", roles: ["dev", "qa"] },
    { userId: "u3", role: "qa" },
    { userId: "u4", role: "biz" },
  ],
  ...overrides,
});
const submitted = (submitterId: string): Deliverable => ({
  id: `d-${submitterId}`,
  projectId: "p1",
  stage: "analysis",
  name: "요구사항 정의서",
  required: true,
  status: "submitted",
  plannedDate: "2026-11-01",
  actualDate: null,
  versions: [{ version: 1, submitterId, submittedAt: "2026-11-02", fileName: "a.pdf", note: "" }],
} as unknown as Deliverable);

describe("게이트 승인 역할", () => {
  it("함께 맡은 역할도 승인자로 보고, PM을 겸한 사람과 다른 역할은 뺀다", () => {
    expect(gateApproverUsers(project(), users).map(({ id }) => id)).toEqual(["u2", "u3"]);
    expect(gateApproverUsers(project({ gateApproverRole: "biz" }), users).map(({ id }) => id)).toEqual(["u4"]);
  });

  it("승인 역할이 없으면 아무도 승인하지 못한다", () => {
    for (const gateApproverRole of [null, undefined]) {
      expect(gateApproverUsers(project({ gateApproverRole }), users)).toEqual([]);
      expect(canReviewDeliverable(project({ gateApproverRole }), user("u3"), "u2")).toBe(false);
    }
  });

  it("본인이 제출한 산출물과 비활성 계정은 승인하지 못한다", () => {
    expect(canReviewDeliverable(project(), user("u3"), "u2")).toBe(true);
    expect(canReviewDeliverable(project(), user("u2"), "u2")).toBe(false);
    expect(canReviewDeliverable(project(), { ...user("u3"), active: false }, "u2")).toBe(false);
    expect(canReviewDeliverable(project(), user("u1"), "u2")).toBe(false);
    expect(canReviewDeliverable(project(), undefined, "u2")).toBe(false);
  });

  it("승인 요청 목록에는 내가 승인할 수 있는 것만 나온다", () => {
    const ids = (id: string) => approvalRequestsForUser([project()], [submitted("u2"), submitted("u3")], user(id)).map(({ deliverable }) => deliverable.id);
    expect(ids("u3")).toEqual(["d-u2"]);
    expect(ids("u2")).toEqual(["d-u3"]);
    expect(ids("u4")).toEqual([]);
  });
});
