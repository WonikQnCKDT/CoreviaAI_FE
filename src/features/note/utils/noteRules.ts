import { NOTE_TAG_LABEL } from "@/features/note/i18n/ko";
import type { DropPosition, Note, NoteFolder, NoteLink, NotesSortMode, NotesState, TreeItemRef } from "@/features/note/types";

/**
 * 노트·폴더 규칙(화면·저장소와 무관한 순수 함수). 모든 변경 함수는 새 상태를 돌려주고,
 * 다른 사람(ownerId가 다른) 항목은 바꾸지 않는다. 현재 시각은 호출하는 쪽이 넘긴다.
 */

export const NOTE_TITLE_MAX = 200;
/** 서버 검증과 같다(NoteFolderRequest name ≤ 100) */
export const FOLDER_NAME_MAX = 100;
/** 노트 태그는 이 세 가지로 고정한다(서버 노트 API와 같은 코드). 화면에는 NOTE_TAG_LABEL로 보인다 */
export const NOTE_TAGS = ["WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"] as const;
export type NoteTagCode = (typeof NOTE_TAGS)[number];
export const isNoteTag = (value: unknown): value is NoteTagCode => typeof value === "string" && (NOTE_TAGS as readonly string[]).includes(value);
/** 태그 표시 이름. 고정 태그가 아닌 옛 값은 그대로 보인다 */
export const noteTagLabel = (tag: string) => (isNoteTag(tag) ? NOTE_TAG_LABEL[tag] : tag);
/** 노트 화면 주소의 검색어 파라미터(?q=). 다른 화면에서 태그 검색으로 노트 화면을 연다 */
export const NOTES_QUERY_PARAM = "q";
/** 주소로 받는 검색어 최대 길이(긴 주소로 검색칸을 채우지 않는다) */
export const NOTES_QUERY_MAX = 100;
/** 이 태그가 붙은 내 노트를 찾아 보이는 노트 화면 주소(예: /notes?q=%23업무일지) */
export const notesTagSearchPath = (tag: NoteTagCode) => `/notes?${new URLSearchParams({ [NOTES_QUERY_PARAM]: `#${noteTagLabel(tag)}` }).toString()}`;
/** 불러올 수 있는 .md 파일 크기(1MB) */
export const IMPORT_MAX_BYTES = 1_000_000;
const IMPORT_EXTENSIONS = [".md", ".markdown", ".txt"];
/** 폴더 깊이 제한(무한 루프·과도한 중첩 방지) */
const MAX_DEPTH = 20;

/** 링크로 허용하는 주소: http·https·mailto만(스크립트 실행 주소 차단) */
export const isSafeLinkUrl = (url: string) => /^(https?:\/\/|mailto:)/i.test(url.trim());

// eslint-disable-next-line no-control-regex -- 제어 문자를 지우려는 것이 목적이다
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const clean = (value: string, max: number) => value.replace(CONTROL_CHARS, "").trim().slice(0, max);

/* ===== 조회 ===== */

/** 이 사람의 노트·폴더만 남긴다(본인만 조회) */
export const ownedBy = (state: NotesState, ownerId: string): NotesState => ({
  folders: state.folders.filter((folder) => folder.ownerId === ownerId),
  notes: state.notes.filter((note) => note.ownerId === ownerId),
});

/** 목록의 한 줄(폴더 또는 노트) */
export type TreeEntry = { kind: "folder"; folder: NoteFolder } | { kind: "note"; note: Note };

const entryId = (entry: TreeEntry) => (entry.kind === "folder" ? entry.folder.id : entry.note.id);
const entryOrder = (entry: TreeEntry) => (entry.kind === "folder" ? entry.folder.order : entry.note.order);

/**
 * 한 폴더(또는 최상위) 바로 아래의 폴더·노트.
 * 어느 정렬이든 폴더를 위에, 노트를 아래에 둔다.
 * manual: 폴더끼리·노트끼리 끌어서 정한 순서. updated·name: 폴더는 이름순, 노트는 최근 수정순·이름순.
 */
