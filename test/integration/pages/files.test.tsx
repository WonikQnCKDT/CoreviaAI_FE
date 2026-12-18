// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FILE_MENU_TEXT, PERSONAL_FILE_TEXT, PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import FilesPage from "@/pages/files/page";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 왼쪽 파일 메뉴(SCRUM-206, 06-4). 로그인 사용자(fakeAuth api)는 서버 사용자 5 */
const ME = 5;
const ROUTES = [{ path: "/files", element: <FilesPage /> }];
const ADMIN = { account: { userId: 13, loginId: "admin", name: "관리자", systemRole: "admin" as const, mustChangePassword: false } };

const page = (items: unknown[], nextCursor: string | null = null) => jsonOk({ items, nextCursor, hasNext: nextCursor !== null });
const personalDto = (overrides: Record<string, unknown> = {}) => ({
  id: 3, originalName: "내 메모.txt", contentType: "text/plain", sizeBytes: 2048, folderId: null, createdAt: "2026-12-01T15:30:00Z", ...overrides,
});
const projectsDto = [
  { projectId: 77, code: "PRT-2026-001", name: "서버 프로젝트", pm: false, canUpload: true },
  { projectId: 78, code: "PRT-2026-002", name: "둘째 프로젝트", pm: true, canUpload: true },
];
const personalHandlers = {
  "GET /api/me/files": () => page([personalDto()]),
  "GET /api/me/files/folders": () => jsonOk([]),
};

