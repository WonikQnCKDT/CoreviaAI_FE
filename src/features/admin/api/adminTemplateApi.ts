import { apiRequest, type ApiResult } from "@/shared/api/client";
import {
  ACTOR_FROM_DTO,
  ACTOR_TO_DTO,
  DEPT_TYPE_FROM_DTO,
  DEPT_TYPE_TO_DTO,
  FEATURE_FROM_DTO,
  FEATURE_TO_DTO,
  METHOD_FROM_DTO,
  METHOD_TO_DTO,
  templateFromDto,
  templateToDto,
  toActionPermissionDtos,
  type ActorDto,
  type DepartmentType,
  type DepartmentTypeDto,
  type FeatureDto,
  type MethodologyDto,
  type ProjectActor,
  type ProjectFeature,
  type ProjectTemplate,
  type TemplateDto,
} from "@/features/project/api/projectApi";
import { ACTION_FROM_DTO, SCOPE_FROM_DTO, type ActionDto, type ScopeDto } from "@/features/project/api/actionScopeCodes";
import type { ActionPermissionChange } from "@/features/project/api/actionPermissionApi";
import type { MethodKey } from "@/types";

/**
 * 프로젝트 템플릿 관리 API (Confluence 02. 관리 (API) 'FR-PRJ-09 프로젝트 템플릿', BE AdminProjectTemplateController).
 * SYSTEM_ADMIN만 호출할 수 있다(그 외 404). 템플릿 변경은 이후 생성하는 프로젝트의 기본값에만 적용된다(기존 프로젝트 불변).
 */

interface RequiredDeliverableDto {
  phaseName: string;
  name: string;
}

interface ProjectTemplateDto {
  id: number;
  templateKey: TemplateDto;
  name: string;
  methodology: MethodologyDto;
  departmentType: DepartmentTypeDto | null;
  phases: string[] | null;
  actors: ActorDto[] | null;
  features: FeatureDto[] | null;
  requiredDeliverables: RequiredDeliverableDto[] | null;
  /** 템플릿별 기본 권한(SCRUM-188). 명시한 칸만 온다. 이 필드가 없는 서버는 빈 목록으로 본다 */
  defaultPermissions?: { actor: ActorDto; action: ActionDto; scope: ScopeDto }[] | null;
  status: string;
  version: number;
}

export interface RequiredDeliverable {
  phaseName: string;
  name: string;
}

export interface AdminProjectTemplate {
  id: number;
  templateKey: ProjectTemplate;
  name: string;
  methodology: MethodKey;
  /** null = 부서 유형 없음(공통 액터만) */
  departmentType: DepartmentType | null;
  phases: string[];
  actors: ProjectActor[];
  features: ProjectFeature[];
  requiredDeliverables: RequiredDeliverable[];
  /** 공통 기본값과 다르게 정한 역할별 권한 칸. 나머지 칸은 공통 기본값을 따른다 */
  defaultPermissions: ActionPermissionChange[];
  status: string;
  version: number;
}

/** 등록·수정 본문(화면 값). 저장 전에 adminTemplateRules.validateTemplate으로 확인한다 */
export interface TemplateInput {
  name: string;
  methodology: MethodKey;
  departmentType: DepartmentType | null;
  phases: string[];
  actors: ProjectActor[];
  features: ProjectFeature[];
  requiredDeliverables: RequiredDeliverable[];
  /** 없으면 보내지 않는다(등록은 모두 공통 기본값, 수정은 저장된 값 유지) */
  defaultPermissions?: ActionPermissionChange[];
}

const has = <K extends string>(map: Record<K, unknown>, key: unknown): key is K => typeof key === "string" && Object.hasOwn(map, key);
const strings = (list: unknown) => (Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : []);

export const toAdminTemplate = function (dto: ProjectTemplateDto): AdminProjectTemplate | null {
  if (!dto || typeof dto.id !== "number" || typeof dto.templateKey !== "string" || !dto.templateKey || !has(METHOD_FROM_DTO, dto.methodology)) return null;
  return {
    id: dto.id,
    templateKey: templateFromDto(dto.templateKey),
    name: typeof dto.name === "string" ? dto.name : "",
    methodology: METHOD_FROM_DTO[dto.methodology],
    departmentType: has(DEPT_TYPE_FROM_DTO, dto.departmentType) ? DEPT_TYPE_FROM_DTO[dto.departmentType] : null,
    phases: strings(dto.phases),
    actors: strings(dto.actors).filter((a) => has(ACTOR_FROM_DTO, a)).map((a) => ACTOR_FROM_DTO[a as ActorDto]),
    features: strings(dto.features).filter((f) => has(FEATURE_FROM_DTO, f)).map((f) => FEATURE_FROM_DTO[f as FeatureDto]),
    requiredDeliverables: (Array.isArray(dto.requiredDeliverables) ? dto.requiredDeliverables : [])
      .filter((d) => d && typeof d.phaseName === "string" && typeof d.name === "string")
      .map(({ phaseName, name }) => ({ phaseName, name })),
    // 화면이 모르는 역할·행위·범위는 뜻을 알 수 없어 뺀다
    defaultPermissions: (Array.isArray(dto.defaultPermissions) ? dto.defaultPermissions : []).flatMap((item) => {
      if (!item || !has(ACTOR_FROM_DTO, item.actor) || !has(ACTION_FROM_DTO, item.action) || !has(SCOPE_FROM_DTO, item.scope)) return [];
      return [{ actor: ACTOR_FROM_DTO[item.actor], action: ACTION_FROM_DTO[item.action], scope: SCOPE_FROM_DTO[item.scope] }];
    }),
    status: typeof dto.status === "string" ? dto.status : "",
    version: typeof dto.version === "number" ? dto.version : 0,
  };
};

