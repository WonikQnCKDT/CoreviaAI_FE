// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import WbsPage from "@/pages/project-detail/wbs";
import GanttPage from "@/pages/project-detail/gantt";
import { useDemoStore } from "@/stores/DemoStore";
import { WBS_FORM_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { PROJECT_PROJECTDETAILGANTT_TEXT } from "@/features/project/i18n/literal/projectDetailGantt";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/**
 * 진척률 수정과 반영(FR-TSK-04, SCRUM-119, 2026-12-07)
 * - WBS 진척률 칸을 눌러 수정한다(권한 있는 하위 항목만). 100%로 저장하면 상태도 완료로 바꾼다(결정)
 * - 저장 뒤 트리·프로젝트·단계 진척률을 다시 받아 같은 값을 보인다
 * - 간트는 WBS와 같은 API로 그리는 보기 전용 화면이다(FR-WBS-02)
 */

/** 로그인 사용자(fakeAuth api)는 서버 사용자 5 */
const ME = 5;

const detail: ServerProjectDetail = {
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "planned",
  template: "itProject",
  methodology: "waterfall",
  visibility: "company",
  departments: [],
  pms: [{ id: 1, name: "김피엠" }],
  startDate: null,
  endDate: null,
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: 1,
  actors: ["pm", "dev"],
  features: ["wbs"],
  progress: 0,
  version: 0,
};

let seedDetail: ServerProjectDetail = detail;

const SeedServerProject = ({ children }: { children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail: seedDetail, phases: [], members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

/** 화면 프로젝트(저장소)에 담긴 서버 진척률 */
const ProgressProbe = () => {
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.serverId === 77);
  return (
    <p data-testid="probe">
      {project?.serverProgress ?? "-"}/{project?.serverStageProgress?.analysis ?? "-"}
    </p>
  );
};

const task = (overrides: Record<string, unknown> = {}) => ({
  id: 101,
  phaseId: 1,
  parentTaskId: null,
  sortOrder: 1,
  name: "요구사항 분석",
  description: null,
  assignee: { id: 11, name: "이개발" },
  startDate: "2026-12-01",
  endDate: "2026-12-10",
  scheduleDerived: false,
  estimatedEffort: 3,
  taskType: "TASK",
  priority: "MEDIUM",
  progress: 0,
  status: "TODO",
  source: "MANUAL",
  version: 2,
  subtasks: [],
  ...overrides,
});

const phase = (id: number, name: string, order: number, progress = 0) => ({
  id,
  name,
  phaseOrder: order,
  progress,
  status: "NOT_STARTED",
  gateStatus: "PENDING",
  gateApproverActor: null,
});

const members = (myActor: string) => ({
  items: [
    { userId: ME, name: "홍길동", actor: myActor, assignedTaskCount: 0 },
    { userId: 11, name: "이개발", actor: "DEVELOPER", assignedTaskCount: 1 },
  ],
  nextCursor: null,
  hasNext: false,
});

const boardColumn = (id: number, status: string, sortOrder: number) => ({
  id, name: null, labelKey: `code.TASK_STATUS.${status}`, statusCategory: status, sortOrder, wipLimit: null, cardCount: 0, wipExceeded: false, cards: [],
});

const baseHandlers = (myActor: string, tree: unknown[] = [task()], phaseProgress = 0) => ({
  "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: tree }),
  "GET /api/projects/77/phases": () => jsonOk([phase(1, "분석", 1, phaseProgress), phase(2, "설계", 2)]),
  "GET /api/projects/77/members": () => jsonOk(members(myActor)),
  "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
});

const ROUTES = [
  { path: "/projects/:projectId/wbs", element: <WbsPage /> },
  { path: "/projects/:projectId/gantt", element: <GanttPage /> },
];

const renderServer = (handlers: Parameters<typeof stubFetch>[0], route = "/projects/77/wbs") => {
  const stub = stubFetch(handlers);
  renderApp({
    mode: "api",
    route,
    routes: ROUTES,
    wrap: (tree) => (
      <SeedServerProject>
        <ProgressProbe />
        {tree}
      </SeedServerProject>
    ),
  });
  return stub;
};

/** 진척률 칸 버튼(이름: '진척률 수정: 작업명 n%') */
const progressCell = (name: string) => screen.findByRole("button", { name: new RegExp(`^${WBS_TEXT.editProgress}: ${name} \\d+%$`) });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedDetail = detail;
  // jsdom에는 matchMedia가 없다(간트 도구 막대가 화면 폭을 본다)
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 WBS 진척률 칸 수정", () => {
  it("진척률 칸을 누르면 수정 창이 열리고, 저장하면 서버에 보낸 뒤 트리·프로젝트·단계 진척률을 다시 받는다", async () => {
    let saved = false;
    const { calls } = renderServer({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task({ progress: saved ? 40 : 0 })] }),
      "PATCH /api/projects/77/tasks/101/progress": () => {
        saved = true;
        return jsonOk({ id: 101, progress: 40, status: "IN_PROGRESS", version: 3 });
      },
      "GET /api/projects/77": () => jsonOk({ ...detail, progress: 40 }),
      "GET /api/projects/77/phases": () => jsonOk([phase(1, "분석", 1, saved ? 40 : 0), phase(2, "설계", 2)]),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "40" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText("진척률을 40%로 저장했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/projects/77/tasks/101/progress")?.body).toEqual({ progress: 40, version: 2 });
    // 프로젝트 진척률(상단·개요·목록)과 단계 진척률(개요)이 서버 값으로 바뀐다
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe("40/40"));
    expect(await progressCell("요구사항 분석")).toBeTruthy();
    expect(screen.getByRole("button", { name: `${WBS_TEXT.editProgress}: 요구사항 분석 40%` })).toBeTruthy();
  });

  it("100%로 저장하면 칸반 완료 컬럼으로 옮겨 상태도 완료로 바꾼다(저장 응답의 version을 쓴다)", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    let moved: unknown = null;
    renderServer({
      ...baseHandlers("PM"),
      "PATCH /api/projects/77/tasks/101/progress": () => jsonOk({ id: 101, progress: 100, status: "IN_PROGRESS", version: 3 }),
      "GET /api/projects/77/board": () => jsonOk({ columns: [boardColumn(31, "TODO", 1), boardColumn(34, "DONE", 4)] }),
      "PUT /api/projects/77/board/cards/101/column": (init) => {
        moved = init.body;
        return jsonOk({ card: task({ status: "DONE", progress: 100, version: 4 }), column: boardColumn(34, "DONE", 4), wipWarning: false });
      },
      "GET /api/projects/77": () => jsonOk({ ...detail, features: ["wbs", "kanban"], progress: 100 }),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    await waitFor(() => expect(moved).toEqual({ columnId: 34, version: 3 }));
    expect(await screen.findByText(formatLabel(WBS_TEXT.progressSavedDone, { name: "요구사항 분석" }))).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toMatch(/^100\//));
  });

  it("100%로 저장했는데 칸반 기능이 꺼져 있으면 칸반을 부르지 않고, 진척률만 저장된 것을 알리고 다시 받는다", async () => {
    let saved = false;
    const { calls } = renderServer({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: [task({ progress: saved ? 100 : 0 })] }),
      "PATCH /api/projects/77/tasks/101/progress": () => {
        saved = true;
        return jsonOk({ id: 101, progress: 100, status: "IN_PROGRESS", version: 3 });
      },
      "GET /api/projects/77": () => jsonOk({ ...detail, progress: 100 }),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText(formatLabel(WBS_TEXT.progressSavedStatusFailed, { reason: WBS_TEXT.statusKanbanOff }))).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/api/projects/77/board"))).toBe(false);
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toMatch(/^100\//));
    expect(await screen.findByRole("button", { name: `${WBS_TEXT.editProgress}: 요구사항 분석 100%` })).toBeTruthy();
  });

  it("100%로 저장했는데 칸반에 완료 컬럼이 없으면 진척률만 저장된 것을 알리고 다시 받는다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    const { calls } = renderServer({
      ...baseHandlers("PM"),
      "PATCH /api/projects/77/tasks/101/progress": () => jsonOk({ id: 101, progress: 100, status: "IN_PROGRESS", version: 3 }),
      "GET /api/projects/77/board": () => jsonOk({ columns: [boardColumn(31, "TODO", 1)] }),
      "GET /api/projects/77": () => jsonOk({ ...detail, features: ["wbs", "kanban"], progress: 100 }),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText(formatLabel(WBS_TEXT.progressSavedStatusFailed, { reason: WBS_TEXT.statusNoColumn }))).toBeTruthy();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toMatch(/^100\//));
  });

  it("100% 미만으로 저장하면 상태를 바꾸지 않는다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    const { calls } = renderServer({
      ...baseHandlers("PM"),
      "PATCH /api/projects/77/tasks/101/progress": () => jsonOk({ id: 101, progress: 99, status: "IN_PROGRESS", version: 3 }),
      "GET /api/projects/77": () => jsonOk(detail),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "99" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText("진척률을 99%로 저장했습니다.")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/api/projects/77/board"))).toBe(false);
  });

  it.each(["101", "-1", "50.5", ""])("0~100 정수가 아니면(%s) 저장하지 않고 안내한다", async (value) => {
    const { calls } = renderServer(baseHandlers("PM"));
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await within(dialog).findByText(WBS_FORM_TEXT.progressInvalid)).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("취소하면 요청 없이 닫고 값은 그대로다", async () => {
    const { calls } = renderServer(baseHandlers("PM"));
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "70" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.cancel }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(screen.getByRole("button", { name: `${WBS_TEXT.editProgress}: 요구사항 분석 0%` })).toBeTruthy();
  });

  it("저장이 400(완료 작업은 100% 필요)이면 서버 메시지를 창에 보이고 닫지 않는다", async () => {
    renderServer({
      ...baseHandlers("PM", [task({ status: "DONE", progress: 100 })]),
      "PATCH /api/projects/77/tasks/101/progress": () => jsonFail(400, "완료 상태의 작업 진척률은 100이어야 합니다"),
    });
    fireEvent.click(await progressCell("요구사항 분석"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "80" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await within(dialog).findByText(/100이어야 합니다/)).toBeTruthy();
  });

  it("수정 권한이 없으면 진척률 칸을 눌러 고칠 수 없다(개발자의 남의 작업, 하위작업이 있는 작업)", async () => {
    renderServer(
      baseHandlers("DEVELOPER", [
        task(),
        task({ id: 102, name: "내 상위 작업", assignee: { id: ME, name: "홍길동" }, subtasks: [task({ id: 103, parentTaskId: 102, name: "내 하위작업", assignee: { id: ME, name: "홍길동" } })] }),
      ]),
    );
    expect(await progressCell("내 하위작업")).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(`^${WBS_TEXT.editProgress}: 요구사항 분석`) })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${WBS_TEXT.editProgress}: 내 상위 작업`) })).toBeNull();
  });
});

describe("api 모드 간트 (FR-WBS-02 보기 전용, WBS와 같은 API)", () => {
  it("서버 WBS의 작업·단계 진척률을 그대로 보이고 수정 기능이 없다", async () => {
    const { calls } = renderServer(
      baseHandlers("PM", [task({ progress: 30, subtasks: [task({ id: 102, parentTaskId: 101, name: "인터뷰 정리", progress: 30 })] })], 45),
      "/projects/77/gantt",
    );
    const stageRow = await screen.findByText("분석");
    expect(within(stageRow.parentElement as HTMLElement).getByText("45%")).toBeTruthy();
    // 이름 칸 버튼(막대 버튼도 같은 이름으로 시작한다)
    const row = screen.getAllByRole("button", { name: /^인터뷰 정리/ })[0];
    expect(within(row).getByText("30%")).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/wbs/tasks")).toBe(true);
    expect(screen.queryByRole("button", { name: new RegExp(WBS_TEXT.editProgress) })).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });

  it("열 때 마일스톤을 받아 머리줄에 이름으로 보인다", async () => {
    const { calls } = renderServer(
      {
        ...baseHandlers("PM"),
        "GET /api/projects/77/wbs/milestones": () =>
          jsonOk({ milestones: [{ id: 1, name: "설계 완료", targetDate: "2026-12-09", delayed: false, linkedTaskCount: 0, incompleteTaskCount: 0 }] }),
      },
      "/projects/77/gantt",
    );
    expect(await screen.findByText("설계 완료")).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/wbs/milestones")).toBe(true);
  });

  it("업무가 하나도 없으면 빈 차트에 안내와 WBS로 가는 링크를 보인다", async () => {
    renderServer(baseHandlers("PM", []), "/projects/77/gantt");
    expect(await screen.findByText(PROJECT_PROJECTDETAILGANTT_TEXT.emptyTitle)).toBeTruthy();
    expect(screen.getByRole("link", { name: PROJECT_PROJECTDETAILGANTT_TEXT.goWbs }).getAttribute("href")).toBe("/projects/77/wbs");
    // 빈 차트여도 도구 모음과 오늘 표시는 그대로
    expect(screen.getByRole("toolbar", { name: PROJECT_PROJECTDETAILGANTT_TEXT.toolbar })).toBeTruthy();
  });

  it("작업을 누르면 업무 상세를 서버에서 받는다", async () => {
    const { calls } = renderServer(baseHandlers("PM"), "/projects/77/gantt");
    fireEvent.click((await screen.findAllByRole("button", { name: /^요구사항 분석/ }))[0]);
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/tasks/101")).toBe(true));
  });

  it("WBS를 받지 못하면 오류와 다시 시도를 보인다", async () => {
    renderServer({ ...baseHandlers("PM"), "GET /api/projects/77/wbs/tasks": () => jsonFail(500, "서버 오류") }, "/projects/77/gantt");
    expect(await screen.findByText(WBS_TEXT.loadFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: WBS_TEXT.retry })).toBeTruthy();
  });
});

describe("데모 모드 진척률 (데모 API, api 모드와 같은 규칙)", () => {
  it("WBS에서 바꾼 진척률이 간트에 그대로 보이고, 서버는 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/wbs", routes: ROUTES });
    fireEvent.click(await progressCell("검색 성능 튜닝"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "55" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText("진척률을 55%로 저장했습니다.")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: PROJECT_MENU_TEXT.gantt }));
    const row = (await screen.findAllByRole("button", { name: /^검색 성능 튜닝/ }))[0];
    expect(within(row).getByText("55%")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("100%로 저장하면 데모에서도 상태가 완료로 바뀐다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/wbs", routes: ROUTES });
    fireEvent.click(await progressCell("검색 성능 튜닝"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText(formatLabel(WBS_TEXT.progressSavedDone, { name: "검색 성능 튜닝" }))).toBeTruthy();
    const select = (await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 검색 성능 튜닝` })) as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe("done"));
  });
});
