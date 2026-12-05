// @vitest-environment jsdom
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { useLocation } from "react-router-dom";
import NotesPage from "@/pages/notes/page";
import TaskDetailPanel from "@/features/task/components/TaskDetailPanel";
import { NOTE_TEXT, TASK_NOTE_TEXT } from "@/features/note/i18n/ko";
import { SERVER_NOTES_TEXT } from "@/features/note/i18n/serverNotes";
import { NOTES_STORAGE_KEY, readNotesState } from "@/features/note/utils/noteStorage";
import { useDemoStore } from "@/stores/DemoStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 개인 노트(SCRUM-178, FR-PSN-05) 데모 화면 */

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};

/** 업무 상세 패널이 열렸는지 보려고 함께 그린다 */
const ActiveTask = () => {
  const { activeTaskId } = useDemoStore();
  return <p data-testid="active-task">{activeTaskId ?? ""}</p>;
};

const routes = [
  { path: "/notes", element: (<><NotesPage /><ActiveTask /><Where /></>) },
  { path: "/", element: <Where /> },
];

/** 기본은 '프로젝트 노트1'을 연다 */
const renderNotes = (route = "/notes?note=nt-project-1", mode: "demo" | "api" = "demo") => renderApp({ mode, route, routes });
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
const stored = () => readNotesState();
const menuOf = (name: string) => fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.itemMenu, { name }) }));
const dialog = () => screen.getByRole("dialog");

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
});

