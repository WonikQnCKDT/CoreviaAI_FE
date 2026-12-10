// @vitest-environment jsdom
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { useLocation } from "react-router-dom";
import NotesPage from "@/pages/notes/page";
import TaskDetailPanel from "@/features/task/components/TaskDetailPanel";
import { NOTE_ASSISTANT_TEXT, NOTE_SECTION_TEXT, NOTE_TEMPLATE_TEXT, NOTE_TEXT, TASK_NOTE_TEXT } from "@/features/note/i18n/ko";
import { NOTES_STORAGE_KEY, readNotesState } from "@/features/note/utils/noteStorage";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest } from "@/shared/api/client";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 개인 노트(SCRUM-178, FR-PSN-05). 데모는 데모 노트 API, api 모드는 서버 응답 흉내(stubFetch)로 같은 화면을 확인한다 */

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};

const routes = [
  { path: "/notes", element: (<><NotesPage /><Where /></>) },
  { path: "/", element: <Where /> },
  { path: "/projects/:projectId/:view", element: <Where /> },
];

const noteNo = (id: string) => toDemoNumber("note", id);
const folderNo = (id: string) => toDemoNumber("noteFolder", id);

/** 기본은 '업무포털 요구사항 정리'을 연다 */
const renderNotes = async function (route = `/notes?note=${noteNo("nt-project-1")}`) {
  const view = renderApp({ mode: "demo", route, routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
  return view;
};
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
const menuOf = (name: string) => fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.itemMenu, { name }) }));
const dialog = () => screen.getByRole("dialog");
/** 왼쪽 "개인" 구역(내 폴더·노트 트리)의 접기 버튼 */
const personalToggle = () => screen.getByRole("button", { name: NOTE_SECTION_TEXT.personal });
const openPersonal = () => {
  if (personalToggle().getAttribute("aria-expanded") === "false") fireEvent.click(personalToggle());
};

