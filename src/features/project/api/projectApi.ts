import { apiRequest, type ApiFailure, type ApiResult } from "@/shared/api/client";
import { toProjectRisk, type ProjectRisk } from "@/features/risk/api/riskScoreApi";
import { ACTION_FROM_DTO, ACTION_TO_DTO, SCOPE_FROM_DTO, SCOPE_TO_DTO, type ActionDto, type PermissionScope, type ProjectAction, type ScopeDto } from "@/features/project/api/actionScopeCodes";
import type { MethodKey, ProjectFeatureKey, RoleKey, StageKey, Visibility } from "@/types";
import { BUILT_IN_STAGE_BY_NAME } from "@/utils/stages";

/**
 * 프로젝트 API (Confluence 03. 프로젝트 (API) v9, FR-PRJ-01·04·05, FR-AIR-03).
 * /api/projects/** 는 USER·EXECUTIVE만 호출한다(SYSTEM_ADMIN은 404). 볼 수 없는 프로젝트는 404 PROJECT_NOT_FOUND.
 * 오류 본문에는 code가 없어(공통 규약 6절) 화면은 HTTP status로 상황을 정한다.
 */

/* =====================================================================
 * 서버 DTO (API 명세 그대로)
 * ===================================================================== */

type VisibilityDto = "COMPANY" | "DEPARTMENT" | "MEMBERS_ONLY";
/** 템플릿 id(정수). 내장 템플릿은 고정 id(EMPTY 1, IT_PROJECT 2), 관리자가 등록한 템플릿은 서버가 부여한 id다(FR-PRJ-09) */
export type TemplateDto = number;
export type MethodologyDto = "NONE" | "WATERFALL" | "AGILE";
export type DepartmentTypeDto = "SW" | "MANUFACTURING";
export type ActorDto = "PM" | "BUSINESS_OWNER" | "DEVELOPER" | "QA" | "DEPT_STAFF" | "CUSTOMER_LIAISON";
export type FeatureDto = "WBS" | "KANBAN" | "BOARD" | "MEETING" | "DELIVERABLE" | "ISSUE" | "FILE" | "NOTE" | "CALENDAR" | "GIT";
type ProjectStatusDto = "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
type PhaseStatusDto = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
type GateStatusDto = "PENDING" | "PASSED" | "REJECTED";
type MemberChangeTypeDto = "INVITED" | "ROLE_CHANGED" | "REMOVED" | "PM_ADDED" | "PM_RELEASED" | "PM_REASSIGNED" | "PM_DELEGATED";
type TaskStatusDto = "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";

interface CursorPageDto<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

interface NamedRefDto {
  id: number;
  name: string;
}

interface ProjectSummaryDto {
  id: number;
  code: string;
  name: string;
  status: ProjectStatusDto;
  templateId: TemplateDto;
  methodology: MethodologyDto;
  visibility: VisibilityDto;
  departments: NamedRefDto[];
  pms: NamedRefDto[];
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  /** 목록에만 있다(10 AI 리스크). 분석 전이면 null */
  risk?: unknown;
}

interface ProjectDetailDto extends ProjectSummaryDto {
  departmentType: DepartmentTypeDto;
  createdBy: number;
  actors: ActorDto[];
  features: FeatureDto[];
  progress: number;
  updatedAt: string;
  lastActivityAt: string;
  archivedAt: string | null;
  inactiveProjectDays: number;
  version: number;
}

interface ProjectPhaseDto {
  id: number;
  name: string;
  phaseOrder: number;
  progress: number;
  status: PhaseStatusDto;
  gateStatus: GateStatusDto;
  gateApproverActor: ActorDto | null;
}

interface OptionDto<T extends string> {
  value: T;
  enabled: boolean;
}

/**
 * BE CreationOptionsResponse 그대로(TemplateOptionResponse·MethodologyOptionResponse·DepartmentTypeOptionResponse·
 * ActorOptionResponse·FeatureOptionResponse record). 화면이 쓰지 않는 필드(필수 산출물 등)도 계약 확인용으로 적어 둔다.
 */
interface CreationOptionsDto {
  templates: {
    id: TemplateDto;
    name: string;
    defaultMethodology: MethodologyDto;
    defaultDepartmentType: DepartmentTypeDto | null;
    defaultPhases: string[];
    defaultActors: ActorDto[];
    defaultFeatures: FeatureDto[];
    defaultPermissions: { actor: ActorDto; action: ActionDto; scope: ScopeDto }[];
    requiredDeliverables: { phaseName: string; name: string }[];
  }[];
  methodologies: OptionDto<MethodologyDto>[];
  departmentTypes: (OptionDto<DepartmentTypeDto> & { actors: (OptionDto<ActorDto> & { required: boolean })[] })[];
  /** requiresPhases: 단계가 하나 이상인 프로젝트에서만 고를 수 있다(BE ProjectFeature.selectableFor) */
  features: (OptionDto<FeatureDto> & { requiresPhases: boolean })[];
}

interface ProjectMemberDto {
  userId: number;
  name: string;
  /** 대표 역할. PM이 있으면 PM, 없으면 서버 액터 순서에서 가장 앞 */
  actor: ActorDto;
  /** 맡은 역할 전체(SCRUM-186). 복수 역할 전 서버는 주지 않는다 */
  actors?: ActorDto[] | null;
  assignedTaskCount: number;
}

interface MemberHistoryDto {
  id: number;
  userId: number;
  userName: string;
  changeType: MemberChangeTypeDto;
  beforeActor: ActorDto | null;
  afterActor: ActorDto | null;
  beforeActors?: ActorDto[] | null;
  afterActors?: ActorDto[] | null;
  changedBy: number;
  changedByName: string;
  occurredAt: string;
}

interface OverloadDto {
  scope: "ASSIGNEES" | "DEPARTMENTS";
  thresholdPercent: number;
  runDate: string | null;
  assignees: { userId: number; name: string; allocationPercent: number; allocatedEffort: number | null; availableDays: number }[];
  departments: { departmentId: number | null; name: string; overloadedCount: number }[];
}

/* =====================================================================
 * 화면에서 쓰는 domain model
 * ===================================================================== */

