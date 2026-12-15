import type { ProjectFeatureKey, RoleKey, BuiltInStageKey, Visibility } from "@/types";
import {
  EMPTY_TEMPLATE_ID,
  IT_PROJECT_TEMPLATE_ID,
  isBuiltInTemplate,
  type BuiltInTemplateTextKey,
  type CreationOptions,
} from "@/features/project/api/projectApi";
import { normalizeFeatures } from "@/features/project/utils/featureDependencies";
import type { ActionPermissionChange } from "@/features/project/api/actionPermissionApi";
import { DEMO_CREATE_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_ACTOR_DESC, PROJECT_FEATURE_DESC, PROJECT_FEATURE_LABEL, PROJECT_TEMPLATE_DESC, PROJECT_TEMPLATE_LABEL } from "@/features/project/i18n/ko";
import { ROLE_LABEL, STAGE_LABEL, VISIBILITY_LABEL } from "@/shared/i18n/catalog/status";

/**
 * 데모 모드 프로젝트 생성 창(5단계)의 입력 모델과 선택지.
 * 문구는 읽을 때마다 현재 언어로 바꾸도록 getter로 둔다(모듈을 불러올 때 고정하지 않는다).
 */

/** 템플릿 id. 기본 카드는 api 모드와 같은 고정 id(EMPTY 1, IT_PROJECT 2), 관리자가 등록한 템플릿은 서버가 부여한 id */
export type TemplateKey = number;

export type MethodOption = "none" | "waterfall";

export type FeatureKey = ProjectFeatureKey;

export interface ProjectMemberDraft {
  userId: string;
  /** 맡을 역할(PM 제외, 만들 때 하나 이상) */
  roles: RoleKey[];
}

export interface ProjectFormState {
  name: string;
  code: string;
  visibility: Visibility;
  startDate: string;
  endDate: string;
  /** 주관 부서(0개 이상). 데모 저장소는 이름으로 저장한다 */
  departments: { id: number; name: string }[];
  template: TemplateKey;
  method: MethodOption;
  stages: string[];
  features: FeatureKey[];
  /** PM은 항상 포함되므로 여기에는 PM 외 역할만 담는다 */
  actors: RoleKey[];
  /** 게이트 승인 역할. 산출물 기능을 켰을 때만 쓴다 */
  gateApprover: RoleKey | null;
  members: ProjectMemberDraft[];
}

export const TOTAL_STEPS = 5;

/** 단계 제목(1부터). 현재 언어로 읽는다 */
export const stepTitle = (step: number): string =>
  [
    DEMO_CREATE_TEXT.stepBasic,
    DEMO_CREATE_TEXT.stepTemplate,
    DEMO_CREATE_TEXT.stepFeatures,
    DEMO_CREATE_TEXT.stepActors,
    DEMO_CREATE_TEXT.stepMembers,
  ][step - 1] ?? "";

/** 프로젝트 단계 상한(관리 템플릿과 같은 20개) */
export const STAGE_LIMIT = 20;

export const VISIBILITY_OPTIONS: { key: Visibility; readonly label: string; icon: string; readonly tip: string }[] = [
  { key: "company", get label() { return VISIBILITY_LABEL.company; }, icon: "ri-building-4-line", get tip() { return DEMO_CREATE_TEXT.visibilityCompanyTip; } },
  { key: "department", get label() { return VISIBILITY_LABEL.department; }, icon: "ri-team-line", get tip() { return DEMO_CREATE_TEXT.visibilityDepartmentTip; } },
  { key: "members", get label() { return VISIBILITY_LABEL.members; }, icon: "ri-lock-line", get tip() { return DEMO_CREATE_TEXT.visibilityMembersTip; } },
];

export interface TemplateMeta {
  key: TemplateKey;
  readonly title: string;
  icon: string;
  /** 관리자가 등록한 템플릿은 설명이 없다 */
  readonly tip: string | null;
  readonly stages: string[];
  features: FeatureKey[];
  /** PM 외 참여 역할 */
  actors: RoleKey[];
  method: MethodOption;
  /** 관리자가 정한 역할별 기본 권한(공통 기본값과 다른 칸). 기본 카드는 templatePermissionsOf로 찾는다 */
  permissions?: ActionPermissionChange[];
}

const ALL_ACTORS: RoleKey[] = ["biz", "dev", "qa"];

const WATERFALL_STAGES: BuiltInStageKey[] = ["analysis", "design", "dev", "test", "deploy"];

/** 서버 기본 템플릿 카드(api 모드와 같은 2장: 빈 템플릿=EMPTY, IT 프로젝트 템플릿=IT_PROJECT). 이름·설명은 화면 문구, 기본값은 템플릿 목록에서 읽는다 */
const BUILT_IN_CARDS: { key: TemplateKey; name: BuiltInTemplateTextKey; icon: string }[] = [
  { key: EMPTY_TEMPLATE_ID, name: "empty", icon: "ri-magic-line" },
  { key: IT_PROJECT_TEMPLATE_ID, name: "itProject", icon: "ri-flow-chart" },
];