describe("노트 화면 (데모)", () => {
  it("최근 수정한 내 노트를 열고, 다른 사람(u2) 노트는 보이지 않는다", () => {
    renderNotes("/notes");
    expect(title().value).toBe("12월 주간회의 준비");
    expect(screen.getByRole("button", { name: /^프로젝트\s*\d/ })).toBeTruthy();
    expect(screen.queryByText("u2 개인 메모")).toBeNull();
    expect(screen.queryByText("내 메모")).toBeNull();
    expect(screen.getByText(NOTE_TEXT.privateOnly)).toBeTruthy();
  });

  it("주소로 다른 사람 노트를 열려고 하면 열지 않고 내 노트를 연다", () => {
    renderNotes("/notes?note=nt-u2-1");
    expect(title().value).toBe("12월 주간회의 준비");
  });

  it("주소로 내 노트를 지정하면 그 노트를 연다", () => {
    renderNotes("/notes?note=nt-mentor-1");
    expect(title().value).toBe("2차 멘토링 정리");
  });

  it("폴더 만들기: 빈 이름은 막고, 만든 폴더는 다시 그려도(새로고침) 남아 있다", () => {
    const view = renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.newFolder }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(NOTE_TEXT.folderNameEmpty);
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.folderName), { target: { value: "가".repeat(51) } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(within(dialog()).getByRole("alert").textContent).toBe(NOTE_TEXT.folderNameTooLong);
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.folderName), { target: { value: "회의" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(stored().folders.some((folder) => folder.name === "회의" && folder.ownerId === "u1")).toBe(true);

    view.unmount();
    renderNotes();
    expect(screen.getByRole("button", { name: /^회의\s*0$/ })).toBeTruthy();
  });

  it("노트 이름 변경·이동·삭제를 메뉴로 한다", () => {
    renderNotes();
    menuOf("프로젝트 노트2");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.rename }));
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.noteName), { target: { value: "점검 주기" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.save }));
    expect(stored().notes.find((note) => note.id === "nt-project-2")?.title).toBe("점검 주기");

    menuOf("점검 주기");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.move }));
    fireEvent.click(within(dialog()).getByRole("radio", { name: "멘토링" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmMove }));
    expect(stored().notes.find((note) => note.id === "nt-project-2")?.folderId).toBe("nf-mentor");

    menuOf("프로젝트 노트1");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.delete }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    expect(stored().notes.some((note) => note.id === "nt-project-1")).toBe(false);
    expect(screen.queryByRole("tab", { name: "프로젝트 노트1" })).toBeNull();
  });

  it("폴더는 자기 하위 폴더로 옮길 수 없고(선택지에 없음), 폴더를 지우면 안의 노트도 지운다", () => {
    renderNotes();
    menuOf("프로젝트");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.move }));
    expect(within(dialog()).queryByRole("radio", { name: /AI 업무 관리/ })).toBeNull();
    expect(within(dialog()).getByRole("radio", { name: NOTE_TEXT.rootFolder })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.cancel }));

    menuOf("프로젝트");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.delete }));
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    const ids = stored().notes.map((note) => note.id);
    ["nt-project-1", "nt-project-2", "nt-project-3", "nt-ai-1"].forEach((id) => expect(ids).not.toContain(id));
    expect(ids).toContain("nt-u2-1");
  });

  it("새 노트를 만들고 제목을 쓰면 저장된다", async () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.newFolder }).previousElementSibling as HTMLElement);
    expect(title().value).toBe("");
    fireEvent.change(title(), { target: { value: "새 메모" } });
    await waitFor(() => expect(stored().notes.some((note) => note.title === "새 메모" && note.ownerId === "u1")).toBe(true));
  });

  it("보안 연결이 아니어서 crypto.randomUUID가 없어도 새 노트·폴더를 만든다", () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      renderNotes();
      fireEvent.click(screen.getAllByRole("button", { name: NOTE_TEXT.newNote })[0]);
      expect(title().value).toBe("");
      expect(stored().notes.filter((note) => note.ownerId === "u1" && /^nt-[0-9a-f-]{36}$/.test(note.id))).toHaveLength(1);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
  });

  it("검색은 제목·본문·태그로 찾고, 없으면 안내한다", () => {
    renderNotes();
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "설비점검" } });
    expect(screen.getAllByRole("button", { name: /프로젝트 노트/ }).length).toBeGreaterThanOrEqual(2);
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "없는-검색어-zzz" } });
    expect(screen.getByText(NOTE_TEXT.searchEmpty)).toBeTruthy();
  });

  it("태그를 추가·삭제하고, 중복은 막는다", () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.addTag }));
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.tagInput), { target: { value: "#검토" } });
    fireEvent.keyDown(screen.getByLabelText(NOTE_TEXT.tagInput), { key: "Enter" });
    expect(stored().notes.find((note) => note.id === "nt-project-1")?.tags).toContain("검토");

    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.addTag }));
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.tagInput), { target: { value: "설비점검" } });
    fireEvent.keyDown(screen.getByLabelText(NOTE_TEXT.tagInput), { key: "Enter" });
    expect(screen.getByRole("alert").textContent).toBe(NOTE_TEXT.tagDuplicate);

    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.removeTag, { tag: "검토" }) }));
    expect(stored().notes.find((note) => note.id === "nt-project-1")?.tags).not.toContain("검토");
  });

  it("연결된 업무를 누르면 업무 상세가 열리고, 일정을 누르면 그 날짜의 캘린더로 간다", () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.openTask, { name: "요구사항 정의서 작성" }) }));
    expect(screen.getByTestId("active-task").textContent).toBe("t1012");
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.openSchedule, { name: "주간 프로젝트 점검 회의" }) }));
    expect(screen.getByTestId("where").textContent).toBe("/?tab=calendar&date=2026-11-09&schedule=s1");
  });

  it("연결 추가: 내 업무·일정만 고를 수 있고, 고르거나 해제하면 저장된다", () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    const box = within(dialog()).getByRole("checkbox", { name: /권한 체계 설계/ });
    fireEvent.click(box);
    expect(stored().notes.find((note) => note.id === "nt-project-1")?.links).toContainEqual({ kind: "task", id: "t1122" });
    fireEvent.click(within(dialog()).getByRole("button", { name: NOTE_TEXT.linkDone }));
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.removeLink, { name: "권한 체계 설계" }) }));
    expect(stored().notes.find((note) => note.id === "nt-project-1")?.links).not.toContainEqual({ kind: "task", id: "t1122" });
  });

  it(".md로 내보내면 제목과 본문이 담긴 파일을 내려받는다", async () => {
    let blob: Blob | null = null;
    const createObjectURL = vi.fn((value: Blob) => {
      blob = value;
      return "blob:note";
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    renderNotes();
    await waitFor(() => expect((screen.getByRole("button", { name: NOTE_TEXT.undo }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.exportMd }));
    expect(click).toHaveBeenCalled();
    const text = await (blob as unknown as Blob).text();
    expect(text.startsWith("# 프로젝트 노트1\n\n## 교대 인수인계 체크리스트")).toBe(true);
    expect(screen.getByText(/프로젝트 노트1\.md/)).toBeTruthy();
  });

  it(".md 불러오기: 형식·크기를 확인하고, 위험한 링크는 빼고 본문을 바꾼다", async () => {
    renderNotes();
    await waitFor(() => expect((screen.getByRole("button", { name: NOTE_TEXT.undo }) as HTMLButtonElement).disabled).toBe(false));
    const input = screen.getByLabelText(NOTE_TEXT.importMd);
    fireEvent.change(input, { target: { files: [new File(["<script>"], "evil.html", { type: "text/html" })] } });
    expect(await screen.findByText(NOTE_TEXT.toastImportType)).toBeTruthy();
    fireEvent.change(input, { target: { files: [new File(["a".repeat(1_000_001)], "big.md")] } });
    expect(await screen.findByText(NOTE_TEXT.toastImportSize)).toBeTruthy();

    fireEvent.change(input, { target: { files: [new File(["## 가져온 문서\n\n[나쁜](javascript:alert(1)) [좋은](https://a.com)"], "doc.md")] } });
    await waitFor(() => expect(stored().notes.find((note) => note.id === "nt-project-1")?.markdown).toContain("## 가져온 문서"));
    const markdown = stored().notes.find((note) => note.id === "nt-project-1")?.markdown ?? "";
    expect(markdown).not.toContain("javascript:");
    expect(markdown).toContain("[좋은](https://a.com)");
    expect(title().value).toBe("프로젝트 노트1");
  });

  it("저장 공간이 부족하면 저장하지 못했다고 알린다", () => {
    renderNotes();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    fireEvent.change(title(), { target: { value: "바뀐 제목" } });
    expect(screen.getByText(NOTE_TEXT.toastStorageFull)).toBeTruthy();
    expect(screen.getByText(NOTE_TEXT.saveFailed)).toBeTruthy();
    expect(localStorage.getItem(NOTES_STORAGE_KEY)).toBeNull();
  });
});

/* ===== 1. 끌어서 순서 바꾸기 ===== */

/** 목록에서 보이는 순서(폴더·노트 test id) */
const treeOrder = () => Array.from(document.querySelectorAll("[data-testid^='tree-']")).map((element) => element.getAttribute("data-testid"));
const row = (id: string) => screen.getByTestId(id);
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

describe("1. 왼쪽 목록 끌어서 순서 바꾸기", () => {
  it("노트를 다른 노트 위로 끌면 놓을 자리 선이 보이고, 놓으면 순서가 바뀌고 새로고침 후에도 남는다", () => {
    const view = renderNotes();
    expect(treeOrder().indexOf("tree-note-nt-project-3")).toBeGreaterThan(treeOrder().indexOf("tree-note-nt-project-1"));
    dragTo("tree-note-nt-project-3", "tree-note-nt-project-1", 5);
    expect(row("tree-note-nt-project-1").querySelector(".bg-action")).toBeTruthy();
    fireEvent.drop(row("tree-note-nt-project-1"), { dataTransfer: dataTransfer() });
    const order = treeOrder();
    expect(order.indexOf("tree-note-nt-project-3")).toBe(order.indexOf("tree-note-nt-project-1") - 1);
    expect(row("tree-note-nt-project-1").querySelector(".bg-action")).toBeNull();

    view.unmount();
    renderNotes();
    const reloaded = treeOrder();
    expect(reloaded.indexOf("tree-note-nt-project-3")).toBe(reloaded.indexOf("tree-note-nt-project-1") - 1);
  });

  it("폴더 가운데에 놓으면 폴더 안으로 들어가고, 최상위에서 폴더와 노트를 섞어 놓을 수 있다", () => {
    renderNotes();
    dragTo("tree-note-nt-meeting-dec", "tree-folder-nf-mentor", 20);
    expect(row("tree-folder-nf-mentor").querySelector(".ring-2")).toBeTruthy();
    fireEvent.drop(row("tree-folder-nf-mentor"), { dataTransfer: dataTransfer() });
    expect(stored().notes.find((note) => note.id === "nt-meeting-dec")?.folderId).toBe("nf-mentor");

    dragTo("tree-folder-nf-personal", "tree-folder-nf-project", 2);
    fireEvent.drop(row("tree-folder-nf-project"), { dataTransfer: dataTransfer() });
    expect(treeOrder()[0]).toBe("tree-folder-nf-personal");
  });

  it("폴더를 자기 하위 폴더 위로 끌면 놓을 자리 선이 보이지 않고 놓아도 바뀌지 않는다", () => {
    renderNotes();
    const before = treeOrder();
    dragTo("tree-folder-nf-project", "tree-folder-nf-ai", 20);
    expect(row("tree-folder-nf-ai").querySelector(".ring-2, .bg-action")).toBeNull();
    fireEvent.drop(row("tree-folder-nf-ai"), { dataTransfer: dataTransfer() });
    expect(treeOrder()).toEqual(before);
    expect(stored().folders.find((folder) => folder.id === "nf-project")?.parentId).toBeNull();
  });

  it("바깥에서 끌어온 것(파일·글자)은 받지 않는다", () => {
    renderNotes();
    const before = treeOrder();
    dragOverAt(row("tree-note-nt-project-1"), 5);
    fireEvent.drop(row("tree-note-nt-project-1"), { dataTransfer: dataTransfer() });
    expect(treeOrder()).toEqual(before);
    expect(localStorage.getItem(NOTES_STORAGE_KEY)).toBeNull();
  });

  it("키보드로도 항목 메뉴의 위로·아래로 이동으로 순서를 바꾼다", () => {
    renderNotes();
    menuOf("프로젝트 노트2");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.moveUp }));
    const order = treeOrder();
    expect(order.indexOf("tree-note-nt-project-2")).toBe(order.indexOf("tree-note-nt-project-1") - 1);
  });

  it("최근 수정순·이름순 정렬에서는 끌 수 없고(직접 정렬에서만), 정렬 버튼으로 바꾼다", () => {
    renderNotes();
    expect(row("tree-note-nt-project-1").getAttribute("draggable")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortManual }));
    expect(row("tree-note-nt-project-1").getAttribute("draggable")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortUpdated }));
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.sortName }));
    expect(row("tree-note-nt-project-1").getAttribute("draggable")).toBe("true");
  });
});

