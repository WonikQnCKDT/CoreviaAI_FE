import { describe, expect, it } from "vitest";
import type { Note, NoteFolder, NotesState } from "@/features/note/types";
import {
  addFolder,
  addNote,
  checkFolderName,
  checkImportFile,
  isNoteTag,
  dropPositionFor,
  folderItemCount,
  folderMoveTargets,
  folderPath,
  IMPORT_MAX_BYTES,
  isSafeLinkUrl,
  markdownFileName,
  matchedTags,
  moveFolder,
  moveNote,
  normalizeTags,
  NOTE_TAGS,
  noteDisplayTitle,
  noteMarkdownForExport,
  noteTagLabel,
  notesLinkedTo,
  ownedBy,
  parseNotesState,
  renameFolder,
  reorderItem,
  searchNotes,
  shiftItem,
  titleFromFileName,
  treeChildren,
  updateNote,
} from "@/features/note/utils/noteRules";

const NOW = "2026-11-30T01:00:00.000Z";
const folder = (id: string, parentId: string | null, ownerId = "u1", order = 1): NoteFolder => ({ id, ownerId, name: id, parentId, order });
const note = (id: string, folderId: string | null, patch: Partial<Note> = {}): Note => ({
  id,
  ownerId: "u1",
  title: id,
  markdown: "",
  folderId,
  order: 1,
  tags: [],
  links: [],
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...patch,
});

/** u1: a > b > c, d / u2: x */
const base = (): NotesState => ({
  folders: [folder("a", null), folder("b", "a"), folder("c", "b"), folder("d", null, "u1", 2), folder("x", null, "u2")],
  notes: [note("n1", "a"), note("n2", "c"), note("n3", null, { order: 3 }), note("nx", "x", { ownerId: "u2" })],
});

