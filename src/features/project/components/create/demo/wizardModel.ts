import type { ProjectFeatureKey, RoleKey, StageKey, Visibility } from "@/types";
import type { PermissionDraft } from "@/features/project/utils/actionPermissionRules";
import { DEMO_CREATE_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_ACTOR_DESC, PROJECT_FEATURE_DESC, PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { ROLE_LABEL, STAGE_LABEL, VISIBILITY_LABEL } from "@/shared/i18n/catalog/status";

/**
 * 데모 모드 프로젝트 생성 창(6단계)의 입력 모델과 선택지.
 * 문구는 읽을 때마다 현재 언어로 바꾸도록 getter로 둔다(모듈을 불러올 때 고정하지 않는다).
 */

export type TemplateKey = "free" | "default" | "waterfall";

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
  depts: string[];
  template: TemplateKey;
  method: MethodOption;
  stages: string[];
  features: FeatureKey[];
  /** PM은 항상 포함되므로 여기에는 PM 외 역할만 담는다 */
  actors: RoleKey[];
  /** 게이트 승인 역할. 산출물 기능을 켰을 때만 쓴다 */
  gateApprover: RoleKey | null;
  /** 역할별 권한에서 고른 값. 기본값과 같은 칸은 저장하지 않는다 */
  permissionDraft: PermissionDraft;
  members: ProjectMemberDraft[];
}

export const TOTAL_STEPS = 6;

/** 단계 제목(1부터). 현재 언어로 읽는다 */
export const stepTitle = (step: number): string =>
  [
    DEMO_CREATE_TEXT.stepBasic,
    DEMO_CREATE_TEXT.stepTemplate,
    DEMO_CREATE_TEXT.stepFeatures,
    DEMO_CREATE_TEXT.stepActors,
    DEMO_CREATE_TEXT.stepPermissions,
    DEMO_CREATE_TEXT.stepMembers,
  ][step - 1] ?? "";

/** 프로젝트 단계 상한(관리 템플릿과 같은 20개) */
export const STAGE_LIMIT = 20;

/** 데모 조직의 부서(샘플 데이터) */
export const DEPARTMENTS = ["DX기획팀", "DX개발팀", "DX품질팀", "인사팀", "품질경영팀", "설비기술팀", "재무팀", "경영지원팀", "시스템운영팀"];

export const VISIBILITY_OPTIONS: { key: Visibility; readonly label: string; icon: string; readonly tip: string }[] = [
  { key: "company", get label() { return VISIBILITY_LABEL.company; }, icon: "ri-building-4-line", get tip() { return DEMO_CREATE_TEXT.visibilityCompanyTip; } },
  { key: "department", get label() { return VISIBILITY_LABEL.department; }, icon: "ri-team-line", get tip() { return DEMO_CREATE_TEXT.visibilityDepartmentTip; } },
  { key: "members", get label() { return VISIBILITY_LABEL.members; }, icon: "ri-lock-line", get tip() { return DEMO_CREATE_TEXT.visibilityMembersTip; } },
];

export interface TemplateMeta {
  key: TemplateKey;
  readonly title: string;
  icon: string;
  readonly tip: string;
  readonly stages: string[];
  features: FeatureKey[];
  method: MethodOption;
}

const WATERFALL_STAGES: StageKey[] = ["analysis", "design", "dev", "test", "deploy"];

export const TEMPLATES: TemplateMeta[] = [
  {
    key: "free",
    get title() { return DEMO_CREATE_TEXT.templateFree; },
    icon: "ri-magic-line",
    get tip() { return DEMO_CREATE_TEXT.templateFreeTip; },
    get stages() { return []; },
    features: [],
    method: "none",
  },
  {
    key: "default",
    get title() { return DEMO_CREATE_TEXT.templateDefault; },
    icon: "ri-file-copy-2-line",
    get tip() { return DEMO_CREATE_TEXT.templateDefaultTip; },
    get stages() { return []; },
    features: ["kanban", "board", "meeting", "issue", "file"],
    method: "none",
  },
  {
    key: "waterfall",
    get title() { return DEMO_CREATE_TEXT.templateWaterfall; },
    icon: "ri-flow-chart",
    get tip() { return DEMO_CREATE_TEXT.templateWaterfallTip; },
    get stages() { return WATERFALL_STAGES.map((stage) => STAGE_LABEL[stage]); },
    features: ["wbs", "kanban", "board", "meeting", "deliverable", "issue", "file"],
    method: "waterfall",
  },
];

export function findTemplate(key: TemplateKey): TemplateMeta {
  return TEMPLATES.find((template) => template.key === key) || TEMPLATES[0];
}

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
