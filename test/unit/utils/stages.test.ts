import { describe, expect, it } from "vitest";
import { nextStage } from "@/features/gate/utils/deliverable";
import { gateStageInfos } from "@/features/gate/utils/gate";
import { createInitialState } from "@/stores/DemoStore";
import type { Project } from "@/types";
import { projectStages, stageLabel, stageLabelIn, toStageKeys } from "@/utils/stages";

const project = (patch: Partial<Project> = {}): Project => ({ ...createInitialState().projects[0], ...patch });

describe("프로젝트 단계", () => {
  it("기본 단계 이름은 고정 키로, 나머지는 이름을 담은 키로 바꾼다. 같은 단계는 한 번만 남긴다", () => {
    expect(toStageKeys(["기획", " 개발 ", "기획"])).toEqual(["custom:기획", "dev"]);
    expect(toStageKeys([])).toEqual([]);
  });

  it("이름이 고정 키나 객체 속성과 같아도 사용자 단계로 남고 이름 그대로 보인다", () => {
    const keys = toStageKeys(["test", "constructor", "custom:a"]);
    expect(keys).toEqual(["custom:test", "custom:constructor", "custom:custom:a"]);
    expect(keys.map(stageLabel)).toEqual(["test", "constructor", "custom:a"]);
  });

  it("단계를 정하지 않은 기존 프로젝트는 기본 5단계, 운영 방식이 단계 없음이면 단계가 없다", () => {
    expect(projectStages(project()).map(({ key }) => key)).toEqual(["analysis", "design", "dev", "test", "deploy"]);
    const none = project({ method: "none" });
    expect(projectStages(none)).toEqual([]);
    expect(stageLabelIn(none, none.stage)).toBeNull();
    expect(stageLabelIn(project(), null)).toBeNull();
    expect(gateStageInfos(none, [], [])).toEqual([]);
  });

  it("다음 단계는 프로젝트가 정한 순서를 따르고, 마지막 단계와 목록에 없는 단계는 null이다", () => {
    const stages = toStageKeys(["기획", "개발", "평가"]);
    expect(nextStage(project({ stages, stage: stages[0] }))).toBe("dev");
    expect(nextStage(project({ stages, stage: "dev" }))).toBe("custom:평가");
    expect(nextStage(project({ stages, stage: stages[2] }))).toBeNull();
    expect(nextStage(project({ stages, stage: "design" }))).toBeNull();
    expect(gateStageInfos(project({ stages }), [], []).map(({ label }) => label)).toEqual(["기획", "개발", "평가"]);
  });
});
