// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { MAX_FILE_BYTES } from "@/features/file/utils/projectFileRules";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import ProjectFilesPage from "@/pages/project-detail/files";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { permissionsDto } from "@test/support/actionPermissions";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 정렬 버튼(SCRUM-210): 최신순일 때 누르면 오래된순으로 바뀐다 */
const SORT_TO_OLDEST = formatLabel(PROJECT_FILE_TEXT.sortToggleAria, { current: PROJECT_FILE_TEXT.sortLatest, next: PROJECT_FILE_TEXT.sortOldest });

/** 로그인 사용자(fakeAuth api)는 서버 사용자 5 */
const ME = 5;
const FILES = "/api/projects/77/files";

const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: 2, methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["file"], progress: 0, version: 0,
};

const SeedServerProject = ({ children }: { children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail, phases: [], members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const fileDto = (overrides: Record<string, unknown> = {}) => ({
  id: 10, originalName: "설계서.pdf", contentType: "application/pdf", sizeBytes: 1536, uploaderId: ME, createdAt: "2026-12-01T15:30:00Z", ...overrides,
});
const page = (items: unknown[], nextCursor: string | null = null) => jsonOk({ items, nextCursor, hasNext: nextCursor !== null });
const membersOf = (myActor: string) =>
  page([
    { userId: ME, name: "홍길동", actor: myActor, assignedTaskCount: 0 },
    { userId: 11, name: "이개발", actor: "DEVELOPER", assignedTaskCount: 0 },
  ]);

const ROUTES = [{ path: "/projects/:projectId/files", element: <ProjectFilesPage /> }];
const renderApi = (handlers: Parameters<typeof stubFetch>[0], myActor = "DEVELOPER") => {
  const stub = stubFetch({ "GET /api/projects/77/members": () => membersOf(myActor), ...handlers });
  const view = renderApp({ mode: "api", route: "/projects/77/files", routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });
  return { ...stub, ...view };
};

const named = (template: string, name: string) => formatLabel(template, { name });
const rowOf = (name: string) => within(screen.getByRole("region", { name: PROJECT_FILE_TEXT.listAria })).getByText(name).closest("tr") as HTMLElement;
const pick = (...files: File[]) => fireEvent.change(screen.getByLabelText(PROJECT_FILE_TEXT.uploadInput), { target: { files } });
const uploads = () => within(screen.getByRole("region", { name: PROJECT_FILE_TEXT.uploadsAria }));
const statusOf = (name: string) => uploads().getByText(name).closest("li")?.textContent;
const textFile = (name: string) => new File(["내용"], name, { type: "text/plain" });
const uploadedName = (body: unknown) => ((body as FormData).get("file") as File).name;

let saved: { name: string; blob: Blob }[] = [];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  saved = [];
  // jsdom에는 blob 주소가 없다. 링크를 누를 때의 이름과 내용을 기록한다
  let last: Blob | null = null;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    last = blob;
    return "blob:test";
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    if (last) saved.push({ name: this.download, blob: last });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 프로젝트 파일 (FR-DOC-09, SCRUM-181)", () => {
  it("이름(텍스트로만)·크기·올린 사람·게시일을 보이고, 멤버에서 빠진 사람은 알 수 없는 사용자로 보인다", async () => {
    const name = "<img src=x onerror=alert(1)>.txt";
    const { container } = renderApi({ [`GET ${FILES}`]: () => page([fileDto({ originalName: name }), fileDto({ id: 9, originalName: "옛 파일", uploaderId: 99 })]) });
    await screen.findByText(name);
    expect(container.querySelector("td img")).toBeNull();
    const row = within(rowOf(name));
    expect(row.getByText("1.5kB")).toBeTruthy();
    expect(row.getByText("홍길동")).toBeTruthy();
    // 게시일은 한국 날짜만 보이고, 정확한 시각은 마우스를 올리면(title) 보인다
    expect(row.getByText("2026-12-02").getAttribute("title")).toBe(formatLabel(PROJECT_FILE_TEXT.createdAtTitle, { date: "2026-12-02", time: "00:30" }));
    expect(within(rowOf("옛 파일")).getByText(PROJECT_FILE_TEXT.unknownUploader)).toBeTruthy();
  });

  it("삭제 버튼은 올린 사람에게, PM에게는 모든 파일에 보인다", async () => {
    const files = [fileDto(), fileDto({ id: 9, originalName: "남의 파일", uploaderId: 11 })];
    renderApi({ [`GET ${FILES}`]: () => page(files) });
    await screen.findByText("설계서.pdf");
    expect(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "설계서.pdf") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "남의 파일") })).toBeNull();
    cleanup();

    renderApi({ [`GET ${FILES}`]: () => page(files) }, "PM");
    expect(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "남의 파일") })).toBeTruthy();
  });

  it("멤버가 아니면(403)·기능이 꺼졌으면(404) 이유를 보이고, 서버 오류는 다시 시도할 수 있다", async () => {
    renderApi({ [`GET ${FILES}`]: () => jsonFail(403, "멤버만"), "GET /api/auth/me": () => jsonOk({ mustChangePassword: false }) });
    expect(await screen.findByText(PROJECT_FILE_TEXT.memberOnly)).toBeTruthy();
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.upload })).toBeNull();
    cleanup();

    renderApi({ [`GET ${FILES}`]: () => jsonFail(404, "사용하지 않는 기능") });
    expect(await screen.findByText(PROJECT_FILE_TEXT.unavailable)).toBeTruthy();
    cleanup();

    let attempt = 0;
    renderApi({ [`GET ${FILES}`]: () => (++attempt === 1 ? jsonFail(500, "서버 오류") : page([])) });
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.retry }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.empty)).toBeTruthy();
  });

  it("더 보기는 커서로 이어 받고 겹치는 파일은 한 번만 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: ({ url }) => (url.searchParams.get("cursor") ? page([fileDto(), fileDto({ id: 8, originalName: "마지막" })]) : page([fileDto()], "10")),
    });
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.more }));
    await screen.findByText("마지막");
    expect(screen.getAllByText("설계서.pdf")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.more })).toBeNull();
    expect(calls.some((c) => c.path === `${FILES}?cursor=10`)).toBe(true);
  });

  it("여러 파일을 한 개씩 차례로 multipart로 올리고, 하나가 실패해도 이어서 올린다", async () => {
    let active = 0;
    let maxActive = 0;
    let id = 20;
    const { calls, fetchMock } = renderApi({
      [`GET ${FILES}`]: () => page([]),
      [`POST ${FILES}`]: async ({ body }) => {
        maxActive = Math.max(maxActive, ++active);
        await Promise.resolve();
        active -= 1;
        const name = uploadedName(body);
        return name === "b.txt" ? jsonFail(500, "파일 저장소 처리 중 오류가 발생했습니다") : jsonOk(fileDto({ id: ++id, originalName: name }));
      },
    });
    await screen.findByText(PROJECT_FILE_TEXT.empty);
    pick(textFile("a.txt"), textFile("b.txt"), textFile("c.txt"));
    await waitFor(() => expect(statusOf("c.txt")).toContain(PROJECT_FILE_TEXT.uploaded));
    expect(statusOf("b.txt")).toContain("파일 저장소 처리 중 오류가 발생했습니다");
    expect(maxActive).toBe(1);
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => uploadedName(c.body))).toEqual(["a.txt", "b.txt", "c.txt"]);
    // boundary는 브라우저가 붙이므로 Content-Type을 직접 보내지 않는다
    const init = fetchMock.mock.calls.find(([, options]) => options?.method === "POST")?.[1];
    expect(init?.headers).toEqual({ Accept: "application/json" });
    const rows = screen.getByRole("region", { name: PROJECT_FILE_TEXT.listAria }).querySelectorAll("tbody tr td:first-child p:first-child");
    expect(Array.from(rows, (cell) => cell.textContent)).toEqual(["c.txt", "a.txt"]);

    fireEvent.click(uploads().getByRole("button", { name: PROJECT_FILE_TEXT.close }));
    expect(screen.queryByRole("region", { name: PROJECT_FILE_TEXT.uploadsAria })).toBeNull();
  });

  it("빈 파일과 20MiB 초과 파일은 보내지 않고 이유를 보인다", async () => {
    const { calls } = renderApi({ [`GET ${FILES}`]: () => page([]) });
    await screen.findByText(PROJECT_FILE_TEXT.empty);
    const big = textFile("big.zip");
    Object.defineProperty(big, "size", { value: MAX_FILE_BYTES + 1 });
    pick(new File([], "empty.txt"), big);
    await waitFor(() => expect(statusOf("big.zip")).toContain(formatLabel(PROJECT_FILE_TEXT.tooLarge, { size: "20MB" })));
    expect(statusOf("empty.txt")).toContain(PROJECT_FILE_TEXT.emptyFile);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("올리기를 취소하면 남은 파일을 보내지 않고, 저장됐을 수 있어 목록을 다시 받는다", async () => {
    let listed = 0;
    const { calls, fetchMock } = renderApi({ [`GET ${FILES}`]: () => (++listed === 1 ? page([]) : page([fileDto({ originalName: "서버에 남은 파일" })])) });
    await screen.findByText(PROJECT_FILE_TEXT.empty);
    const base = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) =>
      init?.method === "POST"
        ? new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("취소", "AbortError"))))
        : (base?.(input, init) as Promise<Response>),
    );
    pick(textFile("a.txt"), textFile("b.txt"));
    await waitFor(() => expect(statusOf("a.txt")).toContain(PROJECT_FILE_TEXT.uploading));
    expect(screen.getByRole("button", { name: PROJECT_FILE_TEXT.upload }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(uploads().getByRole("button", { name: PROJECT_FILE_TEXT.cancelUpload }));
    await waitFor(() => expect(statusOf("b.txt")).toContain(PROJECT_FILE_TEXT.cancelled));
    expect(await screen.findByText("서버에 남은 파일")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
    expect(calls.filter((c) => c.method === "GET" && c.path === FILES)).toHaveLength(2);
  });

  it("내려받은 HTML도 실행되지 않게 octet-stream으로 원래 이름에 저장한다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto({ originalName: "page.html" })]),
      [`GET ${FILES}/10/download`]: () => new Response("<script>1</script>", { headers: { "Content-Type": "text/html" } }),
    });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.downloadAria, "page.html") }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].name).toBe("page.html");
    expect(saved[0].blob.type).toBe("application/octet-stream");
    expect(saved[0].blob.size).toBe("<script>1</script>".length);
  });

  it("이미 삭제된 파일을 내려받으면(404) 저장하지 않고 알린 뒤 목록을 맞춘다", async () => {
    let listed = 0;
    renderApi({
      [`GET ${FILES}`]: () => (++listed === 1 ? page([fileDto()]) : page([])),
      [`GET ${FILES}/10/download`]: () => jsonFail(404, "프로젝트 파일을 찾을 수 없습니다"),
    });
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.downloadAria, "설계서.pdf") }));
    expect((await screen.findByRole("alert")).textContent).toContain(named(PROJECT_FILE_TEXT.notFound, "설계서.pdf"));
    expect(await screen.findByText(PROJECT_FILE_TEXT.empty)).toBeTruthy();
    expect(saved).toEqual([]);
  });

  it("삭제는 확인한 뒤에만 보내고, 성공하면 목록에서 뺀다. 403이면 서버 메시지를 보이고 남겨 둔다", async () => {
    let attempt = 0;
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`DELETE ${FILES}/10`]: () => (++attempt === 1 ? jsonFail(403, "파일은 올린 사람 또는 PM만 삭제할 수 있습니다") : jsonOk(null)),
      "GET /api/auth/me": () => jsonOk({ mustChangePassword: false }),
    });
    const openDialog = async () => {
      fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "설계서.pdf") }));
      return within(await screen.findByRole("dialog", { name: PROJECT_FILE_TEXT.deleteTitle }));
    };
    const first = await openDialog();
    expect(first.getByText(PROJECT_FILE_TEXT.deleteBody)).toBeTruthy();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(first.getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect((await screen.findByRole("alert")).textContent).toContain("올린 사람 또는 PM만");
    expect(screen.getByText("설계서.pdf")).toBeTruthy();

    fireEvent.click((await openDialog()).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.deleted, "설계서.pdf"))).toBeTruthy();
    expect(screen.queryByText("설계서.pdf")).toBeNull();
  });
});

