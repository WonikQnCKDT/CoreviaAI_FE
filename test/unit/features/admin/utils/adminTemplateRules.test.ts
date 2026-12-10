import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import type { TemplateInput } from "@/features/admin/api/adminTemplateApi";
import { ADMIN_TEMPLATE_TEXT } from "@/features/admin/i18n/ko";
import { actorsFor, interpretTemplateCreateFailure, interpretTemplateFailure, MAX_DELIVERABLES, MAX_TEMPLATE_PHASES, generateTemplateKey, templateKeyError, templateMethodologyFor, validateTemplate } from "@/features/admin/utils/adminTemplateRules";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });
const base = (overrides: Partial<TemplateInput> = {}): TemplateInput => ({
  name: "IT 프로젝트 템플릿",
  methodology: "waterfall",
  departmentType: "sw",
  phases: ["분석", "설계"],
  actors: ["pm", "dev"],
  features: ["wbs", "deliverable"],
  requiredDeliverables: [{ phaseName: "분석", name: "요구사항 정의서" }],
  ...overrides,
});

describe("템플릿 검증 (서버 UpdateProjectTemplateRequest·ProjectTemplateService와 같은 규칙)", () => {
  it("정상 입력은 오류가 없다", () => {
    expect(validateTemplate(base())).toEqual({});
  });

  it("이름: 비었거나(공백만) 101자·제어 문자는 거부, 100자는 허용", () => {
    expect(validateTemplate(base({ name: "   " })).name).toBe(ADMIN_TEMPLATE_TEXT.nameRequired);
    expect(validateTemplate(base({ name: "가".repeat(101) })).name).toBe(ADMIN_TEMPLATE_TEXT.nameTooLong);
    expect(validateTemplate(base({ name: "가".repeat(100) })).name).toBeUndefined();
    expect(validateTemplate(base({ name: "이름\t탭" })).name).toBe(ADMIN_TEMPLATE_TEXT.controlCharacter);
  });

  it("단계: 20개까지 허용, 21개는 거부, 빈 이름·앞뒤 공백을 지운 뒤의 중복은 그 칸에 표시", () => {
    const twenty = Array.from({ length: MAX_TEMPLATE_PHASES }, (_, i) => `단계${i + 1}`);
    expect(validateTemplate(base({ phases: twenty, requiredDeliverables: [] })).phases).toBeUndefined();
    expect(validateTemplate(base({ phases: [...twenty, "단계21"], requiredDeliverables: [] })).phases).toBeTruthy();
    const errors = validateTemplate(base({ phases: ["분석", " ", " 분석 "], requiredDeliverables: [] }));
    expect(errors.phaseItems).toEqual({ 1: ADMIN_TEMPLATE_TEXT.phaseRequired, 2: ADMIN_TEMPLATE_TEXT.phaseDuplicate });
  });

  it("액터: PM이 없으면 거부, 부서 유형이 없으면 SW 액터를 고를 수 없다", () => {
    expect(validateTemplate(base({ actors: ["dev"] })).actors).toBe(ADMIN_TEMPLATE_TEXT.pmRequired);
    expect(validateTemplate(base({ departmentType: null, actors: ["pm", "qa"] })).actors).toBe(ADMIN_TEMPLATE_TEXT.actorNotAvailable);
    expect(validateTemplate(base({ departmentType: null, actors: ["pm"] })).actors).toBeUndefined();
    expect(actorsFor(null)).toEqual(["pm"]);
    expect(actorsFor("sw")).toEqual(["pm", "biz", "dev", "qa"]);
  });

  it("기능: 단계가 없으면 산출물·게이트를 쓸 수 없고, 고를 수 없는 기능(git)도 거부", () => {
    expect(validateTemplate(base({ phases: [], requiredDeliverables: [] })).features).toBe(ADMIN_TEMPLATE_TEXT.featureNotAvailable);
    expect(validateTemplate(base({ phases: [], features: ["kanban"], requiredDeliverables: [] })).features).toBe(PROJECT_CREATE_TEXT.featureNeedsWbs);
    expect(validateTemplate(base({ features: ["git"] })).features).toBe(ADMIN_TEMPLATE_TEXT.featureNotAvailable);
  });

  it("산출물: 없는 단계·빈 이름·같은 단계의 같은 이름(공백 제외)은 그 칸에 표시, 100개까지 허용·101개 거부", () => {
    const errors = validateTemplate(
      base({
        requiredDeliverables: [
          { phaseName: "분석", name: "정의서" },
          { phaseName: "운영", name: "매뉴얼" },
          { phaseName: "설계", name: " " },
          { phaseName: " 분석", name: "정의서 " },
        ],
      }),
    );
    expect(errors.deliverableItems).toEqual({
      1: ADMIN_TEMPLATE_TEXT.deliverablePhaseRequired,
      2: ADMIN_TEMPLATE_TEXT.deliverableNameRequired,
      3: ADMIN_TEMPLATE_TEXT.deliverableDuplicate,
    });
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ phaseName: "분석", name: `산출물${i}` }));
    expect(validateTemplate(base({ requiredDeliverables: many(MAX_DELIVERABLES) })).deliverables).toBeUndefined();
    expect(validateTemplate(base({ requiredDeliverables: many(MAX_DELIVERABLES + 1) })).deliverables).toBeTruthy();
  });
});