/** 데모 API에 저장된 값(화면과 같은 요청으로 읽는다) */
const read = async function <T>(path: string): Promise<T> {
  const result = await apiRequest<T>({ path });
  if (result.ok === false) throw new Error(`${path} 실패`);
  return result.data;
};
interface SavedNote {
  id: number;
  title: string;
  content: string;
  folderId: number;
  tags: string[];
}
const savedNote = (id: string) => read<SavedNote>(`/me/notes/${noteNo(id)}`);
const savedLinks = (id: string) => read<{ targetType: string; targetId: number }[]>(`/me/notes/${noteNo(id)}/links`);
const savedNotes = async () => (await read<{ items: SavedNote[] }>("/me/notes?size=100")).items;
const savedFolders = () => read<{ id: number; name: string; parentId: number | null; defaultFolder: boolean }[]>("/me/note-folders");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  // jsdom에는 글자 위치 계산(getClientRects)이 없어 편집기가 커서로 스크롤할 때 쓰는 값을 비워 둔다
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("노트 화면 (데모)", () => {
  it("최근 수정한 내 노트를 열고, 다른 사람(u2) 노트는 보이지 않는다", async () => {
    await renderNotes("/notes");
    expect(title().value).toBe("12월 주간회의 준비");
    openPersonal();
    expect(screen.getByRole("button", { name: /^프로젝트\s*\d/ })).toBeTruthy();
    expect(screen.queryByText("u2 개인 메모")).toBeNull();
    expect(screen.queryByText("내 메모")).toBeNull();
    expect(screen.getByText(NOTE_TEXT.privateOnly)).toBeTruthy();
  });

  it("개인 구역은 처음에 접혀 있고, 눌러서 펴고 접으며, 새 노트를 만들거나 모두 펼치기를 누르면 펼친다", async () => {
    await renderNotes("/notes");
    expect(personalToggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: /^수신함\s*\d/ })).toBeNull();

    fireEvent.click(personalToggle());
    expect(personalToggle().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /^수신함\s*\d/ })).toBeTruthy();
    fireEvent.click(personalToggle());
    expect(screen.queryByRole("button", { name: /^수신함\s*\d/ })).toBeNull();

    // 최근 노트의 폴더가 펼쳐져 있어 첫 번째는 모두 접기, 두 번째가 모두 펼치기
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.toggleAll }));
    expect(personalToggle().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.toggleAll }));
    expect(personalToggle().getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(personalToggle());

    fireEvent.click(screen.getAllByRole("button", { name: NOTE_TEXT.newNote })[0]);
    await waitFor(() => expect(title().value).toBe(NOTE_TEXT.newNote));
    expect(personalToggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("전체 접기 또는 펼치기는 네 구역과 그 안의 템플릿 묶음·부서 폴더·내 폴더를 모두 접고 편다", async () => {
    await renderNotes("/notes");
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    const section = (name: string) => within(nav).getByRole("button", { name });
    const sections = [NOTE_SECTION_TEXT.templates, NOTE_SECTION_TEXT.hub, NOTE_SECTION_TEXT.projects, NOTE_SECTION_TEXT.personal];
    const department = formatLabel(NOTE_SECTION_TEXT.toggle, { name: "경영지원팀" });
    await within(nav).findByRole("button", { name: department });
    expect(section(NOTE_SECTION_TEXT.hub).getAttribute("aria-expanded")).toBe("true");

    // 지식 허브가 펼쳐져 있어 먼저 모두 접는다
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.toggleAll }));
    expect(sections.map((name) => section(name).getAttribute("aria-expanded"))).toEqual(["false", "false", "false", "false"]);
    expect(within(nav).queryByRole("button", { name: department })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.toggleAll }));
    expect(sections.map((name) => section(name).getAttribute("aria-expanded"))).toEqual(["true", "true", "true", "true"]);
    expect(within(nav).getByRole("button", { name: formatLabel(NOTE_SECTION_TEXT.toggle, { name: NOTE_TEMPLATE_TEXT.tabPersonal }) }).getAttribute("aria-expanded")).toBe("true");
    expect(within(nav).getByRole("button", { name: department }).getAttribute("aria-expanded")).toBe("true");
    // 내 폴더의 하위 폴더까지 펼쳐진다
    expect(row(folderRow("nf-ai"))).toBeTruthy();
  });

  it("주소로 노트를 열면(?note=) 개인 구역을 펼쳐 그 노트를 보인다", async () => {
    await renderNotes();
    expect(personalToggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("폴더 없던 노트는 기본 폴더(수신함)에 들어가고, 수신함은 옮기거나 지울 수 없다", async () => {
    await renderNotes();
    expect(screen.getByRole("button", { name: /^수신함\s*1$/ })).toBeTruthy();
    menuOf("수신함");
    expect(screen.getByRole("button", { name: NOTE_TEXT.rename })).toBeTruthy();
    expect(screen.queryByRole("button", { name: NOTE_TEXT.move })).toBeNull();
    expect(screen.queryByRole("button", { name: NOTE_TEXT.delete })).toBeNull();
  });

  it("주소의 노트: 다른 사람 노트·모르는 값이면 최근 노트를, 예전 문자열 ID(nt-…)는 그 노트를 연다", async () => {
    const first = await renderNotes(`/notes?note=${noteNo("nt-u2-1")}`);
    expect(title().value).toBe("12월 주간회의 준비");
    first.unmount();
    const second = await renderNotes("/notes?note=<script>");
    expect(title().value).toBe("12월 주간회의 준비");
    second.unmount();
    await renderNotes("/notes?note=nt-mentor-1");
    expect(title().value).toBe("2차 멘토링 정리");
  });

  it("폴더 만들기: 빈 이름·101자는 막고, 만든 폴더는 서버(데모 API)에 저장된다", async () => {
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.newFolder }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(NOTE_TEXT.folderNameEmpty);
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.folderName), { target: { value: "가".repeat(101) } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(NOTE_TEXT.folderNameTooLong);
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.folderName), { target: { value: "회의" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(await screen.findByRole("button", { name: /^회의\s*0$/ })).toBeTruthy();
    expect((await savedFolders()).some((folder) => folder.name === "회의")).toBe(true);
  });

  it("노트 이름 변경(빈 이름은 막음)·이동(최상위 없음)·삭제를 메뉴로 한다", async () => {
    await renderNotes();
    menuOf("화면 목록과 우선순위");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.rename }));
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.noteName), { target: { value: "  " } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(NOTE_TEXT.noteNameEmpty);
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.noteName), { target: { value: "점검 주기" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    await waitFor(async () => expect((await savedNote("nt-project-2")).title).toBe("점검 주기"));

    menuOf("점검 주기");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.move }));
    expect(within(dialog()).queryByRole("radio", { name: NOTE_TEXT.rootFolder })).toBeNull();
    fireEvent.click(within(dialog()).getByRole("radio", { name: "멘토링" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmMove }));
    await waitFor(async () => expect((await savedNote("nt-project-2")).folderId).toBe(folderNo("nf-mentor")));

    menuOf("업무포털 요구사항 정리");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.delete }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    await waitFor(() => expect(screen.queryByRole("tab", { name: "업무포털 요구사항 정리" })).toBeNull());
    expect((await savedNotes()).some((note) => note.id === noteNo("nt-project-1"))).toBe(false);
  });

  it("폴더는 자기 하위 폴더로 옮길 수 없고, 안에 노트가 있으면 지우지 않고 서버 안내를 보인다", async () => {
    await renderNotes();
    menuOf("프로젝트");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.move }));
    expect(within(dialog()).queryByRole("radio", { name: /AI 업무 관리/ })).toBeNull();
    expect(within(dialog()).getByRole("radio", { name: NOTE_TEXT.rootFolder })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.cancel }));

    menuOf("프로젝트");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.delete }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    expect(await screen.findByText(DEMO_TEXT.noteFolderNotEmpty)).toBeTruthy();
    expect((await savedFolders()).some((folder) => folder.id === folderNo("nf-project"))).toBe(true);
  });

  it("새 노트는 '새 노트' 제목으로 고른 폴더에 만들고, 제목을 고치면 잠시 뒤 저장된다", async () => {
    await renderNotes();
    fireEvent.click(screen.getAllByRole("button", { name: NOTE_TEXT.newNote })[0]);
    await waitFor(() => expect(title().value).toBe(NOTE_TEXT.newNote));
    const created = (await savedNotes()).find((note) => note.title === NOTE_TEXT.newNote);
    expect(created?.folderId).toBe(folderNo("nf-project"));
    fireEvent.change(title(), { target: { value: "새 메모" } });
    expect(screen.getByText(NOTE_TEXT.saving)).toBeTruthy();
    await waitFor(async () => expect((await savedNotes()).some((note) => note.title === "새 메모")).toBe(true));
    expect(screen.getByText(NOTE_TEXT.saved)).toBeTruthy();
  });

  it("제목을 비우면 보내지 않는다(서버 제목은 그대로)", async () => {
    await renderNotes();
    fireEvent.change(title(), { target: { value: "" } });
    await waitFor(() => expect(screen.getByText(NOTE_TEXT.saved)).toBeTruthy());
    expect((await savedNote("nt-project-1")).title).toBe("업무포털 요구사항 정리");
  });

  it("검색은 제목·태그와 열어 본 노트의 본문에서 찾고, 없으면 안내한다", async () => {
    await renderNotes();
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "#회의록" } });
    const tagged = within(screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle })).getAllByRole("button").map((button) => button.textContent ?? "");
    expect(tagged).toHaveLength(3);
    for (const name of ["권한 체계 회의 메모", "2차 멘토링 정리", "12월 주간회의 준비"]) expect(tagged.some((text) => text.includes(name) && text.includes("#회의록"))).toBe(true);
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "요구사항은 현업 인터뷰" } });
    const results = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    expect(within(results).getAllByRole("button").map((button) => button.textContent)).toEqual([expect.stringContaining("업무포털 요구사항 정리")]);
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "없는-검색어-zzz" } });
    expect(screen.getByText(NOTE_TEXT.searchEmpty)).toBeTruthy();
  });

  it("태그는 업무일지·회의록·주간보고서 세 버튼으로만 켜고 끄며, 직접 입력칸은 없다(api 모드와 같다)", async () => {
    await renderNotes();
    const group = screen.getByRole("group", { name: NOTE_TEXT.tagsLabel });
    expect(within(group).getAllByRole("button").map((button) => button.textContent)).toEqual(["업무일지", "회의록", "주간보고서"]);
    expect(within(group).queryByRole("textbox")).toBeNull();
    const meeting = within(group).getByRole("button", { name: "회의록" });
    expect(meeting.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(meeting);
    await waitFor(async () => expect((await savedNote("nt-project-1")).tags).toEqual(["MEETING"]));
    expect(within(group).getByRole("button", { name: "회의록" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(group).getByRole("button", { name: "회의록" }));
    await waitFor(async () => expect((await savedNote("nt-project-1")).tags).toEqual([]));
  });

  it("연결된 업무는 칸반의 업무 상세로, 일정은 그 날짜의 캘린더 일정 상세로 간다", async () => {
    await renderNotes();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(NOTE_TEXT.openTask, { name: "요구사항 정의서 작성" }) }));
    expect(screen.getByTestId("where").textContent).toBe(`/projects/${toDemoNumber("project", "p1")}/kanban?task=${toDemoNumber("task", "t1012")}`);
  });

  it("일정 연결을 누르면 그 날짜의 캘린더 일정 상세로 간다", async () => {
    await renderNotes();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(NOTE_TEXT.openSchedule, { name: "주간 프로젝트 점검 회의" }) }));
    expect(screen.getByTestId("where").textContent).toBe(`/?tab=calendar&date=2026-11-09&schedule=${toDemoNumber("schedule", "s1")}`);
  });

  it("연결 추가: 내 업무를 고르면 저장되고, 해제하면 지운다", async () => {
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    const box = await within(dialog()).findByRole("checkbox", { name: /권한 체계 설계/ });
    fireEvent.click(box);
    const t1122 = { targetType: "TASK", targetId: toDemoNumber("task", "t1122") };
    await waitFor(async () => expect(await savedLinks("nt-project-1")).toContainEqual(expect.objectContaining(t1122)));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.linkDone }));
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(NOTE_TEXT.removeLink, { name: "권한 체계 설계" }) }));
    await waitFor(async () => expect(await savedLinks("nt-project-1")).not.toContainEqual(expect.objectContaining(t1122)));
  });

  it("데모는 다른 노트도 연결하고, 연결한 노트를 누르면 그 노트를 연다", async () => {
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    fireEvent.click(within(dialog()).getByRole("radio", { name: NOTE_TEXT.linkNotes }));
    const results = within(dialog()).getByRole("list", { name: NOTE_TEXT.linkResults });
    expect(within(results).queryByRole("checkbox", { name: /업무포털 요구사항 정리/ })).toBeNull();
    expect(within(results).queryByRole("checkbox", { name: /u2 개인 메모/ })).toBeNull();
    fireEvent.click(within(results).getByRole("checkbox", { name: /2차 멘토링 정리/ }));
    await waitFor(async () => expect(await savedLinks("nt-project-1")).toContainEqual(expect.objectContaining({ targetType: "NOTE", targetId: noteNo("nt-mentor-1") })));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.linkDone }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.openNote, { name: "API 설계 메모" }) }));
    await waitFor(() => expect(title().value).toBe("API 설계 메모"));
  });

  it(".md로 내보내면 제목과 본문이 담긴 파일을 내려받는다", async () => {
    let blob: Blob | null = null;
    const createObjectURL = vi.fn((value: Blob) => {
      blob = value;
      return "blob:note";
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await renderNotes();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.exportMd }));
    expect(click).toHaveBeenCalled();
    const text = await (blob as unknown as Blob).text();
    expect(text.startsWith("# 업무포털 요구사항 정리\n\n## 사내 업무포털 고도화 요구사항 현황")).toBe(true);
    expect(screen.getByText(/업무포털 요구사항 정리\.md/)).toBeTruthy();
  });

  it(".md 불러오기: 형식·크기를 확인하고, 위험한 링크는 빼고 본문을 바꾼다", async () => {
    await renderNotes();
    await ready();
    const input = screen.getByLabelText(NOTE_TEXT.importMd);
    fireEvent.change(input, { target: { files: [new File(["<script>"], "evil.html", { type: "text/html" })] } });
    expect(await screen.findByText(NOTE_TEXT.toastImportType)).toBeTruthy();
    fireEvent.change(input, { target: { files: [new File(["a".repeat(1_000_001)], "big.md")] } });
    expect(await screen.findByText(NOTE_TEXT.toastImportSize)).toBeTruthy();

    fireEvent.change(input, { target: { files: [new File(["## 가져온 문서\n\n[나쁜](javascript:alert(1)) [좋은](https://a.com)"], "doc.md")] } });
    await waitFor(async () => expect((await savedNote("nt-project-1")).content).toContain("## 가져온 문서"));
    const markdown = (await savedNote("nt-project-1")).content;
    expect(markdown).not.toContain("javascript:");
    expect(markdown).toContain("[좋은](https://a.com)");
    expect(title().value).toBe("업무포털 요구사항 정리");
  });

  it("본문이 50,000자를 넘으면 보내지 않고 저장하지 못했다고 알린다", async () => {
    await renderNotes();
    await ready();
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.importMd), { target: { files: [new File(["가".repeat(50_001)], "long.md")] } });
    expect(await screen.findByText(NOTE_TEXT.contentTooLong)).toBeTruthy();
    expect(screen.getByText(NOTE_TEXT.saveFailed)).toBeTruthy();
    expect((await savedNote("nt-project-1")).content).toContain("사내 업무포털 고도화 요구사항 현황");
  });
});