export type ProjectStatus = "planned" | "inProgress" | "onHold" | "completed" | "cancelled";
/** 템플릿 id. 내장 템플릿 둘은 고정 id를, 관리자가 등록한 템플릿은 서버가 부여한 id를 쓴다 */
export type ProjectTemplate = number;
/** 내장 템플릿 고정 id(BE ProjectTemplate.EMPTY_ID·IT_PROJECT_ID, V82). 화면 문구도 이 id로 고른다 */
export const EMPTY_TEMPLATE_ID = 1;
export const IT_PROJECT_TEMPLATE_ID = 2;
export const isBuiltInTemplate = (template: ProjectTemplate): boolean => template === EMPTY_TEMPLATE_ID || template === IT_PROJECT_TEMPLATE_ID;
/** 내장 템플릿의 화면 문구 키(PROJECT_TEMPLATE_LABEL·PROJECT_TEMPLATE_DESC). 관리자가 등록한 템플릿은 없다 */
export type BuiltInTemplateTextKey = "empty" | "itProject";
export const BUILT_IN_TEMPLATE_TEXT_KEY: Partial<Record<ProjectTemplate, BuiltInTemplateTextKey>> = {
  [EMPTY_TEMPLATE_ID]: "empty",
  [IT_PROJECT_TEMPLATE_ID]: "itProject",
};
export type PhaseStatus = "notStarted" | "inProgress" | "completed";
export type GateStatus = "pending" | "passed" | "rejected";
export type DepartmentType = "sw" | "manufacturing";
/** 화면이 아직 다루지 않는 액터(제조 부서 유형)는 원래 값을 그대로 둔다 */
export type ProjectActor = RoleKey | "deptStaff" | "customerLiaison";
export type ProjectFeature = ProjectFeatureKey;
export type MemberChangeType = "invited" | "roleChanged" | "removed" | "pmAdded" | "pmReleased" | "pmReassigned" | "pmDelegated";

