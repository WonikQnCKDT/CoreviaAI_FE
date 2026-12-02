import {
  ACTOR_FROM_DTO,
  DEPT_TYPE_FROM_DTO,
  FEATURE_FROM_DTO,
  METHOD_FROM_DTO,
  TEMPLATE_FROM_DTO,
  type ActorDto,
  type DepartmentTypeDto,
  type FeatureDto,
  type MethodologyDto,
  type TemplateDto,
} from "@/features/project/api/projectApi";
import { hasTemplateErrors, validateTemplate } from "@/features/admin/utils/adminTemplateRules";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { everyOrNull, fail, isRecord, ok, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";

/**
 * 데모 프로젝트 템플릿 API (Confluence 02-4 'FR-PRJ-09'). EMPTY·IT_PROJECT 두 개이고, PUT으로 통째로 바꾼다.
 * 시드 값은 API 명세 예시를 따른다(ERD project_templates에는 필수 산출물 예시 값이 없어 빈 목록으로 둔다).
 * 형식 오류는 400, 템플릿 규칙 위반은 400 INVALID_TEMPLATE_CONFIG, version이 다르면 409.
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
  status: string;
  version: number;
}

export const demoTemplateSeed = (): TemplateDtoShape[] => [
  {
    id: 1,
    templateKey: "EMPTY",
    name: "빈 프로젝트",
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
    name: "IT 프로젝트",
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

export const createTemplateHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, DEMO_TEMPLATES_STORAGE_KEY, (raw) => {
    const templates = parse(raw);
    return templates ? { templates } : null;
  }, () => ({ templates: demoTemplateSeed() }));

  const replace = (templateKey: string, body: Record<string, unknown> | null): DemoResult => {
    const data = store.read();
    const current = data.templates.find((item) => item.templateKey === templateKey);
    if (!current) return fail(404, DEMO_TEXT.templateNotFound);
    if (!body || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);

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
      return fail(400, DEMO_TEXT.invalidRequest);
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
    const { name: nameError, ...configErrors } = validateTemplate(input, TEMPLATE_FROM_DTO[current.templateKey]);
    if (nameError) return fail(400, DEMO_TEXT.invalidRequest);
    if (hasTemplateErrors(configErrors)) return fail(400, DEMO_TEXT.invalidTemplateConfig);
    if (body.version !== current.version) return fail(409, DEMO_TEXT.concurrentModification);

    const next: TemplateDtoShape = {
      ...current,
      name: body.name.trim(),
      methodology: body.methodology as MethodologyDto,
      departmentType: departmentType as DepartmentTypeDto | null,
      phases: input.phases,
      actors: actors as ActorDto[],
      features: features as FeatureDto[],
      requiredDeliverables,
      version: current.version + 1,
    };
    data.templates = data.templates.map((item) => (item.id === current.id ? next : item));
    return store.write(data) ? ok(next) : fail(500, DEMO_TEXT.storageFailed);
  };

  return ({ method, url, body }) => {
    if (url.pathname === "/admin/project-templates") {
      return method === "GET" ? ok([...store.read().templates].sort((a, b) => a.id - b.id)) : fail(404, DEMO_TEXT.notFound);
    }
    const match = /^\/admin\/project-templates\/([^/]+)$/.exec(url.pathname);
    if (!match) return null;
    return method === "PUT" ? replace(decodeURIComponent(match[1]), body) : fail(404, DEMO_TEXT.notFound);
  };
};