/* ===== 2. 툴바 ===== */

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
const savedMarkdown = () => stored().notes.find((note) => note.id === "nt-project-1")?.markdown ?? "";

describe("2. 상단 툴바", () => {
  it("글자를 고르고 굵게·기울임·밑줄·취소선을 누르면 그 글자에 적용되고, 선택 영역이 그대로 남는다", async () => {
    renderNotes();
    const editor = await ready();
    const range = select(editor, "설비 가동 상태");
    expect(press(NOTE_TEXT.bold)).toBe(true);
    expect(editor.state.selection.from).toBe(range.from);
    expect(editor.state.selection.to).toBe(range.to);
    expect(editor.getHTML()).toContain("<strong>설비 가동 상태</strong>");
    expect(screen.getByRole("button", { name: NOTE_TEXT.bold }).getAttribute("aria-pressed")).toBe("true");
    press(NOTE_TEXT.italic);
    press(NOTE_TEXT.underline);
    press(NOTE_TEXT.strike);
    expect(editor.isActive("italic") && editor.isActive("underline") && editor.isActive("strike")).toBe(true);
    await waitFor(() => expect(savedMarkdown()).toMatch(/\*\*.*설비 가동 상태.*\*\*/));
    expect(savedMarkdown()).toContain("<u>");
    expect(savedMarkdown()).toContain("~~");
  });

  it("목록·번호·체크리스트·제목·인용·코드 블록은 커서가 있는 문단에 적용된다", async () => {
    renderNotes();
    const editor = await ready();
    select(editor, "체크리스트는 인수자와");
    press(NOTE_TEXT.orderedList);
    expect(editor.isActive("orderedList")).toBe(true);
    press(NOTE_TEXT.orderedList);
    press(NOTE_TEXT.bulletList);
    expect(editor.isActive("bulletList")).toBe(true);
    press(NOTE_TEXT.bulletList);
    press(NOTE_TEXT.checklist);
    expect(editor.isActive("taskList")).toBe(true);
    press(NOTE_TEXT.checklist);

    select(editor, "교대조 인수인계는");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.blockStyle }));
    press(NOTE_TEXT.heading3);
    expect(editor.isActive("heading", { level: 3 })).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.blockStyle }));
    press(NOTE_TEXT.paragraph);
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    press(NOTE_TEXT.quote);
    expect(editor.isActive("blockquote")).toBe(true);
    await waitFor(() => expect(savedMarkdown()).toMatch(/^> 교대조 인수인계는/m));
  });

  it("표·구분선·코드 블록을 넣고, 실행 취소·다시 실행이 된다", async () => {
    renderNotes();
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
    press(NOTE_TEXT.undo);
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    press(NOTE_TEXT.divider);
    expect(editor.getHTML()).toContain("<hr>");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    press(NOTE_TEXT.codeBlock);
    expect(editor.isActive("codeBlock")).toBe(true);
    await waitFor(() => expect(savedMarkdown()).toContain("---"));
  });

  it("링크: 고른 글자에 주소를 걸고, 잘못된 주소는 막고, 해제한다", async () => {
    renderNotes();
    const editor = await ready();
    select(editor, "누락 방지 방법");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.linkLabel), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.linkApply }));
    expect(screen.getByRole("alert").textContent).toBe(NOTE_TEXT.linkInvalid);
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.linkLabel), { target: { value: "https://wiki.example.com/handover" } });
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.linkApply }));
    expect(editor.getHTML()).toContain('href="https://wiki.example.com/handover"');
    await waitFor(() => expect(savedMarkdown()).toContain("[누락 방지 방법](https://wiki.example.com/handover)"));

    select(editor, "누락 방지 방법");
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.more }));
    press(NOTE_TEXT.linkRemove);
    expect(editor.getHTML()).not.toContain("wiki.example.com");
  });

  it("적용한 서식은 저장되어 다시 열어도(새로고침) 그대로다", async () => {
    const view = renderNotes();
    const editor = await ready();
    select(editor, "자재·공구 위치");
    press(NOTE_TEXT.bold);
    await waitFor(() => expect(savedMarkdown()).toContain("**자재·공구 위치**"));
    view.unmount();
    renderNotes();
    const reopened = await ready();
    expect(reopened.getHTML()).toContain("<strong>자재·공구 위치</strong>");
  });
});