describe("api 모드 프로젝트 파일 폴더 (SCRUM-181)", () => {
  const FOLDERS = `${FILES}/folders`;
  const filterBar = () => within(screen.getByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria }));
  const openFolderForm = async () => {
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.createFolder }));
    return screen.getByRole("textbox", { name: PROJECT_FILE_TEXT.folderName }) as HTMLInputElement;
  };

  it("폴더 만들기를 누르면 이름 칸이 열리고, Enter로 만든 폴더가 바로 선택돼 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([]),
      [`POST ${FOLDERS}`]: ({ body }) => jsonOk({ id: 3, name: (body as { name: string }).name, parentId: null }),
    });
    await screen.findByText("설계서.pdf");
    // 폴더가 없으면 폴더 줄을 그리지 않는다
    expect(screen.queryByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria })).toBeNull();
    const input = await openFolderForm();
    expect(input.placeholder).toBe(PROJECT_FILE_TEXT.folderNamePlaceholder);
    const submit = screen.getByRole("button", { name: PROJECT_FILE_TEXT.folderCreateSubmit }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "  회의록 " } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);

    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderCreated, "회의록"))).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ requestId: expect.any(String), name: "회의록" });
    expect(filterBar().getByRole("button", { name: "회의록" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(PROJECT_FILE_TEXT.folderEmpty)).toBeTruthy();
    expect(screen.queryByText("설계서.pdf")).toBeNull();
    expect(screen.queryByRole("textbox", { name: PROJECT_FILE_TEXT.folderName })).toBeNull();
  });

  it("Esc·바깥 클릭·버튼 다시 누르기는 보내지 않고 닫으며, 만들기 실패는 이름을 남긴 채 이유를 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([]),
      [`POST ${FOLDERS}`]: () => jsonFail(400, "폴더 이름에 / 를 쓸 수 없습니다"),
    });
    fireEvent.keyDown(await openFolderForm(), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: PROJECT_FILE_TEXT.folderName })).toBeNull();
    await openFolderForm();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.createFolder }));
    expect(screen.queryByRole("textbox", { name: PROJECT_FILE_TEXT.folderName })).toBeNull();
    await openFolderForm();
    fireEvent.pointerDown(screen.getByText("설계서.pdf"));
    expect(screen.queryByRole("textbox", { name: PROJECT_FILE_TEXT.folderName })).toBeNull();
    expect(calls.some((c) => c.method === "POST")).toBe(false);

    const input = await openFolderForm();
    expect(input.value).toBe("");
    fireEvent.change(input, { target: { value: "a/b" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect((await screen.findByRole("alert")).textContent).toContain("/ 를 쓸 수 없습니다");
    expect((screen.getByRole("textbox", { name: PROJECT_FILE_TEXT.folderName }) as HTMLInputElement).value).toBe("a/b");
  });

  it("폴더는 이름순으로 보이고, 누르면 그 폴더 파일만, 폴더 없음은 폴더 밖 파일만 보인다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto({ folderId: 1 }), fileDto({ id: 9, originalName: "밖 파일" })]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 2, name: "회의록", parentId: null }, { id: 1, name: "설계", parentId: null }]),
    });
    await screen.findByText("밖 파일");
    expect(filterBar().getAllByRole("button").map((button) => button.textContent)).toEqual([PROJECT_FILE_TEXT.folderAll, PROJECT_FILE_TEXT.folderNone, "설계", "회의록"]);
    expect(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(filterBar().getByRole("button", { name: "설계" }));
    expect(screen.getByText("설계서.pdf")).toBeTruthy();
    expect(screen.queryByText("밖 파일")).toBeNull();
    fireEvent.click(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderNone }));
    expect(screen.getByText("밖 파일")).toBeTruthy();
    expect(screen.queryByText("설계서.pdf")).toBeNull();
  });

  it("남은 쪽이 있으면 빈 폴더에 더 보기를 안내하고, 폴더를 보다가 올리면 전체로 돌아가 새 파일이 보인다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto()], "10"),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
      [`POST ${FILES}`]: () => jsonOk(fileDto({ id: 11, originalName: "새 파일.txt" })),
    });
    await screen.findByText("설계서.pdf");
    fireEvent.click(filterBar().getByRole("button", { name: "설계" }));
    expect(screen.getByText(PROJECT_FILE_TEXT.folderEmptyMore)).toBeTruthy();
    expect(screen.getByRole("button", { name: PROJECT_FILE_TEXT.more })).toBeTruthy();

    pick(textFile("새 파일.txt"));
    expect(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }).getAttribute("aria-pressed")).toBe("true");
    expect(await within(screen.getByRole("region", { name: PROJECT_FILE_TEXT.listAria })).findByText("새 파일.txt")).toBeTruthy();
  });

  it("파일 업로드 권한이 없으면 폴더 만들기·올리기 버튼이 없고 폴더 칸을 바꿀 수 없다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
      "GET /api/projects/77/action-permissions": () => jsonOk(permissionsDto({ "DEVELOPER:FILE_UPLOAD": "NONE" })),
    });
    await screen.findByText("설계서.pdf");
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.createFolder })).toBeNull();
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.upload })).toBeNull();
    expect((within(rowOf("설계서.pdf")).getByRole("combobox") as HTMLSelectElement).disabled).toBe(true);
    // 보기만 하는 사람도 폴더로 좁혀 볼 수는 있다
    expect(filterBar().getByRole("button", { name: "설계" })).toBeTruthy();
  });
});