const render = (route: string, handlers: Parameters<typeof stubFetch>[0] = {}, auth = {}) => {
  const stub = stubFetch({ "GET /api/me/file-projects": () => jsonOk(projectsDto), ...personalHandlers, ...handlers });
  renderApp({ mode: "api", route, routes: ROUTES, auth });
  return stub;
};
const nav = () => within(screen.getByRole("navigation", { name: FILE_MENU_TEXT.nav }));
const named = (template: string, name: string) => formatLabel(template, { name });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("파일 메뉴 (api 모드)", () => {
  it("처음에는 내 파일을 열고, 올린 사람 열 없이 내려받기·삭제를 보이며 내가 멤버인 프로젝트를 왼쪽에 둔다", async () => {
    const { unexpected } = render("/files");
    const list = within(await screen.findByRole("region", { name: PERSONAL_FILE_TEXT.listAria }));
    expect(list.getByText("내 메모.txt")).toBeTruthy();
    expect(list.queryByText(PROJECT_FILE_TEXT.colUploader)).toBeNull();
    expect(list.getByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "내 메모.txt") })).toBeTruthy();
    expect(nav().getByRole("link", { name: FILE_MENU_TEXT.myFiles }).getAttribute("aria-current")).toBe("page");
    expect(await nav().findByRole("link", { name: "서버 프로젝트" })).toBeTruthy();
    expect(nav().getByRole("link", { name: "둘째 프로젝트" }).getAttribute("href")).toBe("/files?project=78");
    expect(unexpected).toEqual([]);
  });

  it("내 파일 올리기는 /api/me/files로 보내고, 성공하면 목록 맨 앞에 넣는다", async () => {
    const { calls } = render("/files", { "POST /api/me/files": () => jsonOk(personalDto({ id: 4, originalName: "새 파일.txt" })) });
    await screen.findByText("내 메모.txt");
    fireEvent.change(screen.getByLabelText(PROJECT_FILE_TEXT.uploadInput), { target: { files: [new File(["내용"], "새 파일.txt", { type: "text/plain" })] } });
    const list = within(screen.getByRole("region", { name: PERSONAL_FILE_TEXT.listAria }));
    await waitFor(() => expect(list.getAllByRole("row")[1].textContent).toContain("새 파일.txt"));
    const post = calls.find((call) => call.method === "POST");
    expect(post?.path).toBe("/api/me/files");
    expect(((post?.body as FormData).get("file") as File).name).toBe("새 파일.txt");
  });

  it("내 파일을 못 받으면(아직 서버에 없는 API의 404 포함) 프로젝트 문구가 아닌 다시 시도를 보인다", async () => {
    let attempt = 0;
    render("/files", { "GET /api/me/files": () => (++attempt === 1 ? jsonFail(404, "페이지를 찾을 수 없습니다") : page([])) });
    expect(await screen.findByText(PROJECT_FILE_TEXT.loadFailed)).toBeTruthy();
    expect(screen.queryByText(PROJECT_FILE_TEXT.unavailable)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.retry }));
    expect(await screen.findByText(PERSONAL_FILE_TEXT.empty)).toBeTruthy();
  });

  it("?project=번호면 그 프로젝트 파일 화면(올린 사람 포함)을 연다", async () => {
    const { calls } = render("/files?project=77", {
      "GET /api/projects/77/files": () => page([{ ...personalDto({ originalName: "설계서.pdf" }), uploaderId: ME }]),
      "GET /api/projects/77/files/folders": () => jsonOk([]),
      "GET /api/projects/77/members": () => page([{ userId: ME, name: "홍길동", actor: "DEVELOPER", assignedTaskCount: 0 }]),
    });
    const list = within(await screen.findByRole("region", { name: PROJECT_FILE_TEXT.listAria }));
    expect(list.getByText("설계서.pdf")).toBeTruthy();
    expect(list.getByText("홍길동")).toBeTruthy();
    expect((await nav().findByRole("link", { name: "서버 프로젝트" })).getAttribute("aria-current")).toBe("page");
    expect(calls.some((call) => call.path.startsWith("/api/me/files"))).toBe(false);
  });

  it("목록에 없는 프로젝트 번호는 요청하지 않고 볼 수 없다고 알린다. 형식이 틀린 번호는 내 파일로 연다", async () => {
    const { calls } = render("/files?project=999");
    expect(await screen.findByText(FILE_MENU_TEXT.projectMissing)).toBeTruthy();
    expect(calls.some((call) => call.path.startsWith("/api/projects/999"))).toBe(false);
    cleanup();

    render("/files?project=../1");
    expect(await screen.findByRole("region", { name: PERSONAL_FILE_TEXT.listAria })).toBeTruthy();
  });

  it("프로젝트 목록을 못 받아도 내 파일은 쓸 수 있다", async () => {
    render("/files", { "GET /api/me/file-projects": () => jsonFail(500, "서버 오류") });
    expect(await nav().findByText(FILE_MENU_TEXT.projectsFailed)).toBeTruthy();
    expect(await screen.findByText("내 메모.txt")).toBeTruthy();
  });

  it("멤버인 프로젝트가 없으면 비었다고 보인다", async () => {
    render("/files", { "GET /api/me/file-projects": () => jsonOk([]) });
    expect(await nav().findByText(FILE_MENU_TEXT.projectsEmpty)).toBeTruthy();
  });

  it("시스템 관리자는 내 파일만 보고 프로젝트 목록을 요청하지 않는다(?project도 무시)", async () => {
    const { calls } = render("/files?project=77", {}, ADMIN);
    expect(await screen.findByText("내 메모.txt")).toBeTruthy();
    expect(screen.queryByText(FILE_MENU_TEXT.projectFiles)).toBeNull();
    expect(calls.map((call) => call.path).filter((path) => path.includes("project"))).toEqual([]);
  });
});

describe("파일 메뉴 (데모 모드)", () => {
  it("데모 API로 같은 화면을 그린다: 김서연의 개인 파일과 멤버인 프로젝트", async () => {
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    expect(await screen.findByText("개인_업무_메모.txt")).toBeTruthy();
    expect(await nav().findByRole("link", { name: "사내 업무포털 고도화" })).toBeTruthy();
    expect(nav().queryByRole("link", { name: "품질 문서 검색 시스템" })).toBeNull();
  });
});