/* ===== 3. 업무·일정·노트 링크 ===== */

describe("3. 업무·일정·노트 링크", () => {
  it("연결 창에서 이름으로 검색하고 종류로 걸러, 다른 노트를 연결한다", () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(NOTE_TEXT.addLink) }));
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.linkSearch), { target: { value: "12월" } });
    const results = within(dialog()).getByRole("list", { name: NOTE_TEXT.linkResults });
    expect(within(results).getByRole("checkbox", { name: /12월 주간회의 준비/ })).toBeTruthy();
    expect(within(results).getByRole("checkbox", { name: /일정.*12월 주간회의\b/ })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole("radio", { name: NOTE_TEXT.linkNotes }));
    expect(within(results).queryByRole("checkbox", { name: /일정/ })).toBeNull();
    fireEvent.click(within(results).getByRole("checkbox", { name: /12월 주간회의 준비/ }));
    expect(stored().notes.find((note) => note.id === "nt-project-1")?.links).toContainEqual({ kind: "note", id: "nt-meeting-dec" });
    // 지금 노트·다른 사람 노트는 고를 수 없다
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.linkSearch), { target: { value: "노트" } });
    expect(within(results).queryByRole("checkbox", { name: /프로젝트 노트1/ })).toBeNull();
    expect(within(results).queryByRole("checkbox", { name: /u2 개인 메모/ })).toBeNull();
    fireEvent.change(within(dialog()).getByLabelText(NOTE_TEXT.linkSearch), { target: { value: "없는-항목-zzz" } });
    expect(within(dialog()).getByText(NOTE_TEXT.linkSearchEmpty)).toBeTruthy();
  });

  it("연결한 노트 이름을 누르면 그 노트가 열리고, '12월 주간회의' 일정을 누르면 그 일정 상세로 간다", () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.openNote, { name: "API 설계 메모" }) }));
    expect(title().value).toBe("API 설계 메모");
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.openSchedule, { name: "12월 주간회의" }) }));
    expect(screen.getByTestId("where").textContent).toBe("/?tab=calendar&date=2026-12-07&schedule=s9");
  });

  it("다른 사람 노트를 가리키는 연결은 이름을 보이지 않고 열 수 없다", () => {
    localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({ ...stored(), notes: stored().notes.map((note) => (note.id === "nt-project-1" ? { ...note, links: [{ kind: "note", id: "nt-u2-1" }] } : note)) }),
    );
    renderNotes();
    expect(screen.queryByText("u2 개인 메모")).toBeNull();
    expect(screen.getByText(NOTE_TEXT.linkMissing)).toBeTruthy();
  });
});

