import {
  ACTOR_FROM_DTO,
  DEPT_TYPE_FROM_DTO,
  FEATURE_FROM_DTO,
  METHOD_FROM_DTO,
  templateFromDto,
  type ActorDto,
  type DepartmentTypeDto,
  type FeatureDto,
  type MethodologyDto,
  type TemplateDto,
} from "@/features/project/api/projectApi";
import { hasTemplateErrors, templateKeyError, validateTemplate } from "@/features/admin/utils/adminTemplateRules";
import { applyActionPermissions } from "@/mocks/demoApi/actionPermissions";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { everyOrNull, fail, isRecord, ok, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";

/**
 * 데모 프로젝트 템플릿 API (Confluence 02-4 'FR-PRJ-09'). EMPTY·IT_PROJECT로 시작하고, POST로 등록하고 PUT으로 통째로 바꾼다.
 * 시드 값은 API 명세 예시를 따른다(ERD project_templates에는 필수 산출물 예시 값이 없어 빈 목록으로 둔다).
 * 형식 오류는 400, 템플릿 규칙 위반은 400 INVALID_TEMPLATE_CONFIG, 키가 겹치거나 version이 다르면 409.
 * 역할별 기본 권한(defaultPermissions, SCRUM-188)은 명시한 칸만 저장하고 프로젝트 권한 변경과 같은 규칙으로 검사한다.
 */
export const DEMO_TEMPLATES_STORAGE_KEY = "coreviaai-demo-api-templates-v1";

interface TemplateDtoShape {
  id: number;
  templateKey: TemplateDto;
  name: string;
  methodology: MethodologyDto;
  departmentType: DepartmentTypeDto | null;
  phases: string[];
  actors: ActorDto[];
  features: FeatureDto[];
  requiredDeliverables: { phaseName: string; name: string }[];
  /** 공통 기본값을 덮어쓰는 명시 칸. 예전 저장값에는 없을 수 있다 */
  defaultPermissions?: TemplatePermissionDto[];
  status: string;
  version: number;
}

interface TemplatePermissionDto {
  actor: string;
  action: string;
  scope: string;
}

/** 서버와 같은 상한(액터 6 × 행위 15) */
const MAX_TEMPLATE_PERMISSIONS = 90;

export const demoTemplateSeed = (): TemplateDtoShape[] => [
  {
    id: 1,
    templateKey: "EMPTY",
    name: "빈 템플릿",
    methodology: "NONE",
    departmentType: null,
    phases: [],
    actors: ["PM"],
    features: ["KANBAN", "BOARD", "MEETING", "ISSUE", "FILE", "NOTE"],
    requiredDeliverables: [],
    status: "ACTIVE",
    version: 0,
  },
  {
    id: 2,
    templateKey: "IT_PROJECT",
    name: "IT 프로젝트 템플릿",
    methodology: "WATERFALL",
    departmentType: "SW",
    phases: ["분석", "설계", "개발", "테스트", "이행"],
    actors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"],
    features: ["WBS", "KANBAN", "BOARD", "MEETING", "DELIVERABLE", "ISSUE", "FILE", "NOTE"],
    requiredDeliverables: [],
    status: "ACTIVE",
    version: 0,
  },
];

const isTemplate = (value: unknown) => isRecord(value) && Number.isInteger(value.id) && typeof value.templateKey === "string" && Number.isInteger(value.version);

const parse = (raw: unknown) => everyOrNull<TemplateDtoShape>(isRecord(raw) ? raw.templates : null, isTemplate);

const strings = (value: unknown): string[] | null => (Array.isArray(value) && value.every((item) => typeof item === "string") ? value : null);
const inMap = (map: Record<string, unknown>, value: unknown): value is string => typeof value === "string" && Object.hasOwn(map, value);

const templateStore = (context: DemoContext) =>
  storedData(context.storage, DEMO_TEMPLATES_STORAGE_KEY, (raw) => {
    const templates = parse(raw);
    return templates ? { templates } : null;
  }, () => ({ templates: demoTemplateSeed() }));

/** 사용 중인 템플릿(id 오름차순). 프로젝트 생성 선택지도 같은 데이터를 읽는다 */
export const readDemoTemplates = (context: DemoContext) => [...templateStore(context).read().templates].sort((a, b) => a.id - b.id);

type TemplateConfig = Omit<TemplateDtoShape, "id" | "templateKey" | "status" | "version" | "defaultPermissions">;

/** 응답·생성 선택지에 쓰는 형태. 저장값에 권한이 없으면 빈 목록이다 */
export const withPermissions = (template: TemplateDtoShape): TemplateDtoShape & { defaultPermissions: TemplatePermissionDto[] } => ({
  ...template,
  defaultPermissions: template.defaultPermissions ?? [],
});

/** 명시 권한 목록을 템플릿 구성(액터·기능)으로 검사한다. 통과하면 저장할 목록 */
const readPermissions = (raw: unknown, config: TemplateConfig): { permissions: TemplatePermissionDto[] } | { failure: DemoResult } => {
  if (!Array.isArray(raw) || raw.length > MAX_TEMPLATE_PERMISSIONS) return { failure: fail(400, DEMO_TEXT.invalidRequest) };
  if (raw.length === 0) return { permissions: [] };
  const result = applyActionPermissions({ saved: {}, changes: raw, actors: config.actors, features: config.features, gateApprover: null });
  if (result.ok === false) return { failure: fail(400, result.message, result.code) };
  return { permissions: (raw as TemplatePermissionDto[]).map(({ actor, action, scope }) => ({ actor, action, scope })) };
};

export const createTemplateHandler = function (context: DemoContext): DemoHandler {
  const store = templateStore(context);

  /** 등록·수정 공통 본문 검증. 통과하면 저장할 값을 돌려준다 */
  const readConfig = (templateKey: string, body: Record<string, unknown>): { config: TemplateConfig } | { failure: DemoResult } => {
    const invalid = (message: string) => ({ failure: fail(400, message) });
    const phases = strings(body.phases);
    const actors = strings(body.actors);
    const features = strings(body.features);
    const deliverables = Array.isArray(body.requiredDeliverables) ? body.requiredDeliverables : null;
    const departmentType = body.departmentType === null ? null : body.departmentType;
    if (
      typeof body.name !== "string" ||
      !inMap(METHOD_FROM_DTO, body.methodology) ||
      (departmentType !== null && !inMap(DEPT_TYPE_FROM_DTO, departmentType)) ||
      !phases ||
      !actors?.every((actor) => inMap(ACTOR_FROM_DTO, actor)) ||
      !features?.every((feature) => inMap(FEATURE_FROM_DTO, feature)) ||
      !deliverables?.every((item) => isRecord(item) && typeof item.phaseName === "string" && typeof item.name === "string")
    ) {
      return invalid(DEMO_TEXT.invalidRequest);
    }
    const requiredDeliverables = (deliverables as { phaseName: string; name: string }[]).map(({ phaseName, name }) => ({ phaseName: phaseName.trim(), name: name.trim() }));
    const input = {
      name: body.name,
      methodology: METHOD_FROM_DTO[body.methodology as MethodologyDto],
      departmentType: departmentType === null ? null : DEPT_TYPE_FROM_DTO[departmentType as DepartmentTypeDto],
      phases: phases.map((phase) => phase.trim()),
      actors: actors.map((actor) => ACTOR_FROM_DTO[actor as ActorDto]),
      features: features.map((feature) => FEATURE_FROM_DTO[feature as FeatureDto]),
      requiredDeliverables,
    };
    // 이름(필수·길이·제어 문자)은 입력 검증 400, 단계·액터·기능·산출물 구성 위반은 400 INVALID_TEMPLATE_CONFIG
    const { name: nameError, ...configErrors } = validateTemplate(input, templateFromDto(templateKey));
    if (nameError) return invalid(DEMO_TEXT.invalidRequest);
    if (hasTemplateErrors(configErrors)) return invalid(DEMO_TEXT.invalidTemplateConfig);
    return {
      config: {
        name: body.name.trim(),
        methodology: body.methodology as MethodologyDto,
        departmentType: departmentType as DepartmentTypeDto | null,
        phases: input.phases,
        actors: actors as ActorDto[],
        features: features as FeatureDto[],
        requiredDeliverables,
      },
    };
  };

  const create = (body: Record<string, unknown> | null): DemoResult => {
    if (!body || typeof body.templateKey !== "string") return fail(400, DEMO_TEXT.invalidRequest);
    const { templateKey } = body;
    // 서버는 키의 공백을 지우지 않는다
    if (templateKey !== templateKey.trim() || templateKeyError(templateKey)) return fail(400, DEMO_TEXT.templateKeyInvalid);
    // 서버처럼 키 중복을 구성보다 먼저 본다
    const data = store.read();
    if (data.templates.some((item) => item.templateKey === templateKey)) return fail(409, DEMO_TEXT.templateKeyDuplicated);
    const read = readConfig(templateKey, body);
    if ("failure" in read) return read.failure;
    // 생략·null이면 모두 공통 기본값
    const permissions = readPermissions(body.defaultPermissions ?? [], read.config);
    if ("failure" in permissions) return permissions.failure;
    const created: TemplateDtoShape = {
      id: Math.max(0, ...data.templates.map(({ id }) => id)) + 1,
      templateKey,
      ...read.config,
      defaultPermissions: permissions.permissions,
      status: "ACTIVE",
      version: 0,
    };
    data.templates = [...data.templates, created];
    return store.write(data) ? ok(withPermissions(created)) : fail(500, DEMO_TEXT.storageFailed);
  };

  const replace = (templateKey: string, body: Record<string, unknown> | null): DemoResult => {
    const data = store.read();
    const current = data.templates.find((item) => item.templateKey === templateKey);
    if (!current) return fail(404, DEMO_TEXT.templateNotFound);
    if (!body || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);
    const read = readConfig(templateKey, body);
    if ("failure" in read) return read.failure;
    // 생략·null이면 저장된 목록을 유지하되, 바뀐 액터·기능 구성으로 다시 검사한다
    const permissions = readPermissions(body.defaultPermissions ?? current.defaultPermissions ?? [], read.config);
    if ("failure" in permissions) return permissions.failure;
    if (body.version !== current.version) return fail(409, DEMO_TEXT.concurrentModification);

    const next: TemplateDtoShape = { ...current, ...read.config, defaultPermissions: permissions.permissions, version: current.version + 1 };
    data.templates = data.templates.map((item) => (item.id === current.id ? next : item));
    return store.write(data) ? ok(withPermissions(next)) : fail(500, DEMO_TEXT.storageFailed);
  };

  return ({ method, url, body }) => {
    if (url.pathname === "/admin/project-templates") {
      if (method === "GET") return ok(readDemoTemplates(context).map(withPermissions));
      return method === "POST" ? create(body) : fail(404, DEMO_TEXT.notFound);
    }
    const match = /^\/admin\/project-templates\/([^/]+)$/.exec(url.pathname);
    if (!match) return null;
    return method === "PUT" ? replace(decodeURIComponent(match[1]), body) : fail(404, DEMO_TEXT.notFound);
  };
};
