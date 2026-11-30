import { FEATURES, type FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import type { Project } from "@/types";

/** 끄고 켤 수 있는 기능(준비 중인 Git 연동은 뺀다). Figma '멤버 설정화면' 사용 기능 카드의 칸 순서다 */
export const TOGGLEABLE_FEATURES = FEATURES.filter((feature) => !feature.locked);

/** 기능 구성이 없는 예전 데모 프로젝트는 준비 중을 뺀 모든 기능을 켠 것으로 본다(메뉴도 모두 보인다) */
export const effectiveFeatures = (project: Pick<Project, "features">): FeatureKey[] =>
  project.features ?? TOGGLEABLE_FEATURES.map((feature) => feature.key);