/* ===== 끌어서 순서 바꾸기(데모 확장) ===== */

/** 목록에서 보이는 순서(폴더·노트 test id) */
const treeOrder = () => Array.from(document.querySelectorAll("[data-testid^='tree-']")).map((element) => element.getAttribute("data-testid"));
const row = (id: string) => screen.getByTestId(id);
const noteRow = (id: string) => `tree-note-${noteNo(id)}`;
const folderRow = (id: string) => `tree-folder-${folderNo(id)}`;
/** jsdom은 크기가 없어서 행의 높이를 40px로 정해 둔다 */
const sized = (element: HTMLElement) => {
  element.getBoundingClientRect = () => ({ top: 0, height: 40, bottom: 40, left: 0, right: 200, width: 200, x: 0, y: 0, toJSON: () => ({}) });
  return element;
};
const dataTransfer = () => {
  const data: Record<string, string> = {};
  return { setData: (type: string, value: string) => (data[type] = value), getData: (type: string) => data[type] ?? "", effectAllowed: "", dropEffect: "", types: [] as string[] };
};
/** jsdom의 끌기 이벤트는 마우스 높이(clientY)를 넘기지 않아 직접 넣는다 */
const dragOverAt = (element: HTMLElement, clientY: number) => {
  const event = createEvent.dragOver(sized(element), { dataTransfer: dataTransfer() });
  Object.defineProperty(event, "clientY", { value: clientY });
  fireEvent(element, event);
};
const dragTo = (from: string, to: string, clientY: number) => {
  fireEvent.dragStart(row(from), { dataTransfer: dataTransfer() });
  dragOverAt(row(to), clientY);
};

