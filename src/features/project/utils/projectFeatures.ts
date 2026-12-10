import { FEATURES, type FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import type { CreationOptions } from "@/features/project/api/projectApi";
import type { Project } from "@/types";

/** 끄고 켤 수 있는 기능(준비 중인 Git 연동은 뺀다). Figma '멤버 설정화면' 사용 기능 카드의 칸 순서다 */
export const TOGGLEABLE_FEATURES = FEATURES.filter((feature) => !feature.locked);

/** 기능 구성이 없는 예전 데모 프로젝트는 준비 중을 뺀 모든 기능을 켠 것으로 본다(메뉴도 모두 보인다) */
export const effectiveFeatures = (project: Pick<Project, "features">): FeatureKey[] =>
  project.features ?? TOGGLEABLE_FEATURES.map((feature) => feature.key);

/** 켤 수 없는 기능과 이유. 서버가 준 선택지(creation-options)와 단계 유무로 정한다 */
export type BlockedFeatures = Partial<Record<FeatureKey, "unavailable" | "needsPhases">>;

export const blockedFeatures = function ({ options, hasPhases }: { options: CreationOptions["features"]; hasPhases: boolean }): BlockedFeatures {
  const blocked: BlockedFeatures = {};
  FEATURES.forEach(({ key }) => {
    const option = options.find(({ value }) => value === key);
    if (!option?.enabled) blocked[key] = "unavailable";
    else if (option.requiresPhases && !hasPhases) blocked[key] = "needsPhases";
  });
  return blocked;
};

/**
 * 기능 하나를 켜거나 끈 뒤 서버에 보낼 전체 목록.
 * 켤 수 없는 기능이 하나라도 있으면 서버가 요청 전체를 거부하므로, 예전에 켜져 있었더라도 뺀다.
 */
export const toggledFeatures = function ({ current, feature, blocked }: { current: readonly FeatureKey[]; feature: FeatureKey; blocked: BlockedFeatures }): FeatureKey[] {
  const next = current.includes(feature) ? current.filter((key) => key !== feature) : [...current, feature];
  return next.filter((key) => blocked[key] === undefined);
};
