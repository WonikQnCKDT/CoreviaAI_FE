import type { ProjectFeatureKey } from "@/types";

/** 칸반은 WBS에 의존한다. 다른 기능의 선택 상태는 유지한다. */
export const normalizeFeatures = (features: readonly ProjectFeatureKey[]): ProjectFeatureKey[] =>
  features.includes("wbs") ? [...features] : features.filter((feature) => feature !== "kanban");

export const toggleFeature = (features: readonly ProjectFeatureKey[], feature: ProjectFeatureKey): ProjectFeatureKey[] => {
  if (features.includes(feature)) return normalizeFeatures(features.filter((item) => item !== feature));
  if (feature === "kanban" && !features.includes("wbs")) return [...features];
  return [...features, feature];
};
