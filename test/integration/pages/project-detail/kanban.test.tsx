// @vitest-environment jsdom
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import KanbanPage from "@/pages/project-detail/kanban";
import { useDemoStore } from "@/stores/DemoStore";
import { BOARD_COLUMN_TEXT, BOARD_TEXT, TASK_COMMENT_TEXT, TASK_DETAIL_TEXT } from "@/features/board/i18n/ko";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { permissionsDto } from "@test/support/actionPermissions";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/** 로그인 사용자(fakeAuth api)는 서버 사용자 5 */
const ME = 5;

const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: 2, methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["wbs", "kanban"], progress: 0, version: 0,
};

const SeedServerProject = ({ features = detail.features, children }: { features?: ServerProjectDetail["features"]; children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail: { ...detail, features }, phases: [], members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const card = (overrides: Record<string, unknown> = {}) => ({
  id: 103, phaseId: 1, parentTaskId: null, parentTaskName: null, name: "API 설계", taskType: "TASK", priority: "MEDIUM", status: "TODO",
  assignee: { id: 11, name: "이개발" }, startDate: "2026-12-01", endDate: "2026-12-05", progress: 0, statusChangedAt: null, completedAt: null, version: 2,
  ...overrides,
});

const column = (id: number, status: string, cards: unknown[] = [], overrides: Record<string, unknown> = {}) => ({
  id, name: null, labelKey: `code.TASK_STATUS.${status}`, statusCategory: status, sortOrder: id - 30, wipLimit: null,
  cardCount: cards.length, wipExceeded: false, cards, ...overrides,
});

const board = (cards: unknown[] = [card()]) => ({
  columns: [column(31, "TODO", cards), column(32, "IN_PROGRESS"), column(33, "REVIEW"), column(34, "DONE")],
});

const members = (myActor: string) => ({
  items: [
    { userId: ME, name: "홍길동", actor: myActor, assignedTaskCount: 0 },
    { userId: 11, name: "이개발", actor: "DEVELOPER", assignedTaskCount: 1 },
  ],
  nextCursor: null,
  hasNext: false,
});

const phases = [
  { id: 1, name: "설계", sortOrder: 1, status: "IN_PROGRESS", gateApproverActor: null },
  { id: 2, name: "개발", sortOrder: 2, status: "WAITING", gateApproverActor: null },
];

const handlers = (myActor: string, boardBody: unknown = board(), phaseList: unknown = phases) => ({
  "GET /api/projects/77/board": () => jsonOk(boardBody),
  "GET /api/projects/77/phases": () => jsonOk(phaseList),
  "GET /api/projects/77/members": () => jsonOk(members(myActor)),
});

const ROUTES = [{ path: "/projects/:projectId/kanban", element: <KanbanPage /> }];

const renderServerWith = (h: Parameters<typeof stubFetch>[0], features?: ServerProjectDetail["features"]) => {
  const stub = stubFetch(h);
  renderApp({ mode: "api", route: "/projects/77/kanban", routes: ROUTES, wrap: (tree) => <SeedServerProject features={features}>{tree}</SeedServerProject> });
  return stub;
};

const moveSelect = (name: string) => screen.getByRole("combobox", { name: `'${name}' 카드를 옮길 컬럼` });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 칸반 (서버 프로젝트)", () => {
  it("서버 컬럼을 기본 이름(라벨 키)·사용자 이름으로 보여 준다", async () => {
    renderServerWith(handlers("PM", { columns: [column(31, "TODO", [card()]), column(32, "IN_PROGRESS", [], { name: "개발 중", labelKey: null })] }));
    expect(await screen.findByRole("region", { name: "대기" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "개발 중" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "대기" })).getByText("API 설계")).toBeTruthy();
  });

  it("PM이 카드를 옮기면 서버에 보내고 성공 뒤 보드를 다시 받는다", async () => {
    let boardCalls = 0;
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": () => {
        boardCalls += 1;
        return jsonOk(boardCalls > 1 ? { columns: [column(31, "TODO"), column(32, "IN_PROGRESS", [card({ status: "IN_PROGRESS", version: 3 })])] } : board());
      },
      "PUT /api/projects/77/board/cards/103/column": () => jsonOk({ card: card({ status: "IN_PROGRESS", version: 3 }), column: column(32, "IN_PROGRESS"), wipWarning: false }),
    });
    await screen.findByText("API 설계");
    fireEvent.change(moveSelect("API 설계"), { target: { value: "32" } });
    expect(await screen.findByText("'API 설계'을(를) '진행'(으)로 옮겼습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ columnId: 32, version: 2 });
    await waitFor(() => expect(within(screen.getByRole("region", { name: "진행" })).getByText("API 설계")).toBeTruthy());
  });

  it("WIP 한도를 넘으면 경고를 띄운다(이동은 반영)", async () => {
    renderServerWith({
      ...handlers("PM"),
      "PUT /api/projects/77/board/cards/103/column": () => jsonOk({ card: card(), column: column(32, "IN_PROGRESS"), wipWarning: true }),
    });
    await screen.findByText("API 설계");
    fireEvent.change(moveSelect("API 설계"), { target: { value: "32" } });
    expect(await screen.findByText("'진행' 컬럼이 WIP 한도를 넘었습니다. 이동은 반영되었습니다.")).toBeTruthy();
  });

  it("이동이 409면 동시 수정 안내 후 보드를 다시 받고 카드는 원래 컬럼에 남는다", async () => {
    let boardCalls = 0;
    renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": () => {
        boardCalls += 1;
        return jsonOk(board());
      },
      "PUT /api/projects/77/board/cards/103/column": () => jsonFail(409, "다른 사용자가 먼저 수정했습니다"),
    });
    await screen.findByText("API 설계");
    fireEvent.change(moveSelect("API 설계"), { target: { value: "34" } });
    expect(await screen.findByText(BOARD_TEXT.concurrent)).toBeTruthy();
    await waitFor(() => expect(boardCalls).toBe(2));
    expect(within(screen.getByRole("region", { name: "대기" })).getByText("API 설계")).toBeTruthy();
  });

  it("개발자는 본인 카드만 옮길 수 있고 컬럼 관리가 없다", async () => {
    renderServerWith(handlers("DEVELOPER", board([card({ assignee: { id: ME, name: "홍길동" } }), card({ id: 104, name: "남의 카드" })])));
    await screen.findByText("남의 카드");
    expect(screen.getByText(BOARD_TEXT.memberNote)).toBeTruthy();
    expect(moveSelect("API 설계")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "'남의 카드' 카드를 옮길 컬럼" })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(BOARD_TEXT.manageColumns) })).toBeNull();
  });

  it("현업 담당자는 담당 카드도 옮길 수 없다(조회만)", async () => {
    renderServerWith(handlers("BUSINESS_OWNER", board([card({ assignee: { id: ME, name: "홍길동" } })])));
    await screen.findByText("API 설계");
    expect(screen.getByText(BOARD_TEXT.viewerNote)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "'API 설계' 카드를 옮길 컬럼" })).toBeNull();
  });

  it("현업 담당자와 개발자를 함께 맡으면 개발자처럼 본인 카드를 옮길 수 있다", async () => {
    const list = members("BUSINESS_OWNER");
    renderServerWith({
      ...handlers("BUSINESS_OWNER", board([card({ assignee: { id: ME, name: "홍길동" } })])),
      "GET /api/projects/77/members": () => jsonOk({ ...list, items: [{ ...list.items[0], actors: ["BUSINESS_OWNER", "DEVELOPER"] }, list.items[1]] }),
    });
    await screen.findByText("API 설계");
    expect(screen.getByText(BOARD_TEXT.memberNote)).toBeTruthy();
    expect(moveSelect("API 설계")).toBeTruthy();
  });

  it("담당자 필터를 바꾸면 그 담당자로 서버에 다시 묻는다", async () => {
    const { calls } = renderServerWith(handlers("PM"));
    await screen.findByText("API 설계");
    fireEvent.change(screen.getByRole("combobox", { name: BOARD_TEXT.assigneeFilter }), { target: { value: "11" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/board?assigneeUserId=11")).toBe(true));
  });

  it("단계 필터와 담당자 필터를 조합해 서버에 요청하고, 빈 결과 시 안내와 초기화 버튼을 보여 준다", async () => {
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": ({ url }) => {
        const phase = url.searchParams.get("phaseId");
        const assignee = url.searchParams.get("assigneeUserId");
        if (phase === "2" && assignee === "11") {
          return jsonOk(board([]));
        }
        return jsonOk(board());
      },
    });
    await screen.findByText("API 설계");

    fireEvent.change(screen.getByRole("combobox", { name: BOARD_TEXT.phaseFilter }), { target: { value: "2" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/board?phaseId=2")).toBe(true));

    fireEvent.change(screen.getByRole("combobox", { name: BOARD_TEXT.assigneeFilter }), { target: { value: "11" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/board?assigneeUserId=11&phaseId=2")).toBe(true));

    expect(await screen.findByText(BOARD_TEXT.emptyFilteredTitle)).toBeTruthy();
    expect(screen.getByText(BOARD_TEXT.emptyFilteredDescription)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: BOARD_TEXT.resetFilters }));
    await waitFor(() => expect(screen.getByText("API 설계")).toBeTruthy());
    expect(screen.queryByText(BOARD_TEXT.emptyFilteredTitle)).toBeNull();
  });

  it("단계 없는 프로젝트(단계 404)에서는 단계 필터를 숨기고 보드를 정상 표시한다", async () => {
    renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/phases": () => jsonFail(404, "단계를 찾을 수 없습니다"),
    });
    await screen.findByText("API 설계");
    expect(screen.queryByRole("combobox", { name: BOARD_TEXT.phaseFilter })).toBeNull();
    expect(screen.getByRole("combobox", { name: BOARD_TEXT.assigneeFilter })).toBeTruthy();
  });

  it("드래그앤드롭: 카드를 다른 컬럼에 드롭하면 상태 변경 API를 호출하고 새 컬럼에 반영한다", async () => {
    let moved = false;
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": () =>
        jsonOk(moved ? { columns: [column(31, "TODO"), column(32, "IN_PROGRESS", [card({ status: "IN_PROGRESS", version: 3 })]), column(33, "REVIEW"), column(34, "DONE")] } : board()),
      "PUT /api/projects/77/board/cards/103/column": () => {
        moved = true;
        return jsonOk({ card: card({ status: "IN_PROGRESS", version: 3 }), column: column(32, "IN_PROGRESS"), wipWarning: false });
      },
    });
    const cardItem = (await screen.findByText("API 설계")).closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const targetColumn = screen.getByRole("region", { name: "진행" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(targetColumn);
    fireEvent.drop(targetColumn);

    expect(await screen.findByText("'API 설계'을(를) '진행'(으)로 옮겼습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT")).toMatchObject({
      path: "/api/projects/77/board/cards/103/column",
      body: { columnId: 32, version: 2 },
    });
    await waitFor(() => expect(within(targetColumn).getByText("API 설계")).toBeTruthy());
  });

  it("드래그앤드롭: WIP 한도 초과 응답이면 경고를 표시한다", async () => {
    renderServerWith({
      ...handlers("PM"),
      "PUT /api/projects/77/board/cards/103/column": () =>
        jsonOk({ card: card({ status: "IN_PROGRESS", version: 3 }), column: column(32, "IN_PROGRESS", [], { wipLimit: 1, cardCount: 2, wipExceeded: true }), wipWarning: true }),
    });
    const cardItem = (await screen.findByText("API 설계")).closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const targetColumn = screen.getByRole("region", { name: "진행" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(targetColumn);
    fireEvent.drop(targetColumn);

    const status = await screen.findByRole("status");
    expect(status.textContent).toBe("'진행' 컬럼이 WIP 한도를 넘었습니다. 이동은 반영되었습니다.");
  });

  it("드래그앤드롭: 단계·담당자 필터 적용 중에도 이동이 동작하고 필터 쿼리를 유지해 다시 조회한다", async () => {
    let moved = false;
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": () =>
        jsonOk(moved ? { columns: [column(31, "TODO"), column(32, "IN_PROGRESS", [card({ status: "IN_PROGRESS", version: 3 })]), column(33, "REVIEW"), column(34, "DONE")] } : board()),
      "PUT /api/projects/77/board/cards/103/column": () => {
        moved = true;
        return jsonOk({ card: card({ status: "IN_PROGRESS", version: 3 }), column: column(32, "IN_PROGRESS"), wipWarning: false });
      },
    });
    await screen.findByText("API 설계");
    fireEvent.change(screen.getByRole("combobox", { name: BOARD_TEXT.phaseFilter }), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("combobox", { name: BOARD_TEXT.assigneeFilter }), { target: { value: "11" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/board?assigneeUserId=11&phaseId=1")).toBe(true));

    const callsBeforeDrop = calls.filter((c) => c.path === "/api/projects/77/board?assigneeUserId=11&phaseId=1").length;
    const cardItem = screen.getByText("API 설계").closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const targetColumn = screen.getByRole("region", { name: "진행" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(targetColumn);
    fireEvent.drop(targetColumn);

    expect(await screen.findByText("'API 설계'을(를) '진행'(으)로 옮겼습니다.")).toBeTruthy();
    await waitFor(() =>
      expect(calls.filter((c) => c.path === "/api/projects/77/board?assigneeUserId=11&phaseId=1").length).toBeGreaterThan(callsBeforeDrop),
    );
    expect(within(targetColumn).getByText("API 설계")).toBeTruthy();
  });

  it("드래그앤드롭: 서버 오류(500)로 실패하면 오류를 표시하고 카드는 원래 컬럼에 남는다", async () => {
    renderServerWith({
      ...handlers("PM"),
      "PUT /api/projects/77/board/cards/103/column": () => jsonFail(500, "서버 내부 오류"),
    });
    const cardItem = (await screen.findByText("API 설계")).closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const sourceColumn = screen.getByRole("region", { name: "대기" });
    const targetColumn = screen.getByRole("region", { name: "진행" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(targetColumn);
    fireEvent.drop(targetColumn);

    expect((await screen.findByRole("alert")).textContent).toBe(BOARD_TEXT.serverError);
    expect(within(sourceColumn).getByText("API 설계")).toBeTruthy();
    expect(within(targetColumn).queryByText("API 설계")).toBeNull();
  });

  it("드래그앤드롭 경계값: 같은 컬럼에 드롭하거나 이동 권한이 없으면 API를 호출하지 않는다", async () => {
    const { calls } = renderServerWith(handlers("BUSINESS_OWNER", board([card({ assignee: { id: ME, name: "홍길동" } })])));
    const cardItem = (await screen.findByText("API 설계")).closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const targetColumn = screen.getByRole("region", { name: "진행" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(targetColumn);
    fireEvent.drop(targetColumn);

    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("드래그앤드롭 경계값: PM이라도 같은 컬럼에 드롭하면 API를 호출하지 않는다", async () => {
    const { calls } = renderServerWith(handlers("PM"));
    const cardItem = (await screen.findByText("API 설계")).closest("li");
    if (!cardItem) throw new Error("카드 항목을 찾을 수 없다");
    const sameColumn = screen.getByRole("region", { name: "대기" });

    fireEvent.dragStart(cardItem);
    fireEvent.dragOver(sameColumn);
    fireEvent.drop(sameColumn);

    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("칸반 기능이 꺼졌으면(404) 사용할 수 없다고 안내한다", async () => {
    renderServerWith({ ...handlers("PM"), "GET /api/projects/77/board": () => jsonFail(404, "이 프로젝트에서 사용하지 않는 기능입니다") });
    expect(await screen.findByText(BOARD_TEXT.unavailable)).toBeTruthy();
  });

  it("컬럼 관리: 제어 문자가 든 이름은 보내지 않고, 저장하면 서버에 보낸 뒤 보드를 다시 받는다", async () => {
    let boardCalls = 0;
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/board": () => {
        boardCalls += 1;
        return jsonOk(board());
      },
      "PATCH /api/projects/77/board/columns/31": () => jsonOk({ columns: board().columns.map((c) => ({ ...c, cards: undefined, ...(c.id === 31 ? { name: "대기열", labelKey: null } : {}) })) }),
    });
    await screen.findByText("API 설계");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(BOARD_TEXT.manageColumns) }));
    const dialog = screen.getByRole("dialog");
    const nameInput = within(dialog).getByRole("textbox", { name: `${BOARD_COLUMN_TEXT.name}: 대기` });
    // 입력칸은 줄바꿈을 지우므로 탭으로 확인한다
    fireEvent.change(nameInput, { target: { value: `탭${String.fromCharCode(9)}이름` } });
    fireEvent.click(within(dialog).getByRole("button", { name: `${BOARD_COLUMN_TEXT.save}: 대기` }));
    expect(within(dialog).getByRole("alert").textContent).toBe(BOARD_COLUMN_TEXT.nameControl);
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);

    fireEvent.change(nameInput, { target: { value: "대기열" } });
    fireEvent.click(within(dialog).getByRole("button", { name: `${BOARD_COLUMN_TEXT.save}: 대기` }));
    expect(await within(dialog).findByText(BOARD_COLUMN_TEXT.saved)).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ name: "대기열", wipLimit: null });
    await waitFor(() => expect(boardCalls).toBe(2));
  });

  it("컬럼 추가가 409(상한)면 이유를 보여 주고 입력을 남긴다", async () => {
    const { calls } = renderServerWith({ ...handlers("PM"), "POST /api/projects/77/board/columns": () => jsonFail(409, "컬럼은 최대 20개입니다") });
    await screen.findByText("API 설계");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(BOARD_TEXT.manageColumns) }));
    const dialog = screen.getByRole("dialog");
    const nameInput = within(dialog).getByRole("textbox", { name: `${BOARD_COLUMN_TEXT.addTitle} ${BOARD_COLUMN_TEXT.name}` });
    fireEvent.change(nameInput, { target: { value: "QA 대기" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: `${BOARD_COLUMN_TEXT.addTitle} ${BOARD_COLUMN_TEXT.status}` }), { target: { value: "review" } });
    fireEvent.click(within(dialog).getByRole("button", { name: BOARD_COLUMN_TEXT.add }));
    expect(await within(dialog).findByText(BOARD_COLUMN_TEXT.limitExceeded)).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ name: "QA 대기", statusCategory: "REVIEW", wipLimit: null });
    expect((nameInput as HTMLInputElement).value).toBe("QA 대기");
  });

  it("컬럼 관리: 카드가 있거나 상태의 마지막 컬럼은 삭제 버튼이 꺼져 있다", async () => {
    renderServerWith(handlers("PM"));
    await screen.findByText("API 설계");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(BOARD_TEXT.manageColumns) }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: `${BOARD_COLUMN_TEXT.delete}: 대기` })).toHaveProperty("disabled", true);
    expect(within(dialog).getByRole("button", { name: `${BOARD_COLUMN_TEXT.delete}: 완료` })).toHaveProperty("disabled", true);
  });
});

