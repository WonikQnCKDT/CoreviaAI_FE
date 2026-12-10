// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_FEATURE_LABEL, PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_GATE_TEXT } from "@/features/project/i18n/member";
import { formatLabel } from "@/shared/i18n/store";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { creationOptionsDto } from "@test/support/projectFixtures";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/** 서버 프로젝트 설정 화면 (FR-PRJ-14, api 모드). 저장 호출·오류 안내·읽기 전용을 검증한다. */

const ME = 5; // fakeAuth("api")의 account.userId
const ROUTES = [{ path: "/projects/:projectId/settings", element: <ProjectSettingsPage /> }];

type MemberDto = { userId: number; name: string; actor: "PM" | "DEVELOPER" | "QA" | "BUSINESS_OWNER"; assignedTaskCount: number };
const ACTOR_FROM_DTO = { PM: "pm", DEVELOPER: "dev", QA: "qa", BUSINESS_OWNER: "biz" } as const;

const page = <T,>(items: T[]) => ({ items, nextCursor: null, hasNext: false });

/** BE ProjectDetailResponse 형식 */
const detailDto = (overrides: Record<string, unknown> = {}) => ({
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "PLANNED",
  template: "IT_PROJECT",
  methodology: "WATERFALL",
  visibility: "COMPANY",
  departments: [{ id: 2, name: "개발팀" }],
  pms: [{ id: ME, name: "홍길동" }],
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "SW",
  createdBy: ME,
  actors: ["PM", "DEVELOPER", "QA"],
  features: ["WBS"],
  progress: 0,
  updatedAt: "2026-11-27T00:00:00Z",
  version: 4,
  ...overrides,
});

/** 프로젝트 DTO를 화면 모델로 만든 것과 같은 상태를 저장소에 넣는다 */
const serverDetail = (pmIds: number[]): ServerProjectDetail => ({
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "planned",
  template: "itProject",
  methodology: "waterfall",
  visibility: "company",
  departments: [{ id: 2, name: "개발팀" }],
  pms: pmIds.map((id) => ({ id, name: id === ME ? "홍길동" : `PM${id}` })),
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: ME,
  actors: ["pm", "dev", "qa"],
  features: ["wbs"],
  progress: 0,
  version: 4,
});

