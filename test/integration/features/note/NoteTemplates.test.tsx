// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import NotesPage from "@/pages/notes/page";
import { NOTE_SECTION_TEXT as S, NOTE_TEMPLATE_TEXT as T, NOTE_TEXT } from "@/features/note/i18n/ko";
import { apiRequest } from "@/shared/api/client";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 노트 템플릿(SCRUM-194, FR-PSN-08). 데모는 데모 템플릿 API, api 모드는 서버 응답 흉내(stubFetch)로 같은 화면을 확인한다.
 * 템플릿은 노트 자리의 탭에서 고르고(새 노트) 작성하며, 고치기·새로 만들기도 노트 자리에서 노트와 같은 편집기로 한다.
 */

const routes = [{ path: "/notes", element: <NotesPage /> }];
const noteNo = (id: string) => toDemoNumber("note", id);
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
/** 왼쪽 패널의 템플릿 구역 */
const side = () => screen.getByRole("region", { name: S.templates });
const tabList = () => screen.getByRole("tablist", { name: NOTE_TEXT.tabsLabel });
const tabNamed = (name: string) => within(tabList()).getByRole("tab", { name });

const renderDemo = async () => {
  renderApp({ mode: "demo", route: `/notes?note=${noteNo("nt-project-1")}`, routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
};
/** 폴더 패널의 템플릿 아이콘: 노트 자리에 "새 노트" 탭(템플릿 고르기)을 연다 */
const openPicker = () => fireEvent.click(screen.getByRole("button", { name: T.open }));
/** 고르기 화면의 묶음(기본 템플릿 등) */
const pickerGroup = (name: string) => screen.getByRole("region", { name });
/** 왼쪽 템플릿 구역을 펼친다(기본 템플릿 묶음은 펼친 채) */
const openSide = () => fireEvent.click(screen.getByRole("button", { name: S.templates }));
const expandGroup = (name: string) => fireEvent.click(within(side()).getByRole("button", { name: formatLabel(S.toggle, { name }) }));
/** 왼쪽 목록에서 템플릿을 골라 노트 자리에 양식을 띄운다 */
const pick = async (name: string) => fireEvent.click(await within(side()).findByRole("button", { name }));
/** 노트 자리에 뜬 양식 미리보기 */
const writerPreview = (name: string) => screen.getByRole("region", { name: formatLabel(T.previewOf, { name }) });
const createButton = () => screen.getByRole("button", { name: T.createNote }) as HTMLButtonElement;
/** 템플릿 편집기(노트 자리) */
const nameInput = () => screen.getByLabelText(T.name) as HTMLInputElement;
const templateEditor = () => (screen.getByLabelText(T.content) as HTMLElement & { editor?: Editor }).editor as Editor;
const saveTemplate = () => fireEvent.click(screen.getByRole("button", { name: T.save }));
/** 물음표에 마우스를 올려 미리보기 상자를 연다(body 바로 아래에 뜬다) */
const hoverPreview = async (container: HTMLElement, name: string) => {
  fireEvent.mouseEnter(within(container).getByRole("button", { name: formatLabel(T.previewOf, { name }) }));
  return waitFor(() => {
    const box = screen.getAllByRole("region", { name: formatLabel(T.previewOf, { name }) }).find((item) => item.parentElement === document.body);
    if (!box) throw new Error("미리보기 상자가 없다");
    return box;
  });
};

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
  it("템플릿 아이콘을 누르면 새 노트 탭에서 템플릿을 고르고, 이 양식으로 작성하면 템플릿 이름으로 노트를 만든다", async () => {
    await renderDemo();
    openPicker();
    expect(tabNamed(T.newNoteTab).getAttribute("aria-selected")).toBe("true");
    const system = pickerGroup(T.tabSystem);
    expect(await within(system).findByRole("button", { name: "빈 노트" })).toBeTruthy();
    expect(within(system).getAllByRole("button", { name: /^(빈 노트|업무일지|회의록|주간 보고서)$/ })).toHaveLength(4);
    expect(screen.queryByText(/고칠 수 없습니다|수정할 수 없습니다|PM만|사용자 지정/)).toBeNull();

    fireEvent.click(within(system).getByRole("button", { name: "회의록" }));
    const preview = writerPreview("회의록");
    expect(preview.textContent).toContain("할 일");
    expect(preview.textContent).not.toContain("{{");
    // 회의록은 업무일지 항목 없이 저장 위치와 작성 버튼만 있다
    expect(screen.queryByLabelText(T.progress)).toBeNull();
    expect(screen.getByLabelText(T.saveLocation)).toBeTruthy();
    fireEvent.click(createButton());
    await waitFor(() => expect(title().value).toBe("회의록"));
    expect(within(tabList()).queryByRole("tab", { name: T.newNoteTab })).toBeNull();
    expect(await screen.findByText(T.toastNoteCreated)).toBeTruthy();
    const notes = (await read<{ items: { id: number; title: string }[] }>("/me/notes?size=100")).items;
    const created = notes.find((note) => note.title === "회의록");
    const saved = await read<{ content: string }>(`/me/notes/${created?.id}`);
    expect(saved.content).toContain("| 2026-11-30 |");
    expect(saved.content).toContain("| 할 일 | 담당 | 기한 |");
  });

  it("왼쪽 템플릿 목록에서 고르면 노트 자리에 양식이 뜨고, 노트 탭을 봤다가 돌아와도 입력이 남으며 탭을 닫을 수 있다", async () => {
    await renderDemo();
    openSide();
    await pick("업무일지");
    expect(writerPreview("업무일지")).toBeTruthy();
    expect(within(side()).getByRole("button", { name: "업무일지" }).getAttribute("aria-current")).toBe("page");
    // 개인 노트와 같은 파란 선택 표시, 상위 제목보다 안쪽 들여쓰기
    expect(within(side()).getByRole("button", { name: "업무일지" }).className).toContain("bg-surface-selected");
    expect(within(side()).getByRole("button", { name: "업무일지" }).className).toContain("pl-[26px]");
    fireEvent.change(screen.getByLabelText(T.durationMinutes), { target: { value: "45" } });

    fireEvent.click(within(tabList()).getAllByRole("tab")[0]);
    expect(screen.getByLabelText(NOTE_TEXT.titleLabel)).toBeTruthy();
    fireEvent.click(tabNamed(T.newNoteTab));
    expect((screen.getByLabelText(T.durationMinutes) as HTMLInputElement).value).toBe("45");

    fireEvent.click(screen.getByRole("button", { name: T.pickOther }));
    expect(await within(pickerGroup(T.tabSystem)).findByRole("button", { name: "회의록" })).toBeTruthy();
    fireEvent.click(within(tabList()).getByRole("button", { name: formatLabel(NOTE_TEXT.closeTab, { name: T.newNoteTab }) }));
    expect(within(tabList()).queryByRole("tab", { name: T.newNoteTab })).toBeNull();
    expect(screen.getByLabelText(NOTE_TEXT.titleLabel)).toBeTruthy();
  });

  it("업무일지: 연결 업무는 선택(기본 연결 안 함), 진척률·소요 시간은 넣어야 만들고 미리보기에 값이 채워진다", async () => {
    await renderDemo();
    openSide();
    await pick("업무일지");
    expect((screen.getByRole("radio", { name: T.linkedTaskNone }) as HTMLInputElement).checked).toBe(true);
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(T.progress), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText(T.durationMinutes), { target: { value: "90" } });
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(T.progress), { target: { value: "100" } });
    fireEvent.click(screen.getByLabelText(T.completed));
    expect(createButton().disabled).toBe(false);
    const box = writerPreview("업무일지");
    expect(box.textContent).toContain("100%");
    expect(box.textContent).toContain("90분");
    expect(box.textContent).not.toContain("{{");
    fireEvent.click(createButton());
    await waitFor(() => expect(title().value).toBe("업무일지"));
  });

  it("고르기 화면의 물음표에 마우스를 올리면 미리보기가 뜨고, {{date}} 같은 원문은 보이지 않는다", async () => {
    await renderDemo();
    openPicker();
    const system = pickerGroup(T.tabSystem);
    await within(system).findByRole("button", { name: "업무일지" });
    const box = await hoverPreview(system, "업무일지");
    expect(box.textContent).toContain("오늘 한 일");
    expect(box.textContent).toMatch(/\d{4}-\d{2}-\d{2} 업무일지/);
    expect(box.textContent).not.toContain("{{");
  });

  it("일반 사용자는 기본 템플릿을 고칠 수 없고(버튼 없음), 내 템플릿은 + 로 만든다", async () => {
    await renderDemo();
    openSide();
    await within(side()).findByRole("button", { name: "회의록" });
    expect(within(side()).queryByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabSystem }) })).toBeNull();
    expect(within(side()).queryByRole("button", { name: formatLabel(T.editOf, { name: "회의록" }) })).toBeNull();
    expect(within(side()).queryByRole("button", { name: formatLabel(T.deleteOf, { name: "회의록" }) })).toBeNull();
    expect(within(side()).getByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabPersonal }) })).toBeTruthy();
  });

  it("기본 템플릿을 고르면 본문은 미리보기로만 보이고 고칠 입력칸이 없다", async () => {
    await renderDemo();
    openSide();
    await pick("회의록");
    expect(writerPreview("회의록")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "회의록 본문" })).toBeNull();
    for (const box of within(writerPreview("회의록")).queryAllByRole("textbox")) expect(box.getAttribute("contenteditable")).toBe("false");
  });

  it("내 템플릿을 노트 자리에서 노트 편집기로 만들고, 고치고, 확인 후 삭제한다", async () => {
    await renderDemo();
    openSide();
    expandGroup(T.tabPersonal);
    expect(await within(side()).findByText(T.empty)).toBeTruthy();

    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabPersonal }) }));
    expect(tabNamed(T.newTemplateTab).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("toolbar", { name: NOTE_TEXT.toolbarLabel })).toBeTruthy();
    saveTemplate();
    expect(screen.getByRole("alert").textContent).toBe(T.nameInvalid);
    fireEvent.change(nameInput(), { target: { value: "일일 점검" } });
    act(() => {
      templateEditor().commands.setContent("## 점검 {{date}}\n\n- 확인", { contentType: "markdown", emitUpdate: true });
    });
    saveTemplate();
    // 저장하면 그 템플릿의 양식 화면으로 넘어가고 왼쪽 목록에도 보인다
    expect(await screen.findByText(T.toastCreated)).toBeTruthy();
    expect(writerPreview("일일 점검").textContent).toMatch(/점검 \d{4}-\d{2}-\d{2}/);
    expect(await within(side()).findByRole("button", { name: "일일 점검" })).toBeTruthy();
    const personal = (await read<{ items: { name: string; content: string }[] }>("/me/note-templates?scope=PERSONAL")).items;
    expect(personal[0].content).toContain("## 점검 {{date}}");

    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.editOf, { name: "일일 점검" }) }));
    expect(tabNamed(formatLabel(T.editTab, { name: "일일 점검" }))).toBeTruthy();
    expect(nameInput().value).toBe("일일 점검");
    fireEvent.change(nameInput(), { target: { value: "일일 점검표" } });
    saveTemplate();
    expect(await within(side()).findByRole("button", { name: "일일 점검표" })).toBeTruthy();
    // 본문을 건드리지 않았으면 원래 Markdown 그대로 저장한다
    const edited = (await read<{ items: { name: string; content: string }[] }>("/me/note-templates?scope=PERSONAL")).items;
    expect(edited[0]).toMatchObject({ name: "일일 점검표", content: personal[0].content });

    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.deleteOf, { name: "일일 점검표" }) }));
    const confirm = screen.getByRole("dialog", { name: T.deleteTitle });
    expect(within(confirm).getByText(formatLabel(T.deleteConfirm, { name: "일일 점검표" }))).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: T.confirmDelete }));
    expect(await within(side()).findByText(T.empty)).toBeTruthy();
    // 지운 템플릿을 띄우던 탭은 닫힌다
    expect(within(tabList()).queryByRole("tab", { name: T.newNoteTab })).toBeNull();
    expect(screen.queryByRole("dialog", { name: T.deleteTitle })).toBeNull();
  });

  it("템플릿 편집을 취소하면 탭이 닫히고 저장하지 않는다", async () => {
    await renderDemo();
    openSide();
    expandGroup(T.tabPersonal);
    fireEvent.click(await within(side()).findByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabPersonal }) }));
    fireEvent.change(nameInput(), { target: { value: "임시" } });
    fireEvent.click(screen.getByRole("button", { name: T.cancel }));
    expect(within(tabList()).queryByRole("tab", { name: T.newTemplateTab })).toBeNull();
    expect((await read<{ items: unknown[] }>("/me/note-templates?scope=PERSONAL")).items).toEqual([]);
  });

  it("저장하지 않은 템플릿 수정이 있으면 다른 템플릿을 열거나 탭을 닫기 전에 버릴지 묻는다", async () => {
    await renderDemo();
    openSide();
    expandGroup(T.tabPersonal);
    fireEvent.click(await within(side()).findByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabPersonal }) }));
    fireEvent.change(nameInput(), { target: { value: "쓰는 중" } });

    await pick("회의록");
    const ask = screen.getByRole("dialog", { name: T.discardTitle });
    fireEvent.click(within(ask).getByRole("button", { name: T.cancel }));
    expect(nameInput().value).toBe("쓰는 중");

    fireEvent.click(within(tabList()).getByRole("button", { name: formatLabel(NOTE_TEXT.closeTab, { name: T.newTemplateTab }) }));
    fireEvent.click(within(screen.getByRole("dialog", { name: T.discardTitle })).getByRole("button", { name: T.discard }));
    expect(within(tabList()).queryByRole("tab", { name: T.newTemplateTab })).toBeNull();

    // 고치지 않았으면 묻지 않는다
    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabPersonal }) }));
    await pick("회의록");
    expect(screen.queryByRole("dialog", { name: T.discardTitle })).toBeNull();
    expect(writerPreview("회의록")).toBeTruthy();
  });

  it("지금 노트를 내 템플릿으로 저장하면(노트는 그대로) 왼쪽 목록에도 보인다", async () => {
    await renderDemo();
    openSide();
    expandGroup(T.tabPersonal);
    expect(await within(side()).findByText(T.empty)).toBeTruthy();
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
    expect(await within(side()).findByRole("button", { name: "회의 양식" })).toBeTruthy();

    const personal = (await read<{ items: { name: string; content: string }[] }>("/me/note-templates?scope=PERSONAL")).items;
    expect(personal.map((item) => item.name)).toEqual(["회의 양식"]);
    expect(personal[0].content.trim().length).toBeGreaterThan(0);
    expect((await read<{ content: string }>(`/me/notes/${noteNo("nt-project-1")}`)).content).toBe(before.content);
  });

  it("프로젝트 템플릿: PM인 프로젝트에만 + 가 있다", async () => {
    await renderDemo();
    openSide();
    expandGroup(T.tabProject);
    expect(await within(side()).findByRole("button", { name: formatLabel(T.newTemplateIn, { name: "사내 업무포털 고도화" }) })).toBeTruthy();
    expect(within(side()).getAllByRole("button", { name: /에 새 템플릿$/ }).length).toBeLessThan(within(side()).getAllByRole("button", { name: /펼치기·접기$/ }).length);
  });

  it("미리보기(노트 자리·고르기 화면)는 템플릿 본문의 HTML·javascript: 링크를 실행하지 않는다", async () => {
    await renderDemo();
    await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "위험", content: '<script>window.__x = 1</script><img src=x onerror="window.__x=1">\n\n[누르기](javascript:alert(1))' } });
    openPicker();
    const personal = pickerGroup(T.tabPersonal);
    await within(personal).findByRole("button", { name: "위험" });
    const safe = async (box: HTMLElement) => {
      await waitFor(() => expect(box.textContent).toContain("누르기"));
      expect(box.querySelector("script, img")).toBeNull();
      expect(box.querySelector('a[href^="javascript"]')).toBeNull();
    };
    await safe(await hoverPreview(personal, "위험"));
    fireEvent.click(within(personal).getByRole("button", { name: "위험" }));
    await safe(writerPreview("위험"));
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
  { id: 2, scope: "SYSTEM", projectId: null, kind: "WORKLOG", name: "업무일지", content: "| {{linkedTask}} | {{progress}} |", updatedAt: "2026-11-01T00:00:00Z" },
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
    // 업무일지의 연결 업무 후보는 프로젝트 이름도 받는다
    "GET /api/projects": () => jsonOk(page([])),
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
  const taskDto = (id: number, title: string, projectId: number, progress: number) => ({
    id, source: "TASK", title, startAt: "2026-12-01T00:00:00Z", endAt: "2099-12-31T00:00:00Z", allDay: true, projectId, taskStatus: "IN_PROGRESS", progress, spentMinutes: 0,
  });

  it("업무일지: 끝나지 않은 내 담당 업무를 프로젝트별로 보여 주고, 고른 업무·진척률·소요 시간을 보낸다(제목·서버 미리보기 요청 없음)", async () => {
    const { calls, unexpected } = apiHandlers({
      "GET /api/projects": () => jsonOk(page([projectDto(8, "인사 개편", 9), projectDto(7, "구매 발주", 5)])),
      "GET /api/projects/8": () => jsonOk({ features: [] }),
      "GET /api/projects/7": () => jsonOk({ features: [] }),
      "GET /api/me/calendar": () => jsonOk({ items: [taskDto(31, "로그인 API", 8, 40), taskDto(32, "발주 화면", 7, 10)], hasNext: false }),
      "POST /api/me/note-templates/2/notes": () => new Response(JSON.stringify({ success: true, response: { ...noteDto, id: 102, title: "업무일지", content: "40%" }, error: null }), { status: 201 }),
      "GET /api/me/notes/102/links": () => jsonOk([]),
    });
    await renderApi();
    openSide();
    await pick("업무일지");
    const group = await screen.findByRole("group", { name: "인사 개편" });
    expect(screen.getByRole("group", { name: "구매 발주" })).toBeTruthy();
    fireEvent.click(within(group).getByRole("radio", { name: /로그인 API/ }));
    // 진척률이 비어 있으면 고른 업무의 진척률로 채운다
    expect((screen.getByLabelText(T.progress) as HTMLInputElement).value).toBe("40");
    fireEvent.change(screen.getByLabelText(T.durationMinutes), { target: { value: "0" } });
    expect(writerPreview("업무일지").textContent).toContain("인사 개편 · 로그인 API");
    fireEvent.click(createButton());
    await waitFor(() => expect(title().value).toBe("업무일지"));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ requestId: expect.any(String), folderId: null, worklogFields: { linkedTask: "인사 개편 · 로그인 API", progress: 40, durationMinutes: 0, completed: false } });
    expect(screen.queryByRole("textbox", { name: "업무일지 본문" })).toBeNull();
    expect(calls.some((call) => call.path.includes("/preview"))).toBe(false);
    expect(unexpected).toEqual([]);
  });

  it("담당 업무를 받지 못해도 연결 없이 업무일지를 만들 수 있다", async () => {
    const { calls } = apiHandlers({
      "GET /api/me/calendar": () => jsonFail(500, "x"),
      "POST /api/me/note-templates/2/notes": () => new Response(JSON.stringify({ success: true, response: { ...noteDto, id: 103, title: "업무일지" }, error: null }), { status: 201 }),
      "GET /api/me/notes/103/links": () => jsonOk([]),
    });
    await renderApi();
    openSide();
    await pick("업무일지");
    expect((await screen.findByText(T.linkedTaskFailed)).getAttribute("role")).toBe("alert");
    fireEvent.change(screen.getByLabelText(T.progress), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(T.durationMinutes), { target: { value: "1440" } });
    fireEvent.click(createButton());
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({ requestId: expect.any(String), folderId: null, worklogFields: { linkedTask: null, progress: 0, durationMinutes: 1440, completed: false } }));
  });

  it("목록을 받지 못하면 왼쪽 구역과 고르기 화면 모두 다시 시도할 수 있다", async () => {
    let fail = true;
    apiHandlers({ "GET /api/me/note-templates": () => (fail ? jsonFail(500, "x") : jsonOk(page(systemDtos))) });
    await renderApi();
    openSide();
    expect(await within(side()).findByText(T.listFailed)).toBeTruthy();
    openPicker();
    const system = pickerGroup(T.tabSystem);
    expect(await within(system).findByText(T.listFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(within(system).getByRole("button", { name: S.retry }));
    expect(await within(system).findByRole("button", { name: "회의록" })).toBeTruthy();
    fireEvent.click(within(side()).getByRole("button", { name: S.retry }));
    expect(await within(side()).findByRole("button", { name: "회의록" })).toBeTruthy();
  });

  it("프로젝트 템플릿은 프로젝트별로 받고, PM인 프로젝트에만 + 가 있으며 PROJECT 범위로 만든다(종류 없이)", async () => {
    const { calls } = apiHandlers({
      "GET /api/projects": () => jsonOk(page([projectDto(8, "인사 개편", 9), projectDto(7, "구매 발주", 5)])),
      "GET /api/me/note-templates": ({ url }) =>
        jsonOk(page(url.search.includes("scope=SYSTEM") ? systemDtos : url.search.includes("projectId=8") ? [{ id: 9, scope: "PROJECT", projectId: 8, kind: "CUSTOM", name: "인사 회의", content: "# 인사", updatedAt: "2026-11-01T00:00:00Z" }] : [])),
      "POST /api/me/note-templates": ({ body }) => jsonOk({ id: 50, scope: "PROJECT", projectId: 7, kind: "CUSTOM", name: (body as { name: string }).name, content: "", updatedAt: "2026-12-05T00:00:00Z" }),
    });
    await renderApi();
    openSide();
    expandGroup(T.tabProject);
    fireEvent.click(await within(side()).findByRole("button", { name: formatLabel(S.toggle, { name: "인사 개편" }) }));
    await pick("인사 회의");
    expect(calls.some((call) => call.path.includes("scope=PROJECT") && call.path.includes("projectId=8"))).toBe(true);
    expect(writerPreview("인사 회의").textContent).toContain("인사");
    // 인사 개편은 PM이 아니다(PM 9), 구매 발주는 PM이다(PM 5 = 로그인 사용자)
    expect(within(side()).queryByRole("button", { name: formatLabel(T.newTemplateIn, { name: "인사 개편" }) })).toBeNull();
    expect(within(side()).queryByRole("button", { name: formatLabel(T.editOf, { name: "인사 회의" }) })).toBeNull();
    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.newTemplateIn, { name: "구매 발주" }) }));
    fireEvent.change(nameInput(), { target: { value: "스프린트 회고" } });
    saveTemplate();
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({ requestId: expect.any(String), scope: "PROJECT", projectId: 7, name: "스프린트 회고", content: "" }));
  });

  it("시스템 관리자는 기본 템플릿을 노트 자리에서 관리 API로 고치고, 새 기본 템플릿은 사용자 지정 종류로 만든다", async () => {
    const { calls } = apiHandlers({
      "PATCH /api/admin/note-templates/3": ({ body }) => jsonOk({ ...systemDtos[0], ...(body as object), updatedAt: "2026-12-05T00:00:00Z" }),
      "POST /api/admin/note-templates": ({ body }) => jsonOk({ id: 60, scope: "SYSTEM", projectId: null, ...(body as object), updatedAt: "2026-12-05T00:00:00Z" }),
    });
    renderApp({ mode: "api", route: "/notes", routes, auth: { account: { userId: 13, loginId: "admin", name: "관리자", systemRole: "admin", mustChangePassword: false } } });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    openSide();
    fireEvent.click(await within(side()).findByRole("button", { name: formatLabel(T.editOf, { name: "회의록" }) }));
    fireEvent.change(nameInput(), { target: { value: "회의록(표준)" } });
    saveTemplate();
    await waitFor(() => expect(calls.find((call) => call.method === "PATCH")).toEqual({ method: "PATCH", path: "/api/admin/note-templates/3", body: { name: "회의록(표준)", content: "# {{title}}" } }));
    // 저장하면 고친 템플릿의 양식 화면으로 넘어간다
    expect(await screen.findByRole("region", { name: formatLabel(T.previewOf, { name: "회의록(표준)" }) })).toBeTruthy();

    fireEvent.click(within(side()).getByRole("button", { name: formatLabel(T.newTemplateIn, { name: T.tabSystem }) }));
    fireEvent.change(nameInput(), { target: { value: "분기 회의" } });
    saveTemplate();
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({ requestId: expect.any(String), kind: "CUSTOM", name: "분기 회의", content: "" }));
  });
});
