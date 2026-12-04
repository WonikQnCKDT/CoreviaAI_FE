import type { BuiltInStageKey, Project, StageKey } from "@/types";
import { STAGE_LABEL } from "@/shared/i18n/catalog/status";
import { STAGES } from "@/utils/ui";

/*
 * 프로젝트 단계. 기본 폭포수 5단계는 고정 키, 사용자가 정한 단계는 이름을 담은 키(custom:기획)를 쓴다.
 * 이름이 "test"처럼 고정 키와 같아도 섞이지 않게 앞에 표시를 붙인다.
 */
const CUSTOM = "custom:";

/** 서버·데모 API가 쓰는 기본 단계 이름(화면 언어와 무관) */
export const BUILT_IN_STAGE_BY_NAME: ReadonlyMap<string, BuiltInStageKey> = new Map([
  ["분석", "analysis"],
  ["설계", "design"],
  ["개발", "dev"],
  ["테스트", "test"],
  ["이행", "deploy"],
]);

export const isBuiltInStage = (stage: StageKey): stage is BuiltInStageKey => !stage.startsWith(CUSTOM);

export const customStage = (name: string): StageKey => `${CUSTOM}${name}`;

export const stageLabel = (stage: StageKey): string => (isBuiltInStage(stage) ? STAGE_LABEL[stage] : stage.slice(CUSTOM.length));

/** 단계 이름 → 키(같은 단계는 한 번만). 기본 단계 이름(현재 언어·한국어)은 고정 키로 본다 */
export const toStageKeys = (names: readonly string[]): StageKey[] => [
  ...new Set(
    names.map((raw): StageKey => {
      const name = raw.trim();
      return STAGES.find(({ label }) => label === name)?.key ?? BUILT_IN_STAGE_BY_NAME.get(name) ?? customStage(name);
    }),
  ),
];

/** 프로젝트의 단계 목록. 운영 방식이 "단계 없음"이면 빈 목록, 정해 둔 목록이 없으면(샘플 프로젝트 등) 기본 5단계 */
export const projectStages = ({ method, stages }: Pick<Project, "method" | "stages">): { key: StageKey; label: string }[] =>
  method === "none" ? [] : (stages ?? STAGES.map(({ key }) => key)).map((key) => ({ key, label: stageLabel(key) }));

/** 이 프로젝트에서 보여 줄 단계 이름. 단계가 없는 프로젝트이거나 단계를 정하지 않은 항목이면 null */
export const stageLabelIn = (project: Pick<Project, "method" | "stages">, stage: StageKey | null | undefined): string | null =>
  stage && projectStages(project).length > 0 ? stageLabel(stage) : null;
