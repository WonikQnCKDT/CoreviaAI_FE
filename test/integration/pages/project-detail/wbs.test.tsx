// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import WbsPage from "@/pages/project-detail/wbs";
import WbsDraftPage from "@/pages/project-detail/wbs-draft";
import { createInitialState, useDemoStore } from "@/stores/DemoStore";
import { DEPENDENCY_TEXT, MILESTONE_TEXT, WBS_DRAFT_TEXT, WBS_FORM_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { TASK_ASSIGNEEMULTISELECT_TEXT } from "@/features/task/i18n/literal/assigneeMultiSelect";
import { formatLabel } from "@/shared/i18n/store";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/** 로그인 사용자(fakeAuth api)는 서버 사용자 5 */
const ME = 5;

const detail: ServerProjectDetail = {
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "planned",
  template: 2,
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

/** 테스트마다 기능 구성을 바꿔 넣는다(칸반 켜짐/꺼짐) */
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

const phase = (id: number, name: string, order: number) => ({
  id,
  name,
  phaseOrder: order,
  progress: 0,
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

const baseHandlers = (myActor: string, tree: unknown[] = [task()]) => ({
  "GET /api/projects/77/wbs/tasks": () => jsonOk({ tasks: tree }),
  "GET /api/projects/77/phases": () => jsonOk([phase(1, "분석", 1), phase(2, "설계", 2)]),
  "GET /api/projects/77/members": () => jsonOk(members(myActor)),
  "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
});

/** BE MilestoneResponse 모양 그대로 */
const milestone = (overrides: Record<string, unknown> = {}) => ({
  id: 31,
  name: "분석 단계 종료",
  targetDate: "2026-12-10",
  source: "MANUAL",
  dDay: 3,
  delayed: false,
  linkedTaskCount: 1,
  incompleteTaskCount: 1,
  tasks: [{ id: 101, parentTaskId: null, name: "요구사항 분석", status: "TODO", endDate: "2026-12-10" }],
  version: 4,
  ...overrides,
});

const ROUTES = [
  { path: "/projects/:projectId/wbs", element: <WbsPage /> },
  { path: "/projects/:projectId/wbs/draft", element: <WbsDraftPage /> },
];

const renderServer = (route = "/projects/77/wbs") =>
  renderApp({ mode: "api", route, routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedDetail = detail;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 WBS (서버 프로젝트)", () => {
  it("서버 트리를 단계별로 보여 준다", async () => {
    renderServerWith(baseHandlers("PM", [task(), task({ id: 102, phaseId: 2, name: "API 설계", assignee: null })]));
    const analysis = await screen.findByRole("region", { name: "분석" });
    expect(within(analysis).getByText("요구사항 분석")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "설계" })).getByText("API 설계")).toBeTruthy();
  });

  it("PM이 작업을 추가하면 서버에 보내고, 응답 트리로 다시 그린 뒤 성공을 알린다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "POST /api/projects/77/wbs/tasks": () => jsonOk({ taskId: 103, tasks: [task(), task({ id: 103, phaseId: 2, name: "DB 설계", assignee: null })] }),
    });
    const design = await screen.findByRole("region", { name: "설계" });
    fireEvent.click(within(design).getByRole("button", { name: WBS_TEXT.addTask }));
    const dialog = screen.getByRole("dialog");
    const inputs = within(dialog).getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "DB 설계" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-12-11" } });
    fireEvent.change(dates[1], { target: { value: "2026-12-15" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText("'DB 설계'을(를) 등록했습니다.")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "설계" })).getByText("DB 설계")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      requestId: expect.any(String),
      name: "DB 설계",
      description: null,
      assigneeUserId: null,
      startDate: "2026-12-11",
      endDate: "2026-12-15",
      estimatedHours: null,
      parentTaskId: null,
      phaseId: 2,
      taskType: "TASK",
      priority: "MEDIUM",
      completionCriteria: null,
    });
  });

  it("PM이 작업 추가 시 유형·우선순위·완료 조건을 지정하면 서버 코드로 전송한다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "POST /api/projects/77/wbs/tasks": () => jsonOk({ taskId: 104, tasks: [task(), task({ id: 104, phaseId: 1, name: "결함 수정", taskType: "DEFECT", priority: "HIGH" })] }),
    });
    const analysis = await screen.findByRole("region", { name: "분석" });
    fireEvent.click(within(analysis).getByRole("button", { name: WBS_TEXT.addTask }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.name), { target: { value: "결함 수정" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-12-11" } });
    fireEvent.change(dates[1], { target: { value: "2026-12-12" } });
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.taskType), { target: { value: "defect" } });
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.priority), { target: { value: "high" } });
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.completionCriteria), { target: { value: "  회귀 테스트 통과  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText("'결함 수정'을(를) 등록했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      name: "결함 수정",
      taskType: "DEFECT",
      priority: "HIGH",
      completionCriteria: "회귀 테스트 통과",
    });
  });

  it("완료 조건이 2000자를 넘으면 서버에 보내지 않는다", async () => {
    const { calls } = renderServerWith(baseHandlers("PM"));
    const analysis = await screen.findByRole("region", { name: "분석" });
    fireEvent.click(within(analysis).getByRole("button", { name: WBS_TEXT.addTask }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.name), { target: { value: "긴 조건" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-12-11" } });
    fireEvent.change(dates[1], { target: { value: "2026-12-12" } });
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.completionCriteria), { target: { value: "a".repeat(2001) } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(within(dialog).getByRole("alert").textContent).toBe(WBS_FORM_TEXT.completionCriteriaTooLong);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("입력이 잘못되면 서버에 보내지 않는다(시작일 > 종료일)", async () => {
    const { calls } = renderServerWith(baseHandlers("PM"));
    const analysis = await screen.findByRole("region", { name: "분석" });
    fireEvent.click(within(analysis).getByRole("button", { name: WBS_TEXT.addTask }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getAllByRole("textbox")[0], { target: { value: "역순" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-12-15" } });
    fireEvent.change(dates[1], { target: { value: "2026-12-11" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(within(dialog).getByRole("alert").textContent).toBe(WBS_FORM_TEXT.dateOrder);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("수정이 409(다른 사용자가 먼저 수정)면 화면을 바꾸지 않고 최신 트리를 다시 받는다", async () => {
    let treeCalls = 0;
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/tasks": () => {
        treeCalls += 1;
        return jsonOk({ tasks: [task({ name: treeCalls > 1 ? "남이 고친 이름" : "요구사항 분석" })] });
      },
      "PATCH /api/projects/77/wbs/tasks/101": () => jsonFail(409, "다른 사용자가 먼저 수정했습니다. 새로고침한 뒤 다시 시도해 주세요"),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getAllByRole("textbox")[0], { target: { value: "내가 고친 이름" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText(WBS_TEXT.concurrent)).toBeTruthy();
    expect(await screen.findByText("남이 고친 이름")).toBeTruthy();
    expect(screen.queryByText("내가 고친 이름")).toBeNull();
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ version: 2, phaseId: 1, name: "내가 고친 이름" });
  });

  it("예상 소요 시간(SCRUM-89): 시간이 있으면 '시간 (MD)', 예전 MD만 있으면 MD만 보인다", async () => {
    renderServerWith(baseHandlers("PM", [task({ id: 101, name: "시간 있음", estimatedHours: 16, estimatedEffort: 2 }), task({ id: 102, name: "예전 업무", estimatedEffort: 1.5 })]));
    expect(await screen.findByText("16h (2 MD)")).toBeTruthy();
    expect(screen.getByText("1.5 MD")).toBeTruthy();
  });

  it("예상 소요 시간을 입력해 등록하면 시간만 보내고 MD는 보내지 않는다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "POST /api/me/effort-preview": () => jsonOk({ estimatedHours: 12, estimatedEffort: 1.5 }),
      "POST /api/projects/77/wbs/tasks": () => jsonOk({ taskId: 103, tasks: [task(), task({ id: 103, phaseId: 2, name: "DB 설계", estimatedHours: 12, estimatedEffort: 1.5 })] }),
    });
    const design = await screen.findByRole("region", { name: "설계" });
    fireEvent.click(within(design).getByRole("button", { name: WBS_TEXT.addTask }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.name), { target: { value: "DB 설계" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-12-11" } });
    fireEvent.change(dates[1], { target: { value: "2026-12-15" } });
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.hours), { target: { value: "12" } });
    expect(await within(dialog).findByText("≈ 1.5 MD")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText("12h (1.5 MD)")).toBeTruthy();
    const body = calls.find((c) => c.method === "POST" && c.path.endsWith("/wbs/tasks"))?.body;
    expect(body).toMatchObject({ estimatedHours: 12 });
    expect(body).not.toHaveProperty("estimatedEffort");
  });

  it("잘못된 예상 소요 시간은 저장하지 않고 안내한다", async () => {
    const { calls } = renderServerWith(baseHandlers("PM"));
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.hours), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect((await within(dialog).findAllByText(WBS_FORM_TEXT.hoursInvalid)).length).toBeGreaterThan(0);
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("예전 MD만 있는 업무를 시간 칸을 비운 채 고치면 시간 필드를 보내지 않아 MD가 유지된다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "PATCH /api/projects/77/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [task({ name: "고친 이름" })] }),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("기존 예상 공수 3 MD (시간 정보 없음). 비워 두면 그대로 유지됩니다.")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(WBS_FORM_TEXT.name), { target: { value: "고친 이름" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText("고친 이름")).toBeTruthy();
    const body = calls.find((c) => c.method === "PATCH")?.body as Record<string, unknown>;
    expect(body).not.toHaveProperty("estimatedHours");
    expect(body).not.toHaveProperty("clearEstimatedHours");
    expect(body).not.toHaveProperty("estimatedEffort");
  });

  it("시간이 있던 업무의 시간 칸을 비우면 clearEstimatedHours로 삭제를 요청한다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [task({ estimatedHours: 16, estimatedEffort: 2 })]),
      "POST /api/me/effort-preview": () => jsonOk({ estimatedHours: 16, estimatedEffort: 2 }),
      "PATCH /api/projects/77/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [task({ estimatedEffort: null })] }),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    const dialog = screen.getByRole("dialog");
    const hours = within(dialog).getByLabelText(WBS_FORM_TEXT.hours) as HTMLInputElement;
    expect(hours.value).toBe("16");
    fireEvent.change(hours, { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ clearEstimatedHours: true });
  });

  it("삭제가 409(연결 있음)면 이유를 보여 주고 항목은 남는다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderServerWith({
      ...baseHandlers("PM"),
      "DELETE /api/projects/77/wbs/tasks/101": () => jsonFail(409, "하위작업·선후행 관계·마일스톤 연결이 있는 작업은 삭제할 수 없습니다"),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.delete);
    expect(await screen.findByText(WBS_TEXT.inUse)).toBeTruthy();
    expect(screen.getByText("요구사항 분석")).toBeTruthy();
  });

  it("삭제 확인을 취소하면 요청하지 않는다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const { calls } = renderServerWith(baseHandlers("PM"));
    await rowAction(`요구사항 분석`, WBS_TEXT.delete);
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("개발자는 작업 추가·이동·삭제 버튼이 없고, 본인 담당이 아닌 항목은 수정할 수 없다", async () => {
    renderServerWith(baseHandlers("DEVELOPER", [task({ assignee: { id: ME, name: "홍길동" } }), task({ id: 102, name: "남의 작업" })]));
    await screen.findByText("남의 작업");
    expect(screen.getByText(WBS_TEXT.memberNote)).toBeTruthy();
    expect(screen.queryByRole("button", { name: WBS_TEXT.addTask })).toBeNull();
    // 본인 담당 작업: 수정·하위작업 추가·선행 작업·진척률만, 이동·삭제는 없다
    expect(await rowMenuLabels("요구사항 분석")).toEqual([WBS_TEXT.edit, WBS_TEXT.addSubtask, DEPENDENCY_TEXT.open, WBS_TEXT.editProgress]);
    // 남의 작업: 선행 작업 보기만 있다
    expect(await rowMenuLabels("남의 작업")).toEqual([DEPENDENCY_TEXT.open]);
  });

  it("서버가 403을 주면 권한 안내를 보이고 트리를 다시 받는다", async () => {
    let treeCalls = 0;
    renderServerWith({
      ...baseHandlers("DEVELOPER", []),
      "GET /api/projects/77/wbs/tasks": () => {
        treeCalls += 1;
        return jsonOk({ tasks: [task({ assignee: { id: ME, name: "홍길동" } })] });
      },
      "PATCH /api/projects/77/wbs/tasks/101": () => jsonFail(403, "본인이 담당한 작업만 수정하거나 하위작업을 추가할 수 있습니다"),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText(WBS_TEXT.forbidden)).toBeTruthy();
    await waitFor(() => expect(treeCalls).toBe(2));
  });

  it("진척률 저장은 진척률 API로 보내고 트리를 다시 받는다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "PATCH /api/projects/77/tasks/101/progress": () => jsonOk({ id: 101, progress: 40, status: "IN_PROGRESS", version: 3 }),
    });
    await rowAction(`요구사항 분석`, WBS_TEXT.editProgress);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "40" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(await screen.findByText("진척률을 40%로 저장했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/projects/77/tasks/101/progress")?.body).toEqual({ progress: 40, version: 2 });
    expect(calls.filter((c) => c.path === "/api/projects/77/wbs/tasks" && c.method === "GET")).toHaveLength(2);
  });

  it("WBS 기능이 꺼졌으면(404) 사용할 수 없다고 안내한다", async () => {
    renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/wbs/tasks": () => jsonFail(404, "이 프로젝트에서 사용하지 않는 기능입니다") });
    expect(await screen.findByText(WBS_TEXT.unavailable)).toBeTruthy();
  });

  it("조회가 실패하면 오류와 다시 시도를 보여 준다", async () => {
    renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/wbs/tasks": () => jsonFail(500, "서버 오류") });
    expect(await screen.findByText(WBS_TEXT.loadFailed)).toBeTruthy();
    expect(screen.getByRole("button", { name: WBS_TEXT.retry })).toBeTruthy();
  });
});

describe("api 모드 AI WBS 초안", () => {
  const draftResponse = {
    status: "AI_DRAFT",
    draftToken: "secret-token",
    expiresAt: "2026-11-27T01:00:00Z",
    stages: [
      {
        phaseId: 1,
        phaseName: "분석",
        tasks: [
          { tempId: "T-001", name: "요구사항 정리", description: null, estimatedPersonDays: 2, suggestedAssigneeId: 999, suggestedRole: null, startDate: "2026-12-01", endDate: "2026-12-03", dependencies: [], subtasks: [], reason: null },
          { tempId: "T-002", name: "현행 분석", description: null, estimatedPersonDays: 1, suggestedAssigneeId: null, suggestedRole: null, startDate: "2026-12-04", endDate: "2026-12-05", dependencies: ["T-001"], subtasks: [], reason: null },
        ],
      },
    ],
    milestones: [],
    feasibility: null,
    warnings: [],
    suggestions: [],
    assumptions: [],
    clarificationQuestions: [],
  };

  const fillPurposeAndGenerate = () => {
    fireEvent.change(screen.getByLabelText(WBS_DRAFT_TEXT.purpose), { target: { value: "구매 발주를 전산화한다" } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }));
  };

  const generateButton = () => screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }) as HTMLButtonElement;

  it("AI가 아직 준비되지 않았으면(503) 그 이유를 보여 주고, 실패한 요청은 버튼을 잠그지 않는다", async () => {
    renderServerWith({ ...baseHandlers("PM", []), "POST /api/projects/77/wbs/ai-draft": () => jsonFail(503, "AI 기능을 준비 중입니다") }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    expect(screen.getByText(WBS_DRAFT_TEXT.governanceInternal)).toBeTruthy();
    fillPurposeAndGenerate();
    expect(await screen.findByText(WBS_DRAFT_TEXT.aiUnavailable)).toBeTruthy();
    expect(generateButton().disabled).toBe(false);
    expect(screen.queryByText(WBS_DRAFT_TEXT.generatedOnce)).toBeNull();
  });

  it("AI WBS 초안 요청이 끝날 때까지 로딩 상태를 보이고 추가 제출을 막는다", async () => {
    let finish: (response: Response) => void = () => undefined;
    const { calls } = renderServerWith({
      ...baseHandlers("PM", []),
      "POST /api/projects/77/wbs/ai-draft": () => new Promise<Response>((resolve) => (finish = resolve)),
    }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    const button = screen.getByRole("button", { name: WBS_DRAFT_TEXT.generating }) as HTMLButtonElement;
    const form = button.closest("form") as HTMLFormElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(within(form).getAllByRole("status").some((status) => status.textContent?.includes("AI가 업무 계획 초안을 작성하고 있어요"))).toBe(true);
    expect(within(form).getByText("AI 업무 계획 초안 생성").closest("li")?.getAttribute("aria-current")).toBe("step");
    fireEvent.submit(form);
    expect(calls.filter((c) => c.path.endsWith("/ai-draft"))).toHaveLength(1);
    await act(async () => finish(jsonOk(draftResponse)));
    expect(await screen.findByRole("checkbox", { name: "요구사항 정리" })).toBeTruthy();
    expect(screen.queryByText(WBS_DRAFT_TEXT.generating)).toBeNull();
  });

  it("초안을 한 번 만들면 생성 버튼이 잠기고 다시 눌러도 요청을 보내지 않는다", async () => {
    const { calls } = renderServerWith({ ...baseHandlers("PM", []), "POST /api/projects/77/wbs/ai-draft": () => jsonOk(draftResponse) }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    await screen.findByRole("checkbox", { name: "요구사항 정리" });
    expect(generateButton().disabled).toBe(true);
    expect(generateButton().getAttribute("aria-describedby")).toBe("wbs-draft-generated");
    expect(screen.getByText(WBS_DRAFT_TEXT.generatedOnce)).toBeTruthy();
    // 잠긴 버튼 대신 폼 제출(Enter)로 보내도 막는다
    fireEvent.submit(generateButton().closest("form") as HTMLFormElement);
    expect(calls.filter((c) => c.path === "/api/projects/77/wbs/ai-draft")).toHaveLength(1);
  });

  it("첨부한 노트를 볼 수 없으면(404 NOTE_NOT_FOUND) 노트를 다시 고르라고 안내한다", async () => {
    renderServerWith(
      {
        ...baseHandlers("PM", []),
        "POST /api/projects/77/wbs/ai-draft": () =>
          new Response(JSON.stringify({ success: false, response: null, error: { code: "NOTE_NOT_FOUND", message: "노트를 찾을 수 없습니다", status: 404 } }), { status: 404 }),
      },
      "/projects/77/wbs/draft",
    );
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    expect(await screen.findByText(WBS_DRAFT_TEXT.noteNotFound)).toBeTruthy();
    expect(generateButton().disabled).toBe(false);
  });

  /** 근거 자료 세 목록: 개인 노트 4개, 프로젝트 노트 2개(1개는 개인 노트 공유본), 지식 허브 2개 */
  const sourceHandlers = {
    "GET /api/me/notes": () =>
      jsonOk({ items: [1, 2, 3, 4].map((id) => ({ id, folderId: null, title: `개인 메모 ${id}`, updatedAt: "2026-12-01T00:00:00Z" })), nextCursor: null, hasNext: false }),
    "GET /api/projects/77/project-notes": () =>
      jsonOk([
        { id: 4, folderId: null, title: "개인 메모 4", updatedAt: "2026-12-01T00:00:00Z" },
        { id: 20, folderId: null, title: "킥오프 회의록", updatedAt: "2026-12-01T00:00:00Z" },
      ]),
    "GET /api/knowledge-hub/entries": () =>
      jsonOk({
        items: [
          { registrationId: 46, noteId: 900, versionId: 45, versionNo: 1, title: "API 설계 가이드", content: "" },
          { registrationId: 48, noteId: 901, versionId: 47, versionNo: 1, title: "보안 체크리스트", content: "" },
        ],
        nextCursor: null,
        hasNext: false,
      }),
    "GET /api/knowledge-hub/company-notes": () =>
      jsonOk([{ id: 45, folderId: null, title: "WBS 초안 생성 매뉴얼", content: "", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", readOnly: true }]),
  };
  const sourceBox = (title: string) => screen.getByRole("checkbox", { name: new RegExp(title) }) as HTMLInputElement;
  /** 프로젝트 노트는 노트 기능이 켜진 프로젝트에서만 받는다 */
  const withNoteFeature = () => {
    seedDetail = { ...detail, features: ["wbs", "note"] };
  };

  it("근거 자료는 한 목록에 출처를 붙여 보이고, 제목으로 찾으며, 합쳐 5개까지 골라 노트·지식 허브 번호를 나눠 보낸다", async () => {
    withNoteFeature();
    const { calls } = renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers, "POST /api/projects/77/wbs/ai-draft": () => jsonOk(draftResponse) }, "/projects/77/wbs/draft");
    await screen.findByRole("checkbox", { name: /API 설계 가이드/ });
    // 개인 노트를 공유한 프로젝트 노트(4)는 한 번만 나온다
    expect(screen.getAllByRole("checkbox", { name: /개인 메모 4/ })).toHaveLength(1);
    expect(within(sourceBox("킥오프 회의록").closest("label") as HTMLElement).getByText(WBS_DRAFT_TEXT.sourceProject)).toBeTruthy();
    expect(within(sourceBox("API 설계 가이드").closest("label") as HTMLElement).getByText(WBS_DRAFT_TEXT.sourceHub)).toBeTruthy();
    expect(within(sourceBox("개인 메모 1").closest("label") as HTMLElement).getByText(WBS_DRAFT_TEXT.sourcePersonal)).toBeTruthy();
    expect(within(sourceBox("WBS 초안 생성 매뉴얼").closest("label") as HTMLElement).getByText(WBS_DRAFT_TEXT.sourceCompany)).toBeTruthy();

    for (const title of ["개인 메모 1", "킥오프 회의록", "API 설계 가이드", "보안 체크리스트"]) fireEvent.click(sourceBox(title));
    expect(screen.getByText(formatLabel(WBS_DRAFT_TEXT.sourcePicked, { count: 4, max: 5 }))).toBeTruthy();
    expect(sourceBox("WBS 초안 생성 매뉴얼").disabled).toBe(false);
    fireEvent.click(sourceBox("WBS 초안 생성 매뉴얼"));
    // 5개를 고르면 나머지는 막힌다(고른 것은 풀 수 있다)
    expect(sourceBox("개인 메모 3").disabled).toBe(true);
    expect(sourceBox("개인 메모 1").disabled).toBe(false);

    // 제목 검색: 맞지 않는 자료는 숨기지만 이미 고른 자료는 남긴다
    fireEvent.change(screen.getByLabelText(WBS_DRAFT_TEXT.sourceSearch), { target: { value: "체크" } });
    expect(screen.queryByRole("checkbox", { name: /개인 메모 3/ })).toBeNull();
    expect(sourceBox("개인 메모 1").checked).toBe(true);
    fireEvent.change(screen.getByLabelText(WBS_DRAFT_TEXT.sourceSearch), { target: { value: "없는 제목" } });
    expect(screen.queryByText(WBS_DRAFT_TEXT.sourceSearchEmpty)).toBeNull();

    fillPurposeAndGenerate();
    await screen.findByRole("checkbox", { name: "요구사항 정리" });
    const body = calls.find((c) => c.path === "/api/projects/77/wbs/ai-draft")?.body as { noteIds: number[]; knowledgeIds: number[]; companyNoteIds: number[] };
    expect(body.noteIds).toEqual([1, 20]);
    expect(body.knowledgeIds).toEqual([46, 48]);
    expect(body.companyNoteIds).toEqual([45]);
  });

  it("검색어와 맞는 자료가 없으면 안내하고, 자료가 하나도 없으면 빈 목록 안내를 보인다", async () => {
    renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers }, "/projects/77/wbs/draft");
    await screen.findByRole("checkbox", { name: /API 설계 가이드/ });
    fireEvent.change(screen.getByLabelText(WBS_DRAFT_TEXT.sourceSearch), { target: { value: "없는 제목" } });
    expect(screen.getByText(WBS_DRAFT_TEXT.sourceSearchEmpty)).toBeTruthy();
    cleanup();
    const empty = { items: [], nextCursor: null, hasNext: false };
    renderServerWith(
      { ...baseHandlers("PM", []), "GET /api/me/notes": () => jsonOk(empty), "GET /api/projects/77/project-notes": () => jsonOk([]), "GET /api/knowledge-hub/entries": () => jsonOk(empty), "GET /api/knowledge-hub/company-notes": () => jsonOk([]) },
      "/projects/77/wbs/draft",
    );
    expect(await screen.findByText(WBS_DRAFT_TEXT.notesEmpty)).toBeTruthy();
  });

  it("한 목록만 못 받으면 그 출처만 실패를 알리고 나머지 자료는 고를 수 있다", async () => {
    withNoteFeature();
    renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers, "GET /api/knowledge-hub/entries": () => jsonFail(500, "서버 오류") }, "/projects/77/wbs/draft");
    expect(await screen.findByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourceHub }))).toBeTruthy();
    expect(await screen.findByRole("checkbox", { name: /킥오프 회의록/ })).toBeTruthy();
    expect(screen.queryByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourcePersonal }))).toBeNull();
  });

  it("한 목록이 실패하고 나머지가 비었으면 '자료 없음' 대신 실패만 알린다", async () => {
    const empty = { items: [], nextCursor: null, hasNext: false };
    renderServerWith(
      { ...baseHandlers("PM", []), "GET /api/me/notes": () => jsonOk(empty), "GET /api/projects/77/project-notes": () => jsonOk([]), "GET /api/knowledge-hub/entries": () => jsonFail(500, "서버 오류"), "GET /api/knowledge-hub/company-notes": () => jsonOk([]) },
      "/projects/77/wbs/draft",
    );
    expect(await screen.findByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourceHub }))).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(WBS_DRAFT_TEXT.sourceLoading)).toBeNull());
    expect(screen.queryByText(WBS_DRAFT_TEXT.notesEmpty)).toBeNull();
  });

  it("노트 기능이 꺼진 프로젝트는 프로젝트 노트를 요청하지 않고, 실패 안내 없이 나머지 자료만 보인다", async () => {
    const { calls } = renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers }, "/projects/77/wbs/draft");
    await screen.findByRole("checkbox", { name: /API 설계 가이드/ });
    expect(calls.some((c) => c.path.startsWith("/api/projects/77/project-notes"))).toBe(false);
    expect(screen.queryByRole("checkbox", { name: /킥오프 회의록/ })).toBeNull();
    expect(screen.queryByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourceProject }))).toBeNull();
    expect(screen.queryByText(WBS_DRAFT_TEXT.sourceLoading)).toBeNull();
  });

  it("노트 기능이 켜졌는데 서버가 프로젝트 노트에 404를 주면(기능 해제 직후 등) 빈 목록으로 보고, 500은 실패로 알린다", async () => {
    withNoteFeature();
    const notFound = () =>
      new Response(JSON.stringify({ success: false, response: null, error: { code: "PROJECT_NOT_FOUND", message: "프로젝트를 찾을 수 없습니다", status: 404 } }), { status: 404 });
    renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers, "GET /api/projects/77/project-notes": notFound }, "/projects/77/wbs/draft");
    await screen.findByRole("checkbox", { name: /API 설계 가이드/ });
    await waitFor(() => expect(screen.queryByText(WBS_DRAFT_TEXT.sourceLoading)).toBeNull());
    expect(screen.queryByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourceProject }))).toBeNull();
    cleanup();
    renderServerWith({ ...baseHandlers("PM", []), ...sourceHandlers, "GET /api/projects/77/project-notes": () => jsonFail(500, "서버 오류") }, "/projects/77/wbs/draft");
    expect(await screen.findByText(formatLabel(WBS_DRAFT_TEXT.sourceLoadFailed, { source: WBS_DRAFT_TEXT.sourceProject }))).toBeTruthy();
  });

  it("첨부한 지식 허브 문서가 공개 해제됐으면(404 KNOWLEDGE_REGISTRATION_NOT_FOUND) 다시 고르라고 안내한다", async () => {
    renderServerWith(
      {
        ...baseHandlers("PM", []),
        ...sourceHandlers,
        "POST /api/projects/77/wbs/ai-draft": () =>
          new Response(JSON.stringify({ success: false, response: null, error: { code: "KNOWLEDGE_REGISTRATION_NOT_FOUND", message: "등록 요청을 찾을 수 없습니다", status: 404 } }), { status: 404 }),
      },
      "/projects/77/wbs/draft",
    );
    fireEvent.click(await screen.findByRole("checkbox", { name: /API 설계 가이드/ }));
    fillPurposeAndGenerate();
    expect(await screen.findByText(WBS_DRAFT_TEXT.hubNotFound)).toBeTruthy();
    expect(generateButton().disabled).toBe(false);
  });

  it("공개 등록 문서가 없어도 지식 허브의 회사 문서는 고를 수 있고, 삭제된 회사 문서면(404 KNOWLEDGE_COMPANY_NOTE_NOT_FOUND) 다시 고르라고 안내한다", async () => {
    const empty = { items: [], nextCursor: null, hasNext: false };
    const { calls } = renderServerWith(
      {
        ...baseHandlers("PM", []),
        ...sourceHandlers,
        "GET /api/knowledge-hub/entries": () => jsonOk(empty),
        "POST /api/projects/77/wbs/ai-draft": () =>
          new Response(JSON.stringify({ success: false, response: null, error: { code: "KNOWLEDGE_COMPANY_NOTE_NOT_FOUND", message: "회사 노트를 찾을 수 없습니다", status: 404 } }), { status: 404 }),
      },
      "/projects/77/wbs/draft",
    );
    fireEvent.click(await screen.findByRole("checkbox", { name: /WBS 초안 생성 매뉴얼/ }));
    fillPurposeAndGenerate();
    expect(await screen.findByText(WBS_DRAFT_TEXT.companyNotFound)).toBeTruthy();
    expect((calls.find((c) => c.path === "/api/projects/77/wbs/ai-draft")?.body as { companyNoteIds: number[] }).companyNoteIds).toEqual([45]);
  });

  it("고른 작업만 반영하고, 멤버가 아닌 담당 제안은 보내지 않으며, 토큰을 저장소에 남기지 않는다", async () => {
    const { calls } = renderServerWith(
      {
        ...baseHandlers("PM", []),
        "POST /api/projects/77/wbs/ai-draft": () => jsonOk(draftResponse),
        "POST /api/projects/77/wbs/ai-draft/apply": () => jsonOk({ taskIds: { "T-001": 201 }, milestoneIds: {} }),
      },
      "/projects/77/wbs/draft",
    );
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    fireEvent.click(await screen.findByRole("checkbox", { name: "요구사항 정리" }));
    fireEvent.click(screen.getByRole("button", { name: WBS_DRAFT_TEXT.apply }));

    expect(await screen.findByText("작업 1건·마일스톤 0건을 WBS에 반영했습니다.")).toBeTruthy();
    const body = calls.find((c) => c.path === "/api/projects/77/wbs/ai-draft/apply")?.body as { tasks: { tempId: string; assigneeUserId: unknown; dependencies: string[] }[]; rejectedCount: number; draftToken: string };
    expect(body.draftToken).toBe("secret-token");
    expect(body.tasks.map((t) => t.tempId)).toEqual(["T-001"]);
    expect(body.tasks[0].assigneeUserId).toBeNull();
    expect(body.rejectedCount).toBe(1);
    expect(JSON.stringify({ ...localStorage })).not.toContain("secret-token");
    expect(JSON.stringify({ ...sessionStorage })).not.toContain("secret-token");
    // 한 번 쓴 토큰은 버린다
    expect(screen.queryByRole("button", { name: WBS_DRAFT_TEXT.apply })).toBeNull();
  });

  it("단계 없는 WBS 프로젝트에서도 초안을 검토하고 phaseId 없이 반영한다", async () => {
    const unphasedDraft = {
      ...draftResponse,
      stages: [{ ...draftResponse.stages[0], phaseId: null, phaseName: null }],
    };
    const { calls } = renderServerWith(
      {
        ...baseHandlers("PM", []),
        "GET /api/projects/77/phases": () => jsonOk([]),
        "POST /api/projects/77/wbs/ai-draft": () => jsonOk(unphasedDraft),
        "POST /api/projects/77/wbs/ai-draft/apply": () => jsonOk({ taskIds: { "T-001": 201 }, milestoneIds: {} }),
      },
      "/projects/77/wbs/draft",
    );
    expect(await screen.findByLabelText(WBS_DRAFT_TEXT.purpose)).toBeTruthy();
    expect(screen.queryByLabelText(WBS_FORM_TEXT.phase)).toBeNull();

    fillPurposeAndGenerate();
    fireEvent.click(await screen.findByRole("checkbox", { name: "요구사항 정리" }));
    fireEvent.click(screen.getByRole("button", { name: WBS_DRAFT_TEXT.apply }));

    expect(await screen.findByText("작업 1건·마일스톤 0건을 WBS에 반영했습니다.")).toBeTruthy();
    const body = calls.find((call) => call.path === "/api/projects/77/wbs/ai-draft/apply")?.body as {
      tasks: { phaseId: number | null }[];
    };
    expect(body.tasks[0].phaseId).toBeNull();
  });

  it("만료 시각이 비었거나 형식이 틀리면 표시하지 않는다", async () => {
    renderServerWith({ ...baseHandlers("PM", []), "POST /api/projects/77/wbs/ai-draft": () => jsonOk({ ...draftResponse, expiresAt: "not-a-date" }) }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    await screen.findByRole("checkbox", { name: "요구사항 정리" });
    expect(screen.queryByText(/Invalid Date/)).toBeNull();
  });

  it("아무것도 고르지 않으면 반영 요청을 보내지 않는다", async () => {
    const { calls } = renderServerWith({ ...baseHandlers("PM", []), "POST /api/projects/77/wbs/ai-draft": () => jsonOk(draftResponse) }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    fillPurposeAndGenerate();
    fireEvent.click(await screen.findByRole("button", { name: WBS_DRAFT_TEXT.apply }));
    expect(await screen.findByText(WBS_DRAFT_TEXT.nothingSelected)).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith("/ai-draft/apply"))).toBe(false);
  });

  it("WBS에 업무가 있으면 안내 없이 생성 버튼만 잠그고 요청을 보내지 않는다", async () => {
    const { calls } = renderServerWith({ ...baseHandlers("PM"), "POST /api/projects/77/wbs/ai-draft": () => jsonOk(draftResponse) }, "/projects/77/wbs/draft");
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    expect(generateButton().disabled).toBe(true);
    expect(screen.queryByText(WBS_DRAFT_TEXT.generatedOnce)).toBeNull();
    fireEvent.change(screen.getByLabelText(WBS_DRAFT_TEXT.purpose), { target: { value: "구매 발주를 전산화한다" } });
    fireEvent.submit(generateButton().closest("form") as HTMLFormElement);
    expect(calls.some((c) => c.path === "/api/projects/77/wbs/ai-draft")).toBe(false);
  });

  it("PM이 아니면 초안 화면을 쓸 수 없다고 안내하고 생성 요청을 보내지 않는다", async () => {
    const { calls } = renderServerWith(baseHandlers("DEVELOPER"), "/projects/77/wbs/draft");
    expect(await screen.findByText(WBS_DRAFT_TEXT.pmOnly)).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith("/ai-draft"))).toBe(false);
  });
});