describe("내 파일 검색·즐겨찾기 (SCRUM-207)", () => {
  it("api 모드: 별은 /api/me/files/{id}/favorite로, 검색어는 q로 보낸다", async () => {
    const { calls } = render("/files", { "PUT /api/me/files/3/favorite": () => jsonOk(null) });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "내 메모.txt") }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT" && call.path === "/api/me/files/3/favorite")).toBe(true));
    const input = screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel });
    fireEvent.change(input, { target: { value: "메모" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    await waitFor(() => expect(calls.some((call) => call.path === `/api/me/files?${new URLSearchParams({ q: "메모" })}`)).toBe(true));
  });

  it("데모 모드: 같은 화면에서 내 파일 즐겨찾기만 보기가 동작하고 게시일은 날짜만 보인다", async () => {
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    const list = within(await screen.findByRole("region", { name: PERSONAL_FILE_TEXT.listAria }));
    expect(list.getByText("2026-12-13").getAttribute("title")).toBe(formatLabel(PROJECT_FILE_TEXT.createdAtTitle, { date: "2026-12-13", time: "09:20" }));
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.noMatch)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.resetQuery }));
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "개인_업무_메모.txt") }));
    await screen.findByText(named(PROJECT_FILE_TEXT.favoriteAdded, "개인_업무_메모.txt"));
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    await waitFor(() => expect(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }).getAttribute("aria-pressed")).toBe("true"));
    expect(await screen.findByText("개인_업무_메모.txt")).toBeTruthy();
    expect(screen.queryByText(PROJECT_FILE_TEXT.noMatch)).toBeNull();
  });
});

describe("내 파일 폴더 이름 바꾸기·삭제 (SCRUM-208)", () => {
  const folderBar = () => within(screen.getByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria }));

  it("api 모드: 이름 바꾸기는 PATCH, 삭제는 DELETE /api/me/files/folders/{id}로 보내고 파일을 폴더 없음으로 옮긴다", async () => {
    const { calls } = render("/files", {
      "GET /api/me/files": () => page([personalDto({ folderId: 7 })]),
      "GET /api/me/files/folders": () => jsonOk([{ id: 7, name: "자료", parentId: null }]),
      "PATCH /api/me/files/folders/7": () => jsonOk({ id: 7, name: "회의 자료", parentId: null }),
      "DELETE /api/me/files/folders/7": () => jsonOk(null),
    });
    await screen.findByText("내 메모.txt");
    fireEvent.click(folderBar().getByRole("button", { name: "자료" }));
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "자료") }));
    const input = screen.getByRole("textbox", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "자료") });
    fireEvent.change(input, { target: { value: "회의 자료" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderRenamed, "회의 자료"))).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")).toMatchObject({ path: "/api/me/files/folders/7", body: { name: "회의 자료" } });

    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "회의 자료") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderDeleted, "회의 자료"))).toBeTruthy();
    expect(calls.find((call) => call.method === "DELETE")?.path).toBe("/api/me/files/folders/7");
    expect(screen.queryByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria })).toBeNull();
    expect((screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder }) as HTMLSelectElement).value).toBe("");
  });

  it("데모 모드: 폴더를 만들고 옮긴 뒤 지우면 파일이 폴더 없음으로 나오고, 새로 그려도 그대로다", async () => {
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    await screen.findByText("개인_업무_메모.txt");
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.createFolder }));
    const input = screen.getByRole("textbox", { name: PROJECT_FILE_TEXT.folderName });
    fireEvent.change(input, { target: { value: "보관" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    await screen.findByText(named(PROJECT_FILE_TEXT.folderCreated, "보관"));
    fireEvent.click(folderBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }));
    const select = (await screen.findByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder })) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: select.querySelector("option:last-child")?.getAttribute("value") } });
    await screen.findByText(PROJECT_FILE_TEXT.folderMoved);
    fireEvent.click(folderBar().getByRole("button", { name: "보관" }));
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "보관") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderDeleted, "보관"))).toBeTruthy();
    expect((screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder }) as HTMLSelectElement).value).toBe("");

    cleanup();
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    await screen.findByText("개인_업무_메모.txt");
    expect(screen.queryByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria })).toBeNull();
  });
});

