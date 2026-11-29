// @vitest-environment jsdom
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import NotesPage from "@/pages/notes/page";
import TaskDetailPanel from "@/features/task/components/TaskDetailPanel";
import { NOTE_TEXT, TASK_NOTE_TEXT } from "@/features/note/i18n/ko";
import { NOTES_STORAGE_KEY, readNotesState } from "@/features/note/utils/noteStorage";
import { useDemoStore } from "@/stores/DemoStore";
import { formatLabel } from "@/shared/i18n/store";
import { renderApp } from "@test/support/appHarness";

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

const renderNotes = (route = "/notes", mode: "demo" | "api" = "demo") => renderApp({ mode, route, routes });
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
const stored = () => readNotesState();
const menuOf = (name: string) => fireEvent.click(screen.getByRole("button", { name: formatLabel(NOTE_TEXT.itemMenu, { name }) }));
const dialog = () => screen.getByRole("dialog");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("노트 화면 (데모)", () => {
  it("최근 수정한 내 노트를 열고, 다른 사람(u2) 노트는 보이지 않는다", () => {
    renderNotes();
    expect(title().value).toBe("프로젝트 노트1");
    expect(screen.getByRole("button", { name: /^프로젝트\s*\d/ })).toBeTruthy();
    expect(screen.queryByText("u2 개인 메모")).toBeNull();
    expect(screen.queryByText("내 메모")).toBeNull();
    expect(screen.getByText(NOTE_TEXT.privateOnly)).toBeTruthy();
  });

  it("주소로 다른 사람 노트를 열려고 하면 열지 않고 내 노트를 연다", () => {
    renderNotes("/notes?note=nt-u2-1");
    expect(title().value).toBe("프로젝트 노트1");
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
    expect(screen.getByTestId("where").textContent).toBe("/?tab=calendar&date=2026-11-09");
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

describe("노트 화면 (api 모드)", () => {
  it("서버 노트 API가 없어 준비 중 화면을 보인다", () => {
    renderNotes("/notes", "api");
    expect(screen.getByText(NOTE_TEXT.comingSoonDescription)).toBeTruthy();
    expect(screen.queryByLabelText(NOTE_TEXT.titleLabel)).toBeNull();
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
    renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: (<><OpenTask taskId="t141" /><TaskDetailPanel /></>) }] });
    expect(screen.queryByText(TASK_NOTE_TEXT.title)).toBeNull();
  });
});