/** GET /api/admin/project-templates — ACTIVE 템플릿, id 오름차순 */
export const fetchAdminTemplates = async function ({ signal }: { signal?: AbortSignal } = {}): Promise<ApiResult<AdminProjectTemplate[]>> {
  const result = await apiRequest<ProjectTemplateDto[]>({ path: "/admin/project-templates", signal });
  if (result.ok === false) return result;
  return {
    ok: true,
    data: (Array.isArray(result.data) ? result.data : []).map(toAdminTemplate).filter((t): t is AdminProjectTemplate => t !== null),
  };
};

/** 화면 값 → 등록·수정 공통 본문. 이름·단계·산출물은 앞뒤 공백을 지운다(서버도 같은 규칙으로 정규화한다) */
export const templateBody = (input: TemplateInput) => ({
  name: input.name.trim(),
  methodology: METHOD_TO_DTO[input.methodology],
  departmentType: input.departmentType ? DEPT_TYPE_TO_DTO[input.departmentType] : null,
  phases: input.phases.map((p) => p.trim()),
  actors: input.actors.map((a) => ACTOR_TO_DTO[a]),
  features: input.features.map((f) => FEATURE_TO_DTO[f]),
  requiredDeliverables: input.requiredDeliverables.map((d) => ({ phaseName: d.phaseName.trim(), name: d.name.trim() })),
  // 배열을 보내면 저장된 명시 권한 전체를 바꾼다(빈 배열이면 모두 공통 기본값)
  ...(input.defaultPermissions ? { defaultPermissions: toActionPermissionDtos(input.defaultPermissions) } : {}),
});

/** 성공 응답이 깨졌으면 가짜 성공 대신 실패로 돌려 목록을 다시 받게 한다 */
const toSavedTemplate = function (result: ApiResult<ProjectTemplateDto>): ApiResult<AdminProjectTemplate> {
  if (result.ok === false) return result;
  const template = toAdminTemplate(result.data);
  return template ? { ok: true, data: template } : { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
};

/**
 * POST /api/admin/project-templates — 새 템플릿 등록(SCRUM-188). 키는 등록 후 바꿀 수 없다.
 * 400: 키 형식·수정과 같은 구성 검증, 409: 이미 있는 키(TEMPLATE_KEY_DUPLICATED)
 */
export const createAdminTemplate = async function ({
  templateKey,
  input,
  signal,
}: {
  templateKey: string;
  input: TemplateInput;
  signal?: AbortSignal;
}): Promise<ApiResult<AdminProjectTemplate>> {
  const result = await apiRequest<ProjectTemplateDto>({
    method: "POST",
    path: "/admin/project-templates",
    body: { templateKey: templateKey.trim(), ...templateBody(input) },
    signal,
  });
  return toSavedTemplate(result);
};

/**
 * PUT /api/admin/project-templates/{templateKey} — 템플릿 행 잠금 후 version 비교(다르면 409 CONCURRENT_MODIFICATION).
 * 400: 입력 검증·METHODOLOGY/DEPARTMENT_TYPE/ACTOR/FEATURE_NOT_AVAILABLE·PM_ACTOR_REQUIRED·INVALID_TEMPLATE_CONFIG
 */
export const updateAdminTemplate = async function ({
  templateKey,
  input,
  version,
  signal,
}: {
  templateKey: ProjectTemplate;
  input: TemplateInput;
  version: number;
  signal?: AbortSignal;
}): Promise<ApiResult<AdminProjectTemplate>> {
  const result = await apiRequest<ProjectTemplateDto>({
    method: "PUT",
    path: `/admin/project-templates/${encodeURIComponent(templateToDto(templateKey))}`,
    body: { version, ...templateBody(input) },
    signal,
  });
  return toSavedTemplate(result);
};