describe("왼쪽 목록 끌어서 순서 바꾸기 (데모)", () => {
  it("노트를 다른 노트 위로 끌면 놓을 자리 선이 보이고, 놓으면 서버 순서가 바뀐다", async () => {
    await renderNotes();
    expect(treeOrder().indexOf(noteRow("nt-project-3"))).toBeGreaterThan(treeOrder().indexOf(noteRow("nt-project-1")));
    dragTo(noteRow("nt-project-3"), noteRow("nt-project-1"), 5);
    expect(row(noteRow("nt-project-1")).querySelector(".bg-action")).toBeTruthy();
    fireEvent.drop(row(noteRow("nt-project-1")), { dataTransfer: dataTransfer() });
    await waitFor(() => expect(treeOrder().indexOf(noteRow("nt-project-3"))).toBe(treeOrder().indexOf(noteRow("nt-project-1")) - 1));
    expect(row(noteRow("nt-project-1")).querySelector(".bg-action")).toBeNull();
  });

  it("폴더 가운데에 놓으면 폴더 안으로 들어간다", async () => {
    await renderNotes();
    dragTo(noteRow("nt-project-2"), folderRow("nf-mentor"), 20);
    expect(row(folderRow("nf-mentor")).querySelector(".ring-2")).toBeTruthy();
    fireEvent.drop(row(folderRow("nf-mentor")), { dataTransfer: dataTransfer() });
    await waitFor(async () => expect((await savedNote("nt-project-2")).folderId).toBe(folderNo("nf-mentor")));
  });

  it("노트를 폴더의 위·아래 끝으로 끌어도 앞·뒤 선 없이 폴더 안에 넣는다(폴더는 늘 노트 위)", async () => {
    await renderNotes();
    dragTo(noteRow("nt-project-2"), folderRow("nf-mentor"), 2);
    expect(row(folderRow("nf-mentor")).querySelector(".ring-2")).toBeTruthy();
    expect(row(folderRow("nf-mentor")).querySelector(".bg-action")).toBeNull();
  });

  it("폴더를 노트 위로 끌면 놓을 자리가 없고 놓아도 바뀌지 않는다", async () => {
    await renderNotes();
    const before = treeOrder();
    dragTo(folderRow("nf-mentor"), noteRow("nt-project-1"), 5);
    expect(row(noteRow("nt-project-1")).querySelector(".ring-2, .bg-action")).toBeNull();
    fireEvent.drop(row(noteRow("nt-project-1")), { dataTransfer: dataTransfer() });
    expect(treeOrder()).toEqual(before);
  });

  it("폴더를 자기 하위 폴더 위로 끌면 놓을 자리 선이 보이지 않고 놓아도 바뀌지 않는다", async () => {
    await renderNotes();
    const before = treeOrder();
    dragTo(folderRow("nf-project"), folderRow("nf-ai"), 20);
    expect(row(folderRow("nf-ai")).querySelector(".ring-2, .bg-action")).toBeNull();
    fireEvent.drop(row(folderRow("nf-ai")), { dataTransfer: dataTransfer() });
    expect(treeOrder()).toEqual(before);
  });

  it("키보드로도 항목 메뉴의 위로 이동으로 순서를 바꾼다", async () => {
    await renderNotes();
    menuOf("화면 목록과 우선순위");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.moveUp }));
    await waitFor(() => expect(treeOrder().indexOf(noteRow("nt-project-2"))).toBe(treeOrder().indexOf(noteRow("nt-project-1")) - 1));
  });

  it("최근 수정순·이름순 정렬에서는 끌 수 없고(직접 정렬에서만), 정렬 버튼으로 바꾼다", async () => {
    await renderNotes();
    expect(row(noteRow("nt-project-1")).getAttribute("draggable")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortManual }));
    expect(row(noteRow("nt-project-1")).getAttribute("draggable")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortUpdated }));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortName }));
    expect(row(noteRow("nt-project-1")).getAttribute("draggable")).toBe("true");
  });
});

/* ===== 편집기: 툴바·표·/ 메뉴 ===== */

const editorOf = () => (document.querySelector(".ProseMirror") as HTMLElement & { editor?: Editor }).editor as Editor;
const ready = async () => {
  await waitFor(() => expect((screen.getByRole("button", { name: NOTE_TEXT.bold }) as HTMLButtonElement).disabled).toBe(false));
  return editorOf();
};
/** 본문에서 글자를 찾아 선택한다 */
const select = (editor: Editor, text: string) => {
  let from = -1;
  editor.state.doc.descendants((node, pos) => {
    if (from < 0 && node.isText && node.text?.includes(text)) from = pos + (node.text?.indexOf(text) ?? 0);
  });
  act(() => {
    editor.commands.setTextSelection({ from, to: from + text.length });
  });
  return { from, to: from + text.length };
};
/** 마우스로 누르듯이 누른다(mousedown 기본 동작을 막았는지 함께 돌려준다) */
const press = (name: string) => {
  const button = screen.getByRole("button", { name });
  const kept = !fireEvent.mouseDown(button);
  fireEvent.click(button);
  return kept;
};
const savedMarkdown = async () => (await savedNote("nt-project-1")).content;

describe("편집기 툴바", () => {
  it("글자를 고르고 굵게·기울임·밑줄·취소선을 누르면 그 글자에 적용되고, 선택 영역이 그대로 남는다", async () => {
    await renderNotes();
    const editor = await ready();
    const range = select(editor, "결재선 자동 지정");
    expect(press(NOTE_TEXT.bold)).toBe(true);
    expect(editor.state.selection.from).toBe(range.from);
    expect(editor.state.selection.to).toBe(range.to);
    expect(editor.getHTML()).toContain("<strong>결재선 자동 지정</strong>");
    expect(screen.getByRole("button", { name: NOTE_TEXT.bold }).getAttribute("aria-pressed")).toBe("true");
    press(NOTE_TEXT.italic);
    press(NOTE_TEXT.underline);
    press(NOTE_TEXT.strike);
    expect(editor.isActive("italic") && editor.isActive("underline") && editor.isActive("strike")).toBe(true);
    await waitFor(async () => expect(await savedMarkdown()).toMatch(/\*\*.*결재선 자동 지정.*\*\*/));
    expect(await savedMarkdown()).toContain("<u>");
    expect(await savedMarkdown()).toContain("~~");
  });

  it("목록 버튼 하나에서 글머리·번호 목록을 고르고, 고른 목록에 체크 표시가 된다", async () => {
    await renderNotes();
    const editor = await ready();
    select(editor, "쟁점은 담당 부서와");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.listMenu }));
    press(NOTE_TEXT.orderedList);
    expect(editor.isActive("orderedList")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.listMenu }));
    expect(screen.getByRole("button", { name: NOTE_TEXT.orderedList }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: NOTE_TEXT.bulletList }).getAttribute("aria-pressed")).toBe("false");
    press(NOTE_TEXT.bulletList);
    expect(editor.isActive("bulletList")).toBe(true);
  });

  it("표·체크리스트·인용·구분선·코드 블록은 더 보기 밖에 있고, 더 보기에는 링크 주소 입력이 없다", async () => {
    await renderNotes();
    const editor = await ready();
    select(editor, "요구사항은 현업 인터뷰");
    press(NOTE_TEXT.quote);
    expect(editor.isActive("blockquote")).toBe(true);
    expect(screen.getByRole("button", { name: NOTE_TEXT.quote }).getAttribute("aria-pressed")).toBe("true");
    press(NOTE_TEXT.checklist);
    expect(editor.isActive("taskList")).toBe(true);
    act(() => {
      editor.commands.focus("end");
    });
    press(NOTE_TEXT.divider);
    expect(editor.getHTML()).toContain("<hr>");
    press(NOTE_TEXT.codeBlock);
    expect(editor.isActive("codeBlock")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    const menu = screen.getByRole("button", { name: NOTE_TEXT.linkRemove }).closest("[role='menu'], div") as HTMLElement;
    expect(within(menu).queryByRole("textbox")).toBeNull();
    expect(within(menu).queryByRole("button", { name: NOTE_TEXT.quote })).toBeNull();
    await waitFor(async () => expect(await savedMarkdown()).toMatch(/^> /m));
  });

  it("표를 넣고 실행 취소·다시 실행이 된다", async () => {
    await renderNotes();
    const editor = await ready();
    act(() => {
      editor.commands.focus("end");
    });
    press(NOTE_TEXT.insertTable);
    expect(editor.getHTML()).toContain("<table");
    press(NOTE_TEXT.undo);
    expect(editor.getHTML()).not.toContain("<table");
    press(NOTE_TEXT.redo);
    expect(editor.getHTML()).toContain("<table");
  });

});

