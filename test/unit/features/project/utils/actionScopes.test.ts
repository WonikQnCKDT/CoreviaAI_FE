import { describe, expect, it } from "vitest";
import { actionScopesOf, canDo, canDoOn } from "@/features/project/utils/actionScopes";
import { permissionsWith } from "@test/support/actionPermissions";

describe("내가 할 수 있는 행위 (NFR-05, 기본 거부)", () => {
  it("맡은 역할들 중 가장 넓은 범위를 쓴다", () => {
    const permissions = permissionsWith({ "biz:wbsEdit": "all", "dev:kanbanMove": "none" });
    expect(actionScopesOf({ permissions, actors: ["dev"] })).toMatchObject({ wbsEdit: "own", issueWorkflow: "own" });
    expect(actionScopesOf({ permissions, actors: ["dev", "biz", "qa"] })).toMatchObject({ wbsEdit: "all", issueWorkflow: "all", kanbanMove: "own" });
  });

  it("역할이 없거나 표가 비면 아무것도 할 수 없다", () => {
    expect(actionScopesOf({ permissions: permissionsWith(), actors: [] })).toEqual({});
    expect(actionScopesOf({ permissions: [], actors: ["pm"] })).toEqual({});
    expect(canDo({}, "wbsEdit")).toBe(false);
    expect(canDoOn({}, "wbsEdit", true)).toBe(false);
  });

  it("꺼진 기능의 행위는 빼고, 프로젝트 공통 행위는 남긴다", () => {
    const scopes = actionScopesOf({ permissions: permissionsWith(), actors: ["pm"], features: ["kanban"] });
    expect(scopes).toMatchObject({ kanbanMove: "all", projectSettings: "all" });
    expect(canDo(scopes, "taskEdit")).toBe(false);
  });

  it("본인 범위는 본인 항목만, 전체는 모두, 없음은 아무것도", () => {
    expect([true, false].map((own) => canDoOn({ wbsEdit: "own" }, "wbsEdit", own))).toEqual([true, false]);
    expect([true, false].map((own) => canDoOn({ wbsEdit: "all" }, "wbsEdit", own))).toEqual([true, true]);
    expect(canDoOn({ wbsEdit: "none" }, "wbsEdit", true)).toBe(false);
  });
});
