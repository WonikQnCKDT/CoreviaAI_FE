import { describe, expect, it } from "vitest";
import { featureOfPath, firstEnabledPath, isPathEnabled } from "@/features/project/utils/projectMenu";

describe("featureOfPath", () => {
  it("모듈 화면 경로는 그 모듈로 바꾼다(간트·AI 초안은 WBS 모듈)", () => {
    expect(featureOfPath("wbs")).toBe("wbs");
    expect(featureOfPath("gantt")).toBe("wbs");
    expect(featureOfPath("wbs/draft")).toBe("wbs");
    expect(featureOfPath("kanban")).toBe("kanban");
    expect(featureOfPath("issues")).toBe("issue");
    expect(featureOfPath("collab/meeting")).toBe("meeting");
    expect(featureOfPath("collab/board")).toBe("board");
    expect(featureOfPath("collab/deliverables")).toBe("deliverable");
    expect(featureOfPath("files")).toBe("file");
    expect(featureOfPath("notes")).toBe("note");
  });

  it("앞뒤 '/'가 붙어도 같은 모듈로 본다", () => {
    expect(featureOfPath("issues/")).toBe("issue");
    expect(featureOfPath("/collab/board/")).toBe("board");
    expect(isPathEnabled(["kanban"], "issues/")).toBe(false);
  });

  it("기능과 무관한 경로(개요·누락·리스크·리포트·설정·모르는 경로)는 null", () => {
    ["", "missing", "risk", "report", "settings", "unknown", "constructor", "__proto__"].forEach((path) => expect(featureOfPath(path)).toBeNull());
  });
});

describe("isPathEnabled", () => {
  it("기능 구성을 모르면(undefined) 모두 보인다", () => {
    expect(isPathEnabled(undefined, "wbs")).toBe(true);
    expect(isPathEnabled(undefined, "collab/board")).toBe(true);
  });

  it("켠 모듈만 보이고 끈 모듈은 숨긴다", () => {
    expect(isPathEnabled(["kanban"], "kanban")).toBe(true);
    expect(isPathEnabled(["kanban"], "wbs")).toBe(false);
    expect(isPathEnabled(["kanban"], "gantt")).toBe(false);
  });

  it("모두 끈 프로젝트(빈 배열)는 모듈 화면을 모두 숨기지만 공통 화면은 보인다", () => {
    expect(isPathEnabled([], "issues")).toBe(false);
    expect(isPathEnabled([], "")).toBe(true);
    expect(isPathEnabled([], "settings")).toBe(true);
  });
});

describe("firstEnabledPath", () => {
  const workPlan = ["wbs", "gantt", "kanban", "wbs/draft"];
  const collab = ["collab/meeting", "collab/board", "collab/deliverables"];

  it("켜진 첫 화면을 고른다(첫 항목)", () => {
    expect(firstEnabledPath(["wbs", "kanban"], workPlan)).toBe("wbs");
  });

  it("앞 화면이 꺼져 있으면 다음 켜진 화면을 고른다(마지막 항목)", () => {
    expect(firstEnabledPath(["kanban"], workPlan)).toBe("kanban");
    expect(firstEnabledPath(["deliverable"], collab)).toBe("collab/deliverables");
  });

  it("켜진 하위 화면이 없으면 null(묶음 메뉴 숨김)", () => {
    expect(firstEnabledPath(["issue"], workPlan)).toBeNull();
    expect(firstEnabledPath([], collab)).toBeNull();
  });

  it("빈 경로 목록은 null, 모름(undefined)이면 첫 항목", () => {
    expect(firstEnabledPath(["wbs"], [])).toBeNull();
    expect(firstEnabledPath(undefined, collab)).toBe("collab/meeting");
  });
});
