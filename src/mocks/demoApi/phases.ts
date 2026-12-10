import type { Project, StageKey } from "@/types";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { BUILT_IN_STAGE_BY_NAME, projectStages, stageLabel } from "@/utils/stages";

/** 데모 API의 프로젝트 단계. 단계 번호 = 프로젝트 번호×100 + 순서(최대 20단계) */
const PHASE_BASE = 100;
const BUILT_IN_NAME = new Map<StageKey, string>([...BUILT_IN_STAGE_BY_NAME].map(([name, stage]) => [stage, name]));

/** 서버처럼 화면 언어와 무관한 이름을 준다 */
export const phaseName = (stage: StageKey) => BUILT_IN_NAME.get(stage) ?? stageLabel(stage);

export const stagesOf = (project: Project): StageKey[] => projectStages(project).map(({ key }) => key);

export const phaseIdOf = (project: Project, stage: StageKey | null): number | null => {
  const index = stage ? stagesOf(project).indexOf(stage) : -1;
  return index < 0 ? null : toDemoNumber("project", project.id) * PHASE_BASE + index + 1;
};

/** 단계 번호 → 단계. 비우면 null, 이 프로젝트의 단계가 아니면 undefined */
export const stageOfPhase = (project: Project, phaseId: unknown): StageKey | null | undefined =>
  phaseId === null || phaseId === undefined ? null : stagesOf(project).find((stage) => phaseIdOf(project, stage) === phaseId);