/* ===== 4. 태그 ===== */

describe("4. 태그와 태그 검색", () => {
  it("태그 없이도 저장되고, 여러 태그를 넣었다 뺄 수 있다", async () => {
    renderNotes();
    fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.newFolder }).previousElementSibling as HTMLElement);
    fireEvent.change(title(), { target: { value: "태그 없는 메모" } });
    await waitFor(() => expect(stored().notes.find((note) => note.title === "태그 없는 메모")?.tags).toEqual([]));
    expect(screen.getByText(NOTE_TEXT.tagsEmpty)).toBeTruthy();
    ["API", "회의", "정리"].forEach((tag) => {
      fireEvent.click(screen.getByRole("button", { name: NOTE_TEXT.addTag }));
      fireEvent.change(screen.getByLabelText(NOTE_TEXT.tagInput), { target: { value: tag } });
      fireEvent.keyDown(screen.getByLabelText(NOTE_TEXT.tagInput), { key: "Enter" });
    });
    expect(stored().notes.find((note) => note.title === "태그 없는 메모")?.tags).toEqual(["API", "회의", "정리"]);
    fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.removeTag, { tag: "회의" }) }));
    expect(stored().notes.find((note) => note.title === "태그 없는 메모")?.tags).toEqual(["API", "정리"]);
  });

  it("왼쪽 검색에서 'API'를 찾으면 그 태그가 붙은 내 노트들이 함께 나오고, 맞은 태그가 강조된다", () => {
    renderNotes();
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "#API" } });
    const results = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    ["API 설계 메모", "API 오류 코드 정리", "12월 주간회의 준비"].forEach((name) => expect(within(results).getByRole("button", { name: new RegExp(name) })).toBeTruthy());
    expect(within(results).queryByText("u2 개인 메모")).toBeNull();
    expect(within(results).getAllByText("#API")[0].className).toContain("bg-action-soft");

    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "API" } });
    expect(within(results).getAllByRole("button").length).toBeGreaterThanOrEqual(3);
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "#설계" } });
    expect(within(results).getAllByRole("button").map((button) => button.textContent)).toEqual([expect.stringContaining("API 설계 메모")]);
    // 기존 검색(제목·본문)도 그대로 된다
    fireEvent.change(screen.getByLabelText(NOTE_TEXT.search), { target: { value: "인수인계" } });
    expect(within(results).getByRole("button", { name: /프로젝트 노트1/ })).toBeTruthy();
  });
});

