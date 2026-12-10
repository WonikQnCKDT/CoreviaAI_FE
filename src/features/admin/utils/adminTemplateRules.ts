import type { ApiFailure } from "@/shared/api/client";
import type { TemplateInput } from "@/features/admin/api/adminTemplateApi";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { ADMIN_TEMPLATE_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage, failureStatus } from "@/features/admin/utils/adminFormat";
import type { DepartmentType, ProjectActor, ProjectFeature } from "@/features/project/api/projectApi";
import { formatLabel } from "@/shared/i18n/store";
import type { MethodKey } from "@/types";

/*
 * 관리자 템플릿 편집에서 고를 수 있는 값. 생성 선택지 API(creation-options)는 USER·EXECUTIVE 전용이라
 * 시스템 관리자는 부를 수 없어, BE enum의 사용 가능 표시를 그대로 옮긴다(Methodology·DepartmentType·ProjectActor·ProjectFeature).
 * 최종 판정은 서버가 하며, enum이 바뀌어 어긋나면 서버 400 메시지를 그대로 보여 준다.
 */

/**
 * 관리자는 운영 방식을 고르지 않는다. 서버는 운영 방식을 필수로 받으므로 기본 단계 유무로 정한다:
 * 단계가 있으면 폭포수, 없으면 단계 없음. 프로젝트 생성은 "단계 없음" 템플릿의 단계를 쓰지 않으므로,
 * 이렇게 해야 관리자가 넣은 단계가 늘 프로젝트에 쓰인다.
 */
export const templateMethodologyFor = (phases: readonly string[]): MethodKey => (phases.length > 0 ? "waterfall" : "none");
export const TEMPLATE_DEPARTMENT_TYPES: readonly (DepartmentType | null)[] = [null, "sw"];
/** PM은 공통(부서 유형 없음), 나머지는 SW 부서 액터 */
const ACTORS_BY_DEPARTMENT: Record<"none" | DepartmentType, readonly ProjectActor[]> = {
  none: ["pm"],
  sw: ["pm", "biz", "dev", "qa"],
  manufacturing: ["pm"],
};
export const TEMPLATE_FEATURES: readonly ProjectFeature[] = ["wbs", "kanban", "board", "meeting", "deliverable", "issue", "file", "note"];
const FEATURES_NEEDING_PHASES: readonly ProjectFeature[] = ["deliverable"];

/** BE CreateProjectTemplateRequest.templateKey와 같은 형식 */
const TEMPLATE_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,19}$/;
export const MAX_TEMPLATE_KEY = 20;
export const MAX_TEMPLATE_NAME = 100;
export const MAX_TEMPLATE_PHASES = 20;
export const MAX_PHASE_NAME = 100;
export const MAX_DELIVERABLES = 100;

// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;

export const actorsFor = (departmentType: DepartmentType | null) => ACTORS_BY_DEPARTMENT[departmentType ?? "none"];
export const featureNeedsPhases = (feature: ProjectFeature) => FEATURES_NEEDING_PHASES.includes(feature);

export type TemplateErrors = Partial<{
  templateKey: string;
  name: string;
  phases: string;
  /** 단계 칸별 오류(index → 메시지) */
  phaseItems: Record<number, string>;
  actors: string;
  features: string;
  deliverables: string;
  deliverableItems: Record<number, string>;
}>;

const GENERATED_KEY_PREFIX = "TPL_";
const GENERATED_KEY_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const GENERATED_KEY_LENGTH = 12;

/**
 * 관리자가 입력하지 않는 템플릿 키를 만든다. 서버는 키를 PUT 경로와 projects.template(20자)에 쓰므로
 * 같은 형식(TPL_ + 영문 대문자·숫자 12자, 16자)으로 만든다. 겹치면 서버가 409로 알려 다시 만든다.
 */
export const generateTemplateKey = function (randomValues: (array: Uint8Array) => Uint8Array = (array) => crypto.getRandomValues(array)): string {
  const bytes = randomValues(new Uint8Array(GENERATED_KEY_LENGTH));
  return GENERATED_KEY_PREFIX + Array.from(bytes, (byte) => GENERATED_KEY_CHARS[byte % GENERATED_KEY_CHARS.length]).join("");
};

/** 새 템플릿 키 오류. 맞으면 null */
export const templateKeyError = function (raw: string): string | null {
  const key = raw.trim();
  if (!key) return ADMIN_TEMPLATE_TEXT.keyRequired;
  return TEMPLATE_KEY_PATTERN.test(key) ? null : ADMIN_TEMPLATE_TEXT.keyInvalid;
};

