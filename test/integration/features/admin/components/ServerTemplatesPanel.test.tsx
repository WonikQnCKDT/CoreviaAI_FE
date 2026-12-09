// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerTemplatesPanel from "@/features/admin/components/ServerTemplatesPanel";
import { ADMIN_TEMPLATE_TEXT } from "@/features/admin/i18n/ko";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { ACTION_PERMISSION_TEXT } from "@/features/project/i18n/actionPermission";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const EMPTY = {
  id: 1, templateKey: "EMPTY", name: "빈 템플릿", methodology: "NONE", departmentType: null, phases: [], actors: ["PM"],
  features: ["KANBAN", "BOARD", "MEETING", "ISSUE", "FILE"], requiredDeliverables: [], status: "ACTIVE", version: 0,
};
const IT = {
  id: 2, templateKey: "IT_PROJECT", name: "IT 프로젝트 템플릿", methodology: "WATERFALL", departmentType: "SW", phases: ["분석", "설계"],
  actors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"], features: ["WBS", "KANBAN", "DELIVERABLE"], requiredDeliverables: [{ phaseName: "분석", name: "요구사항 정의서" }],
  status: "ACTIVE", version: 3,
};

const openEdit = async (name: string) => {
  fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_TEMPLATE_TEXT.editAria, { name }) }));
  return screen.getByRole("dialog");
};
const openCreate = async () => {
  fireEvent.click(await screen.findByRole("button", { name: ADMIN_TEMPLATE_TEXT.create }));
  return screen.getByRole("dialog");
};
const register = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.register }));
const save = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.save }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServerTemplatesPanel 프로젝트 템플릿 관리 (FR-PRJ-09, SCRUM-173)", () => {
  it("템플릿마다 운영 방식·부서 유형·단계·액터·기능·산출물 수를 보인다", async () => {
    stubFetch({ "GET /api/admin/project-templates": () => jsonOk([EMPTY, IT]) });
    render(<ServerTemplatesPanel />);
    const empty = await screen.findByRole("region", { name: "빈 템플릿" });
    expect(within(empty).getByText(ADMIN_TEMPLATE_TEXT.noPhases)).toBeTruthy();
    expect(within(empty).getByText(ADMIN_TEMPLATE_TEXT.departmentNone)).toBeTruthy();
    const it = screen.getByRole("region", { name: "IT 프로젝트 템플릿" });
    expect(within(it).getByText("설계")).toBeTruthy();
    expect(within(it).getByText(ROLE_LABEL.dev)).toBeTruthy();
    expect(within(it).getByText(PROJECT_FEATURE_LABEL.deliverable)).toBeTruthy();
    expect(within(it).getByText(formatLabel(ADMIN_TEMPLATE_TEXT.summaryDeliverables, { count: 1 }))).toBeTruthy();
  });

  it("수정: 단계 추가·순서 변경·산출물 추가를 서버 형식으로 보내고 '이후 생성 프로젝트부터'라고 안내한다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY, IT]),
      "PUT /api/admin/project-templates/IT_PROJECT": ({ body }) => jsonOk({ ...IT, ...(body as object), version: 4 }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(ADMIN_TEMPLATE_TEXT.addPhase) }));
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: 3 })), { target: { value: "개발" } });
    fireEvent.click(within(dialog).getByRole("button", { name: formatLabel(ADMIN_TEMPLATE_TEXT.moveUp, { index: 2 }) }));
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(ADMIN_TEMPLATE_TEXT.addDeliverable) }));
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.deliverablePhase, { index: 2 })), { target: { value: "개발" } });
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.deliverableName, { index: 2 })), { target: { value: "소스 코드" } });
    save(dialog);
    expect(await screen.findByText(formatLabel(ADMIN_TEMPLATE_TEXT.saved, { name: "IT 프로젝트 템플릿" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({
      version: 3,
      name: "IT 프로젝트 템플릿",
      methodology: "WATERFALL",
      departmentType: "SW",
      phases: ["설계", "분석", "개발"],
      actors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"],
      features: ["WBS", "KANBAN", "DELIVERABLE"],
      requiredDeliverables: [{ phaseName: "분석", name: "요구사항 정의서" }, { phaseName: "개발", name: "소스 코드" }],
      defaultPermissions: [],
    });
  });

  it("부서 유형을 '없음'으로 바꾸면 SW 액터가 빠지고, PM은 끌 수 없다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([IT]),
      "PUT /api/admin/project-templates/IT_PROJECT": ({ body }) => jsonOk({ ...IT, ...(body as object) }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.departmentType), { target: { value: "" } });
    expect(within(dialog).queryByLabelText(ROLE_LABEL.dev)).toBeNull();
    expect((within(dialog).getByLabelText(ROLE_LABEL.pm) as HTMLInputElement).disabled).toBe(true);
    save(dialog);
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ departmentType: null, actors: ["PM"] }));
  });

  it("단계를 모두 지우면 산출물·게이트가 남은 채로는 저장하지 않고, 산출물 추가도 막는다", async () => {
    const { calls } = stubFetch({ "GET /api/admin/project-templates": () => jsonOk([IT]) });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    fireEvent.click(within(dialog).getByRole("button", { name: formatLabel(ADMIN_TEMPLATE_TEXT.removePhase, { index: 2 }) }));
    fireEvent.click(within(dialog).getByRole("button", { name: formatLabel(ADMIN_TEMPLATE_TEXT.removePhase, { index: 1 }) }));
    expect((within(dialog).getByRole("button", { name: new RegExp(ADMIN_TEMPLATE_TEXT.addDeliverable) }) as HTMLButtonElement).disabled).toBe(true);
    save(dialog);
    expect(within(dialog).getByText(ADMIN_TEMPLATE_TEXT.featureNotAvailable)).toBeTruthy();
    expect(within(dialog).getByText(ADMIN_TEMPLATE_TEXT.deliverablePhaseRequired)).toBeTruthy();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("단계 이름을 바꾸면 그 단계의 필수 산출물도 새 이름을 따라간다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([IT]),
      "PUT /api/admin/project-templates/IT_PROJECT": ({ body }) => jsonOk({ ...IT, ...(body as object) }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: 1 })), { target: { value: "요구 분석" } });
    expect((within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.deliverablePhase, { index: 1 })) as HTMLSelectElement).value).toBe("요구 분석");
    save(dialog);
    await waitFor(() =>
      expect(calls.find((c) => c.method === "PUT")?.body).toMatchObject({ phases: ["요구 분석", "설계"], requiredDeliverables: [{ phaseName: "요구 분석", name: "요구사항 정의서" }] }),
    );
  });

  it("이름이 비었거나 단계 이름이 겹치면 보내지 않는다", async () => {
    const { calls } = stubFetch({ "GET /api/admin/project-templates": () => jsonOk([IT]) });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name), { target: { value: " " } });
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: 2 })), { target: { value: "분석" } });
    save(dialog);
    expect(within(dialog).getByText(ADMIN_TEMPLATE_TEXT.nameRequired)).toBeTruthy();
    expect(within(dialog).getByText(ADMIN_TEMPLATE_TEXT.phaseDuplicate)).toBeTruthy();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("서버 400은 서버 메시지를 그대로, 409는 안내 후 목록을 다시 받는다", async () => {
    let lists = 0;
    let status = 400;
    stubFetch({
      "GET /api/admin/project-templates": () => {
        lists += 1;
        return jsonOk([IT]);
      },
      "PUT /api/admin/project-templates/IT_PROJECT": () => jsonFail(status, status === 400 ? "이 부서 유형에서는 선택할 수 없는 액터입니다" : "conflict"),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    save(dialog);
    expect(await within(dialog).findByText("이 부서 유형에서는 선택할 수 없는 액터입니다")).toBeTruthy();
    expect(lists).toBe(1);
    status = 409;
    save(dialog);
    expect(await within(dialog).findByText(ADMIN_TEMPLATE_TEXT.concurrent)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
  });

  it("등록: 키 입력 칸 없이 이름·단계만 채우면 키를 자동으로 만들어 보내고 목록에 더한다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY, IT]),
      "POST /api/admin/project-templates": ({ body }) => jsonOk({ ...(body as object), id: 3, status: "ACTIVE", version: 0 }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openCreate();
    expect(within(dialog).queryByRole("textbox", { name: /키|코드/ })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name), { target: { value: "교육 과정" } });
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(ADMIN_TEMPLATE_TEXT.addPhase) }));
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: 1 })), { target: { value: "기획" } });
    register(dialog);
    await screen.findByRole("region", { name: "교육 과정" });
    expect(screen.getAllByRole("region")).toHaveLength(3);
    const body = calls.find((c) => c.method === "POST")?.body as { templateKey: string };
    expect(body.templateKey).toMatch(/^TPL_[A-Z0-9]{12}$/);
    expect(body).toEqual({
      templateKey: body.templateKey, name: "교육 과정", methodology: "WATERFALL", departmentType: null, phases: ["기획"], actors: ["PM"], features: [], requiredDeliverables: [], defaultPermissions: [],
    });
  });

  it("등록: 자동 키가 겹치면(409) 새 키로 다시 보내고, 세 번 모두 겹치면 입력을 남긴 채 안내한다", async () => {
    let posts = 0;
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY]),
      "POST /api/admin/project-templates": () => {
        posts += 1;
        return jsonFail(409, "이미 사용 중인 템플릿 키입니다");
      },
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name), { target: { value: "새 템플릿" } });
    register(dialog);
    expect(await within(dialog).findByText(ADMIN_TEMPLATE_TEXT.keyDuplicate)).toBeTruthy();
    expect(posts).toBe(3);
    const keys = calls.filter((c) => c.method === "POST").map((c) => (c.body as { templateKey: string }).templateKey);
    expect(new Set(keys).size).toBe(3);
    expect((within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name) as HTMLInputElement).value).toBe("새 템플릿");
  });

  it("등록: 첫 자동 키만 겹치면 다시 보낸 키로 등록된다", async () => {
    let posts = 0;
    stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY]),
      "POST /api/admin/project-templates": ({ body }) => {
        posts += 1;
        return posts === 1 ? jsonFail(409, "이미 사용 중인 템플릿 키입니다") : jsonOk({ ...(body as object), id: 9, status: "ACTIVE", version: 0 });
      },
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name), { target: { value: "재시도 템플릿" } });
    register(dialog);
    await screen.findByRole("region", { name: "재시도 템플릿" });
    expect(posts).toBe(2);
  });

  it("목록 조회 실패(관리자 아님 404 등)는 안내와 다시 시도", async () => {
    let fail = true;
    stubFetch({ "GET /api/admin/project-templates": () => (fail ? jsonFail(404, "Not Found") : jsonOk([EMPTY])) });
    render(<ServerTemplatesPanel />);
    expect(await screen.findByText(ADMIN_TEMPLATE_TEXT.loadFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.retry }));
    expect(await screen.findByRole("region", { name: "빈 템플릿" })).toBeTruthy();
  });

  it("역할별 기본 권한: 표에서 바꾼 칸만 보내고, 역할을 빼면 그 역할의 칸은 보내지 않으며, 공통 기본값으로 되돌릴 수 있다(SCRUM-188)", async () => {
    const saved = { ...IT, defaultPermissions: [{ actor: "QA", action: "KANBAN_MOVE", scope: "ALL" }] };
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY, saved]),
      "PUT /api/admin/project-templates/IT_PROJECT": ({ body }) => jsonOk({ ...saved, ...(body as object), version: 4 }),
    });
    render(<ServerTemplatesPanel />);
    const dialogElement = await openEdit("IT 프로젝트 템플릿");
    const dialog = within(dialogElement);
    const cell = (action: string, actor: string) =>
      dialog.queryByRole("combobox", { name: formatLabel(ACTION_PERMISSION_TEXT.cellLabel, { action, actor }) }) as HTMLSelectElement | null;
    // 저장된 값이 표에 보이고, 켜지 않은 기능(이슈)과 PM 고정 칸은 고를 수 없다
    expect(dialog.getByRole("group", { name: ACTION_PERMISSION_TEXT.tableLabel })).toBeTruthy();
    expect(cell("칸반 카드 이동", "QA")?.value).toBe("all");
    expect(cell("이슈 등록·수정", "QA")).toBeNull();
    expect(cell("WBS 편집", "PM")).toBeNull();

    fireEvent.change(cell("WBS 편집", "개발자") as HTMLElement, { target: { value: "all" } });
    // QA를 빼면 QA 칸은 사라지고 보내지 않는다
    fireEvent.click(dialog.getByRole("checkbox", { name: ROLE_LABEL.qa }));
    expect(cell("칸반 카드 이동", "QA")).toBeNull();
    save(dialogElement);
    await screen.findByText(formatLabel(ADMIN_TEMPLATE_TEXT.saved, { name: "IT 프로젝트 템플릿" }));
    expect((calls.find((c) => c.method === "PUT")?.body as { defaultPermissions: unknown }).defaultPermissions).toEqual([{ actor: "DEVELOPER", action: "WBS_EDIT", scope: "ALL" }]);
  });

  it("역할별 기본 권한: 공통 기본값으로 되돌리면 빈 목록을 보낸다", async () => {
    const saved = { ...IT, defaultPermissions: [{ actor: "QA", action: "KANBAN_MOVE", scope: "ALL" }] };
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY, saved]),
      "PUT /api/admin/project-templates/IT_PROJECT": ({ body }) => jsonOk({ ...saved, ...(body as object), version: 4 }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("IT 프로젝트 템플릿");
    const reset = within(dialog).getByRole("button", { name: ADMIN_TEMPLATE_TEXT.permissionsReset }) as HTMLButtonElement;
    fireEvent.click(reset);
    expect(reset.disabled).toBe(true);
    save(dialog);
    await screen.findByText(formatLabel(ADMIN_TEMPLATE_TEXT.saved, { name: "IT 프로젝트 템플릿" }));
    expect((calls.find((c) => c.method === "PUT")?.body as { defaultPermissions: unknown }).defaultPermissions).toEqual([]);
  });
});

