// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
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
      members: members.map(({ userId, name, actor, assignedTaskCount }) => ({ userId, name, actor: ACTOR_FROM_DTO[actor], assignedTaskCount })),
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

  it("단계가 있는 프로젝트에서 게이트 승인자를 고르면 승인자 값만 보내고, 비우면 null을 보낸다", async () => {
    // 저장한 승인자를 단계 응답에 그대로 돌려주는 서버를 흉내 낸다
    let approverId: number | null = null;
    const phasesDto = () => [
      { id: 1, name: "분석", phaseOrder: 1, progress: 0, status: "NOT_STARTED", gateStatus: "PENDING", gateApproverUserId: approverId, gateApproverName: null },
      { id: 2, name: "설계", phaseOrder: 2, progress: 0, status: "NOT_STARTED", gateStatus: "PENDING", gateApproverUserId: approverId, gateApproverName: null },
    ];
    const { calls } = render({
      members: [PM_ME, DEV],
      handlers: {
        "GET /api/projects/77/phases": () => jsonOk(phasesDto()),
        "PATCH /api/projects/77/settings": ({ body }) => {
          approverId = (body as { gateApprover?: { userId: number | null } }).gateApprover?.userId ?? null;
          return jsonOk(detailDto({ version: 5 }));
        },
      },
    });

    fireEvent.change(await screen.findByRole("combobox", { name: PROJECT_SETTINGS_EDIT_TEXT.gateTitle }), { target: { value: "11" } });
    fireEvent.click(await saveButton());
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(1));
    expect(patchCalls(calls)[0].body).toEqual({ version: 4, gateApprover: { userId: 11 } });

    await waitFor(() => expect((screen.getByRole("combobox", { name: PROJECT_SETTINGS_EDIT_TEXT.gateTitle }) as HTMLSelectElement).value).toBe("11"));
    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_SETTINGS_EDIT_TEXT.gateTitle }), { target: { value: "" } });
    fireEvent.click(await saveButton());
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(2));
    expect(patchCalls(calls)[1].body).toEqual({ version: 4, gateApprover: { userId: null } });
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
    render({ members: [PM_ME, DEV], handlers: { "GET /api/projects/77/phases": () => new Response("{}", { status: 500 }) } });

    // 사용 기능 카드와 설정 칸이 같은 설정을 받으므로 둘 다 실패와 다시 시도를 보인다(게이트 승인자 칸도 단계를 받지 못해 다시 시도를 보인다)
    expect(await screen.findAllByRole("button", { name: PROJECT_SETTINGS_EDIT_TEXT.retry })).toHaveLength(3);
    expect(screen.getAllByText(PROJECT_SETTINGS_EDIT_TEXT.loadFailed)).toHaveLength(2);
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
  const renderWithMenu = ({ members = [PM_ME, DEV], patch }: { members?: MemberDto[]; patch?: (body: { version: number; features: string[] }) => Response } = {}) => {
    let detail = detailDto({ features: ["WBS", "KANBAN", "ISSUE"] });
    const stub = stubFetch({
      "GET /api/projects/77": () => jsonOk(detail),
      "GET /api/projects/77/phases": () => jsonOk([]),
      "GET /api/projects/77/members": () => jsonOk(page(members)),
      "GET /api/projects/creation-options": () => jsonOk(creationOptionsDto()),
      "GET /api/projects/77/members/histories": () => jsonOk(page([])),
      "GET /api/projects/77/setting-histories": () => jsonOk(page([])),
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

  it("PM이 카드를 누르면 기능 목록만 version과 함께 바로 저장하고, 상단 메뉴에 반영한다", async () => {
    const { calls } = renderWithMenu();
    expect((await featureBox(PROJECT_FEATURE_LABEL.issue)).checked).toBe(true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy());

    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.issue));

    await waitFor(() => expect(patchCalls(calls)).toHaveLength(1));
    expect(patchCalls(calls)[0]).toMatchObject({ path: "/api/projects/77/settings", body: { version: 4, features: ["WBS", "KANBAN"] } });
    expect(await screen.findByText(DEMO_FEATURES_TEXT.saved)).toBeTruthy();
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeNull());

    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.board));
    await waitFor(() => expect(patchCalls(calls)).toHaveLength(2));
    expect(patchCalls(calls)[1]).toMatchObject({ body: { version: 5, features: ["WBS", "KANBAN", "BOARD"] } });
  });

  it("단계가 없으면 산출물은 켤 수 없고 이유를 보이며, PM이 아니면 카드를 바꿀 수 없다", async () => {
    renderWithMenu({ members: [PM_OTHER, DEV] });
    const deliverable = await featureBox(PROJECT_FEATURE_LABEL.deliverable);
    expect(deliverable.disabled).toBe(true);
    expect(within(card()).getByText(PROJECT_SETTINGS_EDIT_TEXT.featureNeedsPhases)).toBeTruthy();
    expect((await featureBox(PROJECT_FEATURE_LABEL.wbs)).disabled).toBe(true);
  });

  it("다른 사람이 먼저 바꿨으면(409) 이유를 알리고 다시 받는다", async () => {
    const { calls } = renderWithMenu({ patch: () => new Response(JSON.stringify({ success: false, response: null, error: { message: "x", status: 409 } }), { status: 409 }) });
    fireEvent.click(await featureBox(PROJECT_FEATURE_LABEL.board));
    expect(await within(card()).findByRole("alert")).toBeTruthy();
    await waitFor(() => expect(calls.filter(({ method, path }) => method === "GET" && path === "/api/projects/77").length).toBeGreaterThanOrEqual(3));
  });
});