/** 템플릿 목록을 받기 전(또는 받지 못했을 때) 쓰는 기본 카드 값. 서버·데모 API의 기본 템플릿 시드와 같다 */
const FALLBACK_DEFAULTS: Record<BuiltInTemplateTextKey, Pick<TemplateMeta, "stages" | "features" | "actors" | "method">> = {
  empty: { stages: [], features: ["board", "meeting", "issue", "file", "note"], actors: [], method: "none" },
  itProject: {
    get stages() { return WATERFALL_STAGES.map((stage) => STAGE_LABEL[stage]); },
    features: ["wbs", "kanban", "board", "meeting", "deliverable", "issue", "file", "note"],
    actors: ALL_ACTORS,
    method: "waterfall",
  },
};

type TemplateOption = CreationOptions["templates"][number];

/** 템플릿 기본값을 카드 값으로 바꾼다. 단계는 운영 방식이 "단계 없음"이면 쓰지 않고, 고를 수 없는 기능과 WBS 없는 칸반은 뺀다(api 모드와 같은 규칙) */
const defaultsOf = ({ defaultMethodology, defaultPhases, defaultActors, defaultFeatures, defaultPermissions }: TemplateOption) => {
  const stages = defaultMethodology === "none" ? [] : defaultPhases;
  const hasStages = stages.length > 0;
  return {
    stages,
    features: normalizeFeatures(defaultFeatures.filter((key) => FEATURES.some((item) => item.key === key && !item.locked && (hasStages || !item.waterfallOnly)))),
    actors: ALL_ACTORS.filter((role) => defaultActors.includes(role)),
    method: (hasStages ? "waterfall" : "none") as MethodOption,
    permissions: defaultPermissions,
  };
};

/**
 * 2단계 카드. 기본 카드 2장(빈 템플릿·IT 프로젝트 템플릿) 뒤에 관리자가 등록한 템플릿을 붙인다.
 * 템플릿 목록(options)이 있으면 관리자가 고친 기본값을 그대로 쓰고, 없으면 시드와 같은 값으로 보인다.
 */
export const templateCards = (options: CreationOptions | null): TemplateMeta[] => {
  const builtIns = BUILT_IN_CARDS.map(({ key, name, icon }): TemplateMeta => {
    const found = options?.templates.find(({ value }) => value === key);
    return {
      key,
      get title() { return PROJECT_TEMPLATE_LABEL[name]; },
      icon,
      get tip() { return PROJECT_TEMPLATE_DESC[name]; },
      ...(found ? defaultsOf(found) : FALLBACK_DEFAULTS[name]),
    };
  });
  const registered = (options?.templates ?? [])
    .filter(({ value }) => !isBuiltInTemplate(value))
    .map((option): TemplateMeta => ({ key: option.value, title: option.name, icon: "ri-file-copy-2-line", tip: null, ...defaultsOf(option) }));
  return [...builtIns, ...registered];
};

/** 처음 고른 카드(api 모드처럼 첫 템플릿, 빈 템플릿) */
export const FIRST_TEMPLATE: TemplateKey = EMPTY_TEMPLATE_ID;

export function findTemplate(key: TemplateKey, templates: TemplateMeta[]): TemplateMeta {
  return templates.find((template) => template.key === key) || templates[0];
}

/** 카드의 역할별 기본 권한. 템플릿 목록에서 읽은 카드에 들어 있다 */
export const templatePermissionsOf = (template: TemplateMeta): ActionPermissionChange[] => template.permissions ?? [];

export interface FeatureMeta {
  key: FeatureKey;
  readonly label: string;
  icon: string;
  readonly tip: string;
  waterfallOnly?: boolean;
  locked?: boolean;
}

const feature = (key: FeatureKey, icon: string, extra: Pick<FeatureMeta, "waterfallOnly" | "locked"> = {}): FeatureMeta => ({
  key,
  icon,
  ...extra,
  get label() { return PROJECT_FEATURE_LABEL[key]; },
  get tip() { return PROJECT_FEATURE_DESC[key]; },
});

/** 화면에 보이는 순서. 캘린더는 프로젝트 메뉴처럼 WBS·간트 바로 다음에 둔다 */
export const FEATURES: FeatureMeta[] = [
  feature("wbs", "ri-node-tree"),
  feature("calendar", "ri-calendar-line"),
  feature("kanban", "ri-layout-column-line"),
  feature("board", "ri-megaphone-line"),
  feature("meeting", "ri-group-line"),
  feature("deliverable", "ri-file-check-line", { waterfallOnly: true }),
  feature("issue", "ri-bug-line"),
  feature("file", "ri-folder-3-line"),
  feature("note", "ri-sticky-note-line"),
  feature("git", "ri-git-branch-line", { locked: true }),
];

const actor = (key: RoleKey, icon: string) => ({
  key,
  icon,
  get label() { return ROLE_LABEL[key]; },
  get tip() { return PROJECT_ACTOR_DESC[key]; },
});

export const ACTOR_ROLES: { key: RoleKey; readonly label: string; icon: string; readonly tip: string }[] = [
  actor("pm", "ri-user-star-line"),
  actor("biz", "ri-briefcase-line"),
  actor("dev", "ri-code-s-slash-line"),
  actor("qa", "ri-shield-check-line"),
];