export const treeChildren = function (state: NotesState, parentId: string | null, mode: NotesSortMode, titleOf: (note: Note) => string): TreeEntry[] {
  const folders = state.folders.filter((folder) => folder.parentId === parentId);
  const notes = state.notes.filter((note) => note.folderId === parentId);
  if (mode === "manual") {
    const byOrder = (a: TreeEntry, b: TreeEntry) => entryOrder(a) - entryOrder(b) || entryId(a).localeCompare(entryId(b));
    return [...folders.map((folder) => ({ kind: "folder" as const, folder })).sort(byOrder), ...notes.map((note) => ({ kind: "note" as const, note })).sort(byOrder)];
  }
  const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const sortedNotes = [...notes].sort((a, b) => (mode === "name" ? titleOf(a).localeCompare(titleOf(b), "ko") : b.updatedAt.localeCompare(a.updatedAt)));
  return [...sortedFolders.map((folder) => ({ kind: "folder" as const, folder })), ...sortedNotes.map((note) => ({ kind: "note" as const, note }))];
};

/** 폴더와 그 아래 모든 하위 폴더 id */
export const folderWithDescendants = function (folders: readonly NoteFolder[], folderId: string): Set<string> {
  const ids = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    folders.forEach((folder) => {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id);
        grew = true;
      }
    });
  }
  return ids;
};

/** 위에서부터의 폴더 경로(순환 저장값이 있어도 멈춘다) */
export const folderPath = function (folders: readonly NoteFolder[], folderId: string | null): NoteFolder[] {
  const path: NoteFolder[] = [];
  let current = folders.find((folder) => folder.id === folderId);
  while (current && path.length < MAX_DEPTH && !path.includes(current)) {
    path.unshift(current);
    const parentId = current.parentId;
    current = folders.find((folder) => folder.id === parentId);
  }
  return path;
};

/** 폴더 안의 바로 아래 폴더·노트 수 */
export const folderItemCount = (state: NotesState, folderId: string) =>
  state.folders.filter((folder) => folder.parentId === folderId).length + state.notes.filter((note) => note.folderId === folderId).length;

