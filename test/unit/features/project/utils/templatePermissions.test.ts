import { describe, expect, it } from "vitest";
import { permissionDraftOf, templatePermissions } from "@/features/project/utils/actionPermissionDefaults";

describe("관리자 템플릿 역할별 기본 권한 표 (SCRUM-188)", () => {
  it("공통 기본값에서 시작해 고른 역할·기능의 칸만 보이고, 공통 기본값과 다른 칸만 저장한다", () => {
    const { table, changes } = templatePermissions({
      actors: ["pm", "dev"],
      features: ["wbs"],
      permissions: [
        { actor: "dev", action: "wbsEdit", scope: "all" },
        // 공통 기본값과 같은 칸은 보내지 않는다
        { actor: "dev", action: "taskEdit", scope: "own" },
      ],
    });
    expect(table.actors).toEqual(["pm", "dev"]);
    expect(table.groups.map(({ feature }) => feature)).toEqual([null, "wbs"]);
    expect(changes).toEqual([{ actor: "dev", action: "wbsEdit", scope: "all" }]);
  });

  it("뺀 역할·끈 기능·잠긴 칸의 값은 보내지 않는다(서버가 거부한다)", () => {
    const { changes } = templatePermissions({
      actors: ["pm"],
      features: [],
      permissions: [
        { actor: "dev", action: "wbsEdit", scope: "all" },
        { actor: "pm", action: "kanbanMove", scope: "none" },
        { actor: "pm", action: "memberManage", scope: "none" },
      ],
    });
    expect(changes).toEqual([]);
  });

  it("빈 목록이면 모두 공통 기본값이고 바꾼 칸이 없다", () => {
    expect(templatePermissions({ actors: ["pm", "biz", "dev", "qa"], features: ["wbs", "kanban", "deliverable"], permissions: [] }).changes).toEqual([]);
    expect(permissionDraftOf([])).toEqual({});
    expect(permissionDraftOf([{ actor: "qa", action: "fileUpload", scope: "none" }])).toEqual({ "qa:fileUpload": "none" });
  });
});