export interface NamedRef {
  id: number;
  name: string;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

export interface ServerProjectSummary {
  id: number;
  code: string;
  name: string;
  status: ProjectStatus;
  template: ProjectTemplate;
  methodology: MethodKey;
  visibility: Visibility;
  /** 0~N개 주관 부서 */
  departments: NamedRef[];
  /** 현재 PM(복수 가능). 비어 있으면 활성 PM이 없는 상태 */
  pms: NamedRef[];
  /** 기간은 생성 후 입력할 수 있어 비어 있을 수 있다 */
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  /**
   * 목록의 최신 공식 리스크 요약(10). null = 아직 분석 전(미분석),
   * undefined = 응답에 risk가 없음(상세 응답이거나 서버가 아직 주지 않음). 둘 다 정상으로 보이지 않는다
   */
  risk?: ProjectRisk | null;
}

export interface ServerProjectDetail extends ServerProjectSummary {
  departmentType: DepartmentType;
  /** 최초 생성자. PM이 바뀌어도 그대로다. */
  createdBy: number;
  actors: ProjectActor[];
  features: ProjectFeature[];
  /** 예상 공수 가중 진척률(0~100) */
  progress: number;
  lastActivityAt?: string;
  archivedAt?: string | null;
  inactiveProjectDays?: number;
  version: number;
}

export interface ServerProjectPhase {
  id: number;
  /** 사용자 정의 단계 이름(최대 20개). 기본 폭포수는 분석·설계·개발·테스트·이행 */
  name: string;
  /** 기본 폭포수 이름이면 화면의 고정 단계 키, 사용자 정의 이름이면 null */
  stage: StageKey | null;
  order: number;
  progress: number;
  status: PhaseStatus;
  gateStatus: GateStatus;
  /** 이 단계 산출물을 승인하는 역할. 지정 전이면 null */
  gateApproverActor: ProjectActor | null;
}

export interface ServerProjectMember {
  userId: number;
  name: string;
  /** 맡은 역할 중 첫 번째(PM이 있으면 항상 PM). PM 여부 판단에만 쓰고, 그 밖의 권한은 actors 전체로 정한다 */
  actor: ProjectActor;
  /** 맡은 역할 전체(1개 이상). 허용 권한은 이 역할들의 합집합이다(FR-PRJ-04) */
  actors: ProjectActor[];
  /** 담당 업무 수 */
  assignedTaskCount: number;
}

export interface MemberHistory {
  id: number;
  userId: number;
  userName: string;
  changeType: MemberChangeType | string;
  beforeActor: ProjectActor | null;
  afterActor: ProjectActor | null;
  beforeActors?: ProjectActor[];
  afterActors?: ProjectActor[];
  changedBy: number;
  changedByName: string;
  occurredAt: string;
}

export interface CreationOption<T> {
  value: T;
  enabled: boolean;
}

export interface CreationOptions {
  templates: {
    value: ProjectTemplate;
    /** 관리자가 정한 이름. 기본 템플릿 둘은 화면 라벨을 쓴다 */
    name: string;
    defaultMethodology: MethodKey;
    defaultActors: ProjectActor[];
    defaultFeatures: ProjectFeature[];
    defaultPhases: string[];
    defaultPermissions: { actor: ProjectActor; action: ProjectAction; scope: PermissionScope }[];
  }[];
  methodologies: CreationOption<MethodKey>[];
  departmentTypes: (CreationOption<DepartmentType> & {
    actors: (CreationOption<ProjectActor> & { required: boolean })[];
  })[];
  /** requiresPhases: 단계가 하나 이상일 때만 고를 수 있다(예: 산출물·게이트). 운영 방식이 아니라 단계 유무로 판정한다 */
  features: (CreationOption<ProjectFeature> & { requiresPhases: boolean })[];
}

/** 멤버 제외 409(MEMBER_HAS_ASSIGNED_TASKS)일 때 재배정해야 하는 업무 */
export interface AssignedTask {
  taskId: number;
  title: string;
  status: "todo" | "progress" | "review";
}

export interface RiskOverloads {
  scope: "assignees" | "departments";
  thresholdPercent: number;
  /** 최근 성공한 일일 배치 날짜. 없으면 null이고 두 목록은 비어 있다 */
  runDate: string | null;
  assignees: { userId: number; name: string; allocationPercent: number; allocatedEffort: number | null; availableDays: number }[];
  departments: { departmentId: number | null; name: string; overloadedCount: number }[];
}

/* ===== DTO ↔ domain 변환 ===== */

const VISIBILITY_FROM_DTO: Record<VisibilityDto, Visibility> = { COMPANY: "company", DEPARTMENT: "department", MEMBERS_ONLY: "members" };
const VISIBILITY_TO_DTO: Record<Visibility, VisibilityDto> = { company: "COMPANY", department: "DEPARTMENT", members: "MEMBERS_ONLY" };
export const METHOD_FROM_DTO: Record<MethodologyDto, MethodKey> = { NONE: "none", WATERFALL: "waterfall", AGILE: "agile" };
export const METHOD_TO_DTO: Record<MethodKey, MethodologyDto> = { none: "NONE", waterfall: "WATERFALL", agile: "AGILE" };
export const DEPT_TYPE_FROM_DTO: Record<DepartmentTypeDto, DepartmentType> = { SW: "sw", MANUFACTURING: "manufacturing" };
export const DEPT_TYPE_TO_DTO: Record<DepartmentType, DepartmentTypeDto> = { sw: "SW", manufacturing: "MANUFACTURING" };
export const ACTOR_FROM_DTO: Record<ActorDto, ProjectActor> = {
  PM: "pm",
  BUSINESS_OWNER: "biz",
  DEVELOPER: "dev",
  QA: "qa",
  DEPT_STAFF: "deptStaff",
  CUSTOMER_LIAISON: "customerLiaison",
};
export const ACTOR_TO_DTO: Record<ProjectActor, ActorDto> = {
  pm: "PM",
  biz: "BUSINESS_OWNER",
  dev: "DEVELOPER",
  qa: "QA",
  deptStaff: "DEPT_STAFF",
  customerLiaison: "CUSTOMER_LIAISON",
};
export const FEATURE_FROM_DTO: Record<FeatureDto, ProjectFeature> = {
  WBS: "wbs",
  KANBAN: "kanban",
  BOARD: "board",
  MEETING: "meeting",
  DELIVERABLE: "deliverable",
  ISSUE: "issue",
  FILE: "file",
  NOTE: "note",
  CALENDAR: "calendar",
  GIT: "git",
};
export const FEATURE_TO_DTO: Record<ProjectFeature, FeatureDto> = {
  wbs: "WBS",
  kanban: "KANBAN",
  board: "BOARD",
  meeting: "MEETING",
  deliverable: "DELIVERABLE",
  issue: "ISSUE",
  file: "FILE",
  note: "NOTE",
  calendar: "CALENDAR",
  git: "GIT",
};
const STATUS_FROM_DTO: Record<ProjectStatusDto, ProjectStatus> = {
  PLANNED: "planned",
  IN_PROGRESS: "inProgress",
  ON_HOLD: "onHold",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};
const STATUS_TO_DTO: Record<ProjectStatus, ProjectStatusDto> = {
  planned: "PLANNED",
  inProgress: "IN_PROGRESS",
  onHold: "ON_HOLD",
  completed: "COMPLETED",
  cancelled: "CANCELLED",
};
const PHASE_STATUS_FROM_DTO: Record<PhaseStatusDto, PhaseStatus> = { NOT_STARTED: "notStarted", IN_PROGRESS: "inProgress", COMPLETED: "completed" };
const GATE_STATUS_FROM_DTO: Record<GateStatusDto, GateStatus> = { PENDING: "pending", PASSED: "passed", REJECTED: "rejected" };
const CHANGE_TYPE_FROM_DTO: Record<MemberChangeTypeDto, MemberChangeType> = {
  INVITED: "invited",
  ROLE_CHANGED: "roleChanged",
  REMOVED: "removed",
  PM_ADDED: "pmAdded",
  PM_RELEASED: "pmReleased",
  PM_REASSIGNED: "pmReassigned",
  PM_DELEGATED: "pmDelegated",
};
const TASK_STATUS_FROM_DTO: Partial<Record<TaskStatusDto, AssignedTask["status"]>> = {
  TODO: "todo",
  IN_PROGRESS: "progress",
  REVIEW: "review",
};

/**
 * 기본 폭포수 단계 이름(BE ProjectTemplate IT_PROJECT 기본값) → 화면의 고정 단계 키.
 * 단계 이름은 사용자 정의라 이 이름이 아니면 고정 단계로 보지 않는다.
 */

const has = <T extends string>(map: Record<T, unknown>, value: unknown): value is T =>
  typeof value === "string" && Object.hasOwn(map, value);

const toActor = (actor: ActorDto | null | undefined): ProjectActor | null => (has(ACTOR_FROM_DTO, actor) ? ACTOR_FROM_DTO[actor] : null);
const toActors = (actors: ActorDto[] | null | undefined) =>
  (actors ?? []).map(toActor).filter((actor): actor is ProjectActor => actor !== null);
const toFeatures = (features: FeatureDto[] | null | undefined) =>
  (features ?? []).filter((feature) => has(FEATURE_FROM_DTO, feature)).map((feature) => FEATURE_FROM_DTO[feature]);
const toRefs = (refs: NamedRefDto[] | null | undefined): NamedRef[] => (refs ?? []).map(({ id, name }) => ({ id, name }));

const toSummary = function (dto: ProjectSummaryDto): ServerProjectSummary {
  const { id, code, name, status, templateId, methodology, visibility, departments, pms, startDate, endDate, createdAt } = dto;
  return {
    id,
    code,
    name,
    status: has(STATUS_FROM_DTO, status) ? STATUS_FROM_DTO[status] : "planned",
    template: typeof templateId === "number" ? templateId : EMPTY_TEMPLATE_ID,
    // 모르는 운영 방식은 단계 없음으로 본다(단계·게이트를 가정하지 않는 쪽이 안전하다).
    methodology: has(METHOD_FROM_DTO, methodology) ? METHOD_FROM_DTO[methodology] : "none",
    // 모르는 공개 범위는 가장 좁은 범위로 본다.
    visibility: has(VISIBILITY_FROM_DTO, visibility) ? VISIBILITY_FROM_DTO[visibility] : "members",
    departments: toRefs(departments),
    pms: toRefs(pms),
    startDate: startDate ?? null,
    endDate: endDate ?? null,
    createdAt,
    ...("risk" in dto ? { risk: toProjectRisk(dto.risk) } : {}),
  };
};

const toDetail = function (dto: ProjectDetailDto): ServerProjectDetail {
  const { departmentType, createdBy, actors, features, progress, lastActivityAt, archivedAt, inactiveProjectDays, version } = dto;
  return {
    ...toSummary(dto),
    departmentType: has(DEPT_TYPE_FROM_DTO, departmentType) ? DEPT_TYPE_FROM_DTO[departmentType] : "sw",
    createdBy,
    actors: toActors(actors),
    features: toFeatures(features),
    // 서버 계약은 int 0~100(ProjectDetailResponse.progress, ProgressCalculator)이라 그대로 쓴다
    progress,
    lastActivityAt,
    archivedAt,
    inactiveProjectDays,
    version,
  };
};

export const keepProjectActive = function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "POST", path: `${projectPath(projectId)}/inactivity/keep`, signal });
};