describe("파일 복사·끌어 놓기 (SCRUM-209)", () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const withLocked = [...projectsDto, { projectId: 79, code: "PRT-2026-003", name: "읽기 전용 프로젝트", pm: false, canUpload: false }];
  const copyHandlers = {
    "GET /api/me/file-projects": () => jsonOk(withLocked),
    "GET /api/projects/77/files/folders": () => jsonOk([]),
    "GET /api/projects/78/files/folders": () => jsonOk([{ id: 21, name: "받은 자료", parentId: null }]),
  };
  /** jsdom에는 DataTransfer가 없어 끌기 값을 담는 최소 모양을 만든다 */
  const dataTransfer = () => {
    const data = new Map<string, string>();
    const types: string[] = [];
    return {
      types,
      setData: (type: string, value: string) => {
        data.set(type, value);
        if (!types.includes(type)) types.push(type);
      },
      getData: (type: string) => data.get(type) ?? "",
      effectAllowed: "",
      dropEffect: "",
    };
  };
  const rowOf = (name: string) => screen.getByText(name).closest("tr") as HTMLElement;
  const dialog = () => within(screen.getByRole("dialog"));
  const targetSelect = () => dialog().getByRole("combobox", { name: PROJECT_FILE_TEXT.copyTarget }) as HTMLSelectElement;
  const optionLabels = (select: HTMLSelectElement) => Array.from(select.options).map((option) => option.textContent);

  it("api 모드: 내 파일에서 복사하면 올릴 수 있는 프로젝트만 고를 수 있고, 고른 프로젝트·폴더의 copies로 보낸다", async () => {
    const { calls } = render("/files", { ...copyHandlers, "POST /api/projects/78/files/copies": () => jsonOk(null) });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.copyAria, "내 메모.txt") }));
    await waitFor(() => expect(optionLabels(targetSelect())).toEqual(["서버 프로젝트", "둘째 프로젝트"]));
    fireEvent.change(targetSelect(), { target: { value: "project-78" } });
    const folderSelect = dialog().getByRole("combobox", { name: PROJECT_FILE_TEXT.copyFolder }) as HTMLSelectElement;
    await waitFor(() => expect(optionLabels(folderSelect)).toEqual([PROJECT_FILE_TEXT.folderNone, "받은 자료"]));
    fireEvent.change(folderSelect, { target: { value: "21" } });
    fireEvent.click(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }));

    expect(await screen.findByText(formatLabel(PROJECT_FILE_TEXT.copied, { name: "내 메모.txt", target: "둘째 프로젝트" }))).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const post = calls.find((call) => call.method === "POST");
    expect(post?.path).toBe("/api/projects/78/files/copies");
    expect(post?.body).toMatchObject({ source: { space: "PERSONAL", fileId: 3 }, folderId: 21 });
    expect((post?.body as { requestId: string }).requestId).toMatch(UUID);
  });

  it("api 모드: 프로젝트 파일은 내 파일과 다른 프로젝트로 보낼 수 있고, 거절되면 창에 이유를 남긴 채 다시 보낼 수 있다", async () => {
    let attempt = 0;
    const { calls } = render("/files?project=77", {
      ...copyHandlers,
      "GET /api/projects/77/files": () => page([{ ...personalDto({ originalName: "설계서.pdf" }), uploaderId: ME }]),
      "GET /api/projects/77/members": () => page([{ userId: ME, name: "홍길동", actor: "DEVELOPER", assignedTaskCount: 0 }]),
      "GET /api/me/files/folders": () => jsonOk([]),
      "POST /api/me/files/copies": () => (++attempt === 1 ? jsonFail(403, "원본을 볼 권한이 없습니다") : jsonOk(null)),
    });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.copyAria, "설계서.pdf") }));
    await waitFor(() => expect(optionLabels(targetSelect())).toEqual([FILE_MENU_TEXT.myFiles, "둘째 프로젝트"]));
    await waitFor(() => expect(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }));
    expect(await dialog().findByRole("alert")).toHaveProperty("textContent", "원본을 볼 권한이 없습니다");
    fireEvent.change(targetSelect(), { target: { value: "project-78" } });
    expect(dialog().queryByRole("alert")).toBeNull();
    fireEvent.change(targetSelect(), { target: { value: "personal" } });
    await waitFor(() => expect(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }));
    expect(await screen.findByText(formatLabel(PROJECT_FILE_TEXT.copied, { name: "설계서.pdf", target: FILE_MENU_TEXT.myFiles }))).toBeTruthy();
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts.map((call) => call.body)).toMatchObject([
      { source: { space: "PROJECT", projectId: 77, fileId: 3 }, folderId: null },
      { source: { space: "PROJECT", projectId: 77, fileId: 3 }, folderId: null },
    ]);
  });

  it("api 모드: 복사할 곳이 없으면 안내하고 복사 버튼을 막는다", async () => {
    render("/files", { "GET /api/me/file-projects": () => jsonOk([{ ...projectsDto[0], canUpload: false }]) });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.copyAria, "내 메모.txt") }));
    expect(await dialog().findByText(PROJECT_FILE_TEXT.copyNoTarget)).toBeTruthy();
    expect(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }).hasAttribute("disabled")).toBe(true);
  });

  it("api 모드: 줄을 왼쪽 프로젝트에 놓으면 그 프로젝트를 고른 복사 창이 열린다. 올릴 수 없는 프로젝트와 지금 보는 곳은 받지 않는다", async () => {
    render("/files", copyHandlers);
    await screen.findByText("내 메모.txt");
    const locked = await nav().findByRole("link", { name: "읽기 전용 프로젝트" });
    const transfer = dataTransfer();
    fireEvent.dragStart(rowOf("내 메모.txt"), { dataTransfer: transfer });
    // preventDefault하지 않은 dragover는 true를 돌려준다(놓을 수 없음)
    expect(fireEvent.dragOver(locked, { dataTransfer: transfer })).toBe(true);
    expect(fireEvent.dragOver(nav().getByRole("link", { name: FILE_MENU_TEXT.myFiles }), { dataTransfer: transfer })).toBe(true);
    fireEvent.drop(locked, { dataTransfer: transfer });
    expect(screen.queryByRole("dialog")).toBeNull();

    const second = nav().getByRole("link", { name: "둘째 프로젝트" });
    expect(fireEvent.dragOver(second, { dataTransfer: transfer })).toBe(false);
    fireEvent.drop(second, { dataTransfer: transfer });
    await waitFor(() => expect(targetSelect().value).toBe("project-78"));
  });

  it("api 모드: 줄을 폴더 칩에 놓으면 그 폴더로 옮기고, 전체 칩과 다른 데서 온 끌기는 받지 않는다", async () => {
    const { calls } = render("/files", {
      "GET /api/me/files/folders": () => jsonOk([{ id: 7, name: "자료", parentId: null }]),
      "PATCH /api/me/files/3/folder": () => jsonOk(personalDto({ folderId: 7 })),
    });
    await screen.findByText("내 메모.txt");
    const chips = within(screen.getByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria }));
    const outside = dataTransfer();
    outside.setData("text/plain", "다른 앱");
    expect(fireEvent.dragOver(chips.getByRole("button", { name: "자료" }), { dataTransfer: outside })).toBe(true);

    const transfer = dataTransfer();
    fireEvent.dragStart(rowOf("내 메모.txt"), { dataTransfer: transfer });
    expect(fireEvent.dragOver(chips.getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }), { dataTransfer: transfer })).toBe(true);
    fireEvent.drop(chips.getByRole("button", { name: "자료" }), { dataTransfer: transfer });
    expect(await screen.findByText(PROJECT_FILE_TEXT.folderMoved)).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")).toMatchObject({ path: "/api/me/files/3/folder", body: { folderId: 7 } });
  });

  it("데모 모드: 내 파일을 프로젝트로 복사하면 그 프로젝트 파일 목록에 나온다", async () => {
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.copyAria, "개인_업무_메모.txt") }));
    await waitFor(() => expect(optionLabels(targetSelect())).toContain("사내 업무포털 고도화"));
    const option = Array.from(targetSelect().options).find((item) => item.textContent === "사내 업무포털 고도화");
    fireEvent.change(targetSelect(), { target: { value: option?.value } });
    await waitFor(() => expect(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(dialog().getByRole("button", { name: PROJECT_FILE_TEXT.copy }));
    expect(await screen.findByText(formatLabel(PROJECT_FILE_TEXT.copied, { name: "개인_업무_메모.txt", target: "사내 업무포털 고도화" }))).toBeTruthy();

    fireEvent.click(nav().getByRole("link", { name: "사내 업무포털 고도화" }));
    const list = within(await screen.findByRole("region", { name: PROJECT_FILE_TEXT.listAria }));
    expect(await list.findByText("개인_업무_메모.txt")).toBeTruthy();
  });
});

