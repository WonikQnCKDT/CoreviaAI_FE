// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerActionPermissionCard from "@/features/project/components/settings/ServerActionPermissionCard";
import { ACTION_PERMISSION_TEXT as TEXT } from "@/features/project/i18n/actionPermission";
import type { ProjectActor } from "@/features/project/api/projectApi";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 멤버·설정 '역할별 권한' 카드 (FR-PRJ-15) */

const PATH = "/api/projects/77/action-permissions";
type Row = { actor: string; action: string; feature: string | null; pmRequired: boolean; pmOnly: boolean; scope: string };

const row = (actor: string, action: string, feature: string | null, scope: string, flags: Partial<Row> = {}): Row => ({ actor, action, feature, pmRequired: false, pmOnly: false, scope, ...flags });

const ROWS: Row[] = [
  row("PM", "MEMBER_MANAGE", null, "ALL", { pmRequired: true, pmOnly: true }),
  row("DEVELOPER", "MEMBER_MANAGE", null, "NONE", { pmRequired: true, pmOnly: true }),
  row("QA", "MEMBER_MANAGE", null, "NONE", { pmRequired: true, pmOnly: true }),
  row("PM", "WBS_EDIT", "WBS", "ALL", { pmRequired: true }),
  row("DEVELOPER", "WBS_EDIT", "WBS", "OWN", { pmRequired: true }),
  row("QA", "WBS_EDIT", "WBS", "OWN", { pmRequired: true }),
  row("DEVELOPER", "ISSUE_EDIT", "ISSUE", "OWN"),
];

const detail = (actors: string[]) => ({ id: 77, code: "P", name: "프로젝트", pms: [], departments: [], actors, features: ["WBS"], progress: 0, version: 1 });

const withScope = (rows: Row[], actor: string, action: string, scope: string) => rows.map((r) => (r.actor === actor && r.action === action ? { ...r, scope } : r));

const setup = function ({ editable = true, handlers = {}, actors = ["PM", "DEVELOPER"], gateApprover = null }: { editable?: boolean; handlers?: Parameters<typeof stubFetch>[0]; actors?: string[]; gateApprover?: ProjectActor | null } = {}) {
  const stub = stubFetch({ [`GET ${PATH}`]: () => jsonOk(ROWS), "GET /api/projects/77": () => jsonOk(detail(actors)), ...handlers });
  const onSaved = vi.fn();
  const view = render(<ServerActionPermissionCard projectId={77} editable={editable} gateApprover={gateApprover} refreshKey={0} onSaved={onSaved} />);
  const refresh = () => view.rerender(<ServerActionPermissionCard projectId={77} editable={editable} gateApprover={gateApprover} refreshKey={1} onSaved={onSaved} />);
  const becomeApprover = (actor: ProjectActor) => view.rerender(<ServerActionPermissionCard projectId={77} editable={editable} gateApprover={actor} refreshKey={0} onSaved={onSaved} />);
  return { ...stub, onSaved, refresh, becomeApprover };
};