describe("노트 화면 (api 모드)", () => {
  it("기존 서버 노트 화면과 템플릿 화면을 전환할 수 있다", () => {
    renderNotes("/notes", "api");
    expect(screen.getByRole("tab", { name: NOTE_TEXT.myNotes })).toBeTruthy();
    expect(screen.getByRole("tab", { name: SERVER_NOTES_TEXT.templates })).toBeTruthy();
    expect(screen.getByRole("button", { name: NOTE_TEXT.newNote })).toBeTruthy();
    expect(screen.queryByText(NOTE_TEXT.comingSoonDescription)).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: SERVER_NOTES_TEXT.templates }));
    expect(screen.getByRole("heading", { name: SERVER_NOTES_TEXT.templates })).toBeTruthy();
    expect(screen.getByRole("button", { name: SERVER_NOTES_TEXT.newTemplate })).toBeTruthy();
  });
});
describe("업무일지 템플릿 FE-BE 계약", () => {
  it("미리보기와 노트 생성에 업무일지 필드를 보낸다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/me/notes": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/me/note-folders": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/me/shared-notes": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/me/note-templates": () => jsonOk({ items: [{ id: 8, scope: "PERSONAL", projectId: null, kind: "WORKLOG", name: "업무일지", content: "{{linkedTask}} {{progress}} {{duration}} {{completion}}", updatedAt: "2026-12-05T00:00:00Z" }], nextCursor: null, hasNext: false }),
      "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/me/note-templates/8/preview": () => jsonOk({ content: "SCRUM-194 75% 90분 완료" }),
      "POST /api/me/note-templates/8/notes": () => jsonOk({ id: 51, folderId: null, title: "업무일지", content: "SCRUM-194 75% 90분 완료", createdAt: "2026-12-05T00:00:00Z", updatedAt: "2026-12-05T00:00:00Z", readOnly: false }),
    });
    renderNotes("/notes", "api");
    fireEvent.click(screen.getByRole("tab", { name: SERVER_NOTES_TEXT.templates }));
    await waitFor(() => expect(screen.getByRole("button", { name: SERVER_NOTES_TEXT.apply })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: SERVER_NOTES_TEXT.apply }));
    fireEvent.change(screen.getByLabelText(SERVER_NOTES_TEXT.linkedTask), { target: { value: "SCRUM-194" } });
    fireEvent.change(screen.getByLabelText(SERVER_NOTES_TEXT.progress), { target: { value: "75" } });
    fireEvent.change(screen.getByLabelText(SERVER_NOTES_TEXT.durationMinutes), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getAllByRole("button", { name: SERVER_NOTES_TEXT.preview }).at(-1)!);
    await waitFor(() => expect(calls.some((call) => call.method === "GET" && call.path.includes("linkedTask=SCRUM-194") && call.path.includes("progress=75") && call.path.includes("durationMinutes=90") && call.path.includes("completed=true"))).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: SERVER_NOTES_TEXT.createWorklogNote }));
    await waitFor(() => expect(calls.find((call) => call.method === "POST" && call.path === "/api/me/note-templates/8/notes")?.body).toMatchObject({ worklogFields: { linkedTask: "SCRUM-194", progress: 75, durationMinutes: 90, completed: true } }));
    expect(unexpected).toEqual([]);
  });
});

describe("업무 상세의 연결 노트", () => {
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
    fireEvent.click(screen.getByRole("button", { name: formatLabel(TASK_NOTE_TEXT.open, { name: "프로젝트 노트1" }) }));
    expect(screen.getByTestId("where").textContent).toBe("/notes?note=nt-project-1");
  });

  it("연결된 노트가 없는 업무에는 보이지 않는다", () => {
    renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: (<><OpenTask taskId="t302" /><TaskDetailPanel /></>) }] });
    expect(screen.queryByText(TASK_NOTE_TEXT.title)).toBeNull();
  });
});
