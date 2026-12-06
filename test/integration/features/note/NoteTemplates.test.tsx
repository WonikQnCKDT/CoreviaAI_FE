// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import NotesPage from "@/pages/notes/page";
import { NOTE_TEMPLATE_TEXT as T, NOTE_TEXT } from "@/features/note/i18n/ko";
import { apiRequest } from "@/shared/api/client";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 노트 템플릿(SCRUM-194, FR-PSN-08). 데모는 데모 템플릿 API, api 모드는 서버 응답 흉내(stubFetch)로 같은 화면을 확인한다 */

const routes = [{ path: "/notes", element: <NotesPage /> }];
const noteNo = (id: string) => toDemoNumber("note", id);
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
const dialog = () => screen.getByRole("dialog", { name: T.dialogTitle });

const renderDemo = async () => {
  renderApp({ mode: "demo", route: `/notes?note=${noteNo("nt-project-1")}`, routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
};
const openTemplates = () => fireEvent.click(screen.getByRole("button", { name: T.open }));
const pick = async (name: string) => fireEvent.click(await within(dialog()).findByRole("button", { name: new RegExp(`^${name}`) }));
const tab = (name: string) => fireEvent.click(within(dialog()).getByRole("tab", { name }));
const preview = () => within(dialog()).getByRole("region", { name: T.preview });
const createButton = () => within(dialog()).getByRole("button", { name: T.createNote }) as HTMLButtonElement;

const read = async function <T>(path: string): Promise<T> {
  const result = await apiRequest<T>({ path });
  if (result.ok === false) throw new Error(`${path} 실패`);
  return result.data;
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("노트 템플릿 (데모)", () => {
  it("기본 템플릿을 미리보고, 입력한 제목·오늘 날짜가 채워진 새 노트를 만든다", async () => {
    await renderDemo();
    openTemplates();
    expect(await within(dialog()).findByRole("button", { name: /^빈 노트/ })).toBeTruthy();
    expect(within(dialog()).getAllByRole("button", { name: /^(빈 노트|업무일지|회의록|주간 보고서)/ })).toHaveLength(4);
    expect(within(dialog()).queryByRole("button", { name: T.newTemplate })).toBeNull();
    expect(within(dialog()).getByText(T.readOnlySystem)).toBeTruthy();

    await pick("회의록");
    fireEvent.change(within(dialog()).getByLabelText(T.noteTitle), { target: { value: "스프린트 회의" } });
    await waitFor(() => expect(preview().textContent).toContain("스프린트 회의"));
    expect(preview().textContent).toContain("일시: 2026-11-30");
    fireEvent.click(createButton());

    await waitFor(() => expect(title().value).toBe("스프린트 회의"));
    expect(screen.queryByRole("dialog", { name: T.dialogTitle })).toBeNull();
    expect(await screen.findByText(T.toastNoteCreated)).toBeTruthy();
    const notes = (await read<{ items: { id: number; title: string }[] }>("/me/notes?size=100")).items;
    const created = notes.find((note) => note.title === "스프린트 회의");
    const saved = await read<{ content: string }>(`/me/notes/${created?.id}`);
    expect(saved.content).toContain("- 일시: 2026-11-30");
  });

  it("업무일지: 진척률·소요 시간을 넣기 전에는 만들 수 없고, 넣으면 값이 채워진 미리보기로 만든다", async () => {
    await renderDemo();
    openTemplates();
    await pick("업무일지");
    expect(createButton().disabled).toBe(true);
    expect(within(dialog()).getByText(T.previewRaw)).toBeTruthy();
    fireEvent.change(within(dialog()).getByLabelText(T.progress), { target: { value: "101" } });
    fireEvent.change(within(dialog()).getByLabelText(T.durationMinutes), { target: { value: "90" } });
    expect(createButton().disabled).toBe(true);
    fireEvent.change(within(dialog()).getByLabelText(T.progress), { target: { value: "100" } });
    fireEvent.click(within(dialog()).getByLabelText(T.completed));
    await waitFor(() => expect(preview().textContent).toContain("진척률: 100%"));
    expect(preview().textContent).toContain("완료 상태: 완료");
    expect(createButton().disabled).toBe(false);
    fireEvent.click(createButton());
    await waitFor(() => expect(title().value).toBe("업무일지"));
  });

  it("내 템플릿을 만들고, 고치고, 확인 후 삭제한다", async () => {
    await renderDemo();
    openTemplates();
    tab(T.tabPersonal);
    expect(await within(dialog()).findByText(T.empty)).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("button", { name: T.newTemplate }));
    fireEvent.click(within(dialog()).getByRole("button", { name: T.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(T.nameInvalid);
    fireEvent.change(within(dialog()).getByLabelText(T.name), { target: { value: "일일 점검" } });
    fireEvent.change(within(dialog()).getByLabelText(T.content), { target: { value: "# {{title}}\n\n- 확인" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: T.save }));
    expect(await within(dialog()).findByRole("button", { name: /^일일 점검/ })).toBeTruthy();

    fireEvent.click(within(dialog()).getByRole("button", { name: new RegExp(T.edit) }));
    fireEvent.change(within(dialog()).getByLabelText(T.name), { target: { value: "일일 점검표" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: T.save }));
    expect(await within(dialog()).findByRole("button", { name: /^일일 점검표/ })).toBeTruthy();

    fireEvent.click(within(dialog()).getByRole("button", { name: new RegExp(T.delete) }));
    expect(within(dialog()).getByText(formatLabel(T.deleteConfirm, { name: "일일 점검표" }))).toBeTruthy();
    fireEvent.click(within(within(dialog()).getByRole("alert")).getByRole("button", { name: T.confirmDelete }));
    expect(await within(dialog()).findByText(T.empty)).toBeTruthy();
  });

  it("지금 노트를 내 템플릿으로 저장한다(노트는 그대로)", async () => {
    await renderDemo();
    const before = await read<{ content: string }>(`/me/notes/${noteNo("nt-project-1")}`);
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    fireEvent.click(screen.getByRole("button", { name: T.saveAsTemplate }));
    const save = screen.getByRole("dialog", { name: T.saveAsTemplateTitle });
    fireEvent.change(within(save).getByLabelText(T.name), { target: { value: "  " } });
    fireEvent.click(within(save).getByRole("button", { name: T.save }));
    expect(within(save).getByRole("alert").textContent).toBe(T.nameInvalid);
    fireEvent.change(within(save).getByLabelText(T.name), { target: { value: "회의 양식" } });
    fireEvent.click(within(save).getByRole("button", { name: T.save }));
    expect(await screen.findByText(T.toastSavedFromNote)).toBeTruthy();

    const personal = (await read<{ items: { name: string; content: string }[] }>("/me/note-templates?scope=PERSONAL")).items;
    expect(personal.map((item) => item.name)).toEqual(["회의 양식"]);
    expect(personal[0].content.trim().length).toBeGreaterThan(0);
    expect((await read<{ content: string }>(`/me/notes/${noteNo("nt-project-1")}`)).content).toBe(before.content);
  });

  it("프로젝트 템플릿: PM인 프로젝트는 만들 수 있고, PM이 아닌 프로젝트는 읽기만 한다", async () => {
    await renderDemo();
    openTemplates();
    tab(T.tabProject);
    const select = (await within(dialog()).findByLabelText(T.project)) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: String(toDemoNumber("project", "p1")) } });
    expect(await within(dialog()).findByRole("button", { name: T.newTemplate })).toBeTruthy();
    fireEvent.change(select, { target: { value: String(toDemoNumber("project", "p4")) } });
    await waitFor(() => expect(within(dialog()).queryByRole("button", { name: T.newTemplate })).toBeNull());
  });

  it("미리보기는 템플릿 본문의 HTML·javascript: 링크를 실행하지 않는다", async () => {
    await renderDemo();
    await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "위험", content: '<script>window.__x = 1</script><img src=x onerror="window.__x=1">\n\n[누르기](javascript:alert(1))' } });
    openTemplates();
    tab(T.tabPersonal);
    await pick("위험");
    await waitFor(() => expect(preview().textContent).toContain("누르기"));
    expect(preview().querySelector("script, img")).toBeNull();
    expect(preview().querySelector('a[href^="javascript"]')).toBeNull();
    expect((window as { __x?: number }).__x).toBeUndefined();
  });
});

