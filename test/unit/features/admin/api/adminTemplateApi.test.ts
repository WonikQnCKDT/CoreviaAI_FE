import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminTemplate, fetchAdminTemplates, templateBody, toAdminTemplate, updateAdminTemplate } from "@/features/admin/api/adminTemplateApi";

const ok = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });
const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ success: false, response: null, error: { message, status } }), { status });

/** 02. 관리 (API) 템플릿 절의 ProjectTemplateResponse(V25 시드) */
const templateDto = (overrides: Record<string, unknown> = {}) => ({
  id: 2, templateKey: "IT_PROJECT", name: "IT 프로젝트 템플릿", methodology: "WATERFALL", departmentType: "SW",
  phases: ["분석", "설계", "개발", "테스트", "이행"], actors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"],
  features: ["WBS", "KANBAN", "BOARD", "MEETING", "DELIVERABLE", "ISSUE", "FILE"], requiredDeliverables: [], status: "ACTIVE", version: 1,
  ...overrides,
});

const fetchMock = vi.fn<typeof fetch>();
const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
  return { url: new URL(String(url), "http://localhost"), method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("프로젝트 템플릿 관리 API (FR-PRJ-09, SCRUM-173)", () => {
  it("GET: 서버 enum을 화면 값으로 바꾸고, 등록된 템플릿 키는 그대로 두며, 키가 없거나 운영 방식을 모르면 버리고, 모르는 액터·기능은 뺀다", async () => {
    fetchMock.mockResolvedValueOnce(
      ok([
        templateDto({ id: 1, templateKey: "EMPTY", name: "빈 템플릿", methodology: "NONE", departmentType: null, phases: [], actors: ["PM"], features: ["KANBAN", "SOMETHING"] }),
        templateDto(),
        templateDto({ id: 3, templateKey: "AGILE_X" }),
        templateDto({ id: 4, methodology: "SCRUM" }),
        templateDto({ id: 5, templateKey: "" }),
      ]),
    );
    const result = await fetchAdminTemplates();
    expect(lastRequest().url.pathname).toBe("/api/admin/project-templates");
    expect(result.ok === true && result.data.map((t) => t.id)).toEqual([1, 2, 3]);
    if (result.ok !== true) return;
    expect(result.data[0]).toMatchObject({ templateKey: "empty", methodology: "none", departmentType: null, actors: ["pm"], features: ["kanban"] });
    expect(result.data[1]).toMatchObject({ templateKey: "itProject", methodology: "waterfall", departmentType: "sw", actors: ["pm", "biz", "dev", "qa"], version: 1 });
    expect(result.data[2].templateKey).toBe("AGILE_X");
  });

  it("PUT: 서버 enum·다듬은 문자열·version으로 보내고 경로는 템플릿 키(IT_PROJECT)", async () => {
    fetchMock.mockResolvedValueOnce(ok(templateDto({ name: "IT 표준", version: 2 })));
    const result = await updateAdminTemplate({
      templateKey: "itProject",
      version: 1,
      input: {
        name: " IT 표준 ", methodology: "waterfall", departmentType: "sw", phases: [" 분석 ", "설계"], actors: ["pm", "dev"],
        features: ["wbs", "deliverable"], requiredDeliverables: [{ phaseName: " 분석", name: "정의서 " }],
      },
    });
    expect(lastRequest().method).toBe("PUT");
    expect(lastRequest().url.pathname).toBe("/api/admin/project-templates/IT_PROJECT");
    expect(lastRequest().body).toEqual({
      version: 1, name: "IT 표준", methodology: "WATERFALL", departmentType: "SW", phases: ["분석", "설계"], actors: ["PM", "DEVELOPER"],
      features: ["WBS", "DELIVERABLE"], requiredDeliverables: [{ phaseName: "분석", name: "정의서" }],
    });
    expect(result.ok === true && result.data.version).toBe(2);
  });

  it("POST: 키와 구성을 version 없이 보내고, 409는 실패 그대로 돌려준다. 등록한 템플릿은 그 키로 수정한다", async () => {
    const input = { name: " 교육 ", methodology: "waterfall" as const, departmentType: null, phases: ["기획 "], actors: ["pm" as const], features: ["kanban" as const], requiredDeliverables: [] };
    fetchMock.mockResolvedValueOnce(ok(templateDto({ id: 3, templateKey: "EDU_1", name: "교육", version: 0 })));
    const created = await createAdminTemplate({ templateKey: " EDU_1 ", input });
    expect(lastRequest()).toMatchObject({ method: "POST", url: { pathname: "/api/admin/project-templates" } });
    expect(lastRequest().body).toEqual({
      templateKey: "EDU_1", name: "교육", methodology: "WATERFALL", departmentType: null, phases: ["기획"], actors: ["PM"], features: ["KANBAN"], requiredDeliverables: [],
    });
    expect(created.ok === true && created.data).toMatchObject({ id: 3, templateKey: "EDU_1" });
    fetchMock.mockResolvedValueOnce(fail(409, "이미 사용 중인 템플릿 키입니다"));
    const taken = await createAdminTemplate({ templateKey: "EDU_1", input });
    expect(taken.ok === false && taken.failure).toMatchObject({ status: 409 });
    fetchMock.mockResolvedValueOnce(ok({}));
    expect((await createAdminTemplate({ templateKey: "EDU_2", input })).ok).toBe(false);
    fetchMock.mockResolvedValueOnce(ok(templateDto({ id: 3, templateKey: "EDU_1", version: 1 })));
    await updateAdminTemplate({ templateKey: "EDU_1", version: 0, input });
    expect(lastRequest().url.pathname).toBe("/api/admin/project-templates/EDU_1");
  });

  it("부서 유형이 없으면 null로 보낸다", () => {
    expect(templateBody({ name: "빈", methodology: "none", departmentType: null, phases: [], actors: ["pm"], features: ["kanban"], requiredDeliverables: [] })).toMatchObject({
      methodology: "NONE", departmentType: null, actors: ["PM"],
    });
  });

  it("PUT 409는 실패 그대로, 성공 응답이 깨졌으면 실패로 돌려준다", async () => {
    const input = { name: "a", methodology: "none" as const, departmentType: null, phases: [], actors: ["pm" as const], features: [], requiredDeliverables: [] };
    fetchMock.mockResolvedValueOnce(fail(409, "CONCURRENT_MODIFICATION"));
    const conflict = await updateAdminTemplate({ templateKey: "empty", version: 0, input });
    expect(conflict.ok === false && conflict.failure).toMatchObject({ status: 409 });
    fetchMock.mockResolvedValueOnce(ok({}));
    expect((await updateAdminTemplate({ templateKey: "empty", version: 0, input })).ok).toBe(false);
  });

  it("toAdminTemplate: 비어 있는 배열 값은 빈 목록, 깨진 산출물은 버린다", () => {
    expect(toAdminTemplate(templateDto({ phases: null, requiredDeliverables: [{ phaseName: "분석", name: "정의서" }, { phaseName: 1 }] }) as never)).toMatchObject({
      phases: [],
      requiredDeliverables: [{ phaseName: "분석", name: "정의서" }],
    });
  });
});

describe("템플릿별 기본 권한 (SCRUM-188)", () => {
  it("응답의 defaultPermissions를 화면 값으로 바꾸고, 모르는 역할·행위·범위나 필드가 없는 응답은 빈 목록으로 본다", () => {
    const template = toAdminTemplate(
      templateDto({
        defaultPermissions: [
          { actor: "DEVELOPER", action: "WBS_EDIT", scope: "ALL" },
          { actor: "ALIEN", action: "WBS_EDIT", scope: "ALL" },
          { actor: "QA", action: "UNKNOWN", scope: "ALL" },
          { actor: "QA", action: "TASK_EDIT", scope: "MAYBE" },
          null,
        ],
      }) as never,
    );
    expect(template?.defaultPermissions).toEqual([{ actor: "dev", action: "wbsEdit", scope: "all" }]);
    expect(toAdminTemplate(templateDto() as never)?.defaultPermissions).toEqual([]);
    expect(toAdminTemplate(templateDto({ defaultPermissions: null }) as never)?.defaultPermissions).toEqual([]);
  });

  it("본문에 권한 목록이 있으면 서버 형식으로 보내고(빈 배열 포함), 없으면 필드를 빼서 수정 시 저장된 값을 유지한다", () => {
    const input = { name: "a", methodology: "none" as const, departmentType: null, phases: [], actors: ["pm" as const, "qa" as const], features: ["kanban" as const], requiredDeliverables: [] };
    expect(templateBody({ ...input, defaultPermissions: [{ actor: "qa", action: "kanbanMove", scope: "all" }] }).defaultPermissions).toEqual([{ actor: "QA", action: "KANBAN_MOVE", scope: "ALL" }]);
    expect(templateBody({ ...input, defaultPermissions: [] }).defaultPermissions).toEqual([]);
    expect("defaultPermissions" in templateBody(input)).toBe(false);
  });
});