describe("api 모드 업무 상세", () => {
  const taskDetail = (overrides: Record<string, unknown> = {}) => ({
    id: 103, projectId: 77, phaseId: 1, parentTaskId: null, name: "API 설계", description: "설명", taskType: "TASK", priority: "MEDIUM",
    completionCriteria: null, assignee: { id: 11, name: "이개발" }, startDate: "2026-12-01", endDate: "2026-12-05", scheduleDerived: false,
    estimatedEffort: 2, progress: 0, status: "TODO", source: "MANUAL", completedAt: null, boardColumnId: 31, statusChangedAt: null,
    createdBy: { id: 1, name: "김피엠" }, createdAt: "2026-11-21T01:00:00Z", updatedAt: "2026-11-21T01:00:00Z", version: 2, ...overrides,
  });
  const histories = {
    items: [
      {
        id: 51,
        activityType: "CREATED",
        before: null,
        after: { name: "<img src=x onerror=alert(1)>", priority: "HIGH", unknownKey: "v1" },
        actor: { id: 1, name: "김피엠" },
        occurredAt: "2026-11-21T01:00:00Z",
      },
    ],
    nextCursor: null,
    hasNext: false,
  };

  it("카드를 누르면 상세·이력을 보여 주고, 필드 키는 라벨로 매핑하며 사용자 입력은 텍스트로만 그린다", async () => {
    renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/tasks/103": () => jsonOk(taskDetail()),
      "GET /api/projects/77/tasks/103/histories": () => jsonOk(histories),
    });
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    const dialog = await screen.findByRole("dialog");
    // 코멘트 탭이 먼저 열리고, 수행 이력은 탭을 눌러 본다
    fireEvent.click(await within(dialog).findByRole("tab", { name: TASK_DETAIL_TEXT.tabHistories }));
    expect(await within(dialog).findByText(`${TASK_DETAIL_TEXT.fieldName}: <img src=x onerror=alert(1)>`)).toBeTruthy();
    expect(within(dialog).getByText(`${TASK_DETAIL_TEXT.priority}: HIGH`)).toBeTruthy();
    expect(within(dialog).getByText("unknownKey: v1")).toBeTruthy();
    expect(dialog.querySelector("img")).toBeNull();
    expect(within(within(dialog).getByRole("region", { name: TASK_DETAIL_TEXT.histories })).getByText(TASK_DETAIL_TEXT.activityCreated)).toBeTruthy();
  });

  it("PM이 속성을 저장하면 서버 코드로 보내고, 409면 동시 수정 안내 후 다시 받는다", async () => {
    let detailCalls = 0;
    const { calls } = renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/tasks/103": () => {
        detailCalls += 1;
        return jsonOk(taskDetail());
      },
      "GET /api/projects/77/tasks/103/histories": () => jsonOk(histories),
      "PATCH /api/projects/77/tasks/103": () => jsonFail(409, "다른 사용자가 먼저 수정했습니다"),
    });
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    const dialog = await screen.findByRole("dialog");
    const form = await within(dialog).findByRole("form", { name: TASK_DETAIL_TEXT.attributes });
    fireEvent.change(within(form).getByRole("combobox", { name: TASK_DETAIL_TEXT.taskType }), { target: { value: "defect" } });
    fireEvent.change(within(form).getByRole("combobox", { name: TASK_DETAIL_TEXT.priority }), { target: { value: "high" } });
    fireEvent.click(within(form).getByRole("button", { name: TASK_DETAIL_TEXT.save }));
    expect(await within(dialog).findByText(TASK_DETAIL_TEXT.concurrent)).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ taskType: "DEFECT", priority: "HIGH", completionCriteria: null, version: 2 });
    await waitFor(() => expect(detailCalls).toBe(2));
  });

  it("WBS 기능이 꺼진 칸반 프로젝트에서는 PM도 속성을 조회만 하고 카드는 옮길 수 있다(업무 편집은 WBS 기능)", async () => {
    renderServerWith(
      {
        ...handlers("PM"),
        "GET /api/projects/77/tasks/103": () => jsonOk(taskDetail()),
        "GET /api/projects/77/tasks/103/histories": () => jsonOk(histories),
      },
      ["kanban"],
    );
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    expect(await within(await screen.findByRole("dialog")).findByRole("form", { name: TASK_DETAIL_TEXT.attributes })).toBeTruthy();
    expect(screen.queryByRole("button", { name: TASK_DETAIL_TEXT.save })).toBeNull();
    expect(moveSelect("API 설계")).toBeTruthy();
  });

  it("역할별 권한 표를 따른다: 전체로 올린 개발자는 남의 카드도 옮기고, 권한을 못 받으면 보드 대신 오류와 다시 시도", async () => {
    let ok = false;
    renderServerWith({
      ...handlers("DEVELOPER"),
      "GET /api/projects/77/action-permissions": () => (ok ? jsonOk(permissionsDto({ "DEVELOPER:KANBAN_MOVE": "ALL" })) : jsonFail(500, "서버 오류")),
    });
    const retry = await screen.findByRole("button", { name: BOARD_TEXT.retry });
    expect(screen.queryByText("API 설계")).toBeNull();
    ok = true;
    fireEvent.click(retry);
    await screen.findByText("API 설계");
    expect(moveSelect("API 설계")).toBeTruthy();
  });

  it("담당이 아닌 개발자는 속성을 조회만 한다", async () => {
    renderServerWith({
      ...handlers("DEVELOPER"),
      "GET /api/projects/77/tasks/103": () => jsonOk(taskDetail()),
      "GET /api/projects/77/tasks/103/histories": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(TASK_DETAIL_TEXT.readOnly)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: TASK_DETAIL_TEXT.save })).toBeNull();
    fireEvent.click(within(dialog).getByRole("tab", { name: TASK_DETAIL_TEXT.tabHistories }));
    expect(within(dialog).getByText(TASK_DETAIL_TEXT.historiesEmpty)).toBeTruthy();
  });

  it("업무가 지워졌으면(404) 찾을 수 없다고 안내한다", async () => {
    renderServerWith({
      ...handlers("PM"),
      "GET /api/projects/77/tasks/103": () => jsonFail(404, "WBS 작업을 찾을 수 없습니다"),
      "GET /api/projects/77/tasks/103/histories": () => jsonFail(404, "WBS 작업을 찾을 수 없습니다"),
    });
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    expect(await screen.findByText(TASK_DETAIL_TEXT.notFound)).toBeTruthy();
  });
});