describe("api 모드 프로젝트 파일 폴더 이름 바꾸기·삭제 (SCRUM-208)", () => {
  const FOLDERS = `${FILES}/folders`;
  const filterBar = () => within(screen.getByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria }));
  const openFolder = async (name: string) => {
    await screen.findByText("설계서.pdf");
    fireEvent.click(filterBar().getByRole("button", { name }));
  };

  it("고른 폴더의 이름을 바꾸면 PATCH로 보내고, 폴더 줄과 폴더 칸에 새 이름이 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto({ folderId: 1 })]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
      [`PATCH ${FOLDERS}/1`]: ({ body }) => jsonOk({ id: 1, name: (body as { name: string }).name, parentId: null }),
    });
    await openFolder("설계");
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") }));
    const input = screen.getByRole("textbox", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") }) as HTMLInputElement;
    expect(input.value).toBe("설계");
    fireEvent.change(input, { target: { value: "  " } });
    expect((screen.getByRole("button", { name: PROJECT_FILE_TEXT.folderRenameSubmit }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: " 설계 문서 " } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderRenamed, "설계 문서"))).toBeTruthy();
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ name: "설계 문서" });
    expect(filterBar().getByRole("button", { name: "설계 문서" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(rowOf("설계서.pdf")).getByRole("option", { name: "설계 문서" })).toBeTruthy();
    // 되돌리기는 폴더 만들기에만 있다
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.undo })).toBeNull();
  });

  it("같은 이름은 보내지 않고 닫고, Esc·취소도 보내지 않는다. 이름 규칙 위반(400)은 입력을 남긴 채 이유를 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
      [`PATCH ${FOLDERS}/1`]: () => jsonFail(400, "폴더 이름을 확인해 주세요"),
    });
    await openFolder("설계");
    const renameButton = () => screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") });
    const input = () => screen.getByRole("textbox", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") }) as HTMLInputElement;
    fireEvent.click(renameButton());
    fireEvent.submit(input().closest("form") as HTMLFormElement);
    expect(screen.queryByRole("textbox", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") })).toBeNull();
    fireEvent.click(renameButton());
    fireEvent.keyDown(input(), { key: "Escape" });
    // 닫으면 초점이 이름 바꾸기 버튼으로 돌아온다
    expect(document.activeElement).toBe(renameButton());
    fireEvent.click(renameButton());
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.folderRenameCancel }));
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);

    fireEvent.click(renameButton());
    fireEvent.change(input(), { target: { value: "a/b" } });
    fireEvent.submit(input().closest("form") as HTMLFormElement);
    expect((await screen.findByRole("alert")).textContent).toContain("폴더 이름을 확인해 주세요");
    expect(input().value).toBe("a/b");
  });

  it("폴더 삭제는 확인 창을 거쳐 DELETE로 보내고, 안의 파일은 폴더 없음으로 옮겨 전체 목록에 보인다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto({ folderId: 1 }), fileDto({ id: 11, originalName: "회의록.txt", folderId: 2 })]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }, { id: 2, name: "회의", parentId: null }]),
      [`DELETE ${FOLDERS}/1`]: () => jsonOk(null),
    });
    await openFolder("설계");
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "설계") }));
    const dialog = within(await screen.findByRole("dialog", { name: PROJECT_FILE_TEXT.folderDelete }));
    expect(dialog.getByText(named(PROJECT_FILE_TEXT.folderDeleteLead, "설계"))).toBeTruthy();
    expect(dialog.getByText(PROJECT_FILE_TEXT.folderDeleteBody)).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.folderDeleted, "설계"))).toBeTruthy();
    expect(calls.filter((call) => call.method === "DELETE").map((call) => call.path)).toEqual([`${FOLDERS}/1`]);
    expect(filterBar().queryByRole("button", { name: "설계" })).toBeNull();
    expect(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }).getAttribute("aria-pressed")).toBe("true");
    expect((within(rowOf("설계서.pdf")).getByRole("combobox") as HTMLSelectElement).value).toBe("");
    expect((within(rowOf("회의록.txt")).getByRole("combobox") as HTMLSelectElement).value).toBe("2");
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.undo })).toBeNull();
  });

  it("이미 지워진 폴더(404)는 알리고 폴더·목록을 다시 받는다. 확인 창에서 취소하면 보내지 않는다", async () => {
    let folderCalls = 0;
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk(++folderCalls === 1 ? [{ id: 1, name: "설계", parentId: null }, { id: 2, name: "회의", parentId: null }] : [{ id: 2, name: "회의", parentId: null }]),
      [`DELETE ${FOLDERS}/1`]: () => jsonFail(404, "폴더를 찾을 수 없습니다"),
    });
    await openFolder("설계");
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "설계") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "취소" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "설계") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect((await screen.findByRole("alert")).textContent).toContain(named(PROJECT_FILE_TEXT.folderNotFound, "설계"));
    await waitFor(() => expect(filterBar().queryByRole("button", { name: "설계" })).toBeNull());
    expect(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }).getAttribute("aria-pressed")).toBe("true");
  });

  it("파일 업로드 권한이 없으면 폴더를 골라도 이름 바꾸기·삭제 버튼이 없다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
      "GET /api/projects/77/action-permissions": () => jsonOk(permissionsDto({ "DEVELOPER:FILE_UPLOAD": "NONE" })),
    });
    await openFolder("설계");
    expect(screen.queryByRole("button", { name: named(PROJECT_FILE_TEXT.folderRenameAria, "설계") })).toBeNull();
    expect(screen.queryByRole("button", { name: named(PROJECT_FILE_TEXT.folderDeleteAria, "설계") })).toBeNull();
  });

  it("전체·폴더 없음을 볼 때는 폴더 관리 버튼이 없다", async () => {
    renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`GET ${FOLDERS}`]: () => jsonOk([{ id: 1, name: "설계", parentId: null }]),
    });
    await screen.findByText("설계서.pdf");
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.folderRename })).toBeNull();
    fireEvent.click(filterBar().getByRole("button", { name: PROJECT_FILE_TEXT.folderNone }));
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.folderDelete })).toBeNull();
  });
});

