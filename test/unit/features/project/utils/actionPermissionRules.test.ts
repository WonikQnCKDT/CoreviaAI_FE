import { describe, expect, it } from "vitest";
import type { ActionPermission } from "@/features/project/api/actionPermissionApi";
import { buildPermissionTable, permissionChanges, permissionLock } from "@/features/project/utils/actionPermissionRules";

const cell = (overrides: Partial<ActionPermission>): ActionPermission => ({
  actor: "dev",
  action: "wbsEdit",
  feature: "wbs",
  pmRequired: false,
  pmOnly: false,
  scope: "own",
  ...overrides,
});

describe("permissionLock (BE ProjectActionPolicy와 같은 잠금)", () => {
  it("PM 필수 권한은 PM 칸만 잠근다", () => {
    expect(permissionLock(cell({ actor: "pm", pmRequired: true, scope: "all" }))).toBe("pmRequired");
    expect(permissionLock(cell({ actor: "dev", pmRequired: true }))).toBeNull();
  });

  it("PM 전용 작업은 PM이 아닌 칸을 잠근다", () => {
    expect(permissionLock(cell({ action: "memberManage", feature: null, pmRequired: true, pmOnly: true }))).toBe("pmOnly");
  });

  it("산출물 승인은 PM 칸만 잠근다(자기 승인 금지)", () => {
    expect(permissionLock(cell({ actor: "pm", action: "deliverableReview", feature: "deliverable", scope: "none" }))).toBe("selfApproval");
    expect(permissionLock(cell({ actor: "qa", action: "deliverableReview", feature: "deliverable" }))).toBeNull();
    expect(permissionLock(cell({ actor: "pm", action: "deliverableSubmit", feature: "deliverable" }))).toBeNull();
  });
});

describe("buildPermissionTable", () => {
  it("지정한 액터만 정해진 순서로, 켜진 기능만 보여 준다. 공통 작업은 기능과 무관하게 남는다", () => {
    const table = buildPermissionTable({
      permissions: [
        cell({ actor: "dev", action: "memberManage", feature: null }),
        cell({ actor: "dev" }),
        cell({ actor: "pm", scope: "all" }),
        cell({ actor: "qa", action: "issueEdit", feature: "issue" }),
      ],
      actors: ["qa", "dev", "pm", "dev"],
      features: ["wbs"],
    });
    expect(table.actors).toEqual(["pm", "dev", "qa"]);
    expect(table.groups.map(({ feature }) => feature)).toEqual([null, "wbs"]);
    const [row] = table.groups[1].rows;
    expect(row.cells.map((c) => c?.scope ?? null)).toEqual(["all", "own", null]);
  });

  it("떨어져 온 같은 기능의 작업도 한 묶음으로 모은다", () => {
    const table = buildPermissionTable({
      permissions: [
        cell({ action: "issueWorkflow", feature: "issue" }),
        cell({ action: "wbsEdit", feature: "wbs" }),
        cell({ action: "issueEdit", feature: "issue" }),
      ],
      actors: ["dev"],
      features: ["wbs", "issue"],
    });
    expect(table.groups.map(({ feature, rows }) => [feature, rows.map(({ action }) => action)])).toEqual([
      ["issue", ["issueWorkflow", "issueEdit"]],
      ["wbs", ["wbsEdit"]],
    ]);
  });

  it("액터가 비어 있어도 PM 열은 있고, 권한이 없으면 묶음이 없다", () => {
    expect(buildPermissionTable({ permissions: [], actors: [], features: [] })).toEqual({ actors: ["pm"], groups: [] });
  });
});

describe("permissionChanges", () => {
  const permissions = [cell({ actor: "pm", pmRequired: true, scope: "all" }), cell({ actor: "dev" }), cell({ actor: "qa" })];

  it("서버 값과 다른 칸만 보낸다(되돌린 칸은 뺀다)", () => {
    const table = buildPermissionTable({ permissions, actors: ["pm", "dev", "qa"], features: ["wbs"] });
    expect(permissionChanges(table, { "dev:wbsEdit": "all", "qa:wbsEdit": "own" })).toEqual([{ actor: "dev", action: "wbsEdit", scope: "all" }]);
    expect(permissionChanges(table, {})).toEqual([]);
  });

  it("잠긴 칸과 그사이 표에서 빠진 액터·기능의 변경은 보내지 않는다", () => {
    const table = buildPermissionTable({ permissions, actors: ["pm", "dev"], features: ["wbs"] });
    expect(permissionChanges(table, { "pm:wbsEdit": "none", "qa:wbsEdit": "all", "dev:issueEdit": "all" })).toEqual([]);
  });
});