export const restoreInactiveProject = function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "POST", path: `${projectPath(projectId)}/inactivity/restore`, signal });
};

/** DELETE /projects/{id} — PM이 프로젝트를 소프트 삭제(FR-PRJ-18). 완료되지 않은 업무가 있으면 409(PROJECT_HAS_ACTIVE_TASKS). */
export const deleteProject = function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "DELETE", path: projectPath(projectId), signal });
};

/**
 * POST /projects/{id}/complete — PM이 프로젝트를 완료(COMPLETED)로 바꾼다. 응답은 상세 전체.
 * 완료되지 않은 말단 업무가 있으면 409(PROJECT_HAS_ACTIVE_TASKS), version이 다르면 409(CONCURRENT_MODIFICATION). 이미 완료면 현재 상태를 돌려준다.
 */
export const completeProject = async function ({ projectId, version, signal }: { projectId: number; version: number; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectDetailDto>({ method: "POST", path: `${projectPath(projectId)}/complete`, body: { version }, signal });
  return mapResult(result, toDetail);
};

/** POST /projects/{id}/reopen — 완료한 프로젝트를 다시 진행 중(IN_PROGRESS)으로 되돌린다. 응답은 상세 전체 */
export const reopenProject = async function ({ projectId, version, signal }: { projectId: number; version: number; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectDetailDto>({ method: "POST", path: `${projectPath(projectId)}/reopen`, body: { version }, signal });
  return mapResult(result, toDetail);
};

const toPhase = function (dto: ProjectPhaseDto): ServerProjectPhase {
  const { id, name, phaseOrder, progress, status, gateStatus, gateApproverActor } = dto;
  const trimmed = (name ?? "").trim();
  return {
    id,
    name: trimmed,
    stage: BUILT_IN_STAGE_BY_NAME.get(trimmed) ?? null,
    order: phaseOrder,
    progress: Number.isFinite(progress) ? progress : 0,
    status: has(PHASE_STATUS_FROM_DTO, status) ? PHASE_STATUS_FROM_DTO[status] : "notStarted",
    gateStatus: has(GATE_STATUS_FROM_DTO, gateStatus) ? GATE_STATUS_FROM_DTO[gateStatus] : "pending",
    gateApproverActor: has(ACTOR_FROM_DTO, gateApproverActor) ? ACTOR_FROM_DTO[gateApproverActor] : null,
  };
};

/** 초대·생성에서 멤버 한 명이 맡을 역할(1개 이상) */
export interface MemberActorsInput {
  userId: number;
  actors: ProjectActor[];
}

const toActorDtos = (actors: ProjectActor[]) => [...new Set(actors)].map((actor) => ACTOR_TO_DTO[actor]);

/** 맡은 역할이 모두 화면이 모르는 액터(새 부서 유형 등)인 멤버는 권한을 판단할 수 없어 목록에서 뺀다. */
const toMember = function ({ userId, name, actor, actors, assignedTaskCount }: ProjectMemberDto): ServerProjectMember | null {
  const all = toActors(actors);
  const primary = toActor(actor) ?? all[0];
  if (!primary) return null;
  return { userId, name, actor: primary, actors: all.length > 0 ? all : [primary], assignedTaskCount: Number(assignedTaskCount) || 0 };
};

const toHistory = function (dto: MemberHistoryDto): MemberHistory {
  const { id, userId, userName, changeType, beforeActor, afterActor, beforeActors, afterActors, changedBy, changedByName, occurredAt } = dto;
  return {
    id,
    userId,
    userName,
    // 모르는 변경 유형도 원래 값으로 보여 줄 수 있게 남긴다.
    changeType: has(CHANGE_TYPE_FROM_DTO, changeType) ? CHANGE_TYPE_FROM_DTO[changeType] : changeType,
    beforeActor: toActor(beforeActor),
    afterActor: toActor(afterActor),
    beforeActors: beforeActors == null ? undefined : toActors(beforeActors),
    afterActors: afterActors == null ? undefined : toActors(afterActors),
    changedBy,
    changedByName,
    occurredAt,
  };
};

const toCreationOptions = function ({ templates, methodologies, departmentTypes, features }: CreationOptionsDto): CreationOptions {
  return {
    templates: (templates ?? [])
      .filter(({ id }) => typeof id === "number")
      .map(({ id, name, defaultMethodology, defaultActors, defaultFeatures, defaultPhases, defaultPermissions }) => ({
        value: id,
        name: name || "",
        defaultMethodology: has(METHOD_FROM_DTO, defaultMethodology) ? METHOD_FROM_DTO[defaultMethodology] : "none",
        defaultActors: toActors(defaultActors),
        defaultFeatures: toFeatures(defaultFeatures),
        defaultPhases: (defaultPhases ?? []).filter((phase): phase is string => typeof phase === "string"),
        defaultPermissions: (defaultPermissions ?? []).flatMap(({ actor, action, scope }) => {
          if (!has(ACTOR_FROM_DTO, actor) || !Object.hasOwn(ACTION_FROM_DTO, action) || !has(SCOPE_FROM_DTO, scope)) return [];
          return [{ actor: ACTOR_FROM_DTO[actor], action: ACTION_FROM_DTO[action as ActionDto], scope: SCOPE_FROM_DTO[scope] }];
        }),
      })),
    methodologies: (methodologies ?? [])
      .filter(({ value }) => has(METHOD_FROM_DTO, value))
      .map(({ value, enabled }) => ({ value: METHOD_FROM_DTO[value], enabled: Boolean(enabled) })),
    departmentTypes: (departmentTypes ?? [])
      .filter(({ value }) => has(DEPT_TYPE_FROM_DTO, value))
      .map(({ value, enabled, actors }) => ({
        value: DEPT_TYPE_FROM_DTO[value],
        enabled: Boolean(enabled),
        actors: (actors ?? [])
          .filter(({ value: actor }) => has(ACTOR_FROM_DTO, actor))
          .map(({ value: actor, enabled: actorEnabled, required }) => ({
            value: ACTOR_FROM_DTO[actor],
            enabled: Boolean(actorEnabled),
            required: Boolean(required),
          })),
      })),
    features: (features ?? [])
      .filter(({ value }) => has(FEATURE_FROM_DTO, value))
      .map(({ value, enabled, requiresPhases }) => ({
        value: FEATURE_FROM_DTO[value],
        enabled: Boolean(enabled),
        // 값이 없으면 단계가 필요하다고 본다(단계 없는 프로젝트에 켜서 서버 400을 받는 것보다 안전하다)
        requiresPhases: requiresPhases !== false,
      })),
  };
};

const toOverloads = function ({ scope, thresholdPercent, runDate, assignees, departments }: OverloadDto): RiskOverloads {
  return {
    scope: scope === "DEPARTMENTS" ? "departments" : "assignees",
    thresholdPercent: Number(thresholdPercent) || 0,
    runDate: runDate ?? null,
    assignees: (assignees ?? []).map(({ userId, name, allocationPercent, allocatedEffort, availableDays }) => ({
      userId,
      name,
      allocationPercent: Number(allocationPercent),
      allocatedEffort: allocatedEffort === null || allocatedEffort === undefined ? null : Number(allocatedEffort),
      availableDays: Number(availableDays),
    })),
    departments: (departments ?? []).map(({ departmentId, name, overloadedCount }) => ({
      departmentId: departmentId ?? null,
      name,
      overloadedCount: Number(overloadedCount),
    })),
  };
};

const toPage = function <A, B>({ items, nextCursor, hasNext }: CursorPageDto<A>, transform: (item: A) => B | null): CursorPage<B> {
  return {
    items: (items ?? []).map(transform).filter((item): item is B => item !== null),
    nextCursor: nextCursor ?? null,
    hasNext: Boolean(hasNext),
  };
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const toQuery = function (params: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "") return;
    search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
};

const projectPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}`;
const memberPath = (projectId: number, userId: number) => `${projectPath(projectId)}/members/${encodeURIComponent(String(userId))}`;
const phasePath = (projectId: number, phaseId: number) => `${projectPath(projectId)}/phases/${encodeURIComponent(String(phaseId))}`;

/** 커서 목록을 끝까지 이어 받는다. 서버가 커서를 잘못 줘도 무한 반복하지 않도록 상한을 둔다. */
const collectAll = async function <T>(fetchPage: (cursor: string | null) => Promise<ApiResult<CursorPage<T>>>): Promise<ApiResult<T[]>> {
  const collected: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 50; page += 1) {
    const result = await fetchPage(cursor);
    if (result.ok === false) return result;
    const { items, nextCursor, hasNext } = result.data;
    collected.push(...items);
    if (!hasNext || !nextCursor) break;
    cursor = nextCursor;
  }
  return { ok: true, data: collected };
};

/* =====================================================================
 * 프로젝트 조회
 * ===================================================================== */

export interface ProjectListQuery {
  cursor?: string | null;
  size?: number;
  status?: ProjectStatus | null;
  /** 주관 부서 중 하나와 일치 */
  departmentId?: number | null;
  /** PM 중 한 명과 일치 */
  pmUserId?: number | null;
  /** true면 보관된 프로젝트만. 없으면 보관 프로젝트는 목록에서 빠진다(FR-PRJ-13). */
  archived?: boolean;
}

/** GET /api/projects — id 내림차순 커서 목록. 볼 수 없는 프로젝트는 서버가 빼고 준다. */
export const fetchProjects = async function ({
  cursor,
  size = 100,
  status,
  departmentId,
  pmUserId,
  archived = false,
  signal,
}: ProjectListQuery & { signal?: AbortSignal }) {
  const query = toQuery({
    cursor,
    size,
    status: status ? STATUS_TO_DTO[status] : null,
    departmentId,
    pmUserId,
    archived: archived ? "true" : null,
  });
  const result = await apiRequest<CursorPageDto<ProjectSummaryDto>>({ path: `/projects${query}`, signal });
  return mapResult(result, (page) => toPage(page, toSummary));
};

/**
 * 목록 화면은 정렬·필터·통계를 화면에서 계산하므로 모든 페이지를 이어 받는다
 * (서버는 종료일·이름순 정렬과 리스크 등급 필터를 제공하지 않는다).
 */
export const fetchAllProjects = function ({ archived = false, signal }: { archived?: boolean; signal?: AbortSignal } = {}) {
  return collectAll((cursor) => fetchProjects({ cursor, archived, signal }));
};

/** GET /api/projects/{projectId} — 운영 방식과 무관한 공통 정보. 멤버·단계는 별도 API */
export const fetchProjectDetail = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectDetailDto>({ path: projectPath(projectId), signal });
  return mapResult(result, toDetail);
};

/** GET /api/projects/{projectId}/phases — 단계 순서대로. 단계가 없으면 빈 배열 */
export const fetchProjectPhases = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectPhaseDto[]>({ path: `${projectPath(projectId)}/phases`, signal });
  return mapResult(result, (phases) => (phases ?? []).map(toPhase).sort((a, b) => a.order - b.order));
};

/* =====================================================================
 * 생성
 * ===================================================================== */

/** GET /api/projects/creation-options — FE는 값을 하드코딩하지 않고 enabled를 따른다 */
export const fetchCreationOptions = async function ({ signal }: { signal?: AbortSignal } = {}) {
  const result = await apiRequest<CreationOptionsDto>({ path: "/projects/creation-options", signal });
  return mapResult(result, toCreationOptions);
};

/** 프로젝트 코드 규칙(BE CreateProjectRequest.CODE_PATTERN): 영문·숫자로 시작하는 영문·숫자·하이픈 2~20자 */
export const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{1,19}$/;

/** GET /api/projects/code-availability — 참고용. 최종 판정은 생성 요청 시점. code는 대문자로 정규화돼 온다 */
export const checkProjectCode = async function ({ code, signal }: { code: string; signal?: AbortSignal }) {
  const result = await apiRequest<{ code: string; available: boolean }>({
    path: `/projects/code-availability${toQuery({ code: code.trim() })}`,
    signal,
  });
  return mapResult(result, ({ code: normalized, available }) => ({ code: normalized, available: Boolean(available) }));
};

/** 역할별 권한 한 칸의 새 값 */
export interface ActionScopeInput {
  actor: ProjectActor;
  action: ProjectAction;
  scope: PermissionScope;
}

export const toActionPermissionDtos = (changes: readonly ActionScopeInput[]) =>
  changes.map(({ actor, action, scope }) => ({ actor: ACTOR_TO_DTO[actor], action: ACTION_TO_DTO[action], scope: SCOPE_TO_DTO[scope] }));

export interface NewProjectInput {
  name: string;
  code: string;
  /** YYYY-MM-DD. 비우면 생성 후 입력 */
  startDate: string | null;
  endDate: string | null;
  /** 0~20개 주관 부서 */
  departmentIds: number[];
  visibility: Visibility;
  template: ProjectTemplate;
  methodology: MethodKey;
  departmentType: DepartmentType;
  actors: ProjectActor[];
  features: ProjectFeature[];
  members: MemberActorsInput[];
  /** 게이트 승인 역할. 산출물 기능을 켜면 필수, 끄면 null */
  gateApproverActor: ProjectActor | null;
  /** 기본값에서 바꾼 역할별 권한만. 보내지 않은 칸은 서버 기본값이다 */
  permissions: ActionScopeInput[];
  /** 생략하면 템플릿 기본 단계, 빈 배열이면 단계 없음, 문자열 배열이면 사용자 정의 단계(최대 20개) */
  phases?: string[];
}

/** POST /api/projects — 단계형 화면의 입력을 모아 마지막에 한 번 호출한다. 코드 중복이면 409 */
export const createProject = async function ({ input, requestId, signal }: { input: NewProjectInput; requestId: string; signal?: AbortSignal }) {
  const { name, code, startDate, endDate, departmentIds, visibility, template, methodology, departmentType, actors, features, members, gateApproverActor, permissions, phases } =
    input;
  const result = await apiRequest<ProjectDetailDto>({
    method: "POST",
    path: "/projects",
    body: {
      requestId,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      startDate: startDate || null,
      endDate: endDate || null,
      departmentIds: [...new Set(departmentIds)],
      visibility: VISIBILITY_TO_DTO[visibility],
      templateId: template,
      methodology: METHOD_TO_DTO[methodology],
      departmentType: DEPT_TYPE_TO_DTO[departmentType],
      actors: [...new Set(actors)].map((actor) => ACTOR_TO_DTO[actor]),
      features: [...new Set(features)].map((feature) => FEATURE_TO_DTO[feature]),
      members: members.map((member) => ({ userId: member.userId, actors: toActorDtos(member.actors) })),
      gateApproverActor: gateApproverActor === null ? null : ACTOR_TO_DTO[gateApproverActor],
      permissions: toActionPermissionDtos(permissions),
      ...(phases === undefined ? {} : { phases: phases.map((phase) => phase.trim()) }),
    },
    signal,
  });
  return mapResult(result, toDetail);
};

/* =====================================================================
 * 멤버 (FR-PRJ-04) — 변경은 현재 PM만(아니면 403 PROJECT_PM_ONLY)
 * ===================================================================== */

/** GET /api/projects/{projectId}/members — id 오름차순(등록순). PM은 actor로 구분한다 */
export const fetchProjectMembers = async function ({
  projectId,
  cursor,
  size = 100,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<CursorPageDto<ProjectMemberDto>>({
    path: `${projectPath(projectId)}/members${toQuery({ cursor, size })}`,
    signal,
  });
  return mapResult(result, (page) => toPage(page, toMember));
};

export const fetchAllProjectMembers = function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return collectAll((cursor) => fetchProjectMembers({ projectId, cursor, signal }));
};

/** POST /api/projects/{projectId}/members — 1~100명. 한 명이라도 거부되면 아무도 추가하지 않는다 */
export const inviteProjectMembers = async function ({
  projectId,
  members,
  signal,
}: {
  projectId: number;
  members: MemberActorsInput[];
  signal?: AbortSignal;
}) {
  const result = await apiRequest<ProjectMemberDto[]>({
    method: "POST",
    path: `${projectPath(projectId)}/members`,
    body: { members: members.map(({ userId, actors }) => ({ userId, actors: toActorDtos(actors) })) },
    signal,
  });
  return mapResult(result, (items) => (items ?? []).map(toMember).filter((member): member is ServerProjectMember => member !== null));
};

/**
 * PATCH .../members/{userId}/role — 맡을 역할 전체를 보낸다(빠진 역할은 해제된다). PM 추가·해제도 이 API로 한다. 마지막 PM 해제는 409 LAST_PM_REQUIRED.
 * 성공했는데 data가 null이면 서버가 화면이 모르는 역할을 돌려준 경우다(변경은 반영됨). 멤버 목록을 다시 받는다.
 */
export const changeProjectMemberRole = async function ({
  projectId,
  userId,
  actors,
  signal,
}: {
  projectId: number;
  userId: number;
  actors: ProjectActor[];
  signal?: AbortSignal;
}) {
  const result = await apiRequest<ProjectMemberDto>({
    method: "PATCH",
    path: `${memberPath(projectId, userId)}/role`,
    body: { actors: toActorDtos(actors) },
    signal,
  });
  return mapResult(result, (dto) => toMember(dto));
};

/** DELETE .../members/{userId} — 미완료 담당 업무가 있으면 409와 재배정할 업무 목록(assignedTasksOf) */
export const removeProjectMember = async function ({ projectId, userId, signal }: { projectId: number; userId: number; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "DELETE", path: memberPath(projectId, userId), signal });
};

/**
 * 멤버 제외 409의 재배정 업무 목록(공통 규약 2절 보조 데이터, 03 C안).
 * 409가 아니거나 목록이 없으면 빈 배열. 모르는 상태 값의 항목은 버린다.
 */
export const assignedTasksOf = function (failure: ApiFailure): AssignedTask[] {
  if (failure.kind !== "http" || failure.status !== 409 || !Array.isArray(failure.data)) return [];
  return failure.data.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const { taskId, title, status } = item as { taskId?: unknown; title?: unknown; status?: unknown };
    const mapped = has(TASK_STATUS_FROM_DTO as Record<TaskStatusDto, unknown>, status) ? TASK_STATUS_FROM_DTO[status] : undefined;
    if (typeof taskId !== "number" || typeof title !== "string" || !mapped) return [];
    return [{ taskId, title, status: mapped }];
  });
};

/** GET .../members/histories — id 내림차순(최신순) */
export const fetchMemberHistories = async function ({
  projectId,
  cursor,
  size = 20,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<CursorPageDto<MemberHistoryDto>>({
    path: `${projectPath(projectId)}/members/histories${toQuery({ cursor, size })}`,
    signal,
  });
  return mapResult(result, (page) => toPage(page, toHistory));
};

/* =====================================================================
 * 단계 편집 (11-23 사용자 정의 단계, PM만) — WBS 작업이 연결된 단계 삭제는 409 PROJECT_PHASE_IN_USE
 * ===================================================================== */

export const createProjectPhase = async function ({ projectId, name, signal }: { projectId: number; name: string; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectPhaseDto>({ method: "POST", path: `${projectPath(projectId)}/phases`, body: { name: name.trim() }, signal });
  return mapResult(result, toPhase);
};

export const renameProjectPhase = function ({
  projectId,
  phaseId,
  name,
  signal,
}: {
  projectId: number;
  phaseId: number;
  name: string;
  signal?: AbortSignal;
}) {
  return apiRequest<null>({ method: "PATCH", path: phasePath(projectId, phaseId), body: { name: name.trim() }, signal });
};

/** PUT .../phases/order — 모든 단계 ID를 새 순서대로 보낸다 */
export const reorderProjectPhases = function ({ projectId, phaseIds, signal }: { projectId: number; phaseIds: number[]; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "PUT", path: `${projectPath(projectId)}/phases/order`, body: { phaseIds }, signal });
};

export const deleteProjectPhase = function ({ projectId, phaseId, signal }: { projectId: number; phaseId: number; signal?: AbortSignal }) {
  return apiRequest<null>({ method: "DELETE", path: phasePath(projectId, phaseId), signal });
};

/* =====================================================================
 * 인력 편중 (FR-AIR-03) — 최근 일일 배치 결과만. PM은 담당자 전원, 개발자·QA는 본인, 경영진은 부서별 인원 수
 * ===================================================================== */

/** GET /api/projects/{projectId}/risk-overloads — 허용되지 않은 프로젝트 역할은 403 OVERLOAD_VIEW_FORBIDDEN */
export const fetchRiskOverloads = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<OverloadDto>({ path: `${projectPath(projectId)}/risk-overloads`, signal });
  return mapResult(result, toOverloads);
};

/* =====================================================================
 * 생성 후 설정 변경 (FR-PRJ-14) — PM만 변경, 바뀐 구역마다 변경 전·후 이력
 * ===================================================================== */

type SettingChangeTypeDto = "BASIC_INFO" | "METHODOLOGY" | "ACTORS" | "FEATURES" | "GATE_APPROVER";

export type ProjectSettingChangeType = "basicInfo" | "methodology" | "actors" | "features" | "gateApprover";

const SETTING_CHANGE_FROM_DTO: Record<SettingChangeTypeDto, ProjectSettingChangeType> = {
  BASIC_INFO: "basicInfo",
  METHODOLOGY: "methodology",
  ACTORS: "actors",
  FEATURES: "features",
  GATE_APPROVER: "gateApprover",
};

/** 요청에 넣은 구역만 바꾼다 */
export interface ProjectSettingsInput {
  /** 낙관적 잠금 버전. 화면이 마지막으로 받은 값을 그대로 보낸다. 다르면 409 CONCURRENT_MODIFICATION */
  version: number;
  basicInfo?: {
    /** YYYY-MM-DD 또는 null */
    startDate: string | null;
    endDate: string | null;
    /** 주관 부서 전체 목록(0~20개). 빼면 해제된다 */
    departmentIds: number[];
    visibility: Visibility;
  };
  methodology?: MethodKey;
  /** PM을 포함해야 한다 */
  actors?: ProjectActor[];
  features?: ProjectFeature[];
  /** 모든 단계에 적용할 승인 역할. 바꾸기만 하고 비울 수는 없다 */
  gateApprover?: { actor: ProjectActor };
}

/** 이력의 변경 전·후 값. 변경 종류에 있는 항목만 채워진다. */
export interface ProjectSettingSnapshot {
  startDate?: string | null;
  endDate?: string | null;
  departmentIds?: number[];
  visibility?: Visibility;
  methodology?: MethodKey;
  actors?: ProjectActor[];
  features?: ProjectFeature[];
  gateApproverActor?: ProjectActor | null;
  /** 승인자를 사람으로 지정하던 때의 이력 */
  gateApproverUserId?: number | null;
}

export interface ProjectSettingHistory {
  id: number;
  changeType: ProjectSettingChangeType | string;
  before: ProjectSettingSnapshot | null;
  after: ProjectSettingSnapshot | null;
  changedBy: number;
  changedByName: string;
  occurredAt: string;
}

interface SettingHistoryDto {
  id: number;
  changeType: SettingChangeTypeDto;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changedBy: number;
  changedByName: string;
  occurredAt: string;
}

const toSnapshot = function (raw: Record<string, unknown> | null | undefined): ProjectSettingSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const { startDate, endDate, departmentIds, visibility, methodology, actors, features, actor, userId } = raw as Record<string, unknown>;
  const snapshot: ProjectSettingSnapshot = {};
  const dateOf = (value: unknown): string | null | undefined => (typeof value === "string" ? value : value === null ? null : undefined);
  const start = dateOf(startDate);
  const end = dateOf(endDate);
  if (start !== undefined) snapshot.startDate = start;
  if (end !== undefined) snapshot.endDate = end;
  if (Array.isArray(departmentIds)) snapshot.departmentIds = departmentIds.filter((id): id is number => typeof id === "number");
  if (has(VISIBILITY_FROM_DTO, visibility)) snapshot.visibility = VISIBILITY_FROM_DTO[visibility];
  if (has(METHOD_FROM_DTO, methodology)) snapshot.methodology = METHOD_FROM_DTO[methodology];
  if (Array.isArray(actors)) snapshot.actors = toActors(actors as ActorDto[]);
  if (Array.isArray(features)) snapshot.features = toFeatures(features as FeatureDto[]);
  if (actor === null) snapshot.gateApproverActor = null;
  else if (has(ACTOR_FROM_DTO, actor)) snapshot.gateApproverActor = ACTOR_FROM_DTO[actor];
  if (userId === null) snapshot.gateApproverUserId = null;
  else if (typeof userId === "number") snapshot.gateApproverUserId = userId;
  return snapshot;
};

const toSettingHistory = function (dto: SettingHistoryDto): ProjectSettingHistory {
  const { id, changeType, before, after, changedBy, changedByName, occurredAt } = dto;
  return {
    id,
    changeType: has(SETTING_CHANGE_FROM_DTO, changeType) ? SETTING_CHANGE_FROM_DTO[changeType] : changeType,
    before: toSnapshot(before),
    after: toSnapshot(after),
    changedBy,
    changedByName,
    occurredAt,
  };
};

/**
 * PATCH /api/projects/{projectId}/settings — 응답은 상세 전체다.
 * 바뀐 것이 없으면 서버는 이력 없이 현재 상태를 돌려준다.
 */
export const updateProjectSettings = async function ({
  projectId,
  input,
  signal,
}: {
  projectId: number;
  input: ProjectSettingsInput;
  signal?: AbortSignal;
}) {
  const { version, basicInfo, methodology, actors, features, gateApprover } = input;
  const result = await apiRequest<ProjectDetailDto>({
    method: "PATCH",
    path: `${projectPath(projectId)}/settings`,
    body: {
      version,
      ...(basicInfo === undefined
        ? {}
        : {
            basicInfo: {
              startDate: basicInfo.startDate || null,
              endDate: basicInfo.endDate || null,
              departmentIds: [...basicInfo.departmentIds],
              visibility: VISIBILITY_TO_DTO[basicInfo.visibility],
            },
          }),
      ...(methodology === undefined ? {} : { methodology: METHOD_TO_DTO[methodology] }),
      ...(actors === undefined ? {} : { actors: [...new Set(actors)].map((actor) => ACTOR_TO_DTO[actor]) }),
      ...(features === undefined ? {} : { features: [...new Set(features)].map((feature) => FEATURE_TO_DTO[feature]) }),
      ...(gateApprover === undefined ? {} : { gateApprover: { actor: ACTOR_TO_DTO[gateApprover.actor] } }),
    },
    signal,
  });
  return mapResult(result, toDetail);
};

/** GET /api/projects/{projectId}/setting-histories — id 내림차순(최신순), 커서 목록 */
export const fetchProjectSettingHistories = async function ({
  projectId,
  cursor,
  size = 20,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<CursorPageDto<SettingHistoryDto>>({
    path: `${projectPath(projectId)}/setting-histories${toQuery({ cursor, size })}`,
    signal,
  });
  return mapResult(result, (page) => toPage(page, toSettingHistory));
};

/* =====================================================================
 * 단계 전환·선택적 게이트 판정 (FR-PRJ-05)
 * ===================================================================== */
export type PhaseGateDecision = "PASS" | "REJECT";
export type PhaseGateEventType = "PHASE_STARTED" | "PHASE_COMPLETED" | "GATE_PASSED" | "GATE_REJECTED";
export interface PhaseGateHistory {
  id: number;
  eventType: PhaseGateEventType;
  approverActor: ProjectActor | null;
  decisionComment: string | null;
  decidedBy: number;
  decidedByName: string | null;
  occurredAt: string;
}
interface PhaseGateHistoryDto {
  id: number;
  eventType: PhaseGateEventType;
  approverActor: ActorDto | null;
  decisionComment: string | null;
  decidedBy: number;
  decidedByName: string | null;
  occurredAt: string;
}
/** 단계 전환은 승인 없이 진행하며 최종 권한 검사는 서버가 수행한다. */
export const startProjectPhase = async function ({ projectId, phaseId, requestId, signal }: { projectId: number; phaseId: number; requestId: string; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectPhaseDto>({ method: "POST", path: `${phasePath(projectId, phaseId)}/start`, body: { requestId }, signal });
  return mapResult(result, toPhase);
};
export const completeProjectPhase = async function ({ projectId, phaseId, requestId, signal }: { projectId: number; phaseId: number; requestId: string; signal?: AbortSignal }) {
  const result = await apiRequest<ProjectPhaseDto>({ method: "POST", path: `${phasePath(projectId, phaseId)}/complete`, body: { requestId }, signal });
  return mapResult(result, toPhase);
};
/** 게이트 승인 액터가 판정과 의견을 서버에 기록한다. */
export const decideProjectPhaseGate = async function ({
  projectId, phaseId, requestId, decision, comment, signal,
}: {
  projectId: number; phaseId: number; requestId: string; decision: PhaseGateDecision; comment?: string; signal?: AbortSignal;
}) {
  const result = await apiRequest<ProjectPhaseDto>({
    method: "POST",
    path: `${phasePath(projectId, phaseId)}/gate-decision`,
    body: { requestId, decision, comment: comment?.trim() || null },
    signal,
  });
  return mapResult(result, toPhase);
};
/** 프로젝트 열람 권한에 따른 선택적 승인 결과·의견·이력 페이지 조회. */
export const fetchProjectPhaseGateHistories = async function ({
  projectId, phaseId, cursor, size = 20, signal,
}: {
  projectId: number; phaseId: number; cursor?: string | null; size?: number; signal?: AbortSignal;
}) {
  const result = await apiRequest<CursorPageDto<PhaseGateHistoryDto>>({
    path: `${phasePath(projectId, phaseId)}/gate-histories${toQuery({ cursor, size })}`,
    signal,
  });
  return mapResult(result, (page) => toPage(page, (dto) => ({
    id: dto.id,
    eventType: dto.eventType,
    approverActor: dto.approverActor ? toActor(dto.approverActor) : null,
    decisionComment: dto.decisionComment,
    decidedBy: dto.decidedBy,
    decidedByName: dto.decidedByName,
    occurredAt: dto.occurredAt,
  })));
};
