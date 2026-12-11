import type { ProjectFeatureKey } from "@/types";

/**
 * 프로젝트 메뉴 경로 → 그 화면을 켜는 기능 모듈(FR-PRJ-06).
 * 여기에 없는 경로(개요·누락 업무·AI 리스크·리포트·설정)는 기능 구성과 상관없이 항상 보인다.
 * Git은 아직 선택할 수 없어 메뉴 경로가 없다.
 */
const FEATURE_OF_PATH: Record<string, ProjectFeatureKey> = {
  wbs: "wbs",
  "wbs/draft": "wbs",
  gantt: "wbs",
  calendar: "calendar",
  kanban: "kanban",
  issues: "issue",
  "board": "board",
  "deliverables": "deliverable",
  "meetings": "meeting",
  files: "file",
  notes: "note",
};

/** 경로를 여는 데 필요한 기능 모듈. 기능과 무관한 경로면 null. 앞뒤 '/'는 무시한다(주소 끝 '/'로 우회하지 않게) */
export const featureOfPath = function (path: string): ProjectFeatureKey | null {
  const key = path.replace(/^\/+|\/+$/g, "");
  return Object.hasOwn(FEATURE_OF_PATH, key) ? FEATURE_OF_PATH[key] : null;
};

/**
 * 메뉴를 보여 줄지. 기능 구성을 모르면(데모 프로젝트·상세를 받기 전) 모두 보인다.
 * 최종 판정은 서버가 한다(꺼진 기능 API는 404 FEATURE_DISABLED).
 */
export const isPathEnabled = function (features: readonly ProjectFeatureKey[] | undefined, path: string): boolean {
  const feature = featureOfPath(path);
  return feature === null || features === undefined || features.includes(feature);
};

/** 묶음 메뉴가 열 첫 화면. 켜진 하위 화면이 없으면 null(묶음 메뉴를 숨긴다) */
export const firstEnabledPath = (features: readonly ProjectFeatureKey[] | undefined, paths: readonly string[]): string | null =>
  paths.find((path) => isPathEnabled(features, path)) ?? null;
