// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Link, useParams } from "react-router-dom";
import ProjectCreatePage from "@/pages/project-create/page";
import ProjectsPage from "@/pages/projects/page";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_CREATE_TEXT, PROJECT_FEATURE_LABEL, PROJECT_LIST_TEXT, PROJECT_TEMPLATE_DESC, PROJECT_TEMPLATE_LABEL } from "@/features/project/i18n/ko";
import { ACTION_PERMISSION_TEXT } from "@/features/project/i18n/actionPermission";
import { createAdminTemplate, fetchAdminTemplates, updateAdminTemplate } from "@/features/admin/api/adminTemplateApi";
import { DEMO_CREATE_TEXT } from "@/features/project/i18n/demoCreate";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { creationOptionsDto, departmentDto, userSearchDto } from "@test/support/projectFixtures";

/** 실제 BE 응답 형식(기본 시드) */
const CREATION_OPTIONS = creationOptionsDto();
const DEPARTMENTS = [departmentDto(1, "본부"), departmentDto(2, "개발팀", 1), departmentDto(3, "구매팀", 1)];
const RISK_LEVEL_CODES = {
  groupCode: "RISK_LEVEL",
  labelKey: "codeGroup.RISK_LEVEL",
  codes: [
    { code: "NORMAL", labelKey: "code.RISK_LEVEL.NORMAL", sortOrder: 1 },
    { code: "CAUTION", labelKey: "code.RISK_LEVEL.CAUTION", sortOrder: 2 },
    { code: "DANGER", labelKey: "code.RISK_LEVEL.DANGER", sortOrder: 3 },
  ],
};

const createdDetail = (name: string) => ({
  id: 77,
  code: "PRT-2026-001",
  name,
  status: "PLANNED",
  template: "IT_PROJECT",
  methodology: "WATERFALL",
  visibility: "COMPANY",
  departments: [],
  pms: [{ id: 5, name: "홍길동" }],
  startDate: null,
  endDate: null,
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "SW",
  createdBy: 5,
  actors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"],
  features: ["WBS", "KANBAN", "DELIVERABLE"],
  progress: 0,
  updatedAt: "2026-11-26T00:00:00Z",
  version: 0,
});

/** 데모 생성 뒤 이동한 프로젝트 화면 자리. 저장소에 생긴 프로젝트 이름을 보여 준다. */
const CreatedDemoProject = () => {
  const { projectId } = useParams();
  const { projects, tasks, advanceProjectStage } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  return (
    <>
      <p>단계: {JSON.stringify({ method: project?.method, stage: project?.stage, stages: project?.stages })}</p>
      <p>마일스톤: {project?.milestones.map(({ name }) => name).join(", ")}</p>
      <p>예시 업무: {tasks.filter((t) => t.projectId === projectId).length}건</p>
      <p>기간 밖 일정: {tasks.filter((t) => t.projectId === projectId && (t.startDate > t.endDate || t.endDate > (project?.endDate ?? ""))).length + (project?.milestones.filter(({ date }) => date > project.endDate).length ?? 0)}건</p>
      <button type="button" onClick={() => advanceProjectStage(projectId ?? "")}>단계 넘기기</button>
      <p>데모 프로젝트 생성됨: {project?.name}</p>
      <p>멤버 역할: {JSON.stringify(project?.members.slice(1).map(({ role, roles }) => ({ role, roles })))}</p>
      <Link to="/status">프로젝트 현황</Link>
      <p>주관 부서: {JSON.stringify({ dept: project?.dept, depts: project?.depts })}</p>
      <p>승인 설정: {JSON.stringify({ role: project?.gateApproverRole, scopes: project?.initialActionScopes })}</p>
    </>
  );
};

const API_ROUTES = [
  { path: "/projects/new", element: <ProjectCreatePage /> },
  { path: "/projects", element: <ProjectsPage /> },
];

const goStep = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  // jsdom에는 스크롤 API가 없다. 데모·서버 단계형 화면은 단계가 바뀔 때 맨 위로 스크롤한다.
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => undefined;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetCodeCache();
});