describe("데모 모드 프로젝트 파일 (같은 화면 + 데모 API)", () => {
  it("올린 파일을 그대로 내려받고 지울 수 있으며, 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/files", routes: ROUTES });
    expect(await screen.findByText("업무_분담표.csv")).toBeTruthy();
    pick(textFile("데모.txt"));
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.downloadAria, "데모.txt") }));
    await waitFor(() => expect(saved.map((item) => [item.name, item.blob.size])).toEqual([["데모.txt", textFile("데모.txt").size]]));

    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "데모.txt") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.deleted, "데모.txt"))).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("폴더를 만들고 파일을 옮기면 그 폴더에서 보이며, 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/files", routes: ROUTES });
    expect(await screen.findByText("업무_분담표.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.createFolder }));
    const input = screen.getByRole("textbox", { name: PROJECT_FILE_TEXT.folderName });
    fireEvent.change(input, { target: { value: "데모 폴더" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(await screen.findByText(PROJECT_FILE_TEXT.folderEmpty)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.folderAll }));
    const folderSelect = within(rowOf("업무_분담표.csv")).getByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder });
    const option = within(folderSelect).getByRole("option", { name: "데모 폴더" }) as HTMLOptionElement;
    fireEvent.change(folderSelect, { target: { value: option.value } });
    expect(await screen.findByText(PROJECT_FILE_TEXT.folderMoved)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "데모 폴더" }));
    expect(screen.getByText("업무_분담표.csv")).toBeTruthy();
    expect(screen.queryByText("통합검색_요구사항_초안.txt")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("api 모드 파일 검색·정렬·종류·즐겨찾기 (SCRUM-207)", () => {
  // 검색 추천(size=5) 요청은 목록 요청으로 세지 않는다
  const listCalls = (calls: { method: string; path: string }[]) =>
    calls.filter((call) => call.method === "GET" && call.path.startsWith(FILES) && !call.path.startsWith(`${FILES}/`) && !call.path.includes("size="));
  const lastListQuery = (calls: { method: string; path: string }[]) => {
    const all = listCalls(calls);
    return Object.fromEntries(new URL(all[all.length - 1].path, "http://localhost").searchParams);
  };
  const search = (value: string) => {
    const input = screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel });
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
  };
  const twoFiles = () => page([fileDto(), fileDto({ id: 9, originalName: "예산.xlsx", favorite: true })]);

  it("조건을 서버로 보내고 바뀔 때마다 처음 쪽부터 목록만 다시 받는다(권한·폴더는 다시 받지 않는다)", async () => {
    const { calls } = renderApi({ [`GET ${FILES}`]: ({ url }) => (url.searchParams.get("q") ? page([fileDto()]) : twoFiles()) });
    await screen.findByText("예산.xlsx");

    search("  설계 ");
    await waitFor(() => expect(screen.queryByText("예산.xlsx")).toBeNull());
    expect(lastListQuery(calls)).toEqual({ q: "설계" });

    fireEvent.click(screen.getByRole("button", { name: SORT_TO_OLDEST }));
    await waitFor(() => expect(lastListQuery(calls)).toEqual({ q: "설계", sort: "oldest" }));
    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.typeLabel }), { target: { value: "pdf" } });
    await waitFor(() => expect(lastListQuery(calls)).toEqual({ q: "설계", sort: "oldest", type: "pdf" }));
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    await waitFor(() => expect(lastListQuery(calls)).toEqual({ q: "설계", sort: "oldest", type: "pdf", favorite: "true" }));
    expect(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }).getAttribute("aria-pressed")).toBe("true");

    // 같은 검색어를 다시 보내면 요청하지 않는다
    const before = listCalls(calls).length;
    search("설계");
    expect(listCalls(calls)).toHaveLength(before);
    expect(calls.filter((call) => call.path.startsWith("/api/projects/77/members"))).toHaveLength(1);
    expect(calls.filter((call) => call.path === `${FILES}/folders`)).toHaveLength(1);
  });

  it("검색어를 입력만 하고 정렬을 바꾸면 입력한 검색어도 같이 적용한다", async () => {
    const { calls } = renderApi({ [`GET ${FILES}`]: () => twoFiles() });
    await screen.findByText("예산.xlsx");
    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel }), { target: { value: " 예산 " } });
    fireEvent.click(screen.getByRole("button", { name: SORT_TO_OLDEST }));
    await waitFor(() => expect(lastListQuery(calls)).toEqual({ q: "예산", sort: "oldest" }));
  });

  it("검색창은 100자까지만 받는다", async () => {
    renderApi({ [`GET ${FILES}`]: () => twoFiles() });
    await screen.findByText("예산.xlsx");
    expect(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel }).getAttribute("maxlength")).toBe("100");
  });

  it("조건에 맞는 파일이 없으면 안내와 조건 초기화를 보이고, 초기화하면 처음 목록으로 돌아간다", async () => {
    const { calls } = renderApi({ [`GET ${FILES}`]: ({ url }) => (url.search ? page([]) : twoFiles()) });
    await screen.findByText("예산.xlsx");
    search("없는 파일");
    expect(await screen.findByText(PROJECT_FILE_TEXT.noMatch)).toBeTruthy();
    // 파일이 하나도 없는 공간의 빈 화면과 구분한다
    expect(screen.queryByText(PROJECT_FILE_TEXT.empty)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.resetQuery }));
    expect(await screen.findByText("예산.xlsx")).toBeTruthy();
    expect((screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel }) as HTMLInputElement).value).toBe("");
    expect(lastListQuery(calls)).toEqual({});
  });

  it("파일이 하나도 없으면 검색 도구 없이 빈 화면만 보인다", async () => {
    renderApi({ [`GET ${FILES}`]: () => page([]) });
    expect(await screen.findByText(PROJECT_FILE_TEXT.empty)).toBeTruthy();
    expect(screen.queryByRole("search")).toBeNull();
  });

  it("더 보기는 지금 조건과 커서를 같이 보낸다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: ({ url }) => (url.searchParams.get("cursor") ? page([fileDto({ id: 8, originalName: "설계 부록.pdf" })]) : page([fileDto()], "10.k1")),
    });
    await screen.findByText("설계서.pdf");
    search("설계");
    await waitFor(() => expect(lastListQuery(calls)).toEqual({ q: "설계" }));
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.more }));
    expect(await screen.findByText("설계 부록.pdf")).toBeTruthy();
    expect(lastListQuery(calls)).toEqual({ q: "설계", cursor: "10.k1" });
  });

  it("파일 이름 앞에 종류 아이콘을 두고 화면 낭독기에는 종류 이름을 읽어 준다", async () => {
    renderApi({ [`GET ${FILES}`]: () => page([fileDto(), fileDto({ id: 9, originalName: "예산.xlsx" }), fileDto({ id: 8, originalName: "README" })]) });
    await screen.findByText("예산.xlsx");
    expect(within(rowOf("설계서.pdf")).getByText(PROJECT_FILE_TEXT.typePdf)).toBeTruthy();
    expect(within(rowOf("예산.xlsx")).getByText(PROJECT_FILE_TEXT.typeExcel)).toBeTruthy();
    expect(within(rowOf("README")).getByText(PROJECT_FILE_TEXT.typeOther)).toBeTruthy();
  });

  it("별을 누르면 PUT으로 넣고 다시 누르면 DELETE로 빼며, 응답 전에는 다시 누를 수 없다", async () => {
    let release: (() => void) | null = null;
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`PUT ${FILES}/10/favorite`]: () => new Promise<Response>((resolve) => (release = () => resolve(jsonOk(null)))),
      [`DELETE ${FILES}/10/favorite`]: () => jsonOk(null),
    });
    const star = await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "설계서.pdf") });
    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    fireEvent.click(star);
    expect((star as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(release).not.toBeNull());
    release!();
    await waitFor(() => expect(star.getAttribute("aria-pressed")).toBe("true"));
    expect(screen.getByText(named(PROJECT_FILE_TEXT.favoriteAdded, "설계서.pdf"))).toBeTruthy();
    fireEvent.click(star);
    await waitFor(() => expect(star.getAttribute("aria-pressed")).toBe("false"));
    expect(calls.filter((call) => call.path.endsWith("/favorite")).map((call) => call.method)).toEqual(["PUT", "DELETE"]);
  });

  it("즐겨찾기만 보는 중에 별을 빼면 목록에서 빠진다", async () => {
    renderApi({
      [`GET ${FILES}`]: ({ url }) => (url.searchParams.get("favorite") ? page([fileDto({ id: 9, originalName: "예산.xlsx", favorite: true })]) : twoFiles()),
      [`DELETE ${FILES}/9/favorite`]: () => jsonOk(null),
    });
    await screen.findByText("설계서.pdf");
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    await waitFor(() => expect(screen.queryByText("설계서.pdf")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "예산.xlsx") }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.noMatch)).toBeTruthy();
  });

  it("지워진 파일에 별을 누르면(404) 알리고 목록을 다시 받는다. 서버 오류는 별을 그대로 둔다", async () => {
    let lists = 0;
    renderApi({
      [`GET ${FILES}`]: () => (++lists === 1 ? twoFiles() : page([fileDto({ id: 9, originalName: "예산.xlsx", favorite: true })])),
      [`PUT ${FILES}/10/favorite`]: () => jsonFail(404, "프로젝트 파일을 찾을 수 없습니다"),
      [`DELETE ${FILES}/9/favorite`]: () => jsonFail(500, "서버 오류"),
    });
    await screen.findByText("설계서.pdf");
    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "예산.xlsx") }));
    expect(await screen.findByText("서버 오류")).toBeTruthy();
    expect(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "예산.xlsx") }).getAttribute("aria-pressed")).toBe("true");
    expect(lists).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "설계서.pdf") }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.notFound, "설계서.pdf"))).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("설계서.pdf")).toBeNull());
  });

  it("조건으로 다시 받다 실패하면 오류 화면을 보이고, 다시 시도는 같은 조건으로 받는다", async () => {
    let failed = false;
    const { calls } = renderApi({
      [`GET ${FILES}`]: ({ url }) => {
        if (url.searchParams.get("type") && !failed) {
          failed = true;
          return jsonFail(500, "서버 오류");
        }
        return twoFiles();
      },
    });
    await screen.findByText("예산.xlsx");
    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.typeLabel }), { target: { value: "excel" } });
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.retry }));
    await screen.findByText("예산.xlsx");
    expect(lastListQuery(calls)).toEqual({ type: "excel" });
    expect((screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.typeLabel }) as HTMLSelectElement).value).toBe("excel");
  });
});