describe("템플릿 등록·수정 창에는 운영 방식 선택이 없다", () => {
  const EDU = { ...EMPTY, id: 4, templateKey: "EDU", name: "교육 과정", features: [], version: 1 };

  it("등록·수정 창 모두 운영 방식 칸이 없다", async () => {
    stubFetch({ "GET /api/admin/project-templates": () => jsonOk([EMPTY, IT]) });
    render(<ServerTemplatesPanel />);
    expect(within(await openCreate()).queryByLabelText(ADMIN_TEMPLATE_TEXT.methodology)).toBeNull();
    cleanup();
    render(<ServerTemplatesPanel />);
    expect(within(await openEdit("IT 프로젝트 템플릿")).queryByLabelText(ADMIN_TEMPLATE_TEXT.methodology)).toBeNull();
  });

  it("등록: 기본 단계가 없으면 운영 방식을 '단계 없음'(NONE)으로 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY]),
      "POST /api/admin/project-templates": ({ body }) => jsonOk({ ...(body as object), id: 5, status: "ACTIVE", version: 0 }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEMPLATE_TEXT.name), { target: { value: "단계 없는 템플릿" } });
    register(dialog);
    await screen.findByRole("region", { name: "단계 없는 템플릿" });
    expect((calls.find((c) => c.method === "POST")?.body as { methodology: string; phases: string[] })).toMatchObject({ methodology: "NONE", phases: [] });
  });

  it("수정: 단계 없음 템플릿에 단계를 넣으면 폭포수(WATERFALL)로 보내 그 단계가 프로젝트 생성에 쓰이게 한다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/project-templates": () => jsonOk([EMPTY, EDU]),
      "PUT /api/admin/project-templates/EDU": ({ body }) => jsonOk({ ...EDU, ...(body as object), version: 2 }),
    });
    render(<ServerTemplatesPanel />);
    const dialog = await openEdit("교육 과정");
    fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(ADMIN_TEMPLATE_TEXT.addPhase) }));
    fireEvent.change(within(dialog).getByLabelText(formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: 1 })), { target: { value: "기획" } });
    save(dialog);
    await screen.findByText(formatLabel(ADMIN_TEMPLATE_TEXT.saved, { name: "교육 과정" }));
    expect((calls.find((c) => c.method === "PUT")?.body as { methodology: string; phases: string[] })).toMatchObject({ methodology: "WATERFALL", phases: ["기획"] });
  });
});