const select = (action: string, actor: string) => screen.findByRole("combobox", { name: formatLabel(TEXT.cellLabel, { action, actor }) }) as Promise<HTMLSelectElement>;
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const patches = (calls: { method: string; body: unknown }[]) => calls.filter(({ method }) => method === "PATCH");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("역할별 권한 카드", () => {
  it("쓰는 역할과 켜진 기능만 보이고, 잠긴 칸은 고를 수 없고 이유를 알려 준다", async () => {
    setup();
    expect((await select("WBS 편집", "개발자")).value).toBe("own");
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByRole("columnheader", { name: "QA" })).toBeNull();
    expect(screen.queryByRole("rowheader", { name: "이슈 등록·수정" })).toBeNull();
    const member = screen.getByRole("rowheader", { name: "멤버 관리" }).closest("tr") as HTMLElement;
    expect(within(member).getByText("PM만 할 수 있는 작업입니다")).toBeTruthy();
    expect(button(TEXT.save).disabled).toBe(true);
  });

  it("게이트 승인 역할의 산출물 승인 권한만 잠근다", async () => {
    const review = [row("DEVELOPER", "DELIVERABLE_REVIEW", "DELIVERABLE", "ALL"), row("QA", "DELIVERABLE_REVIEW", "DELIVERABLE", "ALL")];
    setup({
      actors: ["PM", "DEVELOPER", "QA"],
      gateApprover: "qa",
      handlers: { [`GET ${PATH}`]: () => jsonOk(review), "GET /api/projects/77": () => jsonOk({ ...detail(["PM", "DEVELOPER", "QA"]), features: ["DELIVERABLE"] }) },
    });
    expect((await select("산출물 승인·반려", "개발자")).value).toBe("all");
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByText("게이트 승인 역할이라 바꿀 수 없습니다")).toBeTruthy();
  });

  it("고른 뒤 승인 역할이 되어 잠긴 칸은 서버 값으로 돌아가고 저장할 변경에서 빠진다", async () => {
    const review = [row("DEVELOPER", "DELIVERABLE_REVIEW", "DELIVERABLE", "ALL"), row("QA", "DELIVERABLE_REVIEW", "DELIVERABLE", "ALL")];
    const { becomeApprover } = setup({
      actors: ["PM", "DEVELOPER", "QA"],
      handlers: { [`GET ${PATH}`]: () => jsonOk(review), "GET /api/projects/77": () => jsonOk({ ...detail(["PM", "DEVELOPER", "QA"]), features: ["DELIVERABLE"] }) },
    });
    fireEvent.change(await select("산출물 승인·반려", "QA"), { target: { value: "none" } });
    expect(button(TEXT.save).disabled).toBe(false);
    becomeApprover("qa");
    const cells = within(screen.getByRole("rowheader", { name: "산출물 승인·반려" }).closest("tr") as HTMLElement).getAllByRole("cell");
    expect(cells[cells.length - 1].textContent).toContain("전체");
    expect(button(TEXT.save).disabled).toBe(true);
  });

  it("여러 칸을 바꿔 한 번에 저장하고, 저장 중에는 다시 누를 수 없다", async () => {
    let respond: (response: Response) => void = () => {};
    const { calls, onSaved } = setup({
      actors: ["PM", "DEVELOPER", "QA"],
      handlers: { [`PATCH ${PATH}`]: () => new Promise<Response>((resolve) => (respond = resolve)) },
    });
    fireEvent.change(await select("WBS 편집", "개발자"), { target: { value: "all" } });
    fireEvent.change(await select("WBS 편집", "QA"), { target: { value: "none" } });
    expect(screen.getByText(formatLabel(TEXT.pending, { count: 2 }))).toBeTruthy();
    expect(screen.getAllByRole("img", { name: TEXT.changed })).toHaveLength(2);
    expect(patches(calls)).toHaveLength(0);

    fireEvent.click(button(TEXT.save));
    const saving = await screen.findByRole("button", { name: TEXT.saving });
    fireEvent.click(saving);
    expect((await select("WBS 편집", "개발자")).disabled).toBe(true);
    respond(jsonOk(withScope(withScope(ROWS, "DEVELOPER", "WBS_EDIT", "ALL"), "QA", "WBS_EDIT", "NONE")));

    expect(await screen.findByText(TEXT.saved)).toBeTruthy();
    expect(patches(calls).map(({ body }) => body)).toEqual([
      {
        changes: [
          { actor: "DEVELOPER", action: "WBS_EDIT", scope: "ALL" },
          { actor: "QA", action: "WBS_EDIT", scope: "NONE" },
        ],
      },
    ]);
    expect((await select("WBS 편집", "개발자")).value).toBe("all");
    expect(button(TEXT.save).disabled).toBe(true);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("변경 취소는 서버 값으로 되돌리고, 원래 값으로 다시 고르면 변경으로 세지 않는다", async () => {
    setup();
    const cell = await select("WBS 편집", "개발자");
    fireEvent.change(cell, { target: { value: "none" } });
    fireEvent.click(button(TEXT.cancel));
    expect(cell.value).toBe("own");
    fireEvent.change(cell, { target: { value: "none" } });
    fireEvent.change(cell, { target: { value: "own" } });
    expect(button(TEXT.save).disabled).toBe(true);
  });

  it("서버가 거부하면 이유를 보여 주고 표를 다시 받되 고른 값은 남긴다", async () => {
    const { calls, onSaved } = setup({ handlers: { [`PATCH ${PATH}`]: () => jsonFail(400, "선택할 수 없는 액터입니다") } });
    const cell = await select("WBS 편집", "개발자");
    const before = calls.length;
    fireEvent.change(cell, { target: { value: "all" } });
    fireEvent.click(button(TEXT.save));
    expect(await screen.findByText("선택할 수 없는 액터입니다")).toBeTruthy();
    await waitFor(() => expect(calls.slice(before).filter(({ method }) => method === "GET")).toHaveLength(2));
    expect((await select("WBS 편집", "개발자")).value).toBe("all");
    expect(button(TEXT.save).disabled).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("다른 설정이 바뀌어 다시 받아도 저장하지 않은 변경은 남는다", async () => {
    const { calls, refresh } = setup();
    fireEvent.change(await select("WBS 편집", "개발자"), { target: { value: "all" } });
    refresh();
    await waitFor(() => expect(calls.filter(({ path }) => path === PATH)).toHaveLength(2));
    expect((await select("WBS 편집", "개발자")).value).toBe("all");
  });

  it("PM이 아니면 같은 표를 글자로만 보여 준다", async () => {
    setup({ editable: false });
    const wbs = (await screen.findByRole("rowheader", { name: "WBS 편집" })).closest("tr") as HTMLElement;
    expect(within(wbs).getByText("본인")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(TEXT.readOnlyNote)).toBeTruthy();
  });

  it("불러오지 못하면 다시 시도할 수 있다", async () => {
    let failed = false;
    setup({
      handlers: {
        [`GET ${PATH}`]: () => {
          if (failed) return jsonOk(ROWS);
          failed = true;
          return jsonFail(500, "서버 오류");
        },
      },
    });
    expect(await screen.findByText(TEXT.loadFailed)).toBeTruthy();
    fireEvent.click(button(TEXT.retry));
    expect(await select("WBS 편집", "개발자")).toBeTruthy();
  });

  it("권한이 없으면 빈 안내를 보여 준다", async () => {
    setup({ handlers: { [`GET ${PATH}`]: () => jsonOk([]) } });
    expect(await screen.findByText(TEXT.empty)).toBeTruthy();
  });
});

describe("데모 모드 멤버·설정", () => {
  it("PM이 권한을 바꿔 저장하면 서버 없이 데모 API가 저장한다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/settings", routes: [{ path: "/projects/:projectId/settings", element: <ProjectSettingsPage /> }] });
    fireEvent.change(await select("게시글 작성", "개발자"), { target: { value: "all" } });
    fireEvent.click(button(TEXT.save));
    expect(await screen.findByText(TEXT.saved)).toBeTruthy();
    expect((await select("게시글 작성", "개발자")).value).toBe("all");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