/** 표 안 칸의 행·열 수 */
const tableSize = (editor: Editor) => {
  const rows = editor.view.dom.querySelectorAll("tr");
  return { rows: rows.length, cols: rows[0]?.querySelectorAll("th, td").length ?? 0 };
};

describe("표 편집", () => {
  const withTable = async () => {
    await renderNotes();
    const editor = await ready();
    act(() => {
      editor.commands.focus("end");
    });
    press(NOTE_TEXT.insertTable);
    await screen.findByRole("toolbar", { name: NOTE_TEXT.tableMenu });
    return editor;
  };

  it("커서가 표 안에 있으면 표 편집 도구가 보이고, 위·아래 행과 왼쪽·오른쪽 열을 더한다", async () => {
    const editor = await withTable();
    expect(tableSize(editor)).toEqual({ rows: 3, cols: 3 });
    press(NOTE_TEXT.addRowBelow);
    press(NOTE_TEXT.addRowAbove);
    expect(tableSize(editor).rows).toBe(5);
    press(NOTE_TEXT.addColumnRight);
    press(NOTE_TEXT.addColumnLeft);
    expect(tableSize(editor).cols).toBe(5);
  });

  it("가장자리 + 버튼은 맨 아래 행·맨 오른쪽 열을 더한다", async () => {
    const editor = await withTable();
    press(NOTE_TEXT.addRowEnd);
    press(NOTE_TEXT.addColumnEnd);
    expect(tableSize(editor)).toEqual({ rows: 4, cols: 4 });
  });

  it("행·열을 지우고, 마지막 남은 행·열은 지울 수 없으며, 표 삭제로 표를 없앤다", async () => {
    const editor = await withTable();
    press(NOTE_TEXT.deleteColumn);
    press(NOTE_TEXT.deleteColumn);
    expect(tableSize(editor).cols).toBe(1);
    expect((screen.getByRole("button", { name: NOTE_TEXT.deleteColumn }) as HTMLButtonElement).disabled).toBe(true);
    press(NOTE_TEXT.deleteRow);
    press(NOTE_TEXT.deleteRow);
    expect(tableSize(editor).rows).toBe(1);
    expect((screen.getByRole("button", { name: NOTE_TEXT.deleteRow }) as HTMLButtonElement).disabled).toBe(true);
    press(NOTE_TEXT.deleteTable);
    expect(editor.getHTML()).not.toContain("<table");
    await waitFor(() => expect(screen.queryByRole("toolbar", { name: NOTE_TEXT.tableMenu })).toBeNull());
  });

  it("머리 행을 지우면 다음 행이 머리 행이 되어 Markdown 표가 그대로 남는다", async () => {
    const editor = await withTable();
    act(() => {
      editor.commands.insertContent("머리");
    });
    let headerPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (headerPos < 0 && node.type.name === "tableHeader") headerPos = pos + 2;
    });
    act(() => {
      editor.commands.setTextSelection(headerPos);
    });
    press(NOTE_TEXT.deleteRow);
    expect(editor.view.dom.querySelectorAll("th").length).toBe(3);
    expect(tableSize(editor).rows).toBe(2);
  });
});

describe("/ 블록 메뉴", () => {
  const openSlash = async () => {
    await renderNotes();
    const editor = await ready();
    act(() => {
      editor.commands.focus("end");
      editor.commands.insertContent({ type: "paragraph" });
      editor.commands.insertContent("/");
    });
    const menu = await screen.findByRole("listbox", { name: NOTE_TEXT.slashMenu });
    return { editor, menu };
  };
  const key = (editor: Editor, name: string) => {
    act(() => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    });
  };

  it("제목 글자('블록 선택') 없이 항목과 오른쪽 설명을 보인다", async () => {
    const { menu } = await openSlash();
    expect(within(menu).queryByText("블록 선택")).toBeNull();
    const options = within(menu).getAllByRole("option");
    expect(options[0].textContent).toContain(NOTE_TEXT.slashHintH1);
    expect(options.some((option) => option.textContent?.includes(NOTE_TEXT.slashHintTable))).toBe(true);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
  });

  it("아래·위 방향키로 고르고(처음·끝에서 돌아간다) Enter로 넣으며, '/'는 지운다", async () => {
    const { editor, menu } = await openSlash();
    const options = () => within(menu).getAllByRole("option");
    key(editor, "ArrowUp");
    expect(options()[options().length - 1].getAttribute("aria-selected")).toBe("true");
    key(editor, "ArrowDown");
    key(editor, "ArrowDown");
    expect(options()[1].getAttribute("aria-selected")).toBe("true");
    key(editor, "Enter");
    expect(editor.isActive("heading", { level: 2 })).toBe(true);
    expect(screen.queryByRole("listbox", { name: NOTE_TEXT.slashMenu })).toBeNull();
    expect(editor.state.selection.$from.parent.textContent).toBe("");
  });

  it("Esc로 닫으면 '/'는 글자로 남는다", async () => {
    const { editor } = await openSlash();
    key(editor, "Escape");
    expect(screen.queryByRole("listbox", { name: NOTE_TEXT.slashMenu })).toBeNull();
    expect(editor.state.selection.$from.parent.textContent).toBe("/");
  });
});

/* ===== api 모드 ===== */