describe("ownedBy (본인만 조회)", () => {
  it("그 사람의 폴더·노트만 남긴다", () => {
    const mine = ownedBy(base(), "u1");
    expect(mine.folders.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
    expect(mine.notes.map((item) => item.id)).toEqual(["n1", "n2", "n3"]);
    expect(ownedBy(base(), "nobody")).toEqual({ folders: [], notes: [] });
  });
});

describe("폴더", () => {
  it("이름은 비울 수 없고 100자까지 된다", () => {
    expect(checkFolderName("  ")).toBe("empty");
    expect(checkFolderName("가".repeat(100))).toBe("ok");
    expect(checkFolderName("가".repeat(101))).toBe("tooLong");
  });

  it("폴더를 만들면 같은 부모의 마지막 순서가 되고, 이름의 제어 문자·앞뒤 공백은 지운다", () => {
    const next = addFolder(base(), { id: "e", ownerId: "u1", parentId: null, name: " 새\u0007 폴더 " });
    // 최상위의 폴더·노트(a 1, d 2, n3 3) 다음 순서
    expect(next.folders.at(-1)).toEqual({ id: "e", ownerId: "u1", parentId: null, name: "새 폴더", order: 4 });
  });

  it("다른 사람 폴더나 없는 폴더 아래에는 만들지 않는다", () => {
    const state = base();
    expect(addFolder(state, { id: "e", ownerId: "u1", parentId: "x", name: "e" })).toBe(state);
    expect(addFolder(state, { id: "e", ownerId: "u1", parentId: "none", name: "e" })).toBe(state);
    expect(addFolder(state, { id: "e", ownerId: "u1", parentId: null, name: "" })).toBe(state);
  });

  it("이름 바꾸기: 내 폴더만, 빈 이름은 무시", () => {
    expect(renameFolder(base(), "u1", "a", "가").folders[0].name).toBe("가");
    expect(renameFolder(base(), "u1", "a", " ").folders[0].name).toBe("a");
    expect(renameFolder(base(), "u1", "x", "가").folders[4].name).toBe("x");
  });

  it("이동: 자기 자신·하위 폴더 안으로는 못 옮기고, 최상위·다른 폴더로는 옮긴다", () => {
    const state = base();
    expect(moveFolder(state, "u1", "a", "c")).toBe(state);
    expect(moveFolder(state, "u1", "a", "a")).toBe(state);
    expect(moveFolder(state, "u1", "a", "x")).toBe(state);
    expect(moveFolder(state, "u1", "c", null).folders.find((item) => item.id === "c")?.parentId).toBeNull();
    expect(moveFolder(state, "u1", "b", "d").folders.find((item) => item.id === "b")).toMatchObject({ parentId: "d", order: 1 });
    expect(folderMoveTargets(state.folders, "a").map((item) => item.id)).toEqual(["d", "x"]);
  });

  it("경로는 위에서부터, 순환 저장값이 있어도 멈춘다", () => {
    expect(folderPath(base().folders, "c").map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(folderPath(base().folders, null)).toEqual([]);
    const loop = [folder("p", "q"), folder("q", "p")];
    expect(folderPath(loop, "p").length).toBeLessThanOrEqual(2);
  });

  it("폴더 안의 바로 아래 폴더·노트 수를 센다", () => {
    expect(folderItemCount(base(), "a")).toBe(2);
    expect(folderItemCount(base(), "d")).toBe(0);
  });
});

describe("노트", () => {
  it("새 노트는 맨 앞에 들어가고, 다른 사람 폴더를 고르면 최상위에 만든다", () => {
    const next = addNote(base(), { id: "new", ownerId: "u1", folderId: "x", now: NOW });
    // 최상위에는 a(1)·d(2)·n3(3)이 있어 맨 아래(4)에 들어간다
    expect(next.notes[0]).toMatchObject({ id: "new", folderId: null, order: 4, title: "", createdAt: NOW, updatedAt: NOW });
  });

  it("고치면 수정 시각이 바뀌고, 제목의 제어 문자를 지우며 200자로 자른다", () => {
    const next = updateNote(base(), "u1", "n1", { title: `a\u0000b${"c".repeat(300)}` }, NOW);
    const updated = next.notes.find((item) => item.id === "n1");
    expect(updated?.title.startsWith("ab")).toBe(true);
    expect(updated?.title).toHaveLength(200);
    expect(updated?.updatedAt).toBe(NOW);
  });

  it("다른 사람 노트는 고치거나 옮기지 않는다", () => {
    const state = base();
    expect(updateNote(state, "u1", "nx", { title: "탈취" }, NOW).notes.find((item) => item.id === "nx")?.title).toBe("nx");
    expect(moveNote(state, "u1", "nx", "a", NOW).notes.find((item) => item.id === "nx")?.folderId).toBe("x");
  });

  it("옮기기: 내 폴더·최상위로만, 같은 곳이면 수정 시각을 바꾸지 않는다", () => {
    expect(moveNote(base(), "u1", "n1", "d", NOW).notes[0]).toMatchObject({ folderId: "d", order: 1, updatedAt: NOW });
    expect(moveNote(base(), "u1", "n1", null, NOW).notes[0].folderId).toBeNull();
    expect(moveNote(base(), "u1", "n1", "x", NOW).notes[0].folderId).toBe("a");
    expect(moveNote(base(), "u1", "n1", "a", NOW).notes[0].updatedAt).toBe("2026-11-01T00:00:00.000Z");
  });

  it("제목이 빈 노트는 만든 순서대로 무제 1, 무제 2", () => {
    const notes = [note("late", null, { title: " ", createdAt: "2026-11-03T00:00:00.000Z" }), note("early", null, { title: "", createdAt: "2026-11-02T00:00:00.000Z" }), note("named", null)];
    const untitled = (index: number) => `무제 ${index}`;
    expect(notes.map((item) => noteDisplayTitle(item, notes, untitled))).toEqual(["무제 2", "무제 1", "named"]);
  });

  it("검색은 제목·본문·태그에서 찾고(대소문자·앞뒤 공백 무시), 빈 검색어는 결과 없음", () => {
    const notes = [
      note("t", null, { title: "Alpha", updatedAt: "2026-11-02T00:00:00.000Z" }),
      note("b", null, { markdown: "본문 alpha", updatedAt: "2026-11-03T00:00:00.000Z" }),
      note("g", null, { tags: ["ALPHA"] }),
      note("z", null),
    ];
    expect(searchNotes(notes, "  aLpHa ").map((item) => item.id)).toEqual(["b", "t", "g"]);
    expect(searchNotes(notes, "   ")).toEqual([]);
  });

  it("'#태그'로 쓰면 그 이름의 태그가 붙은 노트만(정확히 같은 이름, 대소문자 무시) 찾는다", () => {
    const notes = [
      note("api1", "a", { tags: ["API"], updatedAt: "2026-11-03T00:00:00.000Z" }),
      note("api2", "c", { tags: ["설계", "api"], updatedAt: "2026-11-02T00:00:00.000Z" }),
      note("apis", null, { tags: ["APIs"] }),
      note("body", null, { markdown: "API 본문" }),
    ];
    expect(searchNotes(notes, "#api").map((item) => item.id)).toEqual(["api1", "api2"]);
    expect(searchNotes(notes, " ## API ").map((item) => item.id)).toEqual(["api1", "api2"]);
    expect(searchNotes(notes, "#")).toEqual([]);
    // '#' 없이 쓰면 기존처럼 제목·본문·태그에서 찾는다
    expect(searchNotes(notes, "api").map((item) => item.id).sort()).toEqual(["api1", "api2", "apis", "body"]);
    expect(matchedTags(notes[2], "#api")).toEqual([]);
    expect(matchedTags(notes[2], "api")).toEqual(["APIs"]);
    expect(matchedTags(notes[1], "#API")).toEqual(["api"]);
  });

  it("연결된 노트는 그 사람 것만 찾는다", () => {
    const state: NotesState = { folders: [], notes: [note("m", null, { links: [{ kind: "task", id: "t1" }] }), note("o", null, { ownerId: "u2", links: [{ kind: "task", id: "t1" }] })] };
    expect(notesLinkedTo(state, "u1", { kind: "task", id: "t1" }).map((item) => item.id)).toEqual(["m"]);
    expect(notesLinkedTo(state, "u1", { kind: "schedule", id: "t1" })).toEqual([]);
  });
});

describe("태그·연결", () => {
  it("태그는 고정 태그 네 가지(진행보고서는 보고서용, SCRUM-154)만 남기고, 중복 없이 정해진 순서로 맞춘다", () => {
    expect(NOTE_TAGS).toEqual(["WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"]);
    expect(normalizeTags(["PROGRESS_REPORT", "WEEKLY_REPORT", "MEETING", "WORKLOG", "MEETING"])).toEqual(["WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"]);
    expect(noteTagLabel("PROGRESS_REPORT")).toBe("진행보고서");
    expect(normalizeTags(["검토", "meeting", 1, null])).toEqual([]);
    expect(normalizeTags([])).toEqual([]);
    expect(isNoteTag("MEETING")).toBe(true);
    expect(isNoteTag("회의록")).toBe(false);
    expect(noteTagLabel("WORKLOG")).toBe("업무일지");
    expect(noteTagLabel("옛태그")).toBe("옛태그");
  });

  it("'#회의록'처럼 태그 이름으로 찾으면 그 태그가 붙은 노트만 찾는다", () => {
    const tagged = note("t1", null, { title: "주간 점검", tags: ["MEETING"] });
    const plain = note("t2", null, { title: "회의록 정리법" });
    expect(searchNotes([tagged, plain], "#회의록").map((note) => note.id)).toEqual(["t1"]);
    expect(searchNotes([tagged, plain], "#MEETING")).toEqual([]);
    expect(searchNotes([tagged, plain], "회의록").map((note) => note.id).sort()).toEqual(["t1", "t2"]);
    expect(matchedTags(tagged, "#회의록")).toEqual(["MEETING"]);
    expect(matchedTags(tagged, "회의")).toEqual(["MEETING"]);
  });

});

describe("링크 주소", () => {
  it("http·https·mailto만 허용한다", () => {
    ["https://a.com", "http://a.com", " HTTPS://a.com", "mailto:a@b.c"].forEach((url) => expect(isSafeLinkUrl(url)).toBe(true));
    ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "vbscript:x", "//evil.com", "/notes", "ftp://a", ""].forEach((url) => expect(isSafeLinkUrl(url)).toBe(false));
  });
});

describe(".md 파일", () => {
  it("파일 이름은 경로·예약 문자를 지우고 80자 이하, 비면 note.md", () => {
    expect(markdownFileName("../../etc/passwd")).toBe("etc passwd.md");
    expect(markdownFileName('a\\b:c*d?e"f<g>h|i')).toBe("a b c d e f g h i.md");
    expect(markdownFileName("   ")).toBe("note.md");
    expect(markdownFileName("...")).toBe("note.md");
    expect(markdownFileName("가".repeat(100))).toBe(`${"가".repeat(80)}.md`);
  });

  it("내보낼 때 제목을 '# 제목'으로 붙이되, 이미 있으면 두 번 붙이지 않는다", () => {
    expect(noteMarkdownForExport("회의", "- 하나")).toBe("# 회의\n\n- 하나\n");
    expect(noteMarkdownForExport("회의", "# 회의\n\n본문")).toBe("# 회의\n\n본문\n");
    expect(noteMarkdownForExport("회의", "  ")).toBe("# 회의\n");
    expect(noteMarkdownForExport("", "본문")).toBe("본문\n");
  });

  it("불러오기: .md·.markdown·.txt만, 빈 파일·1MB 초과는 막는다", () => {
    expect(checkImportFile({ name: "a.MD", size: 10 })).toBe("ok");
    expect(checkImportFile({ name: "a.markdown", size: IMPORT_MAX_BYTES })).toBe("ok");
    expect(checkImportFile({ name: "a.txt", size: IMPORT_MAX_BYTES + 1 })).toBe("size");
    expect(checkImportFile({ name: "a.md", size: 0 })).toBe("empty");
    ["a.html", "a.md.exe", "md", "a.svg"].forEach((name) => expect(checkImportFile({ name, size: 10 })).toBe("type"));
  });

  it("파일 이름에서 제목을 만든다", () => {
    expect(titleFromFileName("회의록.md")).toBe("회의록");
    expect(titleFromFileName("a.b.markdown")).toBe("a.b");
  });
});

describe("parseNotesState (저장값 검사)", () => {
  it("형식이 틀리면 null", () => {
    [null, "x", [], { folders: [] }, { folders: "x", notes: [] }].forEach((raw) => expect(parseNotesState(raw)).toBeNull());
  });

  it("필수 값이 없는 항목은 버리고, 깨진 태그·연결은 걸러 낸다", () => {
    const parsed = parseNotesState({
      folders: [{ id: "a", ownerId: "u1", name: "A", parentId: null, order: 1 }, { id: "bad" }, "x"],
      notes: [
        { id: "n", ownerId: "u1", title: 3, markdown: "md", folderId: "a", tags: ["MEETING", "t", 1], links: [{ kind: "task", id: "t1" }, { kind: "evil", id: "x" }, { kind: "task" }], createdAt: NOW, updatedAt: NOW },
        { id: "no-owner", createdAt: NOW, updatedAt: NOW },
      ],
    });
    expect(parsed?.folders.map((item) => item.id)).toEqual(["a"]);
    expect(parsed?.notes).toEqual([{ id: "n", ownerId: "u1", title: "", markdown: "md", folderId: "a", order: 1, tags: ["MEETING"], links: [{ kind: "task", id: "t1" }], createdAt: NOW, updatedAt: NOW }]);
  });

  it("다른 사람 폴더·없는 폴더를 가리키면 최상위로, 순환하는 폴더도 최상위로 올린다", () => {
    const parsed = parseNotesState({
      folders: [
        { id: "mine", ownerId: "u1", name: "m", parentId: "theirs", order: 1 },
        { id: "theirs", ownerId: "u2", name: "t", parentId: null, order: 1 },
        { id: "p", ownerId: "u1", name: "p", parentId: "q", order: 1 },
        { id: "q", ownerId: "u1", name: "q", parentId: "p", order: 1 },
      ],
      notes: [
        { id: "n1", ownerId: "u1", folderId: "theirs", createdAt: NOW, updatedAt: NOW },
        { id: "n2", ownerId: "u1", folderId: "gone", createdAt: NOW, updatedAt: NOW },
      ],
    });
    expect(parsed?.folders.find((item) => item.id === "mine")?.parentId).toBeNull();
    const p = parsed?.folders.find((item) => item.id === "p");
    const q = parsed?.folders.find((item) => item.id === "q");
    expect(p?.parentId === null || q?.parentId === null).toBe(true);
    expect(parsed?.notes.map((item) => item.folderId)).toEqual([null, null]);
  });
});

describe("직접 정렬(끌어서 순서 바꾸기)", () => {
  const titleOf = (item: Note) => item.title;
  const ids = (state: NotesState, parentId: string | null) => treeChildren(ownedBy(state, "u1"), parentId, "manual", titleOf).map((entry) => (entry.kind === "folder" ? entry.folder.id : entry.note.id));

  it("어느 정렬이든 폴더를 노트 위에 두고, 직접 정렬은 폴더끼리·노트끼리 정한 순서를 따른다", () => {
    const state = base();
    expect(ids(state, null)).toEqual(["a", "d", "n3"]);
    const noteFirst = { ...state, notes: state.notes.map((item) => (item.id === "n3" ? { ...item, order: 0 } : item)) };
    expect(ids(noteFirst, null)).toEqual(["a", "d", "n3"]);
    const dFirst = { ...state, folders: state.folders.map((item) => (item.id === "d" ? { ...item, order: 0 } : item)) };
    expect(ids(dFirst, null)).toEqual(["d", "a", "n3"]);
    expect(treeChildren(ownedBy(noteFirst, "u1"), null, "updated", titleOf).map((entry) => entry.kind)).toEqual(["folder", "folder", "note"]);
  });

  it("앞·뒤에 놓으면 같은 종류끼리 같은 부모 안에서 순서를 1, 2, 3…으로 다시 매기고, 종류가 다르면 바꾸지 않는다", () => {
    const state = base();
    const before = reorderItem(state, "u1", { kind: "folder", id: "d" }, { kind: "folder", id: "a" }, "before");
    expect(ids(before, null)).toEqual(["d", "a", "n3"]);
    expect(before.folders.find((item) => item.id === "a")?.order).toBe(2);
    expect(before.notes.find((item) => item.id === "n3")?.updatedAt).toBe("2026-11-01T00:00:00.000Z");
    expect(reorderItem(state, "u1", { kind: "note", id: "n3" }, { kind: "folder", id: "a" }, "before")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "folder", id: "a" }, { kind: "note", id: "n3" }, "after")).toBe(state);
  });

  it("다른 폴더의 노트 앞에 놓으면 그 폴더로 옮긴다", () => {
    const next = reorderItem(base(), "u1", { kind: "note", id: "n3" }, { kind: "note", id: "n1" }, "before");
    expect(next.notes.find((item) => item.id === "n3")?.folderId).toBe("a");
    expect(ids(next, "a")).toEqual(["b", "n3", "n1"]);
  });

  it("폴더 안에 놓으면 그 폴더 맨 아래로 들어간다", () => {
    const next = reorderItem(base(), "u1", { kind: "note", id: "n3" }, { kind: "folder", id: "d" }, "inside");
    expect(next.notes.find((item) => item.id === "n3")).toMatchObject({ folderId: "d", order: 1 });
  });

  it("자기 자신, 자기 하위 폴더 안·옆, 노트 안, 다른 사람 항목은 바꾸지 않는다", () => {
    const state = base();
    expect(reorderItem(state, "u1", { kind: "folder", id: "a" }, { kind: "folder", id: "a" }, "before")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "folder", id: "a" }, { kind: "folder", id: "c" }, "inside")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "folder", id: "a" }, { kind: "folder", id: "c" }, "before")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "note", id: "n1" }, { kind: "note", id: "n3" }, "inside")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "note", id: "nx" }, { kind: "note", id: "n3" }, "before")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "note", id: "n3" }, { kind: "folder", id: "x" }, "inside")).toBe(state);
    expect(reorderItem(state, "u1", { kind: "note", id: "none" }, { kind: "note", id: "n3" }, "before")).toBe(state);
  });

  it("키보드로 같은 종류끼리 한 칸 위·아래로 옮기고, 그 종류의 맨 위·맨 아래에서는 그대로 둔다", () => {
    const state = base();
    expect(ids(shiftItem(state, "u1", { kind: "folder", id: "a" }, 1), null)).toEqual(["d", "a", "n3"]);
    expect(shiftItem(state, "u1", { kind: "folder", id: "a" }, -1)).toBe(state);
    // 마지막 폴더는 아래 노트와 바꾸지 않고, 첫 노트는 위 폴더와 바꾸지 않는다
    expect(shiftItem(state, "u1", { kind: "folder", id: "d" }, 1)).toBe(state);
    expect(shiftItem(state, "u1", { kind: "note", id: "n3" }, -1)).toBe(state);
    const twoNotes = reorderItem(state, "u1", { kind: "note", id: "n3" }, { kind: "folder", id: "a" }, "inside");
    expect(ids(twoNotes, "a")).toEqual(["b", "n1", "n3"]);
    expect(ids(shiftItem(twoNotes, "u1", { kind: "note", id: "n3" }, -1), "a")).toEqual(["b", "n3", "n1"]);
    expect(shiftItem(twoNotes, "u1", { kind: "note", id: "n1" }, -1)).toBe(twoNotes);
    expect(shiftItem(state, "u1", { kind: "note", id: "nx" }, -1)).toBe(state);
  });

  it("놓을 자리: 노트는 절반 기준, 폴더는 위·아래 1/4이면 앞·뒤, 가운데면 안, 높이를 모르면 뒤", () => {
    expect(dropPositionFor("note", 9, 20)).toBe("before");
    expect(dropPositionFor("note", 10, 20)).toBe("after");
    expect(dropPositionFor("folder", 4, 20)).toBe("before");
    expect(dropPositionFor("folder", 5, 20)).toBe("inside");
    expect(dropPositionFor("folder", 15, 20)).toBe("inside");
    expect(dropPositionFor("folder", 16, 20)).toBe("after");
    expect(dropPositionFor("folder", 0, 0)).toBe("after");
  });

  it("순서가 없던 예전 저장값은 같은 자리의 맨 뒤에 차례로 붙고, 노트 연결도 읽는다", () => {
    const parsed = parseNotesState({
      folders: [{ id: "f", ownerId: "u1", name: "f", parentId: null, order: 2 }],
      notes: [
        { id: "old1", ownerId: "u1", folderId: null, createdAt: NOW, updatedAt: NOW, links: [{ kind: "note", id: "old2" }] },
        { id: "old2", ownerId: "u1", folderId: null, createdAt: NOW, updatedAt: NOW },
        { id: "kept", ownerId: "u1", folderId: null, order: 5, createdAt: NOW, updatedAt: NOW },
      ],
    });
    expect(parsed?.notes.map((item) => [item.id, item.order])).toEqual([["old1", 6], ["old2", 7], ["kept", 5]]);
    expect(parsed?.notes[0].links).toEqual([{ kind: "note", id: "old2" }]);
  });
});
