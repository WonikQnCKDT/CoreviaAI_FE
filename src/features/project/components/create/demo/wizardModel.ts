import type { ProjectFeatureKey, RoleKey, BuiltInStageKey, Visibility } from "@/types";
import { isBuiltInTemplate, type CreationOptions } from "@/features/project/api/projectApi";
import type { ActionPermissionChange } from "@/features/project/api/actionPermissionApi";
import { DEMO_CREATE_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_ACTOR_DESC, PROJECT_FEATURE_DESC, PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { ROLE_LABEL, STAGE_LABEL, VISIBILITY_LABEL } from "@/shared/i18n/catalog/status";

/**
 * 데모 모드 프로젝트 생성 창(5단계)의 입력 모델과 선택지.
 * 문구는 읽을 때마다 현재 언어로 바꾸도록 getter로 둔다(모듈을 불러올 때 고정하지 않는다).
 */

/** 기본 카드 셋(free·default·waterfall) 또는 관리자가 등록한 템플릿 키(영문 대문자) */
export type TemplateKey = string;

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

export const TEMPLATES: TemplateMeta[] = [
  {
    key: "free",
    get title() { return DEMO_CREATE_TEXT.templateFree; },
    icon: "ri-magic-line",
    get tip() { return DEMO_CREATE_TEXT.templateFreeTip; },
    get stages() { return []; },
    features: [],
    actors: ALL_ACTORS,
    method: "none",
  },
  {
    key: "default",
    get title() { return DEMO_CREATE_TEXT.templateDefault; },
    icon: "ri-file-copy-2-line",
    get tip() { return DEMO_CREATE_TEXT.templateDefaultTip; },
    get stages() { return []; },
    features: ["board", "meeting", "issue", "file"],
    actors: ALL_ACTORS,
    method: "none",
  },
  {
    key: "waterfall",
    get title() { return DEMO_CREATE_TEXT.templateWaterfall; },
    icon: "ri-flow-chart",
    get tip() { return DEMO_CREATE_TEXT.templateWaterfallTip; },
    get stages() { return WATERFALL_STAGES.map((stage) => STAGE_LABEL[stage]); },
    features: ["wbs", "kanban", "board", "meeting", "deliverable", "issue", "file"],
    actors: ALL_ACTORS,
    method: "waterfall",
  },
];

export function findTemplate(key: TemplateKey, templates: TemplateMeta[] = TEMPLATES): TemplateMeta {
  return templates.find((template) => template.key === key) || TEMPLATES[0];
}

/** 관리자가 등록한 템플릿(기본 템플릿 둘 제외)을 카드로 바꾼다. 단계는 api 모드처럼 운영 방식이 "단계 없음"이면 쓰지 않는다 */
export const registeredTemplates = (options: CreationOptions): TemplateMeta[] =>
  options.templates
    .filter(({ value }) => !isBuiltInTemplate(value))
    .map(({ value, name, defaultMethodology, defaultPhases, defaultActors, defaultFeatures, defaultPermissions }) => {
      const stages = defaultMethodology === "none" ? [] : defaultPhases;
      const hasStages = stages.length > 0;
      return {
        key: value,
        title: name,
        icon: "ri-file-copy-2-line",
        tip: null,
        stages,
        features: defaultFeatures.filter((key) => FEATURES.some((item) => item.key === key && !item.locked && (hasStages || !item.waterfallOnly))),
        actors: ALL_ACTORS.filter((role) => defaultActors.includes(role)),
        method: hasStages ? "waterfall" : "none",
        permissions: defaultPermissions,
      };
    });

/** 기본 카드가 따르는 서버 기본 템플릿. 단계 있는 카드는 IT 프로젝트, 나머지는 빈 프로젝트 */
const BUILT_IN_SOURCE: Record<string, "empty" | "itProject"> = { free: "empty", default: "empty", waterfall: "itProject" };

/** 카드의 역할별 기본 권한. 관리자가 등록한 템플릿은 카드에, 기본 카드는 대응하는 서버 기본 템플릿에 있다 */
export const templatePermissionsOf = (template: TemplateMeta, options: CreationOptions | null): ActionPermissionChange[] => {
  if (template.permissions) return template.permissions;
  const source = Object.hasOwn(BUILT_IN_SOURCE, template.key) ? BUILT_IN_SOURCE[template.key] : null;
  return options?.templates.find(({ value }) => value === source)?.defaultPermissions ?? [];
};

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

export const FEATURES: FeatureMeta[] = [
  feature("wbs", "ri-node-tree"),
  feature("kanban", "ri-layout-column-line"),
  feature("board", "ri-megaphone-line"),
  feature("meeting", "ri-group-line"),
  feature("deliverable", "ri-file-check-line", { waterfallOnly: true }),
  feature("issue", "ri-bug-line"),
  feature("file", "ri-folder-3-line"),
  feature("note", "ri-sticky-note-line"),
  feature("calendar", "ri-calendar-line", { locked: true }),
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