const folderDtos = [
  { id: 1, parentId: null, name: "수신함", sortOrder: 0, defaultFolder: true },
  { id: 2, parentId: null, name: "회의", sortOrder: 1, defaultFolder: false },
];
const noteDto = { id: 101, folderId: 2, title: "주간 회의", content: "## 안건\n\n- 일정 점검", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z", readOnly: false };
const calendarDto = {
  items: [
    { id: 31, source: "TASK", title: "로그인 화면 구현", startAt: "2026-12-01T15:00:00Z", endAt: "2026-12-05T15:00:00Z", allDay: true, projectId: 7, taskStatus: "IN_PROGRESS", progress: 40, spentMinutes: 0 },
    { id: 41, source: "MILESTONE", title: "1차 시연", startAt: "2026-12-09T15:00:00Z", endAt: "2026-12-10T15:00:00Z", allDay: true, projectId: 7, taskStatus: null, progress: null, spentMinutes: null },
    { id: 51, source: "MEETING", title: "주간 회의", startAt: "2026-12-03T01:00:00Z", endAt: "2026-12-03T02:00:00Z", allDay: false, projectId: 7, taskStatus: null, progress: null, spentMinutes: null },
  ],
  hasNext: false,
};
const eventsDto = { items: [{ id: 61, title: "치과", startAt: "2026-12-04T05:00:00Z", endAt: "2026-12-04T06:00:00Z", allDay: false, memo: null }], page: 0, size: 100, hasNext: false };

const apiHandlers = (overrides: Parameters<typeof stubFetch>[0] = {}) =>
  stubFetch({
    "GET /api/me/note-folders": () => jsonOk(folderDtos),
    "GET /api/me/notes": () => jsonOk({ items: [{ id: 101, folderId: 2, title: "주간 회의", updatedAt: "2026-12-02T00:00:00Z" }], nextCursor: null, hasNext: false }),
    "GET /api/me/notes/101": () => jsonOk(noteDto),
    "GET /api/me/notes/101/links": () => jsonOk([{ id: 900, targetType: "MILESTONE", targetId: 41, createdAt: "2026-12-02T00:00:00Z" }]),
    "GET /api/me/calendar": () => jsonOk(calendarDto),
    "GET /api/me/events": () => jsonOk(eventsDto),
    "GET /api/me/note-templates": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    // 노트 화면은 지식 허브 목록과 내 등록 요청도 받는다(SCRUM-195)
    "GET /api/knowledge-hub/entries": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    "GET /api/knowledge-hub/company-notes": () => jsonOk([]),
    "GET /api/me/knowledge-hub/registrations": () => jsonOk([]),
    ...overrides,
  });
const renderApi = async (route = "/notes") => {
  renderApp({ mode: "api", route, routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
};

describe("노트 화면 (api 모드)", () => {
  it("서버 폴더·노트를 받아 최근 노트의 본문과 연결(마일스톤)을 보이고, 누르면 WBS의 그 마일스톤으로 간다", async () => {
    const { unexpected } = apiHandlers();
    await renderApi();
    expect(title().value).toBe("주간 회의");
    expect(editorOf().getHTML()).toContain("안건");
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(NOTE_TEXT.openMilestone, { name: "1차 시연" }) }));
    expect(screen.getByTestId("where").textContent).toBe("/projects/7/wbs?milestone=41");
    expect(unexpected).toEqual([]);
  });

  it("목록을 받지 못하면 서버 안내와 다시 시도를 보이고, 다시 시도하면 연다", async () => {
    let fail = true;
    apiHandlers({ "GET /api/me/note-folders": () => (fail ? jsonFail(500, "내부 오류 상세") : jsonOk(folderDtos)) });
    renderApp({ mode: "api", route: "/notes", routes });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(NOTE_TEXT.errorServer);
    expect(alert.textContent).not.toContain("내부 오류 상세");
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: NOTE_TEXT.retry }));
    expect(await screen.findByLabelText(NOTE_TEXT.titleLabel)).toBeTruthy();
  });

  it("제목·본문을 고치면 바뀐 항목만 PATCH로 보낸다", async () => {
    const { calls } = apiHandlers({ "PATCH /api/me/notes/101": ({ body }) => jsonOk({ ...noteDto, ...(body as object), updatedAt: "2026-12-05T00:00:00Z" }) });
    await renderApi();
    fireEvent.change(title(), { target: { value: "주간 회의 정리" } });
    await waitFor(() => expect(calls.filter((call) => call.method === "PATCH")).toEqual([{ method: "PATCH", path: "/api/me/notes/101", body: { title: "주간 회의 정리" } }]));
    const editor = await ready();
    select(editor, "일정 점검");
    press(NOTE_TEXT.bold);
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH" && typeof (call.body as { content?: string }).content === "string")).toBe(true));
    const contentCall = calls.find((call) => call.method === "PATCH" && (call.body as { content?: string }).content);
    expect(Object.keys(contentCall?.body as object)).toEqual(["content"]);
    expect((contentCall?.body as { content: string }).content).toContain("**일정 점검**");
  });

  it("저장이 실패하면 서버 안내와 '저장하지 못함'을 보인다", async () => {
    apiHandlers({ "PATCH /api/me/notes/101": () => jsonFail(403, "읽기 전용 노트입니다") });
    await renderApi();
    fireEvent.change(title(), { target: { value: "바뀐 제목" } });
    expect(await screen.findByText("읽기 전용 노트입니다")).toBeTruthy();
    expect(screen.getByText(NOTE_TEXT.saveFailed)).toBeTruthy();
  });

  it("폴더를 고르지 않고 만든 새 노트는 기본 폴더(수신함)에 '새 노트' 제목으로 만든다", async () => {
    const { calls } = apiHandlers({
      "GET /api/me/notes": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "POST /api/me/notes": () => new Response(JSON.stringify({ success: true, response: { ...noteDto, id: 102, folderId: 1, title: "새 노트", content: "" }, error: null }), { status: 201 }),
      "GET /api/me/notes/102/links": () => jsonOk([]),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    expect(await screen.findByText(NOTE_TEXT.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: NOTE_TEXT.newNote })[0]);
    await waitFor(() => expect(title().value).toBe(NOTE_TEXT.newNote));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ folderId: 1, title: "새 노트", content: "" });
  });

  it("업무를 연결하면 TASK로 보내고, 연결을 해제하면 연결 ID로 지운다", async () => {
    const { calls } = apiHandlers({
      "POST /api/me/notes/101/links": () => jsonOk({ id: 901, targetType: "TASK", targetId: 31, createdAt: "2026-12-05T00:00:00Z" }),
      "DELETE /api/me/notes/101/links/900": () => jsonOk(null),
    });
    await renderApi();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    fireEvent.click(await within(dialog()).findByRole("checkbox", { name: /로그인 화면 구현/ }));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")?.body).toEqual({ targetType: "TASK", targetId: 31 }));
    // 회의는 연결 대상이 아니다
    expect(within(dialog()).queryByRole("checkbox", { name: /주간 회의/ })).toBeNull();
    expect(within(dialog()).getByRole("checkbox", { name: /치과/ })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.linkDone }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.removeLink, { name: "1차 시연" }) }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.path === "/api/me/notes/101/links/900")).toBe(true));
  });

  it("서버 API에서 고정 태그만 고를 수 있고, 노트 연결 종류와 직접 정렬은 제한된다", async () => {
    const { calls } = apiHandlers();
    await renderApi();
    openPersonal();
    expect((screen.getByRole("button", { name: "업무일지" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "업무일지" }));
    await waitFor(() => expect(calls.find((call) => call.method === "PATCH" && call.path === "/api/me/notes/101")?.body).toMatchObject({ tags: ["WORKLOG"] }));
    expect(within(screen.getByRole("group", { name: NOTE_TEXT.tagsLabel })).getAllByRole("button")).toHaveLength(3);
    expect(screen.getByRole("button", { name: NOTE_TEXT.sortUpdated })).toBeTruthy();
    expect(screen.getByTestId("tree-note-101").getAttribute("draggable")).toBeNull();
    expect((screen.getByLabelText(NOTE_TEXT.search) as HTMLInputElement).placeholder).toBe(NOTE_TEXT.searchPlaceholderPlain);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    const noteKind = within(dialog()).getByRole("radio", { name: new RegExp(NOTE_TEXT.linkNotes) }) as HTMLButtonElement;
    expect(noteKind.disabled).toBe(true);
    expect(noteKind.textContent).toContain(NOTE_TEXT.serverPending);
  });

  it("내용이 있는 폴더 삭제는 서버 안내(409)를 보이고 목록에서 지우지 않는다", async () => {
    apiHandlers({ "DELETE /api/me/note-folders/2": () => jsonFail(409, "하위 폴더나 노트가 있는 폴더는 삭제할 수 없습니다. 먼저 옮기거나 삭제해 주세요") });
    await renderApi();
    openPersonal();
    menuOf("회의");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.delete }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    expect(await screen.findByText(/하위 폴더나 노트가 있는 폴더는 삭제할 수 없습니다/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^회의\s*1$/ })).toBeTruthy();
  });

  it("연결 후보를 받지 못하면 연결 창에 안내를 보인다", async () => {
    apiHandlers({ "GET /api/me/calendar": () => jsonFail(500, "x") });
    await renderApi();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    expect(await within(dialog()).findByText(NOTE_TEXT.linkTargetsFailed)).toBeTruthy();
  });
  it("노트 화면 하나에서 템플릿 아이콘으로 새 노트 탭(템플릿 고르기)을 연다(노트·템플릿 화면 탭 없음, 관리 창 없음)", async () => {
    const { unexpected } = apiHandlers();
    await renderApi();
    expect(screen.queryByRole("tab", { name: NOTE_TEXT.myNotes })).toBeNull();
    expect(screen.queryByText(NOTE_TEXT.comingSoonDescription)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEMPLATE_TEXT.open }));
    expect(screen.getByRole("tab", { name: NOTE_TEMPLATE_TEXT.newNoteTab }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { name: NOTE_TEMPLATE_TEXT.pickTitle })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.getByRole("region", { name: NOTE_TEMPLATE_TEXT.tabPersonal }).textContent).toContain(NOTE_TEMPLATE_TEXT.empty));
    expect(unexpected).toEqual([]);
  });
});
describe("업무일지 템플릿 FE-BE 계약", () => {
  it("노트 생성에 고른 연결 업무와 업무일지 필드를 보낸다(서버 미리보기 요청 없음)", async () => {
    const { calls, unexpected } = apiHandlers({
      "GET /api/me/note-templates": ({ url }) =>
        jsonOk({ items: url.search.includes("scope=PERSONAL") ? [{ id: 8, scope: "PERSONAL", projectId: null, kind: "WORKLOG", name: "업무일지", content: "{{linkedTask}} {{progress}} {{duration}} {{completion}}", updatedAt: "2026-12-05T00:00:00Z" }] : [], nextCursor: null, hasNext: false }),
      "GET /api/me/calendar": () => jsonOk({ items: [{ id: 194, source: "TASK", title: "SCRUM-194", startAt: "2026-12-01T00:00:00Z", endAt: "2099-12-31T00:00:00Z", allDay: true, projectId: 3, taskStatus: "IN_PROGRESS", progress: 10, spentMinutes: 0 }], hasNext: false }),
      "POST /api/me/note-templates/8/notes": () => jsonOk({ id: 51, folderId: 1, title: "업무일지", content: "SCRUM-194 75% 90분 완료", createdAt: "2026-12-05T00:00:00Z", updatedAt: "2026-12-05T00:00:00Z", readOnly: false }),
    });
    await renderApi();
    // 왼쪽 패널 템플릿 구역 > 내 템플릿에서 고르면 노트 자리에 양식이 뜬다
    fireEvent.click(screen.getByRole("button", { name: NOTE_SECTION_TEXT.templates }));
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(NOTE_SECTION_TEXT.toggle, { name: NOTE_TEMPLATE_TEXT.tabPersonal }) }));
    fireEvent.click(await screen.findByTestId("note-template-8"));
    // 프로젝트 이름을 받지 못하면 번호로 묶어 보여 준다
    fireEvent.click(await screen.findByRole("radio", { name: /SCRUM-194/ }));
    fireEvent.change(screen.getByLabelText(NOTE_TEMPLATE_TEXT.progress), { target: { value: "75" } });
    fireEvent.change(screen.getByLabelText(NOTE_TEMPLATE_TEXT.durationMinutes), { target: { value: "90" } });
    fireEvent.click(screen.getByLabelText(NOTE_TEMPLATE_TEXT.completed));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEMPLATE_TEXT.createNote }));
    const projectName = formatLabel(NOTE_TEMPLATE_TEXT.projectFallback, { id: 3 });
    await waitFor(() => expect(calls.find((call) => call.method === "POST" && call.path === "/api/me/note-templates/8/notes")?.body).toMatchObject({ worklogFields: { linkedTask: `${projectName} · SCRUM-194`, progress: 75, durationMinutes: 90, completed: true } }));
    expect(calls.some((call) => call.path.includes("/preview"))).toBe(false);
    expect(unexpected).toEqual([]);
  });
});