describe("api 모드 마일스톤 (FR-WBS-04)", () => {
  /** 마일스톤은 평소 한 줄 요약으로 접혀 있다. 표를 보려면 펼친다 */
  const milestoneRegion = async () => {
    const region = await screen.findByRole("region", { name: MILESTONE_TEXT.title });
    const toggle = region.querySelector<HTMLButtonElement>('button[aria-controls="wbs-milestone-body"]');
    if (toggle?.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
    return region;
  };

  it("서버 dDay로 D-day를 표시하고, delayed=true면 지연 배지를 보인다", async () => {
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () =>
        jsonOk({
          milestones: [
            milestone(),
            milestone({ id: 32, name: "설계 종료", dDay: 0, delayed: true }),
            milestone({ id: 33, name: "오픈", dDay: -2, delayed: false, linkedTaskCount: 0, incompleteTaskCount: 0, tasks: [] }),
          ],
        }),
    });
    const region = await milestoneRegion();
    const rows = await within(region).findAllByRole("row");
    // 머리행 + 3건
    expect(rows).toHaveLength(4);
    expect(within(rows[1]).getByText("D-3")).toBeTruthy();
    expect(within(rows[1]).queryByText(MILESTONE_TEXT.delayed)).toBeNull();
    expect(within(rows[1]).getByText("미완료 1 / 연결 1")).toBeTruthy();
    expect(within(rows[2]).getByText("D-day")).toBeTruthy();
    expect(within(rows[2]).getByText(MILESTONE_TEXT.delayed)).toBeTruthy();
    expect(within(rows[3]).getByText("D+2")).toBeTruthy();
    expect(within(rows[3]).getByText(MILESTONE_TEXT.noTasks)).toBeTruthy();
    // 선후행 관계도 서버에 연결됐다는 안내(예전 '아직 연결하지 않았다' 문구는 없다)
    expect(screen.getByText(DEPENDENCY_TEXT.note)).toBeTruthy();
    expect(screen.queryByText(/아직 서버와 연결하지/)).toBeNull();
    expect(screen.queryByText(/마일스톤 편집은 아직/)).toBeNull();
  });

  it("마일스톤이 없으면 빈 상태 안내를 보인다", async () => {
    renderServerWith(baseHandlers("PM"));
    const region = await milestoneRegion();
    expect(await within(region).findByText(MILESTONE_TEXT.empty)).toBeTruthy();
    expect(within(region).getByText(MILESTONE_TEXT.emptyHintPm)).toBeTruthy();
  });

  it("조회가 실패하면 오류와 다시 시도를 보이고, 다시 시도하면 다시 받는다", async () => {
    let attempts = 0;
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => {
        attempts += 1;
        return attempts === 1 ? jsonFail(500, "서버 오류") : jsonOk({ milestones: [milestone()] });
      },
    });
    const region = await milestoneRegion();
    expect(await within(region).findByText(new RegExp(MILESTONE_TEXT.loadFailed))).toBeTruthy();
    fireEvent.click(within(region).getByRole("button", { name: MILESTONE_TEXT.retry }));
    expect(await within(region).findByText("분석 단계 종료")).toBeTruthy();
  });

  it("개발자는 읽기 전용이다(추가·수정·삭제·연결 버튼 없음)", async () => {
    renderServerWith({ ...baseHandlers("DEVELOPER"), "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone()] }) });
    const region = await milestoneRegion();
    await within(region).findByText("분석 단계 종료");
    expect(within(region).getByText(MILESTONE_TEXT.viewerNote)).toBeTruthy();
    expect(within(region).queryByRole("button", { name: MILESTONE_TEXT.add })).toBeNull();
    expect(within(region).queryByRole("button", { name: new RegExp(`${MILESTONE_TEXT.edit}:`) })).toBeNull();
    expect(within(region).queryByRole("button", { name: new RegExp(`${MILESTONE_TEXT.delete}:`) })).toBeNull();
    expect(within(region).queryByRole("button", { name: new RegExp(`${MILESTONE_TEXT.editTasks}:`) })).toBeNull();
  });

  it("멤버가 아닌 열람자(경영진 등)도 읽기 전용이다", async () => {
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/members": () => jsonOk({ items: [{ userId: 11, name: "이개발", actor: "DEVELOPER", assignedTaskCount: 1 }], nextCursor: null, hasNext: false }),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone()] }),
    });
    const region = await milestoneRegion();
    await within(region).findByText("분석 단계 종료");
    expect(within(region).queryByRole("button", { name: MILESTONE_TEXT.add })).toBeNull();
  });

  it("PM이 마일스톤을 추가하면 이름·목표일·고른 작업을 보내고 응답을 목록에 넣는다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [task(), task({ id: 102, name: "API 설계", subtasks: [task({ id: 103, parentTaskId: 102, name: "엔드포인트 정의" })] })]),
      "POST /api/projects/77/wbs/milestones": () =>
        jsonOk(milestone({ id: 40, name: "설계 종료", targetDate: "2026-12-20", dDay: 13, tasks: [], linkedTaskCount: 2, incompleteTaskCount: 2, version: 0 })),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: MILESTONE_TEXT.add }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.name), { target: { value: "  설계 종료 " } });
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.targetDate), { target: { value: "2026-12-20" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "엔드포인트 정의" }));
    expect(within(dialog).getByText("2개 선택")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));

    expect(await screen.findByText("'설계 종료' 마일스톤을 등록했습니다.")).toBeTruthy();
    expect(within(region).getByText("D-13")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ requestId: expect.any(String), name: "설계 종료", targetDate: "2026-12-20", taskIds: [102, 103] });
  });

  it("이름이 비면 서버에 보내지 않는다", async () => {
    const { calls } = renderServerWith(baseHandlers("PM"));
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: MILESTONE_TEXT.add }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.targetDate), { target: { value: "2026-12-20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));
    expect(within(dialog).getByRole("alert").textContent).toBe(MILESTONE_TEXT.nameRequired);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("등록이 400(목표일이 프로젝트 기간 밖)이면 대화상자에 서버 메시지를 보인다", async () => {
    renderServerWith({
      ...baseHandlers("PM"),
      "POST /api/projects/77/wbs/milestones": () => jsonFail(400, "마일스톤 목표일을 확인해 주세요. 프로젝트 기간이 있으면 그 안이어야 합니다"),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: MILESTONE_TEXT.add }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.name), { target: { value: "오픈" } });
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.targetDate), { target: { value: "2030-01-01" } });
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("마일스톤 목표일을 확인해 주세요");
  });

  it("수정이 409(version 충돌)면 새로고침 안내를 보이고 최신 목록을 다시 받는다", async () => {
    let listCalls = 0;
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => {
        listCalls += 1;
        return jsonOk({ milestones: [milestone({ name: listCalls > 1 ? "남이 고친 이름" : "분석 단계 종료" })] });
      },
      "PATCH /api/projects/77/wbs/milestones/31": () => jsonFail(409, "다른 사용자가 먼저 수정했습니다. 새로고침한 뒤 다시 시도해 주세요"),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.edit}: 분석 단계 종료` }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(MILESTONE_TEXT.name), { target: { value: "내가 고친 이름" } });
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));

    expect(await screen.findByText(MILESTONE_TEXT.concurrent)).toBeTruthy();
    expect(await within(region).findByText("남이 고친 이름")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ name: "내가 고친 이름", targetDate: "2026-12-10", version: 4 });
  });

  it("연결 작업을 모두 해제하면 빈 배열과 version을 PUT으로 보낸다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone()] }),
      "PUT /api/projects/77/wbs/milestones/31/tasks": () => jsonOk(milestone({ tasks: [], linkedTaskCount: 0, incompleteTaskCount: 0, version: 5 })),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.editTasks}: 분석 단계 종료` }));
    const dialog = screen.getByRole("dialog");
    const box = within(dialog).getByRole("checkbox", { name: "요구사항 분석" }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));

    expect(await screen.findByText("'분석 단계 종료' 마일스톤의 연결 작업을 저장했습니다.")).toBeTruthy();
    expect(within(region).getByText(MILESTONE_TEXT.noTasks)).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ taskIds: [], version: 4 });
  });

  it("트리에 없는 연결 작업(이미 지워진 작업)은 연결 교체 요청에서 뺀다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () =>
        jsonOk({
          milestones: [
            milestone({
              linkedTaskCount: 2,
              incompleteTaskCount: 2,
              tasks: [
                { id: 101, parentTaskId: null, name: "요구사항 분석", status: "TODO", endDate: "2026-12-10" },
                { id: 999, parentTaskId: null, name: "지워진 작업", status: "TODO", endDate: "2026-12-10" },
              ],
            }),
          ],
        }),
      "PUT /api/projects/77/wbs/milestones/31/tasks": () => jsonOk(milestone({ version: 5 })),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.editTasks}: 분석 단계 종료` }));
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByRole("checkbox", { name: "요구사항 분석" }) as HTMLInputElement).checked).toBe(true);
    expect(within(dialog).queryByRole("checkbox", { name: "지워진 작업" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: MILESTONE_TEXT.submit }));

    await screen.findByText("'분석 단계 종료' 마일스톤의 연결 작업을 저장했습니다.");
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ taskIds: [101], version: 4 });
  });

  it("연결 작업이 상한(200개)이면 고르지 않은 작업은 더 고를 수 없다", async () => {
    const tree = Array.from({ length: 201 }, (_, i) => task({ id: 1000 + i, name: `작업 ${i + 1}`, sortOrder: i + 1 }));
    const linked = tree.slice(0, 200).map((t) => ({ id: t.id, parentTaskId: null, name: t.name, status: "TODO", endDate: "2026-12-10" }));
    renderServerWith({
      ...baseHandlers("PM", tree),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone({ tasks: linked, linkedTaskCount: 200, incompleteTaskCount: 200 })] }),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.editTasks}: 분석 단계 종료` }));
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByRole("checkbox", { name: "작업 201" }) as HTMLInputElement).disabled).toBe(true);
    expect((within(dialog).getByRole("checkbox", { name: "작업 200" }) as HTMLInputElement).disabled).toBe(false);
    expect(within(dialog).getByText("연결 작업은 최대 200개까지 고를 수 있습니다.")).toBeTruthy();
    // 하나를 풀면 다시 고를 수 있다
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "작업 200" }));
    expect((within(dialog).getByRole("checkbox", { name: "작업 201" }) as HTMLInputElement).disabled).toBe(false);
  });

  it("삭제를 확인하면 지우고, 403이면 PM 전용 안내와 함께 목록을 다시 받는다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    let listCalls = 0;
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => {
        listCalls += 1;
        return jsonOk({ milestones: [milestone()] });
      },
      "DELETE /api/projects/77/wbs/milestones/31": () => jsonFail(403, "프로젝트 PM만 할 수 있는 작업입니다"),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.delete}: 분석 단계 종료` }));
    expect(await screen.findByText(MILESTONE_TEXT.pmOnly)).toBeTruthy();
    await waitFor(() => expect(listCalls).toBe(2));
    expect(within(region).getByText("분석 단계 종료")).toBeTruthy();
  });

  it("삭제가 성공하면 목록에서 뺀다", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone()] }),
      "DELETE /api/projects/77/wbs/milestones/31": () => jsonOk(null),
    });
    const region = await milestoneRegion();
    fireEvent.click(await within(region).findByRole("button", { name: `${MILESTONE_TEXT.delete}: 분석 단계 종료` }));
    expect(await screen.findByText("'분석 단계 종료' 마일스톤을 삭제했습니다.")).toBeTruthy();
    expect(within(region).getByText(MILESTONE_TEXT.empty)).toBeTruthy();
  });
});

describe("api 모드 선후행 관계 (FR-WBS-03)", () => {
  /** BE TaskDependenciesResponse.PredecessorResponse 모양 그대로 */
  const predecessorDto = (overrides: Record<string, unknown> = {}) => ({
    id: 102,
    parentTaskId: null,
    name: "API 설계",
    status: "IN_PROGRESS",
    endDate: "2026-11-25",
    delayed: false,
    delayDays: 0,
    impactsSuccessor: false,
    ...overrides,
  });
  const twoTasks = () => [task(), task({ id: 102, sortOrder: 2, name: "API 설계", assignee: null })];
  const openDependencies = async (name = "요구사항 분석") => {
    await rowAction(`${name}`, DEPENDENCY_TEXT.open);
    return screen.findByRole("dialog");
  };

  it("서버가 계산한 지연 일수와 후행 영향을 보여 준다", async () => {
    renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () =>
        jsonOk({ taskId: 101, predecessors: [predecessorDto({ delayed: true, delayDays: 4, impactsSuccessor: true })] }),
    });
    const dialog = await openDependencies();
    expect(await within(dialog).findByText("4일 지연")).toBeTruthy();
    expect(within(dialog).getByText(DEPENDENCY_TEXT.impact)).toBeTruthy();
    expect(within(dialog).getByText("늦어진 선행 작업 1건이 이 작업에 영향을 줍니다(최대 4일 지연).")).toBeTruthy();
    expect((within(dialog).getByRole("checkbox", { name: "API 설계" }) as HTMLInputElement).checked).toBe(true);
  });

  it("지연이 없으면 영향 표시가 없고, 연결이 없으면 빈 안내를 보인다", async () => {
    renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
    });
    const dialog = await openDependencies();
    expect(await within(dialog).findByText(DEPENDENCY_TEXT.none)).toBeTruthy();
    expect(within(dialog).queryByText(DEPENDENCY_TEXT.impact)).toBeNull();
    // 자기 자신은 고를 수 없다
    expect(within(dialog).queryByRole("checkbox", { name: "요구사항 분석" })).toBeNull();
  });

  it("PM이 선행 작업을 고르면 전체 목록을 PUT으로 보내고 성공을 알린다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [predecessorDto()] }),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit }));
    expect(await screen.findByText("'요구사항 분석'의 선행 작업을 저장했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ predecessorTaskIds: [102] });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("모두 해제하면 빈 배열을 보낸다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [predecessorDto()] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit }));
    await screen.findByText("'요구사항 분석'의 선행 작업을 저장했습니다.");
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ predecessorTaskIds: [] });
  });

  it("순환(400)이면 대화상자에 서버 메시지를 보이고 닫지 않는다", async () => {
    renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => jsonFail(400, "선후행 관계에 순환이 있습니다"),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit }));
    expect(await within(dialog).findByText("선후행 관계에 순환이 있습니다")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("저장이 403이면 대화상자를 닫고 권한 안내와 함께 WBS를 다시 받는다", async () => {
    let treeCalls = 0;
    renderServerWith({
      ...baseHandlers("PM", []),
      "GET /api/projects/77/wbs/tasks": () => {
        treeCalls += 1;
        return jsonOk({ tasks: twoTasks() });
      },
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => jsonFail(403, "프로젝트 PM만 할 수 있는 작업입니다"),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit }));
    expect(await screen.findByText(DEPENDENCY_TEXT.forbidden)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(treeCalls).toBe(2));
  });

  it("조회가 404(작업이 지워짐)면 안내하고 WBS를 다시 받는다", async () => {
    let treeCalls = 0;
    renderServerWith({
      ...baseHandlers("PM", []),
      "GET /api/projects/77/wbs/tasks": () => {
        treeCalls += 1;
        return jsonOk({ tasks: twoTasks() });
      },
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonFail(404, "WBS 작업을 찾을 수 없습니다"),
    });
    await openDependencies();
    expect(await screen.findByText(DEPENDENCY_TEXT.notFound)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(treeCalls).toBe(2));
  });

  it("조회가 500이면 오류와 다시 시도를 보이고, 다시 시도하면 다시 받는다", async () => {
    let calls = 0;
    renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => {
        calls += 1;
        return calls === 1 ? jsonFail(500, "서버 오류") : jsonOk({ taskId: 101, predecessors: [] });
      },
    });
    const dialog = await openDependencies();
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: DEPENDENCY_TEXT.submit })?.hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.retry }));
    expect(await within(dialog).findByText(DEPENDENCY_TEXT.none)).toBeTruthy();
    expect(calls).toBe(2);
  });

  it("개발자는 남의 작업 선행을 볼 수만 있고 저장 버튼이 없다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("DEVELOPER", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [predecessorDto()] }),
    });
    const dialog = await openDependencies();
    await within(dialog).findByText("API 설계");
    expect(within(dialog).getByText(DEPENDENCY_TEXT.readOnly)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: DEPENDENCY_TEXT.submit })).toBeNull();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("개발자는 본인 담당 작업의 선행을 바꿀 수 있다", async () => {
    const { calls } = renderServerWith({
      ...baseHandlers("DEVELOPER", [task({ assignee: { id: ME, name: "홍길동" } }), task({ id: 102, sortOrder: 2, name: "API 설계" })]),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [predecessorDto()] }),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    fireEvent.click(within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit }));
    await screen.findByText("'요구사항 분석'의 선행 작업을 저장했습니다.");
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ predecessorTaskIds: [102] });
  });

  it("저장 중에는 저장을 다시 눌러도 요청을 한 번만 보낸다", async () => {
    let release: (value: Response) => void = () => {};
    const { calls } = renderServerWith({
      ...baseHandlers("PM", twoTasks()),
      "GET /api/projects/77/wbs/tasks/101/predecessors": () => jsonOk({ taskId: 101, predecessors: [] }),
      "PUT /api/projects/77/wbs/tasks/101/predecessors": () => new Promise<Response>((resolve) => (release = resolve)),
    });
    const dialog = await openDependencies();
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "API 설계" }));
    const save = within(dialog).getByRole("button", { name: DEPENDENCY_TEXT.submit });
    fireEvent.click(save);
    // 버튼이 막혀도 Enter 등으로 폼이 다시 제출될 수 있다
    const form = document.getElementById("task-dependency-form");
    if (form) fireEvent.submit(form);
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    release(jsonOk({ taskId: 101, predecessors: [] }));
    await screen.findByText("'요구사항 분석'의 선행 작업을 저장했습니다.");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
  });
});

describe("서버 WBS 계층 변경 & 파생 상태 (FR-WBS-01)", () => {
  it("PM이 '상위 작업 변경'으로 작업을 다른 상위 작업 아래로 옮기면 PUT .../position을 호출한다", async () => {
    const t1 = task({ id: 101, name: "상위 작업 A", version: 2 });
    const t2 = task({ id: 102, name: "이동할 작업 B", sortOrder: 2, version: 3 });
    const movedTree = [
      task({
        id: 101,
        name: "상위 작업 A",
        version: 2,
        subtasks: [task({ id: 102, parentTaskId: 101, name: "이동할 작업 B", sortOrder: 1, version: 4 })],
      }),
    ];
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [t1, t2]),
      "PUT /api/projects/77/wbs/tasks/102/position": () => jsonOk({ taskId: 102, tasks: movedTree }),
    });

    await rowAction("이동할 작업 B", WBS_TEXT.reparent);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));

    await waitFor(() => {
      const moveCall = calls.find((c) => c.method === "PUT" && c.path === "/api/projects/77/wbs/tasks/102/position");
      expect(moveCall).toBeTruthy();
      expect(moveCall?.body).toEqual({ parentTaskId: 101, index: 0, version: 3 });
    });
  });

  it("하위작업이 모두 완료된 상위 작업은 서버 상태가 TODO여도 완료로 표시한다", async () => {
    const parent = task({
      id: 201,
      name: "통합 상위 작업",
      status: "TODO",
      progress: 100,
      subtasks: [
        task({ id: 202, parentTaskId: 201, name: "하위 1", status: "DONE", progress: 100 }),
        task({ id: 203, parentTaskId: 201, name: "하위 2", status: "DONE", progress: 100 }),
      ],
    });
    renderServerWith(baseHandlers("PM", [parent]));

    const parentRow = (await screen.findByText("통합 상위 작업")).closest("tr") as HTMLElement;
    expect(within(parentRow).getByText("완료")).toBeTruthy();
  });

  it("PM은 행을 드래그해 같은 단계 내 순서를 바꾸고 서버 응답 트리로 순서를 유지한다", async () => {
    const t1 = task({ id: 101, name: "작업 1", sortOrder: 1, version: 2 });
    const t2 = task({ id: 102, name: "작업 2", sortOrder: 2, version: 5 });
    const reordered = [
      task({ id: 102, name: "작업 2", sortOrder: 1, version: 6 }),
      task({ id: 101, name: "작업 1", sortOrder: 2, version: 2 }),
    ];
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [t1, t2]),
      "PUT /api/projects/77/wbs/tasks/102/position": () => jsonOk({ taskId: 102, tasks: reordered }),
    });

    const row1 = (await screen.findByText("작업 1")).closest("tr") as HTMLElement;
    const row2 = screen.getByText("작업 2").closest("tr") as HTMLElement;
    expect(row1.getAttribute("draggable")).toBe("true");
    expect(row2.getAttribute("draggable")).toBe("true");

    vi.spyOn(row1, "getBoundingClientRect").mockReturnValue({
      top: 100, bottom: 140, left: 0, right: 400, width: 400, height: 40, x: 0, y: 100, toJSON: () => ({}),
    });

    fireEvent.dragStart(row2);
    fireEvent(row1, new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 104 }));
    fireEvent(row1, new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 104 }));

    expect(await screen.findByText(WBS_TEXT.moved)).toBeTruthy();
    const moveCall = calls.find((c) => c.method === "PUT" && c.path === "/api/projects/77/wbs/tasks/102/position");
    expect(moveCall?.body).toEqual({ parentTaskId: null, index: 0, version: 5 });

    const analysis = screen.getByRole("region", { name: "분석" });
    const rows = within(analysis).getAllByRole("row");
    // 머리행 + 작업 2(첫 번째) + 작업 1(두 번째)
    expect(within(rows[1]).getByText("작업 2")).toBeTruthy();
    expect(within(rows[2]).getByText("작업 1")).toBeTruthy();
  });

  it("PM이 행을 다른 최상위 작업 중앙(inside)으로 드롭하면 해당 작업의 하위작업으로 이동한다", async () => {
    const t1 = task({ id: 101, name: "상위 작업 A", version: 2 });
    const t2 = task({ id: 102, name: "이동할 작업 B", sortOrder: 2, version: 3 });
    const movedTree = [
      task({
        id: 101,
        name: "상위 작업 A",
        version: 2,
        subtasks: [task({ id: 102, parentTaskId: 101, name: "이동할 작업 B", sortOrder: 1, version: 4 })],
      }),
    ];
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [t1, t2]),
      "PUT /api/projects/77/wbs/tasks/102/position": () => jsonOk({ taskId: 102, tasks: movedTree }),
    });

    const rowA = (await screen.findByText("상위 작업 A")).closest("tr") as HTMLElement;
    const rowB = screen.getByText("이동할 작업 B").closest("tr") as HTMLElement;
    vi.spyOn(rowA, "getBoundingClientRect").mockReturnValue({
      top: 100, bottom: 140, left: 0, right: 400, width: 400, height: 40, x: 0, y: 100, toJSON: () => ({}),
    });

    fireEvent.dragStart(rowB);
    fireEvent(rowA, new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 120 }));
    fireEvent(rowA, new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 120 }));

    expect(await screen.findByText(WBS_TEXT.moved)).toBeTruthy();
    const moveCall = calls.find((c) => c.method === "PUT" && c.path === "/api/projects/77/wbs/tasks/102/position");
    expect(moveCall?.body).toEqual({ parentTaskId: 101, index: 0, version: 3 });
  });

  it("유효하지 않은 드롭(3레벨 초과·자손 아래로 드롭)은 서버를 호출하지 않고 오류 문구를 보여 준다", async () => {
    const sub = task({ id: 202, parentTaskId: 201, name: "하위 작업", version: 1 });
    const parent = task({ id: 201, name: "하위 보유 작업", version: 2, subtasks: [sub] });
    const other = task({ id: 203, name: "다른 작업", sortOrder: 2, version: 3 });
    const { calls } = renderServerWith(baseHandlers("PM", [parent, other]));

    const parentRow = (await screen.findByText("하위 보유 작업")).closest("tr") as HTMLElement;
    const subRow = screen.getByText("하위 작업").closest("tr") as HTMLElement;
    const otherRow = screen.getByText("다른 작업").closest("tr") as HTMLElement;

    vi.spyOn(otherRow, "getBoundingClientRect").mockReturnValue({
      top: 200, bottom: 240, left: 0, right: 400, width: 400, height: 40, x: 0, y: 200, toJSON: () => ({}),
    });
    vi.spyOn(subRow, "getBoundingClientRect").mockReturnValue({
      top: 140, bottom: 180, left: 0, right: 400, width: 400, height: 40, x: 0, y: 140, toJSON: () => ({}),
    });

    // 하위작업을 가진 작업을 다른 작업 아래(inside)로 드롭 → 3레벨 초과 거부
    fireEvent.dragStart(parentRow);
    fireEvent(otherRow, new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 220 }));
    fireEvent(otherRow, new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 220 }));
    expect(screen.getByRole("alert").textContent).toBe(WBS_TEXT.dragMaxDepth);

    // 상위 작업을 자신의 하위작업 아래로 드롭 → 자손 아래 이동 거부
    fireEvent.dragStart(parentRow);
    fireEvent(subRow, new MouseEvent("dragover", { bubbles: true, cancelable: true, clientY: 160 }));
    fireEvent(subRow, new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: 160 }));
    expect(screen.getByRole("alert").textContent).toBe(WBS_TEXT.dragDescendant);

    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("PM이 아닌 사용자(개발자)는 행이 draggable=false이고 드래그할 수 없다", async () => {
    const { calls } = renderServerWith(
      baseHandlers("DEVELOPER", [
        task({ id: 101, name: "작업 1", assignee: { id: ME, name: "홍길동" } }),
        task({ id: 102, name: "작업 2", sortOrder: 2 }),
      ]),
    );
    const row1 = (await screen.findByText("작업 1")).closest("tr") as HTMLElement;
    const row2 = screen.getByText("작업 2").closest("tr") as HTMLElement;
    expect(row1.getAttribute("draggable")).toBe("false");
    expect(row2.getAttribute("draggable")).toBe("false");

    fireEvent.dragStart(row2);
    fireEvent.dragOver(row1);
    fireEvent.drop(row1);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("단계 헤더에 소속 작업 기준 자동 산출 기간과 예상공수 합계를 표시한다", async () => {
    const t1 = task({ id: 101, phaseId: 1, name: "요구사항 수집", startDate: "2026-12-03", endDate: "2026-12-10", estimatedEffort: 2.5 });
    const t2 = task({ id: 102, phaseId: 1, name: "현행 분석", startDate: "2026-12-01", endDate: "2026-12-18", estimatedEffort: 3.5 });
    renderServerWith(baseHandlers("PM", [t1, t2]));

    const analysis = await screen.findByRole("region", { name: "분석" });
    expect(within(analysis).getByText("작업 2건")).toBeTruthy();
    expect(within(analysis).getByText("기간 2026-12-01 ~ 2026-12-18")).toBeTruthy();
    expect(within(analysis).getByText("예상 공수 6 MD")).toBeTruthy();

    // 작업이 없는 단계는 기간·공수 요약을 표시하지 않는다
    const design = screen.getByRole("region", { name: "설계" });
    expect(within(design).getByText("작업 0건")).toBeTruthy();
    expect(within(design).queryByText(/^기간 /)).toBeNull();
  });

  it("좁은 폭에서 숨길 열(예상 공수·담당자·기간)만 표시하고, 작업명·진척률·상태·작업 열은 항상 보인다", async () => {
    renderServerWith(baseHandlers("PM", [task({ id: 101, phaseId: 1, name: "요구사항 수집", estimatedEffort: 2 })]));
    const analysis = await screen.findByRole("region", { name: "분석" });
    // 열 숨김은 표가 놓인 폭(컨테이너 쿼리)으로 정한다
    expect(analysis.classList.contains("wbs-table-container")).toBe(true);
    const headers = within(analysis).getAllByRole("columnheader");
    const hideClassOf = (cell: HTMLElement) => [...cell.classList].find((name) => name.startsWith("wbs-col-")) ?? null;
    expect(headers.map(hideClassOf)).toEqual([null, "wbs-col-assignee", "wbs-col-period", "wbs-col-effort", null, null, null]);
    // 본문 칸도 머리글과 같은 열을 숨긴다
    const cells = within(within(analysis).getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells.map(hideClassOf)).toEqual(headers.map(hideClassOf));
    // 작업명은 글자 단위가 아니라 단어 단위로 줄바꿈한다
    expect(within(analysis).getByRole("button", { name: `${WBS_TEXT.openDetail}: 요구사항 수집` }).className).toContain("break-keep");
  });

  it("PM이 작업 아래에 하위작업을 등록(3레벨: 단계>작업>하위작업)하면 parentTaskId와 함께 전송하고 트리에 표시한다", async () => {
    const parent = task({ id: 301, name: "상위 분석 작업", version: 1 });
    const withSubtask = task({
      id: 301,
      name: "상위 분석 작업",
      startDate: "2026-11-01",
      endDate: "2026-11-20",
      version: 2,
      subtasks: [task({ id: 302, parentTaskId: 301, name: "요구사항 인터뷰", startDate: "2026-11-01", endDate: "2026-11-20" })],
    });
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [parent]),
      "POST /api/projects/77/wbs/tasks": () => jsonOk({ taskId: 302, tasks: [withSubtask] }),
    });

    await rowAction(`상위 분석 작업`, WBS_TEXT.addSubtask);
    const dialog = screen.getByRole("dialog");
    const inputs = within(dialog).getAllByRole("textbox");
    fireEvent.change(inputs[0], { target: { value: "요구사항 인터뷰" } });
    const dates = dialog.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: "2026-11-01" } });
    fireEvent.change(dates[1], { target: { value: "2026-11-20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));

    expect(await screen.findByText("요구사항 인터뷰")).toBeTruthy();
    const createCall = calls.find((c) => c.method === "POST" && c.path === "/api/projects/77/wbs/tasks");
    expect(createCall?.body).toMatchObject({ parentTaskId: 301, phaseId: null, name: "요구사항 인터뷰" });
  });

  it("PM이 같은 단계 내 작업 순서를 아래로 이동하면 PUT .../position을 호출하고 응답 트리 순서를 유지한다", async () => {
    const t1 = task({ id: 401, name: "첫 번째 작업", sortOrder: 1, version: 1 });
    const t2 = task({ id: 402, name: "두 번째 작업", sortOrder: 2, version: 1 });
    const reordered = [
      task({ id: 402, name: "두 번째 작업", sortOrder: 1, version: 1 }),
      task({ id: 401, name: "첫 번째 작업", sortOrder: 2, version: 2 }),
    ];
    const { calls } = renderServerWith({
      ...baseHandlers("PM", [t1, t2]),
      "PUT /api/projects/77/wbs/tasks/401/position": () => jsonOk({ taskId: 401, tasks: reordered }),
    });

    await rowAction(`첫 번째 작업`, WBS_TEXT.moveDown);

    await waitFor(() => {
      const moveCall = calls.find((c) => c.method === "PUT" && c.path === "/api/projects/77/wbs/tasks/401/position");
      expect(moveCall?.body).toEqual({ parentTaskId: null, index: 1, version: 1 });
    });
    const rows = screen.getAllByRole("row");
    const firstIdx = rows.findIndex((r) => r.textContent?.includes("첫 번째 작업"));
    const secondIdx = rows.findIndex((r) => r.textContent?.includes("두 번째 작업"));
    expect(secondIdx).toBeGreaterThan(-1);
    expect(firstIdx).toBeGreaterThan(secondIdx);
  });
});

const boardColumn = (id: number, status: string, sortOrder: number) => ({
  id, name: null, labelKey: `code.TASK_STATUS.${status}`, statusCategory: status, sortOrder, wipLimit: null, cardCount: 0, wipExceeded: false, cards: [],
});

describe("WBS에서 상태 바꾸기·여러 담당자·단계 접기 (2026-11-30 결정)", () => {
  it("칸반이 켜져 있으면 그 상태의 첫 컬럼으로 카드 이동 API를 부르고 WBS를 다시 받는다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    let moved: unknown = null;
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/board": () =>
        jsonOk({ columns: [boardColumn(31, "TODO", 1), boardColumn(35, "IN_PROGRESS", 3), boardColumn(32, "IN_PROGRESS", 2), boardColumn(34, "DONE", 4)] }),
      "PUT /api/projects/77/board/cards/101/column": (init) => {
        moved = init.body;
        return jsonOk({ card: task({ status: "IN_PROGRESS", version: 3 }), column: boardColumn(32, "IN_PROGRESS", 2), wipWarning: false });
      },
    });
    const select = await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` });
    expect((select as HTMLSelectElement).disabled).toBe(false);
    fireEvent.change(select, { target: { value: "progress" } });
    await waitFor(() => expect(moved).toEqual({ columnId: 32, version: 2 }));
    expect(await screen.findByText(/'요구사항 분석'의 상태를/)).toBeTruthy();
  });

  it("그 상태의 컬럼이 없으면 이동하지 않고 안내한다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    const { calls } = renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/board": () => jsonOk({ columns: [boardColumn(31, "TODO", 1)] }) });
    fireEvent.change(await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` }), { target: { value: "done" } });
    expect(await screen.findByText(WBS_TEXT.statusNoColumn)).toBeTruthy();
    expect(calls.some((call) => call.method === "PUT")).toBe(false);
  });

  it("이동이 409면 오류를 보이고 WBS를 다시 받는다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/board": () => jsonOk({ columns: [boardColumn(31, "TODO", 1), boardColumn(32, "REVIEW", 2)] }),
      "PUT /api/projects/77/board/cards/101/column": () => jsonFail(409, "다른 사용자가 먼저 수정했습니다"),
    });
    fireEvent.change(await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` }), { target: { value: "review" } });
    expect(await screen.findByText(WBS_TEXT.concurrent)).toBeTruthy();
  });

  it("화면을 연 뒤 칸반이 꺼져 보드가 404면 '작업 없음'이 아니라 칸반 꺼짐을 안내하고 이동하지 않는다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    const { calls } = renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/board": () => jsonFail(404, "기능이 꺼져 있습니다") });
    fireEvent.change(await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` }), { target: { value: "done" } });
    expect(await screen.findByText(WBS_TEXT.statusKanbanOff)).toBeTruthy();
    expect(screen.queryByText(WBS_TEXT.notFound)).toBeNull();
    expect(calls.some((call) => call.method === "PUT")).toBe(false);
  });

  it("칸반이 꺼진 프로젝트는 상태 선택을 비활성으로 두고 이유를 보인다", async () => {
    renderServerWith(baseHandlers("PM"));
    const select = await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` });
    expect((select as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getAllByText(WBS_TEXT.statusKanbanOff).length).toBeGreaterThan(0);
  });

  it("하위작업이 있는 작업과 남의 작업(개발자)은 상태를 바꿀 수 없다", async () => {
    seedDetail = { ...detail, features: ["wbs", "kanban"] };
    renderServerWith(
      baseHandlers("DEVELOPER", [
        task({ subtasks: [task({ id: 102, parentTaskId: 101, name: "인터뷰", assignee: { id: ME, name: "홍길동" } })] }),
        task({ id: 103, name: "남의 작업", assignee: { id: 11, name: "이개발" } }),
      ]),
    );
    expect(await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 인터뷰` })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 요구사항 분석` })).toBeNull();
    expect(screen.queryByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 남의 작업` })).toBeNull();
  });

  it("담당자 여러 명은 두 명까지 이름, 나머지는 '외 n명'으로 보인다", async () => {
    renderServerWith(baseHandlers("PM", [task({ assignees: [{ id: 11, name: "이개발" }, { id: 12, name: "박QA" }, { id: 13, name: "최현업" }] })]));
    const cell = await screen.findByTitle("이개발, 박QA, 최현업");
    expect(cell.textContent).toBe("이개발, 박QA 외 1명");
  });

  it("api 모드에서 담당자를 두 명 고르면 첫 사람만 저장된다고 안내한다", async () => {
    renderServerWith(baseHandlers("PM"));
    await rowAction(`요구사항 분석`, WBS_TEXT.edit);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(WBS_FORM_TEXT.multiAssigneeFirstOnly)).toBeNull();
    pickAssignee(dialog, "홍길동");
    expect(within(dialog).getByText(WBS_FORM_TEXT.multiAssigneeFirstOnly)).toBeTruthy();
  });

  it("단계를 접고 펼치며, 모두 접기·모두 펼치기가 된다", async () => {
    renderServerWith(baseHandlers("PM", [task(), task({ id: 102, phaseId: 2, name: "API 설계" })]));
    const toggle = await screen.findByRole("button", { name: "분석 접기" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.queryByText("요구사항 분석")).toBeNull();
    expect(screen.getByRole("button", { name: "분석 펼치기" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("API 설계")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_TEXT.collapseAll) }));
    expect(screen.queryByText("API 설계")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_TEXT.expandAll) }));
    expect(screen.getByText("요구사항 분석")).toBeTruthy();
    expect(screen.getByText("API 설계")).toBeTruthy();
  });
});

describe("데모 모드 WBS (api 화면 + 데모 API, 2026-11-30 결정)", () => {
  /** 초안은 빈 WBS에서만 만들 수 있으므로 p1의 업무를 비운 데모 데이터를 넣는다 */
  const emptyDemoWbs = () => {
    const seed = createInitialState();
    localStorage.setItem("coreviaai-demo-state-v3", JSON.stringify({ ...seed, tasks: seed.tasks.filter((t) => t.projectId !== "p1") }));
  };

  it("데모 p1처럼 WBS에 업무가 있으면 초안 생성 버튼이 잠겨 있다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/wbs/draft", routes: ROUTES });
    await screen.findByLabelText(WBS_DRAFT_TEXT.purpose);
    expect((screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("데모 프로젝트도 api WBS 화면으로 데모 업무를 보이고 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/wbs", routes: ROUTES });
    expect(await screen.findByRole("button", { name: `${WBS_TEXT.openDetail}: 요구사항 정의` })).toBeTruthy();
    expect(screen.getByRole("link", { name: /AI WBS 초안/ })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("데모 PM은 AI WBS 초안을 만들어(데모 결과 안내) 고른 항목만 WBS에 반영한다", async () => {
    const { fetchMock } = stubFetch({});
    emptyDemoWbs();
    renderApp({ mode: "demo", route: "/projects/p1/wbs/draft", routes: ROUTES });
    fireEvent.change(await screen.findByLabelText(WBS_DRAFT_TEXT.purpose), { target: { value: "사내 포털 검색을 고도화한다" } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }));
    expect(await screen.findByText(/데모 모드 결과입니다/)).toBeTruthy();
    // 기본은 아무것도 고르지 않은 상태다. 첫 작업 하나만 골라 반영한다
    // 노트 첨부 체크박스가 앞에 있으므로, 결과 섹션(AI 초안) 안의 첫 체크박스만 고른다
    const resultSection = screen.getByRole("region", { name: WBS_DRAFT_TEXT.aiBadge });
    fireEvent.click(within(resultSection).getAllByRole("checkbox")[0]);
    fireEvent.click(screen.getByRole("button", { name: WBS_DRAFT_TEXT.apply }));
    expect(await screen.findByText(/작업 1건·마일스톤 0건을 WBS에 반영했습니다/)).toBeTruthy();
    // 반영한 뒤에도 이 화면에서는 다시 만들 수 없다
    expect((screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(WBS_DRAFT_TEXT.generatedOnce)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("데모 PM이 첨부한 노트는 초안의 가정에 제목으로 남는다", async () => {
    stubFetch({});
    emptyDemoWbs();
    renderApp({ mode: "demo", route: "/projects/p1/wbs/draft", routes: ROUTES });
    fireEvent.change(await screen.findByLabelText(WBS_DRAFT_TEXT.purpose), { target: { value: "사내 포털 검색을 고도화한다" } });
    fireEvent.click(await screen.findByRole("checkbox", { name: new RegExp(`^AI 리스크 지표 아이디어\\s*${WBS_DRAFT_TEXT.sourcePersonal}$`) }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }));
    expect(await screen.findByText(/첨부 노트 'AI 리스크 지표 아이디어'를 참고 자료로 받았습니다/)).toBeTruthy();
  });

  it("데모 PM은 지식 허브 공개 문서도 근거 자료로 첨부할 수 있다(api 모드와 같은 목록·요청)", async () => {
    stubFetch({});
    emptyDemoWbs();
    renderApp({ mode: "demo", route: "/projects/p1/wbs/draft", routes: ROUTES });
    fireEvent.change(await screen.findByLabelText(WBS_DRAFT_TEXT.purpose), { target: { value: "사내 포털 검색을 고도화한다" } });
    const hubBoxes = await screen.findAllByRole("checkbox", { name: new RegExp(`${WBS_DRAFT_TEXT.sourceHub}$`) });
    expect(hubBoxes.length).toBeGreaterThan(0);
    const hubBox = await screen.findByRole("checkbox", { name: new RegExp(`^AI 리스크 지표 아이디어\\s*${WBS_DRAFT_TEXT.sourceHub}$`) });
    fireEvent.click(hubBox);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(WBS_DRAFT_TEXT.generate) }));
    expect(await screen.findByText(/첨부 노트 'AI 리스크 지표 아이디어'를 참고 자료로 받았습니다/)).toBeTruthy();
  });

  it("데모 PM은 WBS에서 상태를 바꾸고(데모 칸반 이동), 담당자 여러 명은 안내 없이 저장된다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/wbs", routes: ROUTES });
    fireEvent.change(await screen.findByRole("combobox", { name: `${WBS_TEXT.changeStatus}: 검색 성능 튜닝` }), { target: { value: "progress" } });
    expect(await screen.findByText(/'검색 성능 튜닝'의 상태를/)).toBeTruthy();
    await rowAction(`검색 성능 튜닝`, WBS_TEXT.edit);
    const dialog = await screen.findByRole("dialog");
    pickAssignee(dialog, "최유진");
    expect(within(dialog).queryByText(WBS_FORM_TEXT.multiAssigneeFirstOnly)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function renderServerWith(handlers: Parameters<typeof stubFetch>[0], route?: string) {
  const stub = stubFetch(handlers);
  renderServer(route);
  return stub;
}

describe("WBS 화면 정리: 행 관리 메뉴·마일스톤 요약·담당자 검색 (12/08 멘토링 3.2)", () => {
  it("행마다 관리 메뉴(⋯) 하나만 두고, PM 메뉴에는 수정부터 삭제까지 순서대로 있다", async () => {
    renderServerWith(baseHandlers("PM", [task(), task({ id: 102, sortOrder: 2, name: "API 설계" })]));
    await screen.findByText("API 설계");
    // 예전처럼 행에 아이콘 버튼을 늘어놓지 않는다
    expect(screen.queryByRole("button", { name: `${WBS_TEXT.edit}: 요구사항 분석` })).toBeNull();
    expect(await rowMenuLabels("요구사항 분석")).toEqual([
      WBS_TEXT.edit,
      WBS_TEXT.addSubtask,
      DEPENDENCY_TEXT.open,
      WBS_TEXT.editProgress,
      WBS_TEXT.reparent,
      WBS_TEXT.moveUp,
      WBS_TEXT.moveDown,
      WBS_TEXT.delete,
    ]);
  });

  it("첫 작업은 '위로', 마지막 작업은 '아래로'를 누를 수 없고 삭제는 구분선 아래에 있다", async () => {
    renderServerWith(baseHandlers("PM", [task(), task({ id: 102, sortOrder: 2, name: "API 설계" })]));
    fireEvent.click(await screen.findByRole("button", { name: `${WBS_TEXT.moreActions}: 요구사항 분석` }));
    let menu = await screen.findByRole("menu");
    expect((within(menu).getByRole("menuitem", { name: WBS_TEXT.moveUp }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(menu).getByRole("menuitem", { name: WBS_TEXT.moveDown }) as HTMLButtonElement).disabled).toBe(false);
    expect(within(menu).getByRole("separator")).toBeTruthy();
    fireEvent.keyDown(menu, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: `${WBS_TEXT.moreActions}: API 설계` }));
    menu = await screen.findByRole("menu");
    expect((within(menu).getByRole("menuitem", { name: WBS_TEXT.moveDown }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("키보드: 열면 첫 항목에 초점, ↓·End·Home으로 옮기고 Esc면 닫고 버튼으로 돌아간다", async () => {
    renderServerWith(baseHandlers("PM"));
    const button = await screen.findByRole("button", { name: `${WBS_TEXT.moreActions}: 요구사항 분석` });
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe(WBS_TEXT.edit));
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent?.trim()).toBe(WBS_TEXT.addSubtask);
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement?.textContent?.trim()).toBe(WBS_TEXT.delete);
    // 마지막에서 ↓를 누르면 처음으로 돈다(누를 수 없는 '위로'는 건너뛴다)
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent?.trim()).toBe(WBS_TEXT.edit);
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("메뉴 밖을 누르면 닫히고, 항목을 누르면 그 동작을 한다", async () => {
    renderServerWith(baseHandlers("PM"));
    fireEvent.click(await screen.findByRole("button", { name: `${WBS_TEXT.moreActions}: 요구사항 분석` }));
    await screen.findByRole("menu");
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    await rowAction("요구사항 분석", WBS_TEXT.edit);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("마일스톤은 접힌 한 줄 요약(개수·가장 가까운 다음 마일스톤·지연 건수)으로 시작하고, 누르면 표가 펼쳐진다", async () => {
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () =>
        jsonOk({
          milestones: [
            milestone({ id: 31, name: "오픈", targetDate: "2026-12-20", dDay: 10 }),
            milestone({ id: 32, name: "중간보고", targetDate: "2026-12-15", dDay: 5 }),
            milestone({ id: 33, name: "착수", targetDate: "2026-12-01", dDay: -9, delayed: true }),
          ],
        }),
    });
    const region = await screen.findByRole("region", { name: MILESTONE_TEXT.title });
    const toggle = await within(region).findByRole("button", { name: /중간보고/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toContain(formatLabel(MILESTONE_TEXT.summaryCount, { count: 3 }));
    expect(toggle.textContent).toContain(formatLabel(MILESTONE_TEXT.summaryNext, { name: "중간보고", date: "2026-12-15", dday: "D-5" }));
    expect(toggle.textContent).toContain(formatLabel(MILESTONE_TEXT.summaryDelayed, { count: 1 }));
    expect(within(region).queryByRole("table")).toBeNull();
    // 접혀 있어도 PM은 바로 추가할 수 있다
    expect(within(region).getByRole("button", { name: MILESTONE_TEXT.add })).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(region).getAllByRole("row")).toHaveLength(4);
  });

  it("남은 마일스톤이 없으면 그렇게 요약하고, 지연이 없으면 지연 배지가 없다", async () => {
    renderServerWith({
      ...baseHandlers("PM"),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone({ dDay: -2, delayed: false })] }),
    });
    const region = await screen.findByRole("region", { name: MILESTONE_TEXT.title });
    expect(await within(region).findByText(MILESTONE_TEXT.summaryNoNext)).toBeTruthy();
    expect(within(region).queryByText(formatLabel(MILESTONE_TEXT.summaryDelayed, { count: 1 }))).toBeNull();
  });

  it("캘린더 등에서 특정 마일스톤으로 들어오면(?milestone=) 펼친 채로 시작한다", async () => {
    // jsdom에는 scrollIntoView가 없다
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone()] }) }, "/projects/77/wbs?milestone=31");
    const region = await screen.findByRole("region", { name: MILESTONE_TEXT.title });
    expect(await within(region).findByRole("table")).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
  });

  it("마일스톤을 못 불러오면 접혀 있어도 오류와 다시 시도를 보인다", async () => {
    renderServerWith({ ...baseHandlers("PM"), "GET /api/projects/77/wbs/milestones": () => jsonFail(500, "서버 오류") });
    const region = await screen.findByRole("region", { name: MILESTONE_TEXT.title });
    expect(await within(region).findByRole("button", { name: MILESTONE_TEXT.retry })).toBeTruthy();
  });

  it("담당자는 검색으로 고르고, 먼저 고른 사람이 대표 담당자로 저장된다", async () => {
    const { calls } = renderServerWith({ ...baseHandlers("PM"), "PATCH /api/projects/77/wbs/tasks/101": () => jsonOk({ taskId: 101, tasks: [task()] }) });
    await rowAction("요구사항 분석", WBS_TEXT.edit);
    const dialog = await screen.findByRole("dialog");
    // 체크박스를 전원 늘어놓지 않는다
    expect(within(dialog).queryByRole("checkbox", { name: "홍길동" })).toBeNull();
    // 펼침 버튼 이름에 지금 고른 사람이 들어 있다
    const trigger = within(dialog).getByRole("button", { name: `${WBS_FORM_TEXT.assignee}: 이개발` });
    fireEvent.click(trigger);
    const search = within(dialog).getByRole("searchbox");
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: "  홍 " } });
    expect(within(within(dialog).getByRole("listbox")).getAllByRole("option").map((option) => option.textContent)).toEqual([expect.stringContaining("홍길동")]);
    // 결과가 하나면 Enter로 고른다(폼은 저장되지 않는다)
    fireEvent.keyDown(search, { key: "Enter" });
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    fireEvent.change(search, { target: { value: "없는사람" } });
    expect(within(dialog).getByText(TASK_ASSIGNEEMULTISELECT_TEXT.noMatch)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: WBS_FORM_TEXT.submit }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ assigneeUserId: 11, assigneeUserIds: [11, ME] });
  });

  it("멤버 목록에 없는 기존 담당자는 칩으로 남고, 빼면 목록에서 다시 고를 수 없다", async () => {
    renderServerWith(baseHandlers("PM", [task({ assignee: { id: 99, name: "전출자" }, assignees: [{ id: 99, name: "전출자" }] })]));
    await rowAction("요구사항 분석", WBS_TEXT.edit);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: `${WBS_FORM_TEXT.assignee}: 전출자` })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: formatLabel(TASK_ASSIGNEEMULTISELECT_TEXT.p1DamdangjaHaeje, { p1: "전출자" }) }));
    fireEvent.click(within(dialog).getByRole("button", { name: `${WBS_FORM_TEXT.assignee}: ${WBS_FORM_TEXT.assigneePlaceholder}` }));
    const names = within(within(dialog).getByRole("listbox")).getAllByRole("option").map((option) => option.textContent ?? "");
    expect(names.some((name) => name.includes("전출자"))).toBe(false);
    expect(names.some((name) => name.includes("홍길동"))).toBe(true);
  });
});

/** 작업 행의 관리 메뉴(⋯)를 열고 항목을 누른다 */
async function rowAction(name: string, label: string) {
  fireEvent.click(await screen.findByRole("button", { name: `${WBS_TEXT.moreActions}: ${name}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: label }));
}

/** 작업 행의 관리 메뉴에 보이는 항목 이름. 확인한 뒤 Esc로 닫는다 */
async function rowMenuLabels(name: string) {
  fireEvent.click(await screen.findByRole("button", { name: `${WBS_TEXT.moreActions}: ${name}` }));
  const menu = await screen.findByRole("menu");
  const labels = within(menu).getAllByRole("menuitem").map((item) => item.textContent?.trim() ?? "");
  fireEvent.keyDown(menu, { key: "Escape" });
  return labels;
}

/** 업무 창의 담당자 칸을 펼치고 이름으로 고른다 */
function pickAssignee(dialog: HTMLElement, name: string) {
  fireEvent.click(within(dialog).getByRole("button", { name: new RegExp(`^${WBS_FORM_TEXT.assignee.replace(/[()]/g, "\\$&")}:`) }));
  fireEvent.click(within(dialog).getByRole("option", { name: new RegExp(name) }));
}