const SeedServerProject = ({ children, members }: { children: ReactNode; members: MemberDto[] }) => {
  const { syncServerProjectDetail, updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { serverUserId: ME });
    syncServerProjectDetail({
      detail: serverDetail(members.filter(({ actor }) => actor === "PM").map(({ userId }) => userId)),
      phases: [],
      members: members.map(({ userId, name, actor, assignedTaskCount }) => ({ userId, name, actor: ACTOR_FROM_DTO[actor], actors: [ACTOR_FROM_DTO[actor]], assignedTaskCount })),
    });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const PM_ME: MemberDto = { userId: ME, name: "홍길동", actor: "PM", assignedTaskCount: 0 };
const DEV: MemberDto = { userId: 11, name: "이개발", actor: "DEVELOPER", assignedTaskCount: 0 };
const PM_OTHER: MemberDto = { userId: 7, name: "김피엠", actor: "PM", assignedTaskCount: 0 };

const render = function ({
  members,
  detail = detailDto(),
  phases = [],
  handlers = {},
}: {
  members: MemberDto[];
  detail?: Record<string, unknown>;
  phases?: unknown[];
  handlers?: Parameters<typeof stubFetch>[0];
}) {
  const stub = stubFetch({
    "GET /api/projects/77": () => jsonOk(detail),
    "GET /api/projects/77/phases": () => jsonOk(phases),
    "GET /api/projects/77/members": () => jsonOk(page(members)),
    "GET /api/projects/creation-options": () => jsonOk(creationOptionsDto()),
    "GET /api/projects/77/members/histories": () => jsonOk(page([])),
    "GET /api/projects/77/setting-histories": () => jsonOk(page([])),
    "GET /api/projects/77/action-permissions": () => jsonOk([]),
    ...handlers,
  });
  renderApp({
    mode: "api",
    route: "/projects/77/settings",
    routes: ROUTES,
    wrap: (tree) => <SeedServerProject members={members}>{tree}</SeedServerProject>,
  });
  return stub;
};

const patchCalls = (calls: { method: string; path: string; body: unknown }[]) => calls.filter(({ method }) => method === "PATCH");

const saveButton = () => screen.findByRole("button", { name: PROJECT_SETTINGS_EDIT_TEXT.save });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드 프로젝트 설정 저장", () => {
  it("PM이 기간을 바꾸고 저장하면 바뀐 기본 정보 구역만 버전과 함께 보내고 이력을 다시 받는다", async () => {
    const { calls } = render({
      members: [PM_ME, DEV],
      handlers: {
        "PATCH /api/projects/77/settings": () => jsonOk(detailDto({ endDate: "2027-01-31", version: 5 })),
      },
    });

    const endDate = await screen.findByLabelText(PROJECT_SETTINGS_EDIT_TEXT.endDate);
    fireEvent.change(endDate, { target: { value: "2027-01-31" } });
    fireEvent.click(await saveButton());

    expect(await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.saved)).toBeTruthy();
    expect(patchCalls(calls)).toEqual([
      {
        method: "PATCH",
        path: "/api/projects/77/settings",
        body: {
          version: 4,
          basicInfo: { startDate: "2026-12-01", endDate: "2027-01-31", departmentIds: [2], visibility: "COMPANY" },
        },
      },
    ]);
    // 저장 뒤 설정을 다시 받아 버전을 맞춘다
    await waitFor(() => expect(calls.filter(({ method, path }) => method === "GET" && path === "/api/projects/77").length).toBeGreaterThan(1));
  });

  it("운영 방식을 바꾸면 방식 값만 보낸다", async () => {
    const { calls } = render({
      members: [PM_ME, DEV],
      handlers: { "PATCH /api/projects/77/settings": () => jsonOk(detailDto({ methodology: "NONE", version: 5 })) },
    });

    fireEvent.change(await screen.findByRole("combobox", { name: PROJECT_SETTINGS_EDIT_TEXT.methodologyTitle }), { target: { value: "none" } });
    fireEvent.click(await saveButton());

    await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.saved);
    expect(patchCalls(calls)[0].body).toEqual({ version: 4, methodology: "NONE" });
  });

  it("바뀐 것이 없으면 저장 요청을 보내지 않고 안내만 한다", async () => {
    const { calls } = render({ members: [PM_ME, DEV] });

    fireEvent.click(await saveButton());

    expect(await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.noChange)).toBeTruthy();
    expect(patchCalls(calls)).toHaveLength(0);
  });

  it("시작일이 종료일보다 늦으면 서버에 보내지 않고 막는다", async () => {
    const { calls } = render({ members: [PM_ME, DEV] });

    fireEvent.change(await screen.findByLabelText(PROJECT_SETTINGS_EDIT_TEXT.startDate), { target: { value: "2027-02-01" } });
    fireEvent.click(await saveButton());

    expect(await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.startAfterEnd)).toBeTruthy();
    expect(patchCalls(calls)).toHaveLength(0);
  });

  describe("게이트 승인 역할", () => {
    const review = (actor: string, scope: string) => ({ actor, action: "DELIVERABLE_REVIEW", feature: "DELIVERABLE", pmRequired: false, pmOnly: false, scope });
    const phasesDto = (actor: string | null) =>
      ["분석", "설계"].map((name, index) => ({ id: index + 1, name, phaseOrder: index + 1, progress: 0, status: "NOT_STARTED", gateStatus: "PENDING", gateApproverActor: actor }));
    const gateHandlers = (initial: string | null) => {
      let actor = initial;
      let version = 4;
      const detail = () => detailDto({ features: ["WBS", "DELIVERABLE"], version });
      return {
        "GET /api/projects/77": () => jsonOk(detail()),
        "GET /api/projects/77/phases": () => jsonOk(phasesDto(actor)),
        "GET /api/projects/77/action-permissions": () => jsonOk([review("PM", "NONE"), review("DEVELOPER", "NONE"), review("QA", "ALL")]),
        "PATCH /api/projects/77/settings": ({ body }: { body: unknown }) => {
          actor = (body as { gateApprover: { actor: string } }).gateApprover.actor;
          version += 1;
          return jsonOk(detail());
        },
      };
    };
    const approverSelect = () => screen.findByRole("combobox", { name: PROJECT_GATE_TEXT.approver }) as Promise<HTMLSelectElement>;
    const gateRegion = () => within(screen.getByRole("region", { name: PROJECT_SETTINGS_TEXT.gateSectionTitle }));

    it("산출물 승인 권한이 '전체'인 역할만 고를 수 있고, 저장하면 모든 단계에 보인다", async () => {
      const { calls } = render({ members: [PM_ME, DEV], handlers: gateHandlers(null) });
      const select = await approverSelect();
      expect([...select.options].map(({ textContent }) => textContent)).toEqual([PROJECT_GATE_TEXT.none, "QA"]);
      // 승인 역할이 없으면 단계 표 대신 안내 한 줄만 보인다
      expect(gateRegion().getByText(PROJECT_GATE_TEXT.notSet)).toBeTruthy();
      expect(gateRegion().queryByRole("table")).toBeNull();
      const save = gateRegion().getByRole("button", { name: PROJECT_GATE_TEXT.save });
      expect(save).toHaveProperty("disabled", true);
      fireEvent.change(select, { target: { value: "qa" } });
      fireEvent.click(save);
      expect(await screen.findByText(formatLabel(PROJECT_GATE_TEXT.saved, { actor: "QA" }))).toBeTruthy();
      expect(patchCalls(calls).map(({ body }) => body)).toEqual([{ version: 4, gateApprover: { actor: "QA" } }]);
      expect(gateRegion().getAllByRole("cell", { name: "QA" })).toHaveLength(2);
      expect(gateRegion().queryByText(PROJECT_GATE_TEXT.notSet)).toBeNull();
    });

    it("서버가 거부하면 이유를 보여 주고 단계 표는 그대로다", async () => {
      render({
        members: [PM_ME, DEV],
        handlers: { ...gateHandlers("DEVELOPER"), "PATCH /api/projects/77/settings": () => jsonFail(400, "선택할 수 없는 액터입니다") },
      });
      fireEvent.change(await approverSelect(), { target: { value: "qa" } });
      fireEvent.click(gateRegion().getByRole("button", { name: PROJECT_GATE_TEXT.save }));
      expect(await screen.findByText("선택할 수 없는 액터입니다")).toBeTruthy();
      expect(gateRegion().getAllByRole("cell", { name: "개발자" })).toHaveLength(2);
    });

    it("PM이 아니면 역할을 보기만 한다", async () => {
      render({ members: [PM_OTHER, { ...DEV, userId: ME, name: "홍길동" }], handlers: gateHandlers("QA") });
      expect(await screen.findAllByRole("cell", { name: "QA" })).not.toHaveLength(0);
      expect(screen.queryByRole("combobox", { name: PROJECT_GATE_TEXT.approver })).toBeNull();
    });

    it("PM이 아니고 승인 역할도 없으면 안내 한 줄만 보인다", async () => {
      render({ members: [PM_OTHER, { ...DEV, userId: ME, name: "홍길동" }], handlers: gateHandlers(null) });
      expect(await screen.findByText(PROJECT_GATE_TEXT.notSet)).toBeTruthy();
      expect(gateRegion().queryByRole("table")).toBeNull();
      expect(screen.queryByRole("combobox", { name: PROJECT_GATE_TEXT.approver })).toBeNull();
    });
  });

  it("업무가 있어 운영 방식을 바꿀 수 없으면(409 METHODOLOGY_CHANGE_NOT_ALLOWED) 안내 문구를 보여 준다", async () => {
    render({
      members: [PM_ME, DEV],
      handlers: {
        "PATCH /api/projects/77/settings": () =>
          new Response(
            JSON.stringify({ success: false, response: null, error: { code: "METHODOLOGY_CHANGE_NOT_ALLOWED", message: "서버 메시지", status: 409 } }),
            { status: 409 },
          ),
      },
    });

    fireEvent.change(await screen.findByRole("combobox", { name: PROJECT_SETTINGS_EDIT_TEXT.methodologyTitle }), { target: { value: "none" } });
    fireEvent.click(await saveButton());

    expect(await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.methodologyLocked)).toBeTruthy();
  });

  it("다른 사용자가 먼저 고쳤으면(409 CONCURRENT_MODIFICATION) 새로고침 안내를 보고 설정을 다시 받는다", async () => {
    const { calls } = render({
      members: [PM_ME, DEV],
      handlers: {
        "PATCH /api/projects/77/settings": () =>
          new Response(
            JSON.stringify({ success: false, response: null, error: { code: "CONCURRENT_MODIFICATION", message: "충돌", status: 409 } }),
            { status: 409 },
          ),
      },
    });

    fireEvent.change(await screen.findByLabelText(PROJECT_SETTINGS_EDIT_TEXT.endDate), { target: { value: "2027-01-31" } });
    fireEvent.click(await saveButton());

    expect(await screen.findByText(/새로고침/)).toBeTruthy();
    await waitFor(() => expect(calls.filter(({ method, path }) => method === "GET" && path === "/api/projects/77").length).toBeGreaterThan(1));
  });

  it("PM이 아니면 설정을 읽기 전용으로 보여 주고 저장 버튼을 두지 않는다", async () => {
    render({ members: [PM_OTHER, DEV] });

    expect(await screen.findByText(PROJECT_SETTINGS_EDIT_TEXT.readOnlyNote)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PROJECT_SETTINGS_EDIT_TEXT.save })).toBeNull();
    // 입력은 disabled fieldset 안에 있어 :disabled로 확인한다
    expect((await screen.findByLabelText(PROJECT_SETTINGS_EDIT_TEXT.endDate)).matches(":disabled")).toBe(true);
  });

  it("설정을 받지 못하면 다시 시도 버튼과 함께 실패를 보여 준다", async () => {
    let recovered = false;
    render({
      members: [PM_ME, DEV],
      handlers: { "GET /api/projects/77": () => (recovered ? jsonOk(detailDto()) : new Response("{}", { status: 500 })) },
    });
    // 기능 카드와 설정 칸이 같은 상세를 각각 불러온다
    await waitFor(() => expect(screen.getAllByText(PROJECT_SETTINGS_EDIT_TEXT.loadFailed)).toHaveLength(2));
    recovered = true;
    for (const retry of screen.getAllByRole("button", { name: PROJECT_SETTINGS_EDIT_TEXT.retry })) fireEvent.click(retry);
    expect(await saveButton()).toBeTruthy();
  });

  it("단계 조회만 실패하면 단계가 필요한 게이트·기능 칸만 다시 시도를 보인다", async () => {
    render({ members: [PM_ME, DEV], handlers: { "GET /api/projects/77/phases": () => new Response("{}", { status: 500 }) } });
    expect(await screen.findByText(PROJECT_GATE_TEXT.loadFailed)).toBeTruthy();
    expect(await saveButton()).toBeTruthy();
    expect(screen.getAllByRole("button", { name: PROJECT_GATE_TEXT.retry })).toHaveLength(2);
    expect(screen.getAllByText(PROJECT_SETTINGS_EDIT_TEXT.loadFailed)).toHaveLength(1);
  });

  it("설정 이력을 서버 목록으로 보여 준다", async () => {
    render({
      members: [PM_ME, DEV],
      handlers: {
        "GET /api/projects/77/setting-histories": () =>
          jsonOk(
            page([
              {
                id: 9,
                changeType: "METHODOLOGY",
                before: { methodology: "NONE" },
                after: { methodology: "WATERFALL" },
                changedBy: ME,
                changedByName: "홍길동",
                occurredAt: "2026-11-28T01:00:00Z",
              },
            ]),
          ),
      },
    });

    const heading = await screen.findByRole("heading", { name: PROJECT_SETTINGS_HISTORY_TEXT.title });
    const section = within(heading.closest("section") as HTMLElement);
    expect(section.getByText("운영 방식")).toBeTruthy();
    expect(section.getByText(/단계 없음.*폭포수/)).toBeTruthy();
    expect(section.getByText("처리자 홍길동")).toBeTruthy();
  });
});