describe("api 모드 프로젝트 생성 (5단계 위자드)", () => {
  it("5단계(기본 정보→템플릿→사용 기능→참여 역할→멤버 초대)로 나뉘고 역할별 권한 단계가 없으며 운영 방식은 따로 고르지 않으며 서버 조회와 연결된다", async () => {
    stubFetch({ "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS), "GET /api/departments": () => jsonOk(DEPARTMENTS) });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    // 1단계: 기본 정보 + 주관 부서, 만든 사람이 PM(읽기 전용)
    expect(await screen.findByRole("checkbox", { name: "본부 > 개발팀" })).toBeTruthy();
    expect(screen.getByText(formatLabel(PROJECT_CREATE_TEXT.pmSelf, { name: "홍길동" }))).toBeTruthy();
    expect(screen.queryByRole("radio", { name: PROJECT_TEMPLATE_LABEL.empty })).toBeNull();

    // 2단계: 템플릿 (서버가 준 첫 템플릿: 빈 템플릿)
    goStep("템플릿");
    expect(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.empty })).toHaveProperty("checked", true);
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    // 템플릿 설명은 ⓘ 말풍선으로 보이고, 화면 낭독기는 카드 설명으로 읽는다(Figma)
    expect(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.itProject }).getAttribute("aria-describedby")).toBe("server-create-template-itProject-desc");
    expect(document.getElementById("server-create-template-itProject-desc")?.textContent).toBe(PROJECT_TEMPLATE_DESC.itProject);

    // 5단계: 멤버
    goStep("멤버");
    expect(screen.getByText(PROJECT_CREATE_TEXT.creatorPm)).toBeTruthy();
    expect(screen.getByText(formatLabel(PROJECT_CREATE_TEXT.membersInvited, { count: 0 }))).toBeTruthy();
    expect(screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.membersSearch })).toBeTruthy();
    // 데모 샘플 사용자(박지훈 등)는 api 모드 화면에 나오지 않는다.
    expect(screen.queryByText("박지훈")).toBeNull();

    const stepsNav = screen.getByRole("navigation", { name: PROJECT_CREATE_TEXT.stepsNavAria });
    // Figma: 단계 이름이 제목이고, 'n / 5 단계'와 진행 막대(단계마다 한 칸)로 위치를 보인다
    expect(within(stepsNav).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "1. 기본 정보",
      "2. 템플릿",
      "3. 사용 기능",
      "4. 참여 역할",
      "5. 멤버 초대",
    ]);
    expect(within(stepsNav).getByText("5 / 5 단계")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "멤버 초대" })).toBeTruthy();
    expect(within(stepsNav).getByRole("button", { name: "5. 멤버 초대" }).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) })).toBeTruthy();
    // 빈 템플릿은 산출물 기능이 없어 승인 역할을 묻지 않는다. 권한은 바꾸지 않고 템플릿 기본값을 쓴다고 알린다
    goStep("참여 역할");
    expect(screen.queryByRole("combobox", { name: PROJECT_CREATE_TEXT.approver })).toBeNull();
    expect(screen.getByText(PROJECT_CREATE_TEXT.permissionsFromTemplate)).toBeTruthy();
    expect(screen.queryByRole("group", { name: ACTION_PERMISSION_TEXT.tableLabel })).toBeNull();
  });

  it("산출물 기능을 켜면 게이트 승인 역할을 골라야 하고, 템플릿 기본 권한은 서버에 맡기고 승인 역할의 산출물 승인만 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": ({ body }) => jsonOk(createdDetail((body as { name: string }).name)),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });
    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "승인 역할" } });
    goStep("템플릿");
    fireEvent.click(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.itProject }));

    // 승인 역할을 고르지 않고 만들면 참여 역할 단계로 돌아와 안내한다
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    expect(await screen.findByText(PROJECT_CREATE_TEXT.approverRequired)).toBeTruthy();
    expect(calls.some(({ method }) => method === "POST")).toBe(false);
    const approver = screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.approver }) as HTMLSelectElement;
    expect([...approver.options].map(({ textContent }) => textContent)).toEqual([PROJECT_CREATE_TEXT.approverPlaceholder, "현업 담당자", "개발자", "QA"]);
    fireEvent.change(approver, { target: { value: "dev" } });

    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "승인 역할" }));
    const body = calls.find(({ method, path }) => method === "POST" && path === "/api/projects")?.body as { permissions: unknown[] };
    expect(body).toMatchObject({ gateApproverActor: "DEVELOPER", methodology: "WATERFALL" });
    // IT 템플릿의 기본 권한(개발자 업무 수정 전체)은 서버가 템플릿에서 채우므로 다시 보내지 않는다
    expect(body.permissions).toEqual([{ actor: "DEVELOPER", action: "DELIVERABLE_REVIEW", scope: "ALL" }]);
  });

  it("서버가 성공을 돌려준 뒤에만 목록으로 가서 성공 안내를 띄우고 서버 목록을 다시 받는다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": ({ body }) => jsonOk(createdDetail((body as { name: string }).name)),
      "GET /api/projects": () => jsonOk({ items: [createdDetail("구매 발주 시스템")], nextCursor: null, hasNext: false }),
      // 목록 응답에는 진척률이 없어 목록 화면이 상세를 불러 채운다
      "GET /api/projects/77": () => jsonOk(createdDetail("구매 발주 시스템")),
      // 목록 화면이 진행 중 프로젝트의 일정 위험·다가오는 일정을 모은다(목록·현황 통합)
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/77/risk-overloads": () => jsonOk({ scope: "ASSIGNEES", thresholdPercent: 120, runDate: null, assignees: [], departments: null }),
      "GET /api/codes/RISK_LEVEL": () => jsonOk(RISK_LEVEL_CODES),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "구매 발주 시스템" } });
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));

    expect(await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "구매 발주 시스템" }))).toBeTruthy();
    const post = calls.find(({ method, path }) => method === "POST" && path === "/api/projects");
    expect(post?.body).toMatchObject({
      name: "구매 발주 시스템",
      code: "PRT-2026-001",
      departmentIds: [],
      members: [],
      gateApproverActor: null,
      permissions: [],
      template: "EMPTY",
      methodology: "NONE",
      phases: [],
      // 회귀(SCRUM-98): 템플릿 기본 기능이 빠지지 않고 간다
      features: ["BOARD", "MEETING", "ISSUE", "FILE", "NOTE"],
    });
    // 샘플 ID(u1·u2 같은 문자열)가 본문 어디에도 없다.
    expect(JSON.stringify(post?.body)).not.toMatch(/"u\d+"/);
    await waitFor(() => expect(calls.some(({ method, path }) => method === "GET" && path.startsWith("/api/projects?"))).toBe(true));
    expect(await screen.findAllByText("구매 발주 시스템")).not.toHaveLength(0);
    expect(unexpected).toEqual([]);
  });

  it("회귀(SCRUM-98): 실제 서버 선택지로 기능 체크박스가 나오고, 템플릿 기본 기능 자동 체크·단계 필요 기능·비활성 기능을 구분한다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": ({ body }) => jsonOk(createdDetail((body as { name: string }).name)),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    const checkbox = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}`) });
    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "기능 확인" } });

    // 3단계(사용 기능) — 빈 템플릿(단계 없음): 기본 기능 체크, 산출물은 단계 필요로 비활성, Git은 준비 중으로 비활성
    goStep("사용 기능");
    expect(checkbox(PROJECT_FEATURE_LABEL.kanban)).toMatchObject({ checked: false, disabled: true });
    expect(checkbox(PROJECT_FEATURE_LABEL.wbs)).toMatchObject({ checked: false, disabled: false });
    fireEvent.click(checkbox(PROJECT_FEATURE_LABEL.wbs));
    expect(checkbox(PROJECT_FEATURE_LABEL.kanban)).toMatchObject({ checked: false, disabled: false });
    fireEvent.click(checkbox(PROJECT_FEATURE_LABEL.kanban));
    expect(checkbox(PROJECT_FEATURE_LABEL.kanban)).toHaveProperty("checked", true);
    fireEvent.click(checkbox(PROJECT_FEATURE_LABEL.wbs));
    expect(checkbox(PROJECT_FEATURE_LABEL.kanban)).toMatchObject({ checked: false, disabled: true });
    expect(checkbox(PROJECT_FEATURE_LABEL.deliverable)).toMatchObject({ checked: false, disabled: true });
    expect(checkbox(PROJECT_FEATURE_LABEL.git)).toMatchObject({ checked: false, disabled: true });
    expect(checkbox(PROJECT_FEATURE_LABEL.calendar)).toMatchObject({ checked: false, disabled: true });
    expect(checkbox(PROJECT_FEATURE_LABEL.note)).toHaveProperty("checked", true);

    // 2단계에서 IT 템플릿(폭포수·5단계)으로 변경 → 3단계에서 산출물 포함 기본 기능 자동 체크
    goStep("템플릿");
    fireEvent.click(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.itProject }));
    goStep("사용 기능");
    expect(checkbox(PROJECT_FEATURE_LABEL.wbs)).toHaveProperty("checked", true);
    expect(checkbox(PROJECT_FEATURE_LABEL.deliverable)).toMatchObject({ checked: true, disabled: false });
    // 생성 전에 개별로 바꿀 수 있다
    fireEvent.click(checkbox(PROJECT_FEATURE_LABEL.board));
    expect(checkbox(PROJECT_FEATURE_LABEL.board)).toHaveProperty("checked", false);

    // 단계가 없는 템플릿으로 돌아가면 산출물은 선택 해제·비활성
    goStep("템플릿");
    fireEvent.click(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.empty }));
    goStep("사용 기능");
    expect(checkbox(PROJECT_FEATURE_LABEL.deliverable)).toMatchObject({ checked: false, disabled: true });
    fireEvent.click(checkbox(PROJECT_FEATURE_LABEL.board));

    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "기능 확인" }));
    const post = calls.find(({ method, path }) => method === "POST" && path === "/api/projects");
    expect(post?.body).toMatchObject({
      template: "EMPTY",
      methodology: "NONE",
      phases: [],
      features: ["MEETING", "ISSUE", "FILE", "NOTE"],
    });
  });

  it("관리자가 등록한 템플릿은 서버 이름으로 보이고, 고르면 설정이 채워져 그 키로 만든다(SCRUM-188)", async () => {
    const registered = {
      value: "EDU", name: "교육 과정", defaultMethodology: "WATERFALL", defaultDepartmentType: "SW", defaultPhases: ["기획", "운영"],
      defaultActors: ["PM", "DEVELOPER"], defaultFeatures: ["WBS", "BOARD"], requiredDeliverables: [],
    };
    const { calls } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk({ ...CREATION_OPTIONS, templates: [...CREATION_OPTIONS.templates, registered] }),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": ({ body }) => jsonOk({ ...createdDetail((body as { name: string }).name), template: "EDU" }),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/codes/RISK_LEVEL": () => jsonOk(RISK_LEVEL_CODES),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });
    fireEvent.change(await screen.findByLabelText(new RegExp(PROJECT_CREATE_TEXT.name)), { target: { value: "신입 교육" } });
    goStep("템플릿");
    const card = screen.getByRole("radio", { name: "교육 과정" });
    expect(card.getAttribute("aria-describedby")).toBeNull();
    fireEvent.click(card);
    expect(screen.getByText("기획 · 운영")).toBeTruthy();
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "신입 교육" }));
    expect(calls.find(({ method, path }) => method === "POST" && path === "/api/projects")?.body).toMatchObject({
      template: "EDU", methodology: "WATERFALL", phases: ["기획", "운영"], actors: ["PM", "DEVELOPER"], features: ["WBS", "BOARD"],
    });
  });

  it("주관 부서·멤버를 단계별로 골라 BE 형식으로 보낸다(역할은 지정 액터 중 PM 제외)", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "GET /api/users/search": () => jsonOk([userSearchDto(11, "김철수", "개발팀", "백엔드"), userSearchDto(12, "김철민", null)]),
      "POST /api/projects": ({ body }) => jsonOk(createdDetail((body as { name: string }).name)),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      // 목록 화면이 진행 중 프로젝트의 일정 위험·다가오는 일정을 모은다(목록·현황 통합)
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/77/risk-overloads": () => jsonOk({ scope: "ASSIGNEES", thresholdPercent: 120, runDate: null, assignees: [], departments: null }),
      "GET /api/codes/RISK_LEVEL": () => jsonOk(RISK_LEVEL_CODES),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    // 1단계: 기본 정보 + 주관 부서
    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "연결 확인" } });
    fireEvent.click(await screen.findByRole("checkbox", { name: "본부 > 개발팀" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "본부" }));

    // 2단계: IT 템플릿 선택
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    fireEvent.click(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.itProject }));

    // 3단계 → 4단계: 참여 역할 — QA 해제, 승인 역할은 현업 담당자
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "QA" }));
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    expect(screen.getByText(PROJECT_CREATE_TEXT.approverRequired)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.approver }), { target: { value: "biz" } });

    // 5단계: 멤버 검색 및 초대
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    const search = screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.membersSearch });
    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: "김철" } });
    fireEvent.click(await screen.findByRole("option", { name: /김철수/ }));

    const role = within(screen.getByRole("group", { name: formatLabel(PROJECT_CREATE_TEXT.memberRole, { name: "김철수" }) }));
    expect(role.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["현업 담당자", "개발자"]);
    fireEvent.click(role.getByRole("checkbox", { name: "개발자" }));

    // 4단계로 돌아가 확인: 멤버 역할로 쓰는 액터는 해제할 수 없고, PM도 해제할 수 없다
    goStep("참여 역할");
    expect(screen.getByRole("checkbox", { name: "개발자" })).toMatchObject({ checked: true, disabled: true });
    expect(screen.getByRole("checkbox", { name: "PM" })).toMatchObject({ checked: true, disabled: true });

    // 마지막 단계(멤버)에서 바로 만든다
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "연결 확인" }));

    const post = calls.find(({ method, path }) => method === "POST" && path === "/api/projects");
    expect(post?.body).toMatchObject({
      departmentIds: [2, 1],
      actors: ["PM", "BUSINESS_OWNER", "DEVELOPER"],
      members: [{ userId: 11, actors: ["BUSINESS_OWNER", "DEVELOPER"] }],
      gateApproverActor: "BUSINESS_OWNER",
      permissions: [],
      phases: ["분석", "설계", "개발", "테스트", "이행"],
    });
    expect(calls.find(({ path }) => path.startsWith("/api/users/search"))?.path).toBe("/api/users/search?keyword=%EA%B9%80%EC%B2%A0&size=20");
    expect(unexpected).toEqual([]);
  });

  it("멤버를 초대했다가 제외할 수 있고, PM 외 액터가 없으면 멤버 검색을 막는다", async () => {
    stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk([]),
      "GET /api/users/search": () => jsonOk([userSearchDto(11, "김철수")]),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    expect(await screen.findByText(PROJECT_CREATE_TEXT.departmentsEmpty)).toBeTruthy();

    // 빈 템플릿은 PM만 지정 → 6단계 멤버 검색 불가
    goStep("멤버");
    const search = screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.membersSearch });
    expect(search).toHaveProperty("disabled", true);
    expect(screen.getByText(PROJECT_CREATE_TEXT.membersNeedActor)).toBeTruthy();

    goStep("템플릿");
    fireEvent.click(screen.getByRole("radio", { name: PROJECT_TEMPLATE_LABEL.itProject }));
    goStep("멤버");
    const enabledSearch = screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.membersSearch });
    fireEvent.focus(enabledSearch);
    fireEvent.change(enabledSearch, { target: { value: "김철" } });
    fireEvent.click(await screen.findByRole("option", { name: /김철수/ }));

    fireEvent.click(screen.getByRole("button", { name: formatLabel(PROJECT_CREATE_TEXT.removeMember, { name: "김철수" }) }));
    expect(screen.getByText(PROJECT_CREATE_TEXT.membersEmpty)).toBeTruthy();
  });

  it("서버가 멤버 규칙으로 거부(400)하면 해당 단계로 자동 이동해 서버 메시지를 붙인다", async () => {
    stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": () => jsonFail(400, "프로젝트에 지정하지 않은 액터는 멤버 역할로 선택할 수 없습니다"),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "거부 확인" } });
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    const message = await screen.findByText("프로젝트에 지정하지 않은 액터는 멤버 역할로 선택할 수 없습니다");
    expect(message.id).toBe("server-create-members-error");
  });

  it("부서 목록을 받지 못해도(선택 항목) 다시 시도할 수 있고 부서 없이 만들 수 있다", async () => {
    let attempt = 0;
    const { calls } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => {
        attempt += 1;
        return attempt === 1 ? jsonFail(500, "서버에서 오류가 발생했습니다") : jsonOk(DEPARTMENTS);
      },
      "POST /api/projects": ({ body }) => jsonOk(createdDetail((body as { name: string }).name)),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    expect(await screen.findByText(new RegExp(PROJECT_CREATE_TEXT.departmentsFailed))).toBeTruthy();
    expect(screen.getByRole("button", { name: /다음/ })).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.retry }));
    expect(await screen.findByRole("checkbox", { name: "본부 > 구매팀" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "부서 없음" } });
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "부서 없음" }));
    expect(calls.find(({ method, path }) => method === "POST" && path === "/api/projects")?.body).toMatchObject({ departmentIds: [], members: [] });
  });

  it("코드 중복(409)이면 1단계(기본 정보)로 자동 이동해 코드 칸에 오류를 보이고 화면에 남는다", async () => {
    stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": () => jsonFail(409, "이미 사용 중인 프로젝트 코드입니다"),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "중복 코드" } });
    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));

    expect(await screen.findByText("이미 사용 중인 프로젝트 코드입니다")).toBeTruthy();
    expect(screen.getByLabelText(PROJECT_CREATE_TEXT.code).getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText(new RegExp("프로젝트를 만들었습니다"))).toBeNull();
  });

  it("네트워크 실패면 오류를 보이고 다시 제출할 수 있다", async () => {
    let attempt = 0;
    stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "POST /api/projects": () => {
        attempt += 1;
        if (attempt === 1) throw new TypeError("Failed to fetch");
        return jsonOk(createdDetail("다시 시도"));
      },
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    fireEvent.change(await screen.findByLabelText(PROJECT_CREATE_TEXT.name), { target: { value: "다시 시도" } });
    goStep("멤버");
    const submit = screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) });
    fireEvent.click(submit);
    expect(await screen.findByText(/서버에 연결하지 못했습니다/)).toBeTruthy();
    expect(submit).toHaveProperty("disabled", false);

    fireEvent.click(submit);
    expect(await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.created, { name: "다시 시도" }))).toBeTruthy();
  });

  it("Esc로 닫으면 요청 없이 목록으로 돌아간다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    await screen.findByLabelText(PROJECT_CREATE_TEXT.name);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByLabelText(PROJECT_CREATE_TEXT.name)).toBeNull());
    expect(calls.some(({ method }) => method === "POST")).toBe(false);
  });

  it("1단계 필수 입력이 비면 다음 단계로 넘어가지 않고, 마지막 단계 제출 시에도 1단계로 돌려보낸다", async () => {
    const { calls } = stubFetch({ "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS), "GET /api/departments": () => jsonOk(DEPARTMENTS) });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    await screen.findByLabelText(PROJECT_CREATE_TEXT.name);
    fireEvent.click(screen.getByRole("button", { name: /다음/ }));
    expect(await screen.findByText(PROJECT_CREATE_TEXT.nameRequired)).toBeTruthy();

    goStep("멤버");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PROJECT_CREATE_TEXT.submit) }));
    expect(await screen.findByLabelText(PROJECT_CREATE_TEXT.name)).toBeTruthy();
    expect(calls.some(({ method }) => method === "POST")).toBe(false);
  });

  it("생성 선택지(필수)를 받지 못하면 진행을 막고 재시도로 다시 받는다", async () => {
    let attempt = 0;
    stubFetch({
      "GET /api/projects/creation-options": () => {
        attempt += 1;
        return attempt === 1 ? jsonFail(500, "서버에서 오류가 발생했습니다") : jsonOk(CREATION_OPTIONS);
      },
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(PROJECT_CREATE_TEXT.optionsFailed)).toBeTruthy();
    expect(within(alert).getByText("서버에서 오류가 발생했습니다")).toBeTruthy();
    expect(screen.getByRole("button", { name: /다음/ })).toHaveProperty("disabled", true);

    fireEvent.click(within(alert).getByRole("button", { name: BUTTON_TEXT.retry }));
    expect(await screen.findByLabelText(PROJECT_CREATE_TEXT.name)).toBeTruthy();
    expect(screen.getByRole("button", { name: /다음/ })).toHaveProperty("disabled", false);
  });

  it("필수 항목을 고를 수 없으면(SW 부서 유형 비활성) 어떤 항목인지 알리고 진행을 막는다", async () => {
    stubFetch({
      "GET /api/projects/creation-options": () =>
        jsonOk({ ...CREATION_OPTIONS, departmentTypes: [{ value: "SW", enabled: false, actors: [] }] }),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    expect(await screen.findByText(PROJECT_CREATE_TEXT.blockedTitle)).toBeTruthy();
    expect(screen.getByText(PROJECT_CREATE_TEXT.noDepartmentType)).toBeTruthy();
    expect(screen.getByRole("button", { name: /다음/ })).toHaveProperty("disabled", true);
  });

  it("코드 중복 확인: 사용 가능·사용 중·조회 실패를 구분해 보여 준다", async () => {
    let answer: () => Response = () => jsonOk({ code: "PRT-2026-001", available: true });
    stubFetch({
      "GET /api/projects/creation-options": () => jsonOk(CREATION_OPTIONS),
      "GET /api/departments": () => jsonOk(DEPARTMENTS),
      "GET /api/projects/code-availability": () => answer(),
    });
    renderApp({ mode: "api", route: "/projects/new", routes: API_ROUTES });

    const check = await screen.findByRole("button", { name: PROJECT_CREATE_TEXT.checkCode });
    fireEvent.click(check);
    expect(await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.codeAvailable, { code: "PRT-2026-001" }))).toBeTruthy();

    answer = () => jsonOk({ code: "PRT-2026-001", available: false });
    fireEvent.click(check);
    expect(await screen.findByText(formatLabel(PROJECT_CREATE_TEXT.codeTaken, { code: "PRT-2026-001" }))).toBeTruthy();

    answer = () => jsonFail(403, "프로젝트는 활성 일반 사용자만 생성할 수 있습니다");
    fireEvent.click(check);
    expect(await screen.findByText("프로젝트는 활성 일반 사용자만 생성할 수 있습니다")).toBeTruthy();
  });
});

describe("데모 모드 프로젝트 생성 (5단계)", () => {
  const renderDemo = (route = "/projects/new") =>
    renderApp({
      mode: "demo",
      route,
      routes: [
        { path: "/projects/new", element: <ProjectCreatePage /> },
        { path: "/projects/:projectId", element: <CreatedDemoProject /> },
        { path: "/projects", element: <><p>프로젝트 목록</p><Link to="/projects/new">새 프로젝트</Link></> },
        { path: "/status", element: <ProjectsPage /> },
      ],
    });
  const next = () => fireEvent.click(screen.getByRole("button", { name: new RegExp(DEMO_CREATE_TEXT.next) }));

  it("관리자가 등록한 템플릿도 카드로 보이고, 고르면 단계·기능·참여 역할이 채워진다. 기본 카드로 되돌릴 수 있다(SCRUM-188)", async () => {
    stubFetch({});
    renderDemo("/projects");
    await createAdminTemplate({
      templateKey: "EDU",
      input: { name: "교육 과정", methodology: "waterfall", departmentType: "sw", phases: ["기획", "운영"], actors: ["pm", "dev"], features: ["wbs", "deliverable"], requiredDeliverables: [] },
    });
    fireEvent.click(screen.getByRole("link", { name: "새 프로젝트" }));
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "신입 교육" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "EDU-1" } });
    next();
    fireEvent.click(await screen.findByRole("radio", { name: /교육 과정/ }));
    // api 모드와 같이 기본 카드는 빈 템플릿·IT 프로젝트 템플릿 둘이고, 그 뒤에 등록 템플릿이 붙는다
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.empty) })).toBeTruthy();
    expect(screen.getByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.itProject) })).toBeTruthy();
    expect(screen.getByText("운영")).toBeTruthy();
    next();
    expect(screen.getByText(formatLabel(DEMO_CREATE_TEXT.featuresSelected, { count: 2 }))).toBeTruthy();
    next();
    // 참여 역할은 템플릿대로 개발자뿐이라 승인 역할로 고를 수 있는 것도 하나다
    const approver = screen.getByRole("combobox") as HTMLSelectElement;
    expect([...approver.options].map(({ value }) => value).filter(Boolean)).toEqual(["dev"]);

    goStep(DEMO_CREATE_TEXT.previous);
    goStep(DEMO_CREATE_TEXT.previous);
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.empty) }));
    expect(screen.queryByText("운영")).toBeNull();
    expect(screen.getByText(DEMO_CREATE_TEXT.phasesNone)).toBeTruthy();
  });

  it("시스템 관리자가 빈 템플릿(EMPTY) 기본값을 고치면 데모 마법사도 그 값으로 시작한다(api 모드와 같다)", async () => {
    stubFetch({});
    renderDemo("/projects");
    const listed = await fetchAdminTemplates();
    const empty = listed.ok === true ? listed.data.find(({ templateKey }) => templateKey === "empty") : undefined;
    if (!empty) throw new Error("빈 템플릿이 없다");
    const saved = await updateAdminTemplate({ templateKey: empty.templateKey, version: empty.version, input: { ...empty, departmentType: "sw", actors: ["pm", "qa"], features: ["board", "issue"] } });
    expect(saved.ok).toBe(true);
    fireEvent.click(screen.getByRole("link", { name: "새 프로젝트" }));
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "관리자 기본값" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-ADMIN" } });
    next();
    expect((await screen.findByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.empty) })).getAttribute("aria-checked")).toBe("true");
    next();
    expect(await screen.findByText(formatLabel(DEMO_CREATE_TEXT.featuresSelected, { count: 2 }))).toBeTruthy();
    next();
    expect(screen.getByRole("checkbox", { name: /QA/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("checkbox", { name: /개발자/ }).getAttribute("aria-checked")).toBe("false");
  });

  it("기본 정보 → 템플릿 → 사용 기능 → 참여 역할 → 멤버 초대 순서로 만들고(역할별 권한 단계 없음), 고른 기능을 저장하며 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderDemo();

    // 1단계: 제목이 단계 이름이고 'n / 5 단계'가 보인다
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepBasic })).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "데모 시연 프로젝트" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-2026" } });
    next();

    // 2단계: 템플릿 카드(빈 템플릿이 기본값)
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepTemplate })).toBeTruthy();
    next();
    // 3단계: 사용 기능 — WBS가 없는 빈 템플릿은 칸반을 제외한 5개가 선택돼 있다
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepFeatures })).toBeTruthy();
    expect(screen.getByText(formatLabel(DEMO_CREATE_TEXT.featuresSelected, { count: 5 }))).toBeTruthy();
    next();
    // 4단계: 참여 역할(PM 자동). 산출물 기능이 없으면 승인 역할을 묻지 않는다
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepActors })).toBeTruthy();
    expect(screen.getByText(DEMO_CREATE_TEXT.auto)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: PROJECT_CREATE_TEXT.approver })).toBeNull();
    expect(screen.getByText(PROJECT_CREATE_TEXT.permissionsFromTemplate)).toBeTruthy();
    expect(screen.queryByRole("group", { name: ACTION_PERMISSION_TEXT.tableLabel })).toBeNull();
    next();
    // 5단계: 멤버 초대 — 마지막 단계라 '다음 단계' 대신 '프로젝트 생성'
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepMembers })).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(DEMO_CREATE_TEXT.next) })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));

    expect(await screen.findByText("데모 프로젝트 생성됨: 데모 시연 프로젝트")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("폭포수 템플릿은 게이트 승인 역할을 골라야 넘어가고, 고른 역할과 관리자가 정한 IT 템플릿 기본 권한을 프로젝트에 저장한다", async () => {
    stubFetch({});
    renderDemo("/projects");
    // 시스템 관리자가 IT 프로젝트 템플릿에 '개발자 WBS 편집 = 전체'를 정해 둔 상태(데모 관리 API로 저장)
    const listed = await fetchAdminTemplates();
    const it = listed.ok === true ? listed.data.find(({ templateKey }) => templateKey === "itProject") : undefined;
    if (!it) throw new Error("IT 템플릿이 없다");
    const saved = await updateAdminTemplate({ templateKey: it.templateKey, version: it.version, input: { ...it, defaultPermissions: [{ actor: "dev", action: "wbsEdit", scope: "all" }] } });
    expect(saved.ok).toBe(true);
    // 선택지를 다 받았는지 화면으로 확인하려고 등록 템플릿 하나를 둔다
    await createAdminTemplate({
      templateKey: "EDU",
      input: { name: "교육 과정", methodology: "none", departmentType: null, phases: [], actors: ["pm"], features: [], requiredDeliverables: [] },
    });
    fireEvent.click(screen.getByRole("link", { name: "새 프로젝트" }));
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "승인 역할" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-GATE" } });
    next();
    expect(await screen.findByRole("radio", { name: /교육 과정/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.itProject) }));
    next();
    next();
    next();
    expect(screen.getByText(PROJECT_CREATE_TEXT.approverRequired)).toBeTruthy();
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepActors })).toBeTruthy();
    const approver = screen.getByRole("combobox", { name: PROJECT_CREATE_TEXT.approver }) as HTMLSelectElement;
    fireEvent.change(approver, { target: { value: "qa" } });
    // 승인 역할을 참여 역할에서 빼면 다시 골라야 한다
    const qa = screen.getByRole("checkbox", { name: /QA/ });
    fireEvent.click(qa);
    expect(approver.value).toBe("");
    fireEvent.click(qa);
    fireEvent.change(approver, { target: { value: "qa" } });
    next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    expect(await screen.findByText(`승인 설정: ${JSON.stringify({ role: "qa", scopes: { "DEVELOPER:WBS_EDIT": "ALL" } })}`)).toBeTruthy();
  });

  it("주관 부서를 api 모드처럼 '상위 > 하위' 경로로 고르고, 고른 부서를 저장한다", async () => {
    stubFetch({});
    renderDemo();
    const path = "CoreviaAI > DX본부 > DX개발팀";
    const dept = (await screen.findByRole("checkbox", { name: path })) as HTMLInputElement;
    // 비활성 부서는 나오지 않고, 처음에는 아무 부서도 고르지 않은 상태다
    expect(screen.queryByRole("checkbox", { name: /구 운영지원팀/ })).toBeNull();
    expect(screen.getAllByRole("checkbox").every((box) => !(box as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(dept);
    fireEvent.click(screen.getByRole("checkbox", { name: "CoreviaAI > 인사팀" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "CoreviaAI > DX본부" }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(PROJECT_CREATE_TEXT.removeDepartment, { name: "CoreviaAI > DX본부" }) }));
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "부서 경로" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-DEPT" } });
    next();
    // 이전 단계로 돌아와도 고른 부서가 남아 있다
    fireEvent.click(screen.getByRole("button", { name: new RegExp(DEMO_CREATE_TEXT.previous) }));
    expect(((await screen.findByRole("checkbox", { name: path })) as HTMLInputElement).checked).toBe(true);
    for (let step = 1; step < 5; step += 1) next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    expect(await screen.findByText(`주관 부서: ${JSON.stringify({ dept: "DX개발팀", depts: ["DX개발팀", "인사팀"] })}`)).toBeTruthy();
  });

  it("주관 부서를 고르지 않으면 부서 없이 만든다(만든 사람의 부서를 넣지 않는다)", async () => {
    stubFetch({});
    renderDemo();
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "부서 없음" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-NODEPT" } });
    for (let step = 1; step < 5; step += 1) next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    expect(await screen.findByText(`주관 부서: ${JSON.stringify({ dept: "", depts: [] })}`)).toBeTruthy();
    // 프로젝트 화면(목록·현황 통합)에서는 부서가 빈칸이 아니라 '-'로 보인다
    fireEvent.click(screen.getByRole("link", { name: "프로젝트 현황" }));
    const row = (await screen.findAllByRole("row")).find((item) => item.textContent?.includes("DEMO-NODEPT"));
    // 주관 부서는 '-', 현재 단계는 빈 템플릿이라 '-'(모름)가 아니라 '단계 없음'
    expect(within(row as HTMLElement).getAllByRole("cell", { name: "-" })).toHaveLength(1);
    expect(within(row as HTMLElement).getByRole("cell", { name: PROJECT_LIST_TEXT.stageNone })).toBeTruthy();
  });

  it("[단계 설정]에서 정한 단계로 만들고 그 순서대로 넘긴다. 같은 이름은 적용할 수 없다(SCRUM-188)", async () => {
    stubFetch({});
    renderDemo();
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "단계 지정" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-STAGE" } });
    // 짧은 기간(3일)이어도 예시 일정이 프로젝트 기간을 넘지 않는다
    fireEvent.change(screen.getByLabelText(new RegExp(DEMO_CREATE_TEXT.startDate)), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText(new RegExp(DEMO_CREATE_TEXT.endDate)), { target: { value: "2026-12-03" } });
    next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(DEMO_CREATE_TEXT.phasesSetting) }));
    const dialog = within(screen.getByRole("dialog", { name: DEMO_CREATE_TEXT.phasesSetting }));
    const rename = (n: number, value: string) => fireEvent.change(dialog.getByLabelText(formatLabel(DEMO_CREATE_TEXT.phaseNameAria, { n })), { target: { value } });
    const apply = dialog.getByRole("button", { name: DEMO_CREATE_TEXT.apply }) as HTMLButtonElement;
    fireEvent.click(dialog.getByRole("button", { name: DEMO_CREATE_TEXT.phaseAdd }));
    fireEvent.click(dialog.getByRole("button", { name: DEMO_CREATE_TEXT.phaseAdd }));
    rename(1, "기획");
    rename(2, "기획 ");
    expect(dialog.getByRole("alert").textContent).toBe(DEMO_CREATE_TEXT.phaseDuplicate);
    expect(apply.disabled).toBe(true);
    rename(2, "개발");
    fireEvent.click(apply);

    // 단계가 생겨 산출물 기능을 켤 수 있다
    next();
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(PROJECT_FEATURE_LABEL.deliverable) }));
    next();
    // 빈 템플릿은 서버 시드처럼 참여 역할이 PM뿐이라 승인할 QA를 직접 넣는다
    fireEvent.click(screen.getByRole("checkbox", { name: /QA/ }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "qa" } });
    next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    const stages = ["custom:기획", "dev"];
    expect(await screen.findByText(`단계: ${JSON.stringify({ method: "waterfall", stage: stages[0], stages })}`)).toBeTruthy();
    expect(screen.getByText("마일스톤: 기획 완료, 개발 완료")).toBeTruthy();
    expect(screen.getByText("예시 업무: 2건")).toBeTruthy();
    expect(screen.getByText("기간 밖 일정: 0건")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "단계 넘기기" }));
    expect(screen.getByText(`단계: ${JSON.stringify({ method: "waterfall", stage: "dev", stages })}`)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "프로젝트 현황" }));
    const row = (await screen.findAllByRole("row")).find((item) => item.textContent?.includes("DEMO-STAGE"));
    expect(within(row as HTMLElement).getByText("개발")).toBeTruthy();
  });

  it("단계를 모두 지우면 산출물 기능이 빠지고 단계 없는 프로젝트로 만든다(SCRUM-188)", async () => {
    stubFetch({});
    renderDemo();
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "단계 없음" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-NOSTAGE" } });
    next();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(PROJECT_TEMPLATE_LABEL.itProject) }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(DEMO_CREATE_TEXT.phasesSetting) }));
    const dialog = within(screen.getByRole("dialog", { name: DEMO_CREATE_TEXT.phasesSetting }));
    for (let n = 0; n < 5; n += 1) fireEvent.click(dialog.getAllByRole("button", { name: DEMO_CREATE_TEXT.phaseDelete })[0]);
    fireEvent.click(dialog.getByRole("button", { name: DEMO_CREATE_TEXT.apply }));
    next();
    expect(screen.getByText(formatLabel(DEMO_CREATE_TEXT.featuresSelected, { count: 7 }))).toBeTruthy();
    for (let step = 3; step < 5; step += 1) next();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    expect(await screen.findByText(`단계: ${JSON.stringify({ method: "none", stage: "analysis" })}`)).toBeTruthy();
    expect(screen.getByText("예시 업무: 0건")).toBeTruthy();
  });

  it("멤버에게 여러 역할을 주고, 역할을 모두 끄면 만들지 않는다", async () => {
    stubFetch({});
    renderDemo();
    fireEvent.change(screen.getByPlaceholderText(DEMO_CREATE_TEXT.namePlaceholder), { target: { value: "복수 역할" } });
    fireEvent.change(screen.getByLabelText(new RegExp(`^${DEMO_CREATE_TEXT.code}`)), { target: { value: "DEMO-ROLE" } });
    for (let step = 1; step < 4; step += 1) next();
    // 빈 템플릿은 참여 역할이 PM뿐이라 멤버에게 줄 역할을 먼저 넣는다
    fireEvent.click(screen.getByRole("checkbox", { name: /개발자/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /QA/ }));
    next();

    fireEvent.click(screen.getByRole("button", { name: formatLabel(DEMO_CREATE_TEXT.memberInvite, { name: "박지훈" }) }));
    const roles = within(screen.getByRole("group", { name: formatLabel(DEMO_CREATE_TEXT.memberRole, { name: "박지훈" }) }));
    expect(roles.queryByRole("checkbox", { name: "PM" })).toBeNull();
    fireEvent.click(roles.getByRole("checkbox", { name: "개발자" }));
    const create = () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.create}`) }));
    create();
    expect(screen.getByText(PROJECT_CREATE_TEXT.memberRoleRequired)).toBeTruthy();
    expect(screen.queryByText(/데모 프로젝트 생성됨/)).toBeNull();

    fireEvent.click(roles.getByRole("checkbox", { name: "QA" }));
    fireEvent.click(roles.getByRole("checkbox", { name: "개발자" }));
    create();
    expect(await screen.findByText(`멤버 역할: ${JSON.stringify([{ role: "dev", roles: ["dev", "qa"] }])}`)).toBeTruthy();
  });

  it("1단계 필수 항목(프로젝트명·코드)이 비면 다음 단계로 넘어가지 않고 안내한다", () => {
    stubFetch({});
    renderDemo();
    next();
    expect(screen.getByRole("heading", { name: DEMO_CREATE_TEXT.stepBasic })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(DEMO_CREATE_TEXT.checkRequired);
  });

  it("취소하면 프로젝트 목록으로 돌아간다", async () => {
    stubFetch({});
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${DEMO_CREATE_TEXT.cancel}`) }));
    expect(await screen.findByText("프로젝트 목록")).toBeTruthy();
  });
});
