import { describe, expect, it } from "vitest";
import { normalizeFeatures, toggleFeature } from "@/features/project/utils/featureDependencies";

describe("WBS와 칸반 선택", () => {
  it("WBS 없이 칸반을 선택할 수 없고 WBS가 있으면 선택할 수 있다", () => {
    expect(toggleFeature(["board"], "kanban")).toEqual(["board"]);
    expect(toggleFeature(["wbs", "board"], "kanban")).toEqual(["wbs", "board", "kanban"]);
  });

  it("WBS를 해제하면 칸반도 해제하고 다른 기능은 보존한다", () => {
    expect(toggleFeature(["wbs", "kanban", "board"], "wbs")).toEqual(["board"]);
    expect(normalizeFeatures(["kanban", "board"])).toEqual(["board"]);
    expect(normalizeFeatures(["wbs", "kanban"])).toEqual(["wbs", "kanban"]);
  });
});