describe("데모 모드 칸반 (api 화면 + 데모 API, 2026-11-30 결정)", () => {
  it("데모 프로젝트도 api 칸반 화면으로 데모 업무 카드를 보이고 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/kanban", routes: ROUTES });
    // 데모 저장소의 p1 업무(요구사항 정의, 완료)가 데모 API(05 보드 형식)로 온다
    expect(await screen.findByText("요구사항 정의")).toBeTruthy();
    expect(screen.queryByText(/카드를 드래그하면 WBS와 상태가 함께 변경됩니다/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("api 모드 업무 코멘트·멘션 (FR-TSK-06)", () => {
  const taskDetail = {
    id: 103, projectId: 77, phaseId: 1, parentTaskId: null, name: "API 설계", description: null, taskType: "TASK", priority: "MEDIUM",
    completionCriteria: null, assignee: { id: 11, name: "이개발" }, startDate: "2026-12-01", endDate: "2026-12-05", scheduleDerived: false,
    estimatedEffort: 2, progress: 0, status: "TODO", source: "MANUAL", completedAt: null, boardColumnId: 31, statusChangedAt: null,
    createdBy: { id: 1, name: "김피엠" }, createdAt: "2026-11-21T01:00:00Z", updatedAt: "2026-11-21T01:00:00Z", version: 2,
  };
  const comment = (id: number, authorUserId: number, content: string, mentionUserIds: number[] = [], updatedAt = "2026-12-01T01:00:00Z") => ({
    id, taskId: 103, authorUserId, authorName: authorUserId === ME ? "홍길동" : "이개발", content, mentionUserIds, createdAt: "2026-12-01T01:00:00Z", updatedAt,
  });
  const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor, hasNext: nextCursor !== null });
  const COMMENTS = "/api/projects/77/tasks/103/comments";

  const openTask = async (extra: Parameters<typeof stubFetch>[0], actor = "PM", permissions: Record<string, "ALL" | "OWN" | "NONE"> = {}) => {
    const stub = renderServerWith({
      ...handlers(actor),
      "GET /api/projects/77/action-permissions": () => jsonOk(permissionsDto(permissions)),
      "GET /api/projects/77/tasks/103": () => jsonOk(taskDetail),
      "GET /api/projects/77/tasks/103/histories": () => jsonOk(page([])),
      ...extra,
    });
    fireEvent.click(await screen.findByRole("button", { name: `${BOARD_TEXT.openDetail}: API 설계` }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("tab", { name: TASK_DETAIL_TEXT.tabComments });
    return { ...stub, dialog };
  };
  const input = (dialog: HTMLElement) => within(dialog).getByRole("combobox", { name: TASK_COMMENT_TEXT.inputLabel }) as HTMLTextAreaElement;
  const type = (box: HTMLTextAreaElement, value: string) => fireEvent.change(box, { target: { value } });

  it("코멘트 탭이 먼저 열리고, 본문은 텍스트로만 그리며 멘션된 이름만 강조한다. 수정·삭제는 내 코멘트에만", async () => {
    const { dialog } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([comment(1, 11, "@홍길동 확인 부탁 <img src=x onerror=alert(1)>", [ME]), comment(2, ME, "확인했습니다", [], "2026-12-02T01:00:00Z")])),
    });
    const list = await within(dialog).findByRole("list", { name: TASK_DETAIL_TEXT.tabComments });
    const [theirs, mine] = within(list).getAllByRole("listitem");
    expect(within(theirs).getByText("@홍길동").className).toContain("bg-primary-50");
    expect(dialog.querySelector("img")).toBeNull();
    expect(within(theirs).queryByRole("button", { name: TASK_COMMENT_TEXT.edit })).toBeNull();
    expect(within(mine).getByRole("button", { name: TASK_COMMENT_TEXT.edit })).toBeTruthy();
    expect(within(mine).getByText(`(${TASK_COMMENT_TEXT.edited})`)).toBeTruthy();
  });

  it("@를 치면 나를 뺀 멤버가 뜨고, Enter로 넣은 사람을 mentionUserIds로 보낸다. 등록하면 목록 끝에 붙고 입력창을 비운다", async () => {
    const { dialog, calls } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([])),
      [`POST ${COMMENTS}`]: ({ body }) => jsonOk(comment(9, ME, (body as { content: string }).content, [11])),
    });
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.empty)).toBeTruthy();
    const box = input(dialog);
    type(box, "확인 부탁 @이");
    const options = within(within(dialog).getByRole("listbox", { name: TASK_COMMENT_TEXT.mentionList })).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["이개발"]);
    expect(box.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(box.value).toBe("확인 부탁 @이");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("확인 부탁 @이개발 ");
    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.submit }));
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.created)).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ requestId: expect.any(String), content: "확인 부탁 @이개발", mentionUserIds: [11] });
    expect(within(dialog).getByText("@이개발")).toBeTruthy();
    expect(input(dialog).value).toBe("");
  });

  it("넣은 멘션을 본문에서 지우면 보내지 않고, Esc는 목록만 닫는다(창은 그대로)", async () => {
    const { dialog, calls } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([])),
      [`POST ${COMMENTS}`]: () => jsonOk(comment(9, ME, "멘션 없이", [])),
    });
    const box = input(dialog);
    type(box, "@이");
    fireEvent.keyDown(box, { key: "Enter" });
    type(box, "@이");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    type(box, "멘션 없이");
    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.submit }));
    await within(dialog).findByText(TASK_COMMENT_TEXT.created);
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ requestId: expect.any(String), content: "멘션 없이", mentionUserIds: [] });
  });

  it("빈 본문·4,001자는 보내지 않고 안내한다. 4,000자는 보낸다", async () => {
    const { dialog, calls } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([])),
      [`POST ${COMMENTS}`]: () => jsonOk(comment(9, ME, "가".repeat(4000))),
    });
    const box = input(dialog);
    const submit = () => fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.submit }));
    type(box, "   ");
    submit();
    expect(within(dialog).getByRole("alert").textContent).toBe(TASK_COMMENT_TEXT.required);
    type(box, "가".repeat(4001));
    submit();
    expect(within(dialog).getByRole("alert").textContent).toContain("4,000");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    type(box, "가".repeat(4000));
    submit();
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.created)).toBeTruthy();
  });

  it("서버가 403이면 안내하고 목록을 다시 받는다. 보내는 중에는 버튼을 막는다", async () => {
    let lists = 0;
    let release: () => void = () => undefined;
    const { dialog, calls } = await openTask({
      [`GET ${COMMENTS}`]: () => {
        lists += 1;
        return jsonOk(page([]));
      },
      [`POST ${COMMENTS}`]: () => new Promise<Response>((resolve) => (release = () => resolve(jsonFail(403, "이 행위를 할 권한이 없습니다")))),
    });
    await within(dialog).findByText(TASK_COMMENT_TEXT.empty);
    type(input(dialog), "권한 확인");
    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.submit }));
    const busy = await within(dialog).findByRole("button", { name: TASK_COMMENT_TEXT.submitting });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(busy);
    release();
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.forbidden)).toBeTruthy();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    await waitFor(() => expect(lists).toBe(2));
  });

  it("보내는 중에 창을 닫으면 요청을 취소한다", async () => {
    const { dialog, fetchMock } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([])),
      [`POST ${COMMENTS}`]: () => new Promise<Response>(() => undefined),
    });
    await within(dialog).findByText(TASK_COMMENT_TEXT.empty);
    type(input(dialog), "닫기 전");
    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.submit }));
    await within(dialog).findByRole("button", { name: TASK_COMMENT_TEXT.submitting });
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(postCall?.[1]?.signal?.aborted).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.close }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(postCall?.[1]?.signal?.aborted).toBe(true);
  });

  it("내 코멘트를 고치면 PATCH로 덮어쓰고, 삭제는 한 번 더 확인한 뒤 DELETE한다", async () => {
    const { dialog, calls } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([comment(2, ME, "처음 내용")])),
      [`PATCH ${COMMENTS}/2`]: ({ body }) => jsonOk(comment(2, ME, (body as { content: string }).content, [], "2026-12-03T01:00:00Z")),
      [`DELETE ${COMMENTS}/2`]: () => new Response(null, { status: 204 }),
    });
    const list = await within(dialog).findByRole("list", { name: TASK_DETAIL_TEXT.tabComments });
    fireEvent.click(within(list).getByRole("button", { name: TASK_COMMENT_TEXT.edit }));
    const editor = within(dialog).getByRole("combobox", { name: TASK_COMMENT_TEXT.editLabel }) as HTMLTextAreaElement;
    expect(editor.value).toBe("처음 내용");
    type(editor, "고친 내용");
    fireEvent.click(within(list).getByRole("button", { name: TASK_COMMENT_TEXT.saveEdit }));
    expect(await within(dialog).findByText("고친 내용")).toBeTruthy();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ content: "고친 내용", mentionUserIds: [] });

    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.delete }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    const confirm = within(dialog).getByRole("group", { name: TASK_COMMENT_TEXT.deleteConfirm });
    fireEvent.click(within(confirm).getByRole("button", { name: TASK_COMMENT_TEXT.deleteConfirmButton }));
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.deleted)).toBeTruthy();
    expect(within(dialog).queryByText("고친 내용")).toBeNull();
    expect(within(dialog).getByText(TASK_COMMENT_TEXT.empty)).toBeTruthy();
  });

  it("이미 지워진 코멘트(404)는 안내하고 목록을 다시 받는다", async () => {
    let lists = 0;
    const { dialog } = await openTask({
      [`GET ${COMMENTS}`]: () => {
        lists += 1;
        return jsonOk(page(lists === 1 ? [comment(2, ME, "지울 코멘트")] : []));
      },
      [`DELETE ${COMMENTS}/2`]: () => jsonFail(404, "코멘트를 찾을 수 없습니다"),
    });
    fireEvent.click(await within(dialog).findByRole("button", { name: TASK_COMMENT_TEXT.delete }));
    fireEvent.click(within(dialog).getByRole("button", { name: TASK_COMMENT_TEXT.deleteConfirmButton }));
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.notFound)).toBeTruthy();
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.empty)).toBeTruthy();
  });

  it("더 보기로 다음 페이지를 이어 붙이고(중복 제외), 목록을 못 받으면 다시 시도", async () => {
    let fail = true;
    const { dialog } = await openTask({
      [`GET ${COMMENTS}`]: ({ url }) => {
        if (fail) return jsonFail(500, "서버 오류");
        return jsonOk(url.searchParams.get("cursor") === "1" ? page([comment(1, 11, "첫 코멘트"), comment(2, 11, "둘째 코멘트")]) : page([comment(1, 11, "첫 코멘트")], "1"));
      },
    });
    const retry = await within(dialog).findByRole("button", { name: TASK_COMMENT_TEXT.retry });
    expect(within(dialog).getByText(TASK_COMMENT_TEXT.serverError)).toBeTruthy();
    fail = false;
    fireEvent.click(retry);
    fireEvent.click(await within(dialog).findByRole("button", { name: TASK_COMMENT_TEXT.more }));
    expect(await within(dialog).findByText("둘째 코멘트")).toBeTruthy();
    expect(within(dialog).getAllByText("첫 코멘트")).toHaveLength(1);
    expect(within(dialog).queryByRole("button", { name: TASK_COMMENT_TEXT.more })).toBeNull();
  });

  it("코멘트 작성이 본인 범위인 개발자는 담당이 아닌 업무에 입력창 대신 안내를 본다", async () => {
    const { dialog } = await openTask({ [`GET ${COMMENTS}`]: () => jsonOk(page([])) }, "DEVELOPER", { "DEVELOPER:COMMENT_WRITE": "OWN" });
    expect(await within(dialog).findByText(TASK_COMMENT_TEXT.noPermission)).toBeTruthy();
    expect(within(dialog).queryByRole("combobox", { name: TASK_COMMENT_TEXT.inputLabel })).toBeNull();
  });

  it("수행 이력 탭에서 업무일지 기록을 보여 준다", async () => {
    const { dialog } = await openTask({
      [`GET ${COMMENTS}`]: () => jsonOk(page([])),
      "GET /api/projects/77/tasks/103/histories": () =>
        jsonOk(page([{ id: 60, activityType: "WORKLOG_RECORDED", before: null, after: { worklogTaskId: 7, logDate: "2026-12-02" }, actor: { id: 11, name: "이개발" }, occurredAt: "2026-12-02T09:00:00Z" }])),
    });
    fireEvent.click(within(dialog).getByRole("tab", { name: TASK_DETAIL_TEXT.tabHistories }));
    expect(await within(dialog).findByText(TASK_DETAIL_TEXT.activityWorklogRecorded)).toBeTruthy();
    expect(within(dialog).getByText(`${TASK_DETAIL_TEXT.fieldLogDate}: 2026-12-02`)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: TASK_COMMENT_TEXT.delete })).toBeNull();
  });
});