/** 서버(UpdateProjectTemplateRequest·ProjectTemplateService.validate)와 같은 규칙으로 보내기 전에 확인한다 */
export const validateTemplate = function (input: TemplateInput, templateKey?: string): TemplateErrors {
  const errors: TemplateErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = ADMIN_TEMPLATE_TEXT.nameRequired;
  else if (name.length > MAX_TEMPLATE_NAME) errors.name = ADMIN_TEMPLATE_TEXT.nameTooLong;
  else if (CONTROL_CHARACTER.test(name)) errors.name = ADMIN_TEMPLATE_TEXT.controlCharacter;

  if (input.phases.length > MAX_TEMPLATE_PHASES) errors.phases = formatLabel(ADMIN_TEMPLATE_TEXT.phasesTooMany, { max: MAX_TEMPLATE_PHASES });
  // 빈 템플릿은 단계를 가질 수 없다(SCRUM-173). 서버도 같은 규칙으로 거부한다.
  if (templateKey === "empty" && input.phases.length > 0) errors.phases = ADMIN_TEMPLATE_TEXT.emptyTemplateNoPhases;
  const phaseItems: Record<number, string> = {};
  const seenPhases = new Set<string>();
  input.phases.forEach((raw, index) => {
    const phase = raw.trim();
    if (!phase) phaseItems[index] = ADMIN_TEMPLATE_TEXT.phaseRequired;
    else if (phase.length > MAX_PHASE_NAME) phaseItems[index] = ADMIN_TEMPLATE_TEXT.phaseTooLong;
    else if (CONTROL_CHARACTER.test(phase)) phaseItems[index] = ADMIN_TEMPLATE_TEXT.controlCharacter;
    else if (seenPhases.has(phase)) phaseItems[index] = ADMIN_TEMPLATE_TEXT.phaseDuplicate;
    seenPhases.add(phase);
  });
  if (Object.keys(phaseItems).length > 0) errors.phaseItems = phaseItems;

  const allowedActors = actorsFor(input.departmentType);
  if (!input.actors.includes("pm")) errors.actors = ADMIN_TEMPLATE_TEXT.pmRequired;
  else if (input.actors.some((actor) => !allowedActors.includes(actor))) errors.actors = ADMIN_TEMPLATE_TEXT.actorNotAvailable;

  const hasPhases = input.phases.length > 0;
  if (input.features.some((f) => !TEMPLATE_FEATURES.includes(f) || (featureNeedsPhases(f) && !hasPhases))) {
    errors.features = ADMIN_TEMPLATE_TEXT.featureNotAvailable;
  }

  if (input.features.includes("kanban") && !input.features.includes("wbs")) {
    errors.features = PROJECT_CREATE_TEXT.featureNeedsWbs;
  }

  if (input.requiredDeliverables.length > MAX_DELIVERABLES) {
    errors.deliverables = formatLabel(ADMIN_TEMPLATE_TEXT.deliverablesTooMany, { max: MAX_DELIVERABLES });
  }
  const deliverableItems: Record<number, string> = {};
  const seenDeliverables = new Set<string>();
  input.requiredDeliverables.forEach((item, index) => {
    const phase = item.phaseName.trim();
    const name = item.name.trim();
    if (!phase || !seenPhases.has(phase)) deliverableItems[index] = ADMIN_TEMPLATE_TEXT.deliverablePhaseRequired;
    else if (!name) deliverableItems[index] = ADMIN_TEMPLATE_TEXT.deliverableNameRequired;
    else if (name.length > MAX_PHASE_NAME) deliverableItems[index] = ADMIN_TEMPLATE_TEXT.deliverableNameTooLong;
    else if (CONTROL_CHARACTER.test(name)) deliverableItems[index] = ADMIN_TEMPLATE_TEXT.controlCharacter;
    else if (seenDeliverables.has(`${phase}\n${name}`)) deliverableItems[index] = ADMIN_TEMPLATE_TEXT.deliverableDuplicate;
    seenDeliverables.add(`${phase}\n${name}`);
  });
  if (Object.keys(deliverableItems).length > 0) errors.deliverableItems = deliverableItems;
  return errors;
};

export const hasTemplateErrors = (errors: TemplateErrors) => Object.keys(errors).length > 0;

/** 등록 실패. 등록의 409는 키 중복뿐이라 키 칸에 보여 준다 */
export const interpretTemplateCreateFailure = (failure: ApiFailure): { message: string; keyTaken: boolean } =>
  failureStatus(failure) === 409 ? { message: ADMIN_TEMPLATE_TEXT.keyDuplicate, keyTaken: true } : { message: adminErrorMessage(failure), keyTaken: false };

/** 수정 실패. status 기준(오류 본문에 code 없음). 400은 서버 메시지, 409·404는 목록이 낡았으니 다시 받는다 */
export const interpretTemplateFailure = function (failure: ApiFailure): { message: string; stale: boolean } {
  const status = failureStatus(failure);
  if (status === 409) return { message: ADMIN_TEMPLATE_TEXT.concurrent, stale: true };
  if (status === 404) return { message: ADMIN_TEMPLATE_TEXT.notFound, stale: true };
  return { message: adminErrorMessage(failure), stale: false };
};