describe("업무 상세의 연결 노트 (데모)", () => {
  const OpenTask = ({ taskId }: { taskId: string }) => {
    const { openTask } = useDemoStore();
    useEffect(() => openTask(taskId), [openTask, taskId]);
    return null;
  };

  it("내 노트만 보이고, 누르면 그 노트를 연다", () => {
    renderApp({
      mode: "demo",
      route: "/",
      routes: [
        { path: "/", element: (<><OpenTask taskId="t1012" /><TaskDetailPanel /></>) },
        { path: "/notes", element: <Where /> },
      ],
    });
    expect(screen.getByText(TASK_NOTE_TEXT.title)).toBeTruthy();
    expect(screen.queryByRole("button", { name: formatLabel(TASK_NOTE_TEXT.open, { name: "u2 개인 메모" }) })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: formatLabel(TASK_NOTE_TEXT.open, { name: "업무포털 요구사항 정리" }) }));
    expect(screen.getByTestId("where").textContent).toBe("/notes?note=nt-project-1");
  });

  it("연결된 노트가 없는 업무에는 보이지 않는다", () => {
    renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: (<><OpenTask taskId="t302" /><TaskDetailPanel /></>) }] });
    expect(screen.queryByText(TASK_NOTE_TEXT.title)).toBeNull();
  });
});