/** 제목이 빈 노트는 만든 순서대로 '무제 1', '무제 2'로 보인다 */
export const noteDisplayTitle = function (note: Note, notes: readonly Note[], untitled: (index: number) => string): string {
  const title = note.title.trim();
  if (title) return title;
  const order = notes.filter((item) => !item.title.trim()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return untitled(order.findIndex((item) => item.id === note.id) + 1);
};

/**
 * 검색어에 맞는 노트, 최근 수정순(대소문자·앞뒤 공백 무시).
 * 보통은 제목·본문·태그에서 찾고, '#회의록'처럼 '#'로 시작하면 그 이름의 태그가 붙은 노트만 찾는다.
 */
export const searchNotes = function (notes: readonly Note[], query: string): Note[] {
  const keyword = query.trim().toLowerCase();
  const tagOnly = keyword.startsWith("#");
  const tag = keyword.replace(/^#+/, "").trim();
  if (!keyword || (tagOnly && !tag)) return [];
  return notes
    .filter((note) =>
      tagOnly ? note.tags.some((item) => noteTagLabel(item).toLowerCase() === tag) : `${note.title}\n${note.markdown}\n${note.tags.map(noteTagLabel).join("\n")}`.toLowerCase().includes(keyword),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

/** 검색어와 맞는 태그(검색 결과에 강조해 보인다) */
export const matchedTags = function (note: Note, query: string): string[] {
  const keyword = query.trim().toLowerCase().replace(/^#+/, "").trim();
  if (!keyword) return [];
  const exact = query.trim().startsWith("#");
  return note.tags.filter((tag) => {
    const label = noteTagLabel(tag).toLowerCase();
    return exact ? label === keyword : label.includes(keyword);
  });
};

/** 이 업무·일정에 연결된 노트(본인 것만) */
export const notesLinkedTo = (state: NotesState, ownerId: string, link: NoteLink) =>
  state.notes.filter((note) => note.ownerId === ownerId && note.links.some((item) => item.kind === link.kind && item.id === link.id));

/* ===== 변경 ===== */

const ownFolder = (state: NotesState, ownerId: string, folderId: string | null) =>
  folderId === null || state.folders.some((folder) => folder.id === folderId && folder.ownerId === ownerId);

/** 이 폴더(또는 최상위) 맨 아래 순서 */
const nextOrder = (state: NotesState, ownerId: string, parentId: string | null) =>
  Math.max(
    0,
    ...state.folders.filter((folder) => folder.ownerId === ownerId && folder.parentId === parentId).map((folder) => folder.order),
    ...state.notes.filter((note) => note.ownerId === ownerId && note.folderId === parentId).map((note) => note.order),
  ) + 1;

export type FolderNameCheck = "ok" | "empty" | "tooLong";

export const checkFolderName = function (name: string): FolderNameCheck {
  const trimmed = name.trim();
  if (!trimmed) return "empty";
  return trimmed.length > FOLDER_NAME_MAX ? "tooLong" : "ok";
};

export const addFolder = function (
  state: NotesState,
  { id, ownerId, parentId, name }: { id: string; ownerId: string; parentId: string | null; name: string },
): NotesState {
  if (checkFolderName(name) !== "ok" || !ownFolder(state, ownerId, parentId)) return state;
  if (folderPath(state.folders, parentId).length >= MAX_DEPTH) return state;
  return { ...state, folders: [...state.folders, { id, ownerId, parentId, name: clean(name, FOLDER_NAME_MAX), order: nextOrder(state, ownerId, parentId) }] };
};

export const renameFolder = function (state: NotesState, ownerId: string, folderId: string, name: string): NotesState {
  if (checkFolderName(name) !== "ok") return state;
  return {
    ...state,
    folders: state.folders.map((folder) => (folder.id === folderId && folder.ownerId === ownerId ? { ...folder, name: clean(name, FOLDER_NAME_MAX) } : folder)),
  };
};

/** 폴더를 다른 폴더(또는 최상위) 아래로 옮긴다. 자기 자신·하위 폴더 안으로는 옮기지 않는다 */
export const moveFolder = function (state: NotesState, ownerId: string, folderId: string, parentId: string | null): NotesState {
  const target = state.folders.find((folder) => folder.id === folderId && folder.ownerId === ownerId);
  if (!target || target.parentId === parentId || !ownFolder(state, ownerId, parentId)) return state;
  if (parentId !== null && folderWithDescendants(state.folders, folderId).has(parentId)) return state;
  const order = nextOrder(state, ownerId, parentId);
  return { ...state, folders: state.folders.map((folder) => (folder.id === folderId ? { ...folder, parentId, order } : folder)) };
};

/** 폴더를 옮길 수 있는 곳(자기 자신·하위 폴더 제외) */
export const folderMoveTargets = function (folders: readonly NoteFolder[], folderId: string): NoteFolder[] {
  const blocked = folderWithDescendants(folders, folderId);
  return folders.filter((folder) => !blocked.has(folder.id));
};

export const addNote = function (
  state: NotesState,
  { id, ownerId, folderId, now, title = "", markdown = "" }: { id: string; ownerId: string; folderId: string | null; now: string; title?: string; markdown?: string },
): NotesState {
  const target = ownFolder(state, ownerId, folderId) ? folderId : null;
  const note: Note = { id, ownerId, title: clean(title, NOTE_TITLE_MAX), markdown, folderId: target, order: nextOrder(state, ownerId, target), tags: [], links: [], createdAt: now, updatedAt: now };
  return { ...state, notes: [note, ...state.notes] };
};

type NotePatch = Partial<Pick<Note, "title" | "markdown" | "tags" | "links">>;

export const updateNote = function (state: NotesState, ownerId: string, noteId: string, patch: NotePatch, now: string): NotesState {
  const next: NotePatch = { ...patch };
  if (next.title !== undefined) next.title = next.title.replace(CONTROL_CHARS, "").slice(0, NOTE_TITLE_MAX);
  return {
    ...state,
    notes: state.notes.map((note) => (note.id === noteId && note.ownerId === ownerId ? { ...note, ...next, updatedAt: now } : note)),
  };
};

export const moveNote = function (state: NotesState, ownerId: string, noteId: string, folderId: string | null, now: string): NotesState {
  if (!ownFolder(state, ownerId, folderId)) return state;
  const order = nextOrder(state, ownerId, folderId);
  return {
    ...state,
    notes: state.notes.map((note) => (note.id === noteId && note.ownerId === ownerId && note.folderId !== folderId ? { ...note, folderId, order, updatedAt: now } : note)),
  };
};

/* ===== 순서 바꾸기(끌어 놓기·한 칸 옮기기) ===== */

const findItem = (state: NotesState, ownerId: string, ref: TreeItemRef): NoteFolder | Note | undefined =>
  ref.kind === "folder"
    ? state.folders.find((folder) => folder.id === ref.id && folder.ownerId === ownerId)
    : state.notes.find((note) => note.id === ref.id && note.ownerId === ownerId);

/** 항목의 부모 폴더 id(최상위는 null). 내 항목이 아니면 undefined */
const parentOf = function (state: NotesState, ownerId: string, ref: TreeItemRef): string | null | undefined {
  if (ref.kind === "folder") return state.folders.find((folder) => folder.id === ref.id && folder.ownerId === ownerId)?.parentId;
  return state.notes.find((note) => note.id === ref.id && note.ownerId === ownerId)?.folderId;
};

/** 같은 부모 아래 항목들을 주어진 순서로 1, 2, 3… 다시 매긴다(옮긴 항목은 그 부모로 들어간다) */
const placeInOrder = function (state: NotesState, parentId: string | null, ordered: readonly TreeItemRef[]): NotesState {
  const rank = new Map(ordered.map((ref, index) => [`${ref.kind}:${ref.id}`, index + 1]));
  return {
    folders: state.folders.map((folder) => {
      const order = rank.get(`folder:${folder.id}`);
      return order === undefined ? folder : { ...folder, parentId, order };
    }),
    notes: state.notes.map((note) => {
      const order = rank.get(`note:${note.id}`);
      return order === undefined ? note : { ...note, folderId: parentId, order };
    }),
  };
};

const siblingsOf = (state: NotesState, ownerId: string, parentId: string | null): TreeItemRef[] =>
  treeChildren(ownedBy(state, ownerId), parentId, "manual", () => "").map((entry) => ({ kind: entry.kind, id: entryId(entry) }));

const sameRef = (a: TreeItemRef, b: TreeItemRef) => a.kind === b.kind && a.id === b.id;

/**
 * 끌어 놓은 결과를 반영한다. before·after는 대상 항목의 앞·뒤(같은 부모)에, inside는 대상 폴더의 맨 아래에 넣는다.
 * 폴더는 늘 노트 위에 보이므로 before·after는 같은 종류(폴더↔폴더, 노트↔노트) 사이에서만 받는다.
 * 다른 사람 항목, 자기 자신, 폴더를 자기 하위 폴더로 옮기는 경우는 바꾸지 않는다. 내용을 고친 것이 아니라 수정 시각은 그대로 둔다.
 */
export const reorderItem = function (state: NotesState, ownerId: string, dragged: TreeItemRef, target: TreeItemRef, position: DropPosition): NotesState {
  if (sameRef(dragged, target) || !findItem(state, ownerId, dragged) || !findItem(state, ownerId, target)) return state;
  if (position === "inside" && target.kind !== "folder") return state;
  if (position !== "inside" && dragged.kind !== target.kind) return state;
  const parentId = position === "inside" ? target.id : parentOf(state, ownerId, target);
  if (parentId === undefined) return state;
  if (dragged.kind === "folder" && parentId !== null && folderWithDescendants(state.folders, dragged.id).has(parentId)) return state;
  if (dragged.kind === "folder" && folderPath(state.folders, parentId).length >= MAX_DEPTH) return state;
  const siblings = siblingsOf(state, ownerId, parentId).filter((ref) => !sameRef(ref, dragged));
  if (position === "inside") return placeInOrder(state, parentId, [...siblings, dragged]);
  const index = siblings.findIndex((ref) => sameRef(ref, target));
  siblings.splice(position === "before" ? index : index + 1, 0, dragged);
  return placeInOrder(state, parentId, siblings);
};

/** 키보드로 한 칸 위(-1)·아래(+1)로 옮긴다. 폴더는 폴더끼리, 노트는 노트끼리 바꾸고, 맨 위·맨 아래면 그대로 둔다 */
export const shiftItem = function (state: NotesState, ownerId: string, item: TreeItemRef, direction: -1 | 1): NotesState {
  const parentId = parentOf(state, ownerId, item);
  if (parentId === undefined) return state;
  const siblings = siblingsOf(state, ownerId, parentId);
  const same = siblings.filter((ref) => ref.kind === item.kind);
  const index = same.findIndex((ref) => sameRef(ref, item));
  const next = index + direction;
  if (index < 0 || next < 0 || next >= same.length) return state;
  [same[index], same[next]] = [same[next], same[index]];
  const others = siblings.filter((ref) => ref.kind !== item.kind);
  return placeInOrder(state, parentId, item.kind === "folder" ? [...same, ...others] : [...others, ...same]);
};

/** 고정 태그만 남기고 중복을 뺀다(정해진 순서로) */
export const normalizeTags = (tags: readonly unknown[]): NoteTagCode[] => NOTE_TAGS.filter((code) => tags.includes(code));

/* ===== .md 파일 ===== */

/** 내보낼 파일 이름: 경로·예약 문자를 지우고 80자 이하, 비면 'note' */
export const markdownFileName = function (title: string): string {
  const base = title.replace(CONTROL_CHARS, "").replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 80);
  return `${base || "note"}.md`;
};

/** 내보낼 Markdown: 본문이 제목(# 제목)으로 시작하지 않으면 제목을 앞에 붙인다 */
export const noteMarkdownForExport = function (title: string, markdown: string): string {
  const body = markdown.trim();
  const heading = title.trim();
  if (!heading || body.startsWith(`# ${heading}`)) return `${body}\n`;
  return body ? `# ${heading}\n\n${body}\n` : `# ${heading}\n`;
};

export type ImportCheck = "ok" | "type" | "size" | "empty";

export const checkImportFile = function ({ name, size }: { name: string; size: number }): ImportCheck {
  const lower = name.toLowerCase();
  if (!IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "type";
  if (size <= 0) return "empty";
  return size > IMPORT_MAX_BYTES ? "size" : "ok";
};

/** 불러온 파일 이름에서 노트 제목을 만든다(확장자 제거) */
export const titleFromFileName = (name: string) => clean(name.replace(/\.(md|markdown|txt)$/i, ""), NOTE_TITLE_MAX);

/* ===== 저장값 검사 ===== */

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : null);

const parseFolder = function (raw: unknown): NoteFolder | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const ownerId = str(raw.ownerId);
  const name = str(raw.name);
  if (!id || !ownerId || !name) return null;
  const parentId = str(raw.parentId);
  const order = typeof raw.order === "number" && Number.isFinite(raw.order) ? raw.order : 0;
  return { id, ownerId, name: clean(name, FOLDER_NAME_MAX) || id, parentId, order };
};

const parseLink = function (raw: unknown): NoteLink | null {
  if (!isRecord(raw) || (raw.kind !== "task" && raw.kind !== "schedule" && raw.kind !== "milestone" && raw.kind !== "note" && raw.kind !== "knowledge")) return null;
  const id = str(raw.id);
  if (!id) return null;
  if (raw.kind !== "knowledge") return { kind: raw.kind, id };
  return {
    kind: "knowledge",
    id,
    sourceTitle: str(raw.sourceTitle),
    sourceVersionId: str(raw.sourceVersionId),
    sourceVersionNo: typeof raw.sourceVersionNo === "number" && Number.isInteger(raw.sourceVersionNo) ? raw.sourceVersionNo : undefined,
    createdAt: str(raw.createdAt),
  };
};

const parseNote = function (raw: unknown): Note | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const ownerId = str(raw.ownerId);
  const createdAt = str(raw.createdAt);
  const updatedAt = str(raw.updatedAt);
  if (!id || !ownerId || !createdAt || !updatedAt) return null;
  const tags = Array.isArray(raw.tags) ? normalizeTags(raw.tags) : [];
  const links = Array.isArray(raw.links) ? raw.links.map(parseLink).filter((link): link is NoteLink => link !== null) : [];
  return {
    id,
    ownerId,
    title: (str(raw.title) ?? "").slice(0, NOTE_TITLE_MAX),
    markdown: str(raw.markdown) ?? "",
    folderId: str(raw.folderId),
    // 순서가 없던 예전 저장값은 parseNotesState가 맨 뒤에 붙인다
    order: typeof raw.order === "number" && Number.isFinite(raw.order) ? raw.order : Number.NaN,
    tags,
    links,
    createdAt,
    updatedAt,
  };
};

/**
 * 저장소에서 읽은 값을 검사한다. 형식이 틀린 항목은 버리고, 없는 폴더·다른 사람 폴더를 가리키는 항목은 최상위로 올린다.
 * 형식 자체가 틀리면 null(호출하는 쪽이 시드로 시작)
 */
export const parseNotesState = function (raw: unknown): NotesState | null {
  if (!isRecord(raw) || !Array.isArray(raw.folders) || !Array.isArray(raw.notes)) return null;
  const folders = raw.folders.map(parseFolder).filter((folder): folder is NoteFolder => folder !== null);
  const folderOwner = new Map(folders.map((folder) => [folder.id, folder.ownerId]));
  const safeFolders = folders.map((folder) =>
    folder.parentId !== null && folderOwner.get(folder.parentId) !== folder.ownerId ? { ...folder, parentId: null } : folder,
  );
  // 순환(A의 부모가 B, B의 부모가 A)이 있으면 그 폴더를 최상위로 올린다
  const acyclic = safeFolders.map((folder) => {
    const seen = new Set<string>([folder.id]);
    let parentId = folder.parentId;
    while (parentId !== null) {
      if (seen.has(parentId) || seen.size > MAX_DEPTH) return { ...folder, parentId: null };
      seen.add(parentId);
      const nextParent: string | null = safeFolders.find((item) => item.id === parentId)?.parentId ?? null;
      parentId = nextParent;
    }
    return folder;
  });
  const parsed = raw.notes
    .map(parseNote)
    .filter((note): note is Note => note !== null)
    .map((note) => (note.folderId !== null && folderOwner.get(note.folderId) !== note.ownerId ? { ...note, folderId: null } : note));
  // 순서가 없는 노트는 같은 자리(작성자·폴더)의 맨 뒤에 차례로 붙인다
  const lastOrder = new Map<string, number>();
  const raise = (key: string, order: number) => lastOrder.set(key, Math.max(lastOrder.get(key) ?? 0, order));
  acyclic.forEach((folder) => raise(`${folder.ownerId}:${folder.parentId ?? ""}`, folder.order));
  parsed.forEach((note) => {
    if (Number.isFinite(note.order)) raise(`${note.ownerId}:${note.folderId ?? ""}`, note.order);
  });
  const notes = parsed.map((note) => {
    if (Number.isFinite(note.order)) return note;
    const key = `${note.ownerId}:${note.folderId ?? ""}`;
    const order = (lastOrder.get(key) ?? 0) + 1;
    lastOrder.set(key, order);
    return { ...note, order };
  });
  return { folders: acyclic, notes };
};

/**
 * 끌고 있는 위치로 놓을 자리를 정한다. 노트는 위 절반이면 앞, 아래 절반이면 뒤.
 * 폴더는 위 1/4이면 앞, 아래 1/4이면 뒤, 가운데면 폴더 안이다. 높이를 모르면(0) 뒤로 본다.
 */
export const dropPositionFor = function (kind: TreeItemRef["kind"], offsetY: number, height: number): DropPosition {
  const ratio = height > 0 ? offsetY / height : 1;
  if (kind === "note") return ratio < 0.5 ? "before" : "after";
  if (ratio < 0.25) return "before";
  return ratio > 0.75 ? "after" : "inside";
};