describe("데모 모드 파일 검색·즐겨찾기 (SCRUM-207)", () => {
  it("같은 화면에서 별·즐겨찾기만·검색·종류가 데모 API로 동작하고 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/files", routes: ROUTES });
    expect(await screen.findByText("업무_분담표.csv")).toBeTruthy();
    const star = screen.getByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "업무_분담표.csv") });
    fireEvent.click(star);
    await waitFor(() => expect(star.getAttribute("aria-pressed")).toBe("true"));

    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    await waitFor(() => expect(screen.queryByText("통합검색_요구사항_초안.txt")).toBeNull());
    expect(screen.getByText("업무_분담표.csv")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));

    const input = screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.searchLabel });
    fireEvent.change(input, { target: { value: "요구사항" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    await waitFor(() => expect(screen.queryByText("업무_분담표.csv")).toBeNull());
    expect(screen.getByText("통합검색_요구사항_초안.txt")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.typeLabel }), { target: { value: "excel" } });
    expect(await screen.findByText(PROJECT_FILE_TEXT.noMatch)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.resetQuery }));
    expect(await screen.findByText("업무_분담표.csv")).toBeTruthy();
    expect(screen.getByText("통합검색_요구사항_초안.txt")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("성공 알림 스낵바와 되돌리기 (SCRUM-207)", () => {
  it("즐겨찾기 알림은 아래 스낵바로 뜨고, 되돌리기는 반대 요청(DELETE)을 보내 별을 되돌린다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto()]),
      [`PUT ${FILES}/10/favorite`]: () => jsonOk(null),
      [`DELETE ${FILES}/10/favorite`]: () => jsonOk(null),
    });
    const star = await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "설계서.pdf") });
    fireEvent.click(star);
    expect((await screen.findByText(named(PROJECT_FILE_TEXT.favoriteAdded, "설계서.pdf"))).closest("[role=status]")).toBeTruthy();
    // 성공은 위쪽 오류 안내(alert)로 띄우지 않는다
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.undone)).toBeTruthy();
    expect(star.getAttribute("aria-pressed")).toBe("false");
    expect(calls.filter((call) => call.path.endsWith("/favorite")).map((call) => call.method)).toEqual(["PUT", "DELETE"]);
    // 되돌린 뒤 알림에는 되돌리기가 없다
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.undo })).toBeNull();
  });

  it("즐겨찾기만 보는 중에 빼고 되돌리면 지금 조건으로 다시 받아 파일이 돌아온다", async () => {
    let favorite = true;
    renderApi({
      [`GET ${FILES}`]: () => page(favorite ? [fileDto({ favorite: true })] : []),
      [`DELETE ${FILES}/10/favorite`]: () => {
        favorite = false;
        return jsonOk(null);
      },
      [`PUT ${FILES}/10/favorite`]: () => {
        favorite = true;
        return jsonOk(null);
      },
    });
    await screen.findByText("설계서.pdf");
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.favoriteOnly }));
    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.favoriteAria, "설계서.pdf") }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.noMatch)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    expect(await screen.findByText("설계서.pdf")).toBeTruthy();
  });

  it("폴더로 옮긴 뒤 되돌리면 원래 폴더(폴더 없음)로 다시 옮긴다. 되돌리기가 실패하면 오류 안내가 남는다", async () => {
    const { calls } = renderApi({
      [`GET ${FILES}`]: () => page([fileDto({ folderId: null })]),
      [`GET ${FILES}/folders`]: () => jsonOk([{ id: 3, name: "설계", parentId: null }]),
      [`PATCH ${FILES}/10/folder`]: ({ body }) => {
        const folderId = (body as { folderId: number | null }).folderId;
        return folderId === null && calls.filter((call) => call.method === "PATCH").length > 2 ? jsonFail(500, "서버 오류") : jsonOk(fileDto({ folderId }));
      },
    });
    const select = await screen.findByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder });
    fireEvent.change(select, { target: { value: "3" } });
    expect(await screen.findByText(PROJECT_FILE_TEXT.folderMoved)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.undone)).toBeTruthy();
    expect((screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder }) as HTMLSelectElement).value).toBe("");
    expect(calls.filter((call) => call.method === "PATCH").map((call) => (call.body as { folderId: unknown }).folderId)).toEqual([3, null]);

    fireEvent.change(screen.getByRole("combobox", { name: PROJECT_FILE_TEXT.colFolder }), { target: { value: "3" } });
    await waitFor(() => expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(3));
    fireEvent.click(await screen.findByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    expect((await screen.findByRole("alert")).textContent).toContain("서버 오류");
  });

  it("폴더 만들기 알림의 되돌리기는 만든 폴더를 지우고, 파일 삭제 알림에는 되돌리기가 없다", async () => {
    const { calls } = renderApi(
      {
        [`GET ${FILES}`]: () => page([fileDto()]),
        [`POST ${FILES}/folders`]: () => jsonOk({ id: 4, name: "회의", parentId: null }),
        [`DELETE ${FILES}/folders/4`]: () => jsonOk(null),
        [`DELETE ${FILES}/10`]: () => jsonOk(null),
      },
      "PM",
    );
    await screen.findByText("설계서.pdf");
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.createFolder }));
    const input = screen.getByRole("textbox", { name: PROJECT_FILE_TEXT.folderName });
    fireEvent.change(input, { target: { value: "회의" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(await screen.findByText(formatLabel(PROJECT_FILE_TEXT.folderCreated, { name: "회의" }))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    expect(await screen.findByText(PROJECT_FILE_TEXT.undone)).toBeTruthy();
    expect(calls.some((call) => call.method === "DELETE" && call.path === `${FILES}/folders/4`)).toBe(true);
    // 폴더가 하나도 남지 않으면 폴더 줄이 사라지고 전체 목록으로 돌아간다
    expect(screen.queryByRole("group", { name: PROJECT_FILE_TEXT.folderFilterAria })).toBeNull();
    expect(screen.getByText("설계서.pdf")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: named(PROJECT_FILE_TEXT.deleteAria, "설계서.pdf") }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: PROJECT_FILE_TEXT.delete }));
    expect(await screen.findByText(named(PROJECT_FILE_TEXT.deleted, "설계서.pdf"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.undo })).toBeNull();
  });
});