describe("노트 화면 폭 대응(목록과 편집기가 겹치지 않음)", () => {
  /** 화면 폭(목록·편집기를 나란히 둘 수 있는지)을 정하고, 나중에 폭을 바꾸는 함수를 돌려준다. 물어본 미디어 쿼리는 asked에 남긴다 */
  const asked: string[] = [];
  const stubWidth = (wide: boolean) => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const query = {
      matches: wide,
      media: "(min-width: 768px)",
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    };
    vi.stubGlobal("matchMedia", (media: string) => {
      asked.push(media);
      return query;
    });
    return (next: boolean) =>
      act(() => {
        query.matches = next;
        listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent));
      });
  };
  const editorArea = () => screen.getByRole("region", { name: NOTE_TEXT.panelTitle });
  const folderPanel = () => screen.queryByTestId("note-folder-panel");

  it("768px 이상이면 목록과 편집기를 나란히 두고(1024px 미만은 목록을 좁게), 목록이 편집기 위에 뜨지 않는다", async () => {
    stubWidth(true);
    await renderNotes();
    expect(new Set(asked)).toEqual(new Set(["(min-width: 768px)"]));
    expect(folderPanel()).toBeTruthy();
    const panelClasses = folderPanel()?.className.split(" ") ?? [];
    expect(panelClasses).toEqual(expect.arrayContaining(["w-[260px]", "max-lg:w-[220px]", "max-md:flex-1"]));
    expect(panelClasses).not.toContain("fixed");
    expect(editorArea().className.split(" ")).not.toContain("hidden");
    expect(editorArea().className.split(" ")).not.toContain("max-lg:hidden");
  });

  it("목록과 편집기를 나란히 둘 수 있으면 노트를 골라도 목록을 닫지 않는다", async () => {
    stubWidth(true);
    await renderNotes();
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "12월 주간회의" } });
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(within(nav).getAllByRole("button", { name: /^12월 주간회의 준비/ })[0]);
    await waitFor(() => expect(title().value).toBe("12월 주간회의 준비"));
    expect(folderPanel()).toBeTruthy();
  });

  it("768px 미만은 목록을 접어 두고, 열면 편집기 자리를 대신 쓰며, 노트를 고르면 다시 편집기를 보인다", async () => {
    stubWidth(false);
    await renderNotes();
    expect(folderPanel()).toBeNull();
    expect(editorArea().className).not.toContain("max-md:hidden");

    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.openPanel }));
    expect(folderPanel()?.className).not.toContain("fixed");
    // 목록이 편집기를 덮지 않고, 좁은 폭에서는 편집기를 숨기고 그 자리를 쓴다
    expect(editorArea().className).toContain("max-md:hidden");

    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "12월 주간회의" } });
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(within(nav).getAllByRole("button", { name: /^12월 주간회의 준비/ })[0]);
    await waitFor(() => expect(folderPanel()).toBeNull());
    expect(title().value).toBe("12월 주간회의 준비");
    expect(editorArea().className).not.toContain("max-md:hidden");
  });

  it("768px 미만에서 목록의 '새 노트'로 만들면 목록을 닫고 새 노트 편집기를 보인다", async () => {
    stubWidth(false);
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.openPanel }));
    fireEvent.click(within(folderPanel() as HTMLElement).getByRole("button", { name: NOTE_TEXT.newNote }));
    await waitFor(() => expect(title().value).toBe(NOTE_TEXT.newNote));
    expect(folderPanel()).toBeNull();
  });

  it("화면이 768px 미만으로 좁아지면 목록을 접고, 넓어지면 다시 펼친다", async () => {
    const resize = stubWidth(true);
    await renderNotes();
    expect(folderPanel()).toBeTruthy();
    resize(false);
    expect(folderPanel()).toBeNull();
    resize(true);
    expect(folderPanel()).toBeTruthy();
  });

  const assistantPanel = () => screen.queryByRole("complementary", { name: NOTE_ASSISTANT_TEXT.panelTitle });

  it("AI 도우미는 목록처럼 오른쪽에 나란히 붙고(편집기 위에 뜨지 않음), 768px 이상이면 목록·편집기와 함께 보인다", async () => {
    stubWidth(true);
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_ASSISTANT_TEXT.ask) }));
    const classes = assistantPanel()?.className.split(" ") ?? [];
    expect(classes).toEqual(expect.arrayContaining(["w-[320px]", "max-lg:w-[260px]", "max-md:flex-1"]));
    expect(classes.some((name) => name.includes("fixed"))).toBe(false);
    // 편집기 오른쪽(문서 순서상 뒤)에 붙는다
    expect(editorArea().compareDocumentPosition(assistantPanel() as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 넓은 화면에서는 목록·편집기·도우미가 함께 보인다(max-md:hidden은 768px 미만에서만 효과가 있다)
    expect(folderPanel()).toBeTruthy();
    expect(editorArea().className.split(" ")).not.toContain("hidden");
  });

  it("768px 미만은 목록처럼 도우미가 편집기 자리를 쓰고, 목록과 도우미는 한 번에 하나만 열린다", async () => {
    stubWidth(false);
    await renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.openPanel }));
    expect(folderPanel()).toBeTruthy();
    // 목록을 닫고 노트를 열어 도우미 버튼이 있는 편집기로 간다
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "12월 주간회의" } });
    fireEvent.click(within(screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle })).getAllByRole("button", { name: /^12월 주간회의 준비/ })[0]);
    await waitFor(() => expect(folderPanel()).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_ASSISTANT_TEXT.ask) }));
    expect(assistantPanel()).toBeTruthy();
    expect(editorArea().className).toContain("max-md:hidden");

    // 도우미의 닫기로 편집기로 돌아온다
    fireEvent.click(within(assistantPanel() as HTMLElement).getByRole("button", { name: NOTE_ASSISTANT_TEXT.close }));
    expect(assistantPanel()).toBeNull();
    expect(editorArea().className).not.toContain("max-md:hidden");

    // 도우미가 열린 채 목록을 열면 도우미는 닫힌다
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_ASSISTANT_TEXT.ask) }));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.openPanel }));
    expect(folderPanel()).toBeTruthy();
    expect(assistantPanel()).toBeNull();
  });

  it("768px 미만에서는 AI 도우미가 접힌 채로 시작하고, 넓은 화면에서 열어 둔 도우미도 좁아지면 접어 노트를 보인다", async () => {
    const resize = stubWidth(false);
    await renderNotes();
    expect(assistantPanel()).toBeNull();
    expect(editorArea().className).not.toContain("max-md:hidden");

    resize(true);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_ASSISTANT_TEXT.ask) }));
    expect(assistantPanel()).toBeTruthy();
    resize(false);
    expect(assistantPanel()).toBeNull();
    expect(folderPanel()).toBeNull();
    expect(editorArea().className).not.toContain("max-md:hidden");
  });
});