describe("api 모드 사용 기능 카드 (Figma 멤버 설정화면, FR-PRJ-06·14)", () => {
  // 상단 메뉴가 고른 탭으로 가로 스크롤한다(jsdom에는 scrollTo가 없다)
  beforeEach(() => Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: () => {} }));

  const LAYOUT_ROUTES = [
    { path: "/projects/:projectId", element: <ProjectDetailLayout />, children: [{ path: "settings", element: <ProjectSettingsPage /> }] },
  ];

  /** 설정 화면을 프로젝트 상단 메뉴(layout)와 함께 그린다. PATCH가 성공하면 서버 상세의 기능 목록이 바뀐다 */
  const renderWithMenu = ({
    members = [PM_ME, DEV],
    features = ["WBS", "KANBAN", "ISSUE"],
    patch,
  }: { members?: MemberDto[]; features?: string[]; patch?: (body: { version: number; features: string[] }) => Response } = {}) => {
    let detail = detailDto({ features });
    const stub = stubFetch({
      "GET /api/projects/77": () => jsonOk(detail),
      "GET /api/projects/77/phases": () => jsonOk([]),
      "GET /api/projects/77/members": () => jsonOk(page(members)),
      "GET /api/projects/creation-options": () => jsonOk(creationOptionsDto()),
      "GET /api/projects/77/members/histories": () => jsonOk(page([])),
      "GET /api/projects/77/setting-histories": () => jsonOk(page([])),
      "GET /api/projects/77/action-permissions": () => jsonOk([]),
      "PATCH /api/projects/77/settings": ({ body }) => {
        const request = body as { version: number; features: string[] };
        if (patch) return patch(request);
        detail = detailDto({ features: request.features, version: request.version + 1 });
        return jsonOk(detail);
      },
    });
    renderApp({ mode: "api", route: "/projects/77/settings", routes: LAYOUT_ROUTES, wrap: (tree) => <SeedServerProject members={members}>{tree}</SeedServerProject> });
    return stub;
  };

  const card = () => screen.getByRole("region", { name: DEMO_FEATURES_TEXT.title });
  const featureBox = async (name: string) => {
    await screen.findByRole("region", { name: DEMO_FEATURES_TEXT.title });
    return (await within(card()).findByRole("checkbox", { name: new RegExp(`^${name}`) })) as HTMLInputElement;
  };
  const nav = () => screen.getByRole("navigation", { name: PROJECT_MENU_TEXT.nav });

  it("PM이 누르면 기능 목록만 version과 함께 바로 저장하고 상단 메뉴에 반영한다", async () => {
    const { calls } = renderWithMenu();
    const issue = await featureBox(PROJECT_FEATURE_LABEL.issue);
    expect(issue.checked).toBe(true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy());

    // 저장 중에 한 번 더 눌러도 요청은 하나다
    fireEvent.click(issue);
    fireEvent.click(issue);
    expect(await screen.findByText(DEMO_FEATURES_TEXT.saved)).toBeTruthy();
    expect(patchCalls(calls)).toHaveLength(1);
    expect(patchCalls(calls)[0]).toMatchObject({ path: "/api/projects/77/settings", body: { version: 4, features: ["WBS", "KANBAN"] } });
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeNull());

    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.board));
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(2));
    expect(patchCalls(calls)[1].body).toEqual({ version: 5, features: ["WBS", "KANBAN", "BOARD"] });
  });

  it("마지막 기능도 끌 수 있고 빈 목록을 보낸다(경계)", async () => {
    const { calls } = renderWithMenu({ features: ["WBS"] });
    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.wbs));
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(1));
    expect(patchCalls(calls)[0].body).toEqual({ version: 4, features: [] });
  });

  it("단계가 없으면 산출물은 켤 수 없고 이유를 보인다", async () => {
    renderWithMenu();
    expect((await featureBox(PROJECT_FEATURE_LABEL.deliverable)).disabled).toBe(true);
    expect(within(card()).getByText(PROJECT_SETTINGS_EDIT_TEXT.featureNeedsPhases)).toBeTruthy();
  });

  it("서버가 거부할 기능(단계 없는 산출물·Git)이 켜져 있었으면 빼고 저장한다", async () => {
    const { calls } = renderWithMenu({ features: ["WBS", "DELIVERABLE", "GIT"] });
    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.board));
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(1));
    expect(patchCalls(calls)[0].body).toEqual({ version: 4, features: ["WBS", "BOARD"] });
  });

  it("PM이 아니면 같은 목록을 읽기만 한다", async () => {
    const { calls } = renderWithMenu({ members: [PM_OTHER, DEV] });
    const issue = await featureBox(PROJECT_FEATURE_LABEL.issue);
    expect(issue.checked).toBe(true);
    expect((within(card()).getAllByRole("checkbox") as HTMLInputElement[]).every((box) => box.disabled)).toBe(true);
    expect(within(card()).queryByText(DEMO_FEATURES_TEXT.hint)).toBeNull();
    expect(patchCalls(calls)).toHaveLength(0);
  });

  it("다른 사람이 먼저 바꿨으면(409) 이유를 알리고 다시 받으며 칸은 그대로다", async () => {
    const { calls } = renderWithMenu({ patch: () => jsonFail(409, "x") });
    const board = await featureBox(PROJECT_FEATURE_LABEL.board);
    const loads = () => calls.filter(({ method, path }) => method === "GET" && path === "/api/projects/77").length;
    const before = loads();
    fireEvent.click(board);
    expect((await within(card()).findByRole("alert")).textContent).toContain("새로고침");
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
    expect((await featureBox(PROJECT_FEATURE_LABEL.board)).checked).toBe(false);
  });
});