describe("파일 도구줄 다듬기 (SCRUM-210)", () => {
  const box = () => screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel }) as HTMLInputElement;
  const toOldest = formatLabel(PROJECT_FILE_TEXT.sortToggleAria, { current: PROJECT_FILE_TEXT.sortLatest, next: PROJECT_FILE_TEXT.sortOldest });
  const toLatest = formatLabel(PROJECT_FILE_TEXT.sortToggleAria, { current: PROJECT_FILE_TEXT.sortOldest, next: PROJECT_FILE_TEXT.sortLatest });
  const suggestCalls = (calls: { path: string }[]) => calls.filter((call) => call.path.startsWith("/api/me/files?") && call.path.includes("size=5"));
  const listCalls = (calls: { method: string; path: string }[]) =>
    calls.filter((call) => call.method === "GET" && call.path.startsWith("/api/me/files") && !call.path.startsWith("/api/me/files/") && !call.path.includes("size="));

  it("api 모드: 문구는 기본 폴더·전체·즐겨찾기이고, 순서는 검색·종류·즐겨찾기·정렬이다", async () => {
    render("/files", { "GET /api/me/files/folders": () => jsonOk([{ id: 7, name: "자료", parentId: null }]) });
    await screen.findByText("내 메모.txt");
    const chips = within(screen.getByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria }));
    expect(chips.getByRole("button", { name: "기본 폴더" })).toBeTruthy();
    const type = screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.typeLabel }) as HTMLSelectElement;
    expect(type.options[0].textContent).toBe("전체");
    const controls = within(screen.getByRole("search", { name: PROJECT_FILE_TEXT.searchAria }));
    const order = [box(), type, controls.getByRole("button", { name: "즐겨찾기" }), controls.getByRole("button", { name: toOldest })];
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryByRole("combobox", { name: PROJECT_FILE_TEXT.sortLabel })).toBeNull();
  });

  it("api 모드: 정렬 버튼은 누를 때마다 오래된순 ↔ 최신순으로 바꿔 다시 받는다", async () => {
    const { calls } = render("/files");
    await screen.findByText("내 메모.txt");
    // 기호는 최신순이면 그대로, 오래된순이면 위아래로 뒤집혀 방향을 보여 준다
    const icon = (name: string) => screen.getByRole("button", { name }).querySelector("i.ri-filter-3-line");
    expect(icon(toOldest)?.classList.contains("-scale-y-100")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: toOldest }));
    await waitFor(() => expect(listCalls(calls).at(-1)?.path).toBe("/api/me/files?sort=oldest"));
    expect(screen.getByRole("button", { name: toLatest }).textContent).toContain(PROJECT_FILE_TEXT.sortOldest);
    expect(icon(toLatest)?.classList.contains("-scale-y-100")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: toLatest }));
    await waitFor(() => expect(listCalls(calls).at(-1)?.path).toBe("/api/me/files"));
    expect(icon(toOldest)?.classList.contains("-scale-y-100")).toBe(false);
  });

  it("api 모드: 입력을 멈추면 맞는 파일 5개를 추천하고, 키보드로 골라 그 이름으로 검색한다", async () => {
    const { calls } = render("/files", {
      "GET /api/me/files": ({ url }) =>
        url.searchParams.get("size") === "5" ? page([personalDto({ id: 8, originalName: "회의 메모.docx" })]) : page([personalDto()]),
    });
    await screen.findByText("내 메모.txt");
    fireEvent.change(box(), { target: { value: "메" } });
    fireEvent.change(box(), { target: { value: "메모" } });
    const list = within(await screen.findByRole("listbox", { name: PROJECT_FILE_TEXT.suggestAria }));
    // 빠르게 친 앞 글자는 보내지 않고 마지막 검색어만 한 번 보낸다
    expect(suggestCalls(calls).map((call) => call.path)).toEqual([`/api/me/files?${new URLSearchParams({ q: "메모", size: "5" })}`]);
    const option = list.getByRole("option", { name: /회의 메모\.docx/ });
    expect(option.querySelector("strong")?.textContent).toBe("메모");
    expect(box().getAttribute("aria-expanded")).toBe("true");

    // 한글 조합 중의 방향키는 추천을 움직이지 않는다
    fireEvent.keyDown(box(), { key: "ArrowDown", isComposing: true });
    expect(option.getAttribute("aria-selected")).toBe("false");
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(option.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(box().getAttribute("aria-activedescendant")).toBe(option.id);
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(box().value).toBe("회의 메모.docx");
    await waitFor(() => expect(listCalls(calls).at(-1)?.path).toBe(`/api/me/files?${new URLSearchParams({ q: "회의 메모.docx" })}`));
  });

  it("api 모드: 추천을 눌러도 검색하고, Esc는 닫기만 한다. 맞는 파일이 없으면 그렇게 알린다", async () => {
    const { calls } = render("/files", {
      "GET /api/me/files": ({ url }) => (url.searchParams.get("q") === "없음" ? page([]) : page([personalDto()])),
    });
    await screen.findByText("내 메모.txt");
    fireEvent.change(box(), { target: { value: "없음" } });
    expect(await screen.findByText(PROJECT_FILE_TEXT.suggestEmpty)).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(listCalls(calls)).toHaveLength(1);

    fireEvent.change(box(), { target: { value: "내 메" } });
    fireEvent.click(await screen.findByRole("option", { name: /내 메모\.txt/ }));
    await waitFor(() => expect(listCalls(calls).at(-1)?.path).toBe(`/api/me/files?${new URLSearchParams({ q: "내 메모.txt" })}`));
  });

  it("api 모드: 추천을 못 받으면 창을 열지 않고, 검색 버튼은 그대로 쓴다", async () => {
    const { calls } = render("/files", {
      "GET /api/me/files": ({ url }) => (url.searchParams.get("size") === "5" ? jsonFail(500, "서버 오류") : page([personalDto()])),
    });
    await screen.findByText("내 메모.txt");
    fireEvent.change(box(), { target: { value: "메모" } });
    await waitFor(() => expect(suggestCalls(calls)).toHaveLength(1));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.submit(box().closest("form") as HTMLFormElement);
    await waitFor(() => expect(listCalls(calls).at(-1)?.path).toBe(`/api/me/files?${new URLSearchParams({ q: "메모" })}`));
  });

  it("끌 때는 줄 전체가 아니라 파일 이름만 담긴 모양을 끌기 이미지로 쓴다", async () => {
    render("/files");
    await screen.findByText("내 메모.txt");
    const setDragImage = vi.fn();
    const data = new Map<string, string>();
    const transfer = { types: [] as string[], setData: (type: string, value: string) => void data.set(type, value), getData: () => "", setDragImage, effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(screen.getByText("내 메모.txt").closest("tr") as HTMLElement, { dataTransfer: transfer });
    expect(setDragImage).toHaveBeenCalledTimes(1);
    const [image] = setDragImage.mock.calls[0] as [HTMLElement];
    expect(image.tagName).toBe("DIV");
    expect(image.textContent).toBe("내 메모.txt");
    expect(image.querySelector("tr, td, button")).toBeNull();
  });

  it("데모 모드: 같은 화면에서 추천과 정렬 버튼이 데모 API로 동작한다", async () => {
    renderApp({ mode: "demo", route: "/files", routes: ROUTES });
    await screen.findByText("개인_업무_메모.txt");
    fireEvent.change(box(), { target: { value: "업무" } });
    fireEvent.click(await screen.findByRole("option", { name: /개인_업무_메모\.txt/ }));
    await waitFor(() => expect(box().value).toBe("개인_업무_메모.txt"));
    expect(await screen.findByText("개인_업무_메모.txt", { selector: "p" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: toOldest }));
    expect(await screen.findByRole("button", { name: toLatest })).toBeTruthy();
    expect(screen.getByText("개인_업무_메모.txt", { selector: "p" })).toBeTruthy();
  });
});
