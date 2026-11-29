import type { Note, NoteFolder, NoteLink, NotesSortMode, NotesState } from "@/features/note/types";

/**
 * 노트·폴더 규칙(화면·저장소와 무관한 순수 함수). 모든 변경 함수는 새 상태를 돌려주고,
 * 다른 사람(ownerId가 다른) 항목은 바꾸지 않는다. 현재 시각은 호출하는 쪽이 넘긴다.
 */

export const NOTE_TITLE_MAX = 200;
export const FOLDER_NAME_MAX = 50;
export const TAG_MAX = 30;
export const TAGS_PER_NOTE_MAX = 10;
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

export const sortFolders = (folders: readonly NoteFolder[], mode: NotesSortMode) =>
  [...folders].sort((a, b) => (mode === "name" ? a.name.localeCompare(b.name, "ko") : a.order - b.order || a.name.localeCompare(b.name, "ko")));

export const sortNotes = (notes: readonly Note[], mode: NotesSortMode, titleOf: (note: Note) => string) =>
  [...notes].sort((a, b) => (mode === "name" ? titleOf(a).localeCompare(titleOf(b), "ko") : b.updatedAt.localeCompare(a.updatedAt)));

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

/** 검색어(제목·본문·태그, 대소문자·앞뒤 공백 무시)에 맞는 노트, 최근 수정순 */
export const searchNotes = function (notes: readonly Note[], query: string): Note[] {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return [];
  return notes
    .filter((note) => `${note.title}\n${note.markdown}\n${note.tags.join(" ")}`.toLowerCase().includes(keyword))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

/** 이 업무·일정에 연결된 노트(본인 것만) */
export const notesLinkedTo = (state: NotesState, ownerId: string, link: NoteLink) =>
  state.notes.filter((note) => note.ownerId === ownerId && note.links.some((item) => item.kind === link.kind && item.id === link.id));

/* ===== 변경 ===== */

const ownFolder = (state: NotesState, ownerId: string, folderId: string | null) =>
  folderId === null || state.folders.some((folder) => folder.id === folderId && folder.ownerId === ownerId);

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
  const order = state.folders.filter((folder) => folder.ownerId === ownerId && folder.parentId === parentId).reduce((max, folder) => Math.max(max, folder.order), 0) + 1;
  return { ...state, folders: [...state.folders, { id, ownerId, parentId, name: clean(name, FOLDER_NAME_MAX), order }] };
};

export const renameFolder = function (state: NotesState, ownerId: string, folderId: string, name: string): NotesState {
  if (checkFolderName(name) !== "ok") return state;
  return {
    ...state,
    folders: state.folders.map((folder) => (folder.id === folderId && folder.ownerId === ownerId ? { ...folder, name: clean(name, FOLDER_NAME_MAX) } : folder)),
  };
};

/** 폴더와 그 아래 하위 폴더·노트를 함께 지운다. 지운 노트 id를 함께 돌려준다 */
export const deleteFolder = function (state: NotesState, ownerId: string, folderId: string): { state: NotesState; removedNoteIds: string[] } {
  if (!state.folders.some((folder) => folder.id === folderId && folder.ownerId === ownerId)) return { state, removedNoteIds: [] };
  const ids = folderWithDescendants(state.folders, folderId);
  const removedNoteIds = state.notes.filter((note) => note.folderId !== null && ids.has(note.folderId)).map((note) => note.id);
  return {
    state: { folders: state.folders.filter((folder) => !ids.has(folder.id)), notes: state.notes.filter((note) => !removedNoteIds.includes(note.id)) },
    removedNoteIds,
  };
};

/** 폴더를 다른 폴더(또는 최상위) 아래로 옮긴다. 자기 자신·하위 폴더 안으로는 옮기지 않는다 */
export const moveFolder = function (state: NotesState, ownerId: string, folderId: string, parentId: string | null): NotesState {
  const target = state.folders.find((folder) => folder.id === folderId && folder.ownerId === ownerId);
  if (!target || target.parentId === parentId || !ownFolder(state, ownerId, parentId)) return state;
  if (parentId !== null && folderWithDescendants(state.folders, folderId).has(parentId)) return state;
  const order = state.folders.filter((folder) => folder.ownerId === ownerId && folder.parentId === parentId).reduce((max, folder) => Math.max(max, folder.order), 0) + 1;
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
  const note: Note = { id, ownerId, title: clean(title, NOTE_TITLE_MAX), markdown, folderId: target, tags: [], links: [], createdAt: now, updatedAt: now };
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
  return {
    ...state,
    notes: state.notes.map((note) => (note.id === noteId && note.ownerId === ownerId && note.folderId !== folderId ? { ...note, folderId, updatedAt: now } : note)),
  };
};

export const deleteNote = (state: NotesState, ownerId: string, noteId: string): NotesState => ({
  ...state,
  notes: state.notes.filter((note) => !(note.id === noteId && note.ownerId === ownerId)),
});

export type TagCheck = "ok" | "empty" | "tooLong" | "duplicate" | "full";

/** 태그: 앞의 '#'와 공백을 빼고 30자 이하, 노트당 10개, 중복 불가 */
export const checkTag = function (tags: readonly string[], raw: string): { check: TagCheck; tag: string } {
  const tag = raw.replace(CONTROL_CHARS, "").trim().replace(/^#+/, "").trim();
  if (!tag) return { check: "empty", tag };
  if (tag.length > TAG_MAX) return { check: "tooLong", tag };
  if (tags.includes(tag)) return { check: "duplicate", tag };
  if (tags.length >= TAGS_PER_NOTE_MAX) return { check: "full", tag };
  return { check: "ok", tag };
};

/** 업무·일정 연결을 켜고 끈다(같은 항목은 한 번만) */
export const toggleLink = (links: readonly NoteLink[], link: NoteLink): NoteLink[] =>
  links.some((item) => item.kind === link.kind && item.id === link.id)
    ? links.filter((item) => !(item.kind === link.kind && item.id === link.id))
    : [...links, link];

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
  if (!isRecord(raw) || (raw.kind !== "task" && raw.kind !== "schedule")) return null;
  const id = str(raw.id);
  return id ? { kind: raw.kind, id } : null;
};

const parseNote = function (raw: unknown): Note | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const ownerId = str(raw.ownerId);
  const createdAt = str(raw.createdAt);
  const updatedAt = str(raw.updatedAt);
  if (!id || !ownerId || !createdAt || !updatedAt) return null;
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === "string").slice(0, TAGS_PER_NOTE_MAX) : [];
  const links = Array.isArray(raw.links) ? raw.links.map(parseLink).filter((link): link is NoteLink => link !== null) : [];
  return {
    id,
    ownerId,
    title: (str(raw.title) ?? "").slice(0, NOTE_TITLE_MAX),
    markdown: str(raw.markdown) ?? "",
    folderId: str(raw.folderId),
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
  const notes = raw.notes
    .map(parseNote)
    .filter((note): note is Note => note !== null)
    .map((note) => (note.folderId !== null && folderOwner.get(note.folderId) !== note.ownerId ? { ...note, folderId: null } : note));
  return { folders: acyclic, notes };
};