/* ===== api 모드 ===== */

const folderDtos = [
  { id: 1, parentId: null, name: "수신함", sortOrder: 0, defaultFolder: true },
  { id: 2, parentId: null, name: "회의", sortOrder: 1, defaultFolder: false },
];
const noteDto = { id: 101, folderId: 2, title: "주간 회의", content: "## 안건", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z", readOnly: false };
const page = <T,>(items: T[]) => ({ items, nextCursor: null, hasNext: false });
const systemDtos = [
  { id: 3, scope: "SYSTEM", projectId: null, kind: "MEETING", name: "회의록", content: "# {{title}}", updatedAt: "2026-11-01T00:00:00Z" },
  { id: 2, scope: "SYSTEM", projectId: null, kind: "WORKLOG", name: "업무일지", content: "{{progress}}", updatedAt: "2026-11-01T00:00:00Z" },
];
const projectDto = (id: number, name: string, pmId: number) => ({
  id, code: `PRJ-${id}`, name, status: "IN_PROGRESS", template: "IT_PROJECT", methodology: "WATERFALL", visibility: "COMPANY",
  departments: [], pms: [{ id: pmId, name: "PM" }], startDate: null, endDate: null, createdAt: "2026-11-01T00:00:00Z",
});

const apiHandlers = (overrides: Parameters<typeof stubFetch>[0] = {}) =>
  stubFetch({
    "GET /api/me/note-folders": () => jsonOk(folderDtos),
    "GET /api/me/notes": () => jsonOk(page([{ id: 101, folderId: 2, title: "주간 회의", updatedAt: "2026-12-02T00:00:00Z" }])),
    "GET /api/me/notes/101": () => jsonOk(noteDto),
    "GET /api/me/notes/101/links": () => jsonOk([]),
    "GET /api/me/calendar": () => jsonOk(page([])),
    "GET /api/me/events": () => jsonOk({ items: [], page: 0, size: 100, hasNext: false }),
    "GET /api/me/note-templates": ({ url }) => jsonOk(page(url.search.includes("scope=SYSTEM") ? systemDtos : [])),
    // 노트 화면은 지식 허브 목록과 내 등록 요청도 받는다(SCRUM-195)
    "GET /api/knowledge-hub/entries": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    "GET /api/knowledge-hub/company-notes": () => jsonOk([]),
    "GET /api/me/knowledge-hub/registrations": () => jsonOk([]),
    ...overrides,
  });
const renderApi = async () => {
  renderApp({ mode: "api", route: "/notes", routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
};

describe("노트 템플릿 (api 모드)", () => {
  it("서버 미리보기를 보이고, 노트 만들기는 고른 폴더·제목·업무일지 값을 보낸다", async () => {
    const { calls, unexpected } = apiHandlers({
      "GET /api/me/note-templates/2/preview": () => jsonOk({ content: "진척률 40%" }),
      "POST /api/me/note-templates/2/notes": () => new Response(JSON.stringify({ success: true, response: { ...noteDto, id: 102, title: "업무일지", content: "진척률 40%" }, error: null }), { status: 201 }),
      "GET /api/me/notes/102/links": () => jsonOk([]),
    });
    await renderApi();
    openTemplates();
    await pick("업무일지");
    fireEvent.change(within(dialog()).getByLabelText(T.linkedTask), { target: { value: "  로그인 API " } });
    fireEvent.change(within(dialog()).getByLabelText(T.progress), { target: { value: "40" } });
    fireEvent.change(within(dialog()).getByLabelText(T.durationMinutes), { target: { value: "0" } });
    await waitFor(() => expect(preview().textContent).toContain("진척률 40%"));
    const previewCall = calls.find((call) => call.path.startsWith("/api/me/note-templates/2/preview"));
    expect(previewCall?.path).toBe("/api/me/note-templates/2/preview?linkedTask=%EB%A1%9C%EA%B7%B8%EC%9D%B8+API&progress=40&durationMinutes=0&completed=false");
    fireEvent.click(createButton());
    await waitFor(() => expect(title().value).toBe("업무일지"));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ folderId: 2, worklogFields: { linkedTask: "로그인 API", progress: 40, durationMinutes: 0, completed: false } });
    expect(unexpected).toEqual([]);
  });

  it("미리보기를 받지 못하면 서버 내부 내용 없이 안내한다", async () => {
    apiHandlers({ "GET /api/me/note-templates/3/preview": () => jsonFail(500, "NullPointerException") });
    await renderApi();
    openTemplates();
    await pick("회의록");
    expect(await within(preview()).findByText(T.previewFailed)).toBeTruthy();
    expect(preview().textContent).not.toContain("NullPointerException");
  });

  it("목록을 받지 못하면 다시 시도할 수 있다", async () => {
    let fail = true;
    apiHandlers({ "GET /api/me/note-templates": () => (fail ? jsonFail(500, "x") : jsonOk(page(systemDtos))), "GET /api/me/note-templates/3/preview": () => jsonOk({ content: "" }) });
    await renderApi();
    openTemplates();
    expect(await within(dialog()).findByText(T.listFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.retry }));
    expect(await within(dialog()).findByRole("button", { name: /^회의록/ })).toBeTruthy();
  });

  it("프로젝트 템플릿: 내가 PM인 프로젝트에만 만들기 버튼이 있고, 만들면 PROJECT 범위로 보낸다", async () => {
    const { calls } = apiHandlers({
      "GET /api/projects": () => jsonOk(page([projectDto(8, "인사 개편", 9), projectDto(7, "구매 발주", 5)])),
      "POST /api/me/note-templates": ({ body }) => jsonOk({ id: 50, scope: "PROJECT", projectId: 7, kind: "CUSTOM", name: (body as { name: string }).name, content: "", updatedAt: "2026-12-05T00:00:00Z" }),
      "GET /api/me/note-templates/50/preview": () => jsonOk({ content: "" }),
    });
    await renderApi();
    openTemplates();
    tab(T.tabProject);
    const select = (await within(dialog()).findByLabelText(T.project)) as HTMLSelectElement;
    expect(select.value).toBe("8");
    await waitFor(() => expect(calls.some((call) => call.path.includes("scope=PROJECT") && call.path.includes("projectId=8"))).toBe(true));
    expect(within(dialog()).queryByRole("button", { name: T.newTemplate })).toBeNull();
    expect(within(dialog()).queryByText(T.readOnlyProject)).toBeNull();
    fireEvent.change(select, { target: { value: "7" } });
    fireEvent.click(await within(dialog()).findByRole("button", { name: T.newTemplate }));
    fireEvent.change(within(dialog()).getByLabelText(T.name), { target: { value: "스프린트 회고" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: T.save }));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({ scope: "PROJECT", projectId: 7, kind: "CUSTOM", name: "스프린트 회고", content: "" }));
    expect(await within(dialog()).findByRole("button", { name: /^스프린트 회고/ })).toBeTruthy();
  });

  it("시스템 관리자는 기본 템플릿을 관리 API로 고친다. 일반 사용자는 고칠 수 없다", async () => {
    const { calls } = apiHandlers({
      "GET /api/me/note-templates/3/preview": () => jsonOk({ content: "# 회의록" }),
      "PATCH /api/admin/note-templates/3": ({ body }) => jsonOk({ ...systemDtos[0], ...(body as object), updatedAt: "2026-12-05T00:00:00Z" }),
    });
    renderApp({ mode: "api", route: "/notes", routes, auth: { account: { userId: 13, loginId: "admin", name: "관리자", systemRole: "admin", mustChangePassword: false } } });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    openTemplates();
    await pick("회의록");
    expect(within(dialog()).queryByText(T.readOnlySystem)).toBeNull();
    expect(within(dialog()).getByRole("button", { name: T.newTemplate })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("button", { name: new RegExp(T.edit) }));
    fireEvent.change(within(dialog()).getByLabelText(T.name), { target: { value: "회의록(표준)" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: T.save }));
    await waitFor(() => expect(calls.find((call) => call.method === "PATCH")).toEqual({ method: "PATCH", path: "/api/admin/note-templates/3", body: { name: "회의록(표준)", content: "# {{title}}" } }));
    expect(await within(dialog()).findByRole("button", { name: /^회의록\(표준\)/ })).toBeTruthy();
  });
});