describe("템플릿 저장 실패 해석", () => {
  it("409·404는 목록을 다시 받고, 400은 서버 메시지를 보인다", () => {
    expect(interpretTemplateFailure(http(409))).toEqual({ message: ADMIN_TEMPLATE_TEXT.concurrent, stale: true });
    expect(interpretTemplateFailure(http(404))).toEqual({ message: ADMIN_TEMPLATE_TEXT.notFound, stale: true });
    expect(interpretTemplateFailure(http(400, "PM 액터는 반드시 포함해야 합니다"))).toEqual({ message: "PM 액터는 반드시 포함해야 합니다", stale: false });
  });
});

describe("빈 템플릿 단계 (SCRUM-173)", () => {
  it("빈 템플릿에 단계를 넣으면 단계 오류다", () => {
    expect(validateTemplate(base({ phases: ["분석"], requiredDeliverables: [] }), "empty").phases).toBe(ADMIN_TEMPLATE_TEXT.emptyTemplateNoPhases);
  });

  it("빈 템플릿에 단계가 없으면 통과한다", () => {
    expect(validateTemplate(base({ phases: [], requiredDeliverables: [] }), "empty").phases).toBeUndefined();
  });

  it("다른 템플릿은 단계를 가질 수 있다", () => {
    expect(validateTemplate(base({ phases: ["분석"], requiredDeliverables: [] }), "itProject").phases).toBeUndefined();
  });
});

describe("템플릿 키 (서버 CreateProjectTemplateRequest와 같은 형식, SCRUM-188)", () => {
  it.each(["AB", "A1", "A_", `A${"B".repeat(19)}`, " EDU_1 "])("허용: %s", (key) => {
    expect(templateKeyError(key)).toBeNull();
  });

  it.each(["A", `A${"B".repeat(20)}`, "edu", "1AB", "_AB", "A-B", "A B", "가나"])("거부: %s", (key) => {
    expect(templateKeyError(key)).toBe(ADMIN_TEMPLATE_TEXT.keyInvalid);
  });

  it("비었거나 공백뿐이면 입력하라고 안내한다", () => {
    expect(templateKeyError("")).toBe(ADMIN_TEMPLATE_TEXT.keyRequired);
    expect(templateKeyError("  ")).toBe(ADMIN_TEMPLATE_TEXT.keyRequired);
  });

  it("자동 키는 서버 형식에 맞는 TPL_ + 영문 대문자·숫자 12자다(바이트 끝값 0·255 포함)", () => {
    const fixed = (value: number) => (array: Uint8Array) => array.fill(value);
    expect(generateTemplateKey(fixed(0))).toBe("TPL_AAAAAAAAAAAA");
    expect(generateTemplateKey(fixed(35))).toBe("TPL_999999999999");
    expect(generateTemplateKey(fixed(255))).toMatch(/^TPL_[A-Z0-9]{12}$/);
    for (let i = 0; i < 50; i += 1) expect(templateKeyError(generateTemplateKey())).toBeNull();
  });

  it("등록 실패: 409만 키 중복이고 나머지는 서버 메시지를 보인다", () => {
    expect(interpretTemplateCreateFailure(http(409))).toEqual({ message: ADMIN_TEMPLATE_TEXT.keyDuplicate, keyTaken: true });
    expect(interpretTemplateCreateFailure(http(404, "없음"))).toEqual({ message: "없음", keyTaken: false });
  });
});

describe("템플릿 운영 방식은 기본 단계 유무로 정한다", () => {
  it("단계가 없으면 단계 없음, 하나라도 있으면 폭포수", () => {
    expect(templateMethodologyFor([])).toBe("none");
    expect(templateMethodologyFor(["기획"])).toBe("waterfall");
    expect(templateMethodologyFor(["분석", "설계", "개발", "테스트", "이행"])).toBe("waterfall");
  });
});
