import { describe, expect, it } from "vitest";
import { taskPanelAccess } from "@/features/task/utils/taskPanelAccess";
import { createInitialState } from "@/stores/DemoStore";
import type { RoleKey, Task } from "@/types";
import { viewerOf } from "@test/support/actionPermissions";

const state = createInitialState();
const project = state.projects.find((p) => p.id === "p1");
const task: Task = { ...(state.tasks.find((t) => t.projectId === "p1") as Task), assigneeId: "u2", assigneeIds: ["u2"] };
const NOTHING = { manage: false, schedule: false, edit: false, move: false, comment: false };
const access = (userId: string, roles: RoleKey[], changes: Parameters<typeof viewerOf>[2] = {}, target = task) =>
  taskPanelAccess({ task: target, project, scopes: viewerOf(0, roles, changes).scopes, userId });

describe("업무 상세 패널 권한", () => {
  it("PM은 전부, 개발자는 담당 업무만(담당자 변경·삭제 제외), 현업 담당자는 코멘트만", () => {
    expect(access("u1", ["pm"])).toEqual({ manage: true, schedule: true, edit: true, move: true, comment: true });
    expect(access("u2", ["dev"])).toEqual({ manage: false, schedule: true, edit: true, move: true, comment: true });
    expect(access("u5", ["dev"])).toEqual({ ...NOTHING, comment: true });
    expect(access("u4", ["biz"])).toEqual({ ...NOTHING, comment: true });
  });

  it("권한 표를 따르고, 확인 전이거나 멤버가 아니거나 프로젝트를 모르면 아무것도 못 한다", () => {
    expect(access("u5", ["dev"], { "dev:taskEdit": "all" })).toEqual({ ...NOTHING, edit: true, comment: true });
    expect(access("u2", ["dev"], { "dev:wbsEdit": "none", "dev:commentWrite": "none" })).toEqual({ ...NOTHING, edit: true, move: true });
    expect(access("u1", ["pm"], { "pm:kanbanMove": "own" }).move).toBe(true);
    expect(access("u2", [])).toEqual(NOTHING);
    expect(taskPanelAccess({ task, project: undefined, scopes: {}, userId: "u1" })).toEqual(NOTHING);
  });

  it("개인 할 일은 프로젝트 권한과 무관하다", () => {
    expect(Object.values(access("u9", [], {}, { ...task, projectId: null, personal: true }))).not.toContain(false);
  });
});
