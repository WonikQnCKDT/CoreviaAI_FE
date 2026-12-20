import { apiRequest, type ApiResult } from "@/shared/api/client";
import type { Note, NoteFolder, NoteLink, NoteRelationLink, TreeItemRef, DropPosition } from "@/features/note/types";

/**
 * 개인 노트 API(FR-PSN-05, SCRUM-178). BE: /api/me/note-folders, /api/me/notes, /api/me/notes/{id}/links.
 * 본인 노트·폴더만 다루고, 본문은 Markdown 문자열(content)이다. 폴더를 정하지 않은 노트는 기본 폴더(수신함)에 들어간다.
 *
 * 데모 확장(데모 API만 지원, 서버 API에는 없다): 태그(tags), 끌어서 정한 순서(sortOrder·note-tree),
 * 노트 ↔ 노트 연결(NOTE). api 모드 화면은 이 기능을 쓰지 않는다(usesDemoExtras).
 */

interface FolderDto {
  id: number;
  parentId: number | null;
  name: string;
  sortOrder: number;
  defaultFolder: boolean;
}

interface NoteSummaryDto {
  id: number;
  folderId: number | null;
  title: string;
  updatedAt: string;
  /** 데모 확장 */
  tags?: string[];
  /** 데모 확장 */
  sortOrder?: number;
}

interface NoteDto extends NoteSummaryDto {
  content: string | null;
  createdAt: string;
  readOnly: boolean;
}

export type NoteLinkTarget = "TASK" | "PERSONAL_EVENT" | "MILESTONE" | "NOTE" | "KNOWLEDGE";

interface NoteLinkDto {
  id: number;
  targetType: NoteLinkTarget;
  targetId: number;
  createdAt: string;
	sourceTitle?: string | null;
	sourceVersionId?: number | null;
	sourceVersionNo?: number | null;
}

interface CursorPageDto<T> {
  items: T[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

/** 서버 검증과 같은 길이 제한 */
export const NOTE_CONTENT_MAX = 50_000;
/** 목록을 끝까지 받을 때의 상한(100 × 20 = 2,000개) */
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

const ME = "me";
const enc = (value: number | string) => encodeURIComponent(String(value));
const notePath = (noteId: string) => `/me/notes/${enc(noteId)}`;
const folderPath = (folderId: string) => `/me/note-folders/${enc(folderId)}`;

const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;
const idOrNull = (value: unknown) => (isPositive(value) ? String(value) : null);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const tagsOf = (value: unknown) => (Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string") : []);

const LINK_KIND: Record<NoteLinkTarget, NoteLink["kind"]> = { TASK: "task", PERSONAL_EVENT: "schedule", MILESTONE: "milestone", NOTE: "note", KNOWLEDGE: "knowledge" };
const LINK_TARGET: Record<NoteRelationLink["kind"], NoteLinkTarget> = { task: "TASK", schedule: "PERSONAL_EVENT", milestone: "MILESTONE", note: "NOTE" };
const isRelationLink = (link: NoteLink): link is NoteRelationLink => link.kind !== "knowledge";

const map = <T, R>(result: ApiResult<T>, convert: (data: T) => R): ApiResult<R> => (result.ok === false ? { ok: false, failure: result.failure } : { ok: true, data: convert(result.data) });

/* ===== 변환(서버 응답 → 화면 모델) ===== */

/** 폴더. ownerId는 화면 모델에서 '나'로 둔다(본인 것만 내려온다) */
export const toFolder = (dto: FolderDto): NoteFolder => ({ id: String(dto.id), ownerId: ME, name: text(dto.name), parentId: idOrNull(dto.parentId), order: Number.isFinite(dto.sortOrder) ? dto.sortOrder : 0 });

/** 목록의 노트. 본문은 상세에서 받으므로 비워 둔다 */
export const toNoteSummary = (dto: NoteSummaryDto): Note => ({
  id: String(dto.id),
  ownerId: ME,
  title: text(dto.title),
  markdown: "",
  folderId: idOrNull(dto.folderId),
  order: typeof dto.sortOrder === "number" && Number.isFinite(dto.sortOrder) ? dto.sortOrder : 0,
  tags: tagsOf(dto.tags),
  links: [],
  createdAt: text(dto.updatedAt),
  updatedAt: text(dto.updatedAt),
});

export const toNote = (dto: NoteDto): Note => ({ ...toNoteSummary(dto), markdown: text(dto.content), createdAt: text(dto.createdAt) || text(dto.updatedAt), readOnly: dto.readOnly });

export const toLink = (dto: NoteLinkDto): NoteLink | null => {
  if (!isPositive(dto.id) || !isPositive(dto.targetId) || !Object.hasOwn(LINK_KIND, dto.targetType)) return null;
  const base = { kind: LINK_KIND[dto.targetType], id: String(dto.targetId), linkId: String(dto.id) };
  return base.kind === "knowledge"
    ? { ...base, createdAt: text(dto.createdAt), sourceTitle: text(dto.sourceTitle) || undefined, sourceVersionId: idOrNull(dto.sourceVersionId) ?? undefined, sourceVersionNo: isPositive(dto.sourceVersionNo) ? dto.sourceVersionNo : undefined }
    : base;
};

export interface SavedSelection { noteId: number; folderId: number }

/** 지식 허브 문서/선택 내용을 서버에서 권한 검증 후 내 노트로 복사한다. */
export const saveKnowledgeToNote = (input: { sourceId: number; sourceVersionId?: number; selectedText?: string; wholeDocument: boolean; folderId: string | null }) =>
  apiRequest<SavedSelection>({
    method: "POST",
    path: "/me/notes/selections",
    body: {
      sourceType: "KNOWLEDGE",
      sourceId: input.sourceId,
      sourceVersionId: input.sourceVersionId,
      selectedText: input.selectedText,
      wholeDocument: input.wholeDocument,
      folderId: input.folderId ? Number(input.folderId) : null,
    },
  });

/* ===== 폴더 ===== */

export interface FolderList {
  folders: NoteFolder[];
  /** 기본 폴더(수신함). 지우거나 옮길 수 없다 */
  defaultFolderId: string | null;
}

export const fetchFolders = async function ({ signal }: { signal?: AbortSignal } = {}): Promise<ApiResult<FolderList>> {
  const result = await apiRequest<FolderDto[]>({ path: "/me/note-folders", signal });
  return map(result, (items) => {
    const valid = (items ?? []).filter((item) => item && isPositive(item.id));
    return { folders: valid.map(toFolder), defaultFolderId: idOrNull(valid.find((item) => item.defaultFolder)?.id) };
  });
};

export const createFolder = async ({ parentId, name, requestId }: { parentId: string | null; name: string; requestId: string }) =>
  map(await apiRequest<FolderDto>({ method: "POST", path: "/me/note-folders", body: { requestId, parentId: parentId === null ? null : Number(parentId), name: name.trim() } }), toFolder);

export const renameFolder = async ({ folderId, name }: { folderId: string; name: string }) =>
  map(await apiRequest<FolderDto>({ method: "PATCH", path: folderPath(folderId), body: { name: name.trim() } }), toFolder);

export const moveFolder = async ({ folderId, parentId }: { folderId: string; parentId: string | null }) =>
  map(await apiRequest<FolderDto>({ method: "PATCH", path: `${folderPath(folderId)}/move`, body: { parentId: parentId === null ? null : Number(parentId) } }), toFolder);

/** 빈 폴더만 지운다(하위 폴더·노트가 있으면 409) */
export const deleteFolder = async ({ folderId }: { folderId: string }) => map(await apiRequest<null>({ method: "DELETE", path: folderPath(folderId) }), () => null);

/* ===== 노트 ===== */

/** 내 노트 목록을 끝까지 받는다(본문 없이). 상한을 넘으면 truncated */
export const fetchAllNotes = async function ({ signal, tag }: { signal?: AbortSignal; tag?: "WORKLOG" | "MEETING" | "WEEKLY_REPORT" | "PROGRESS_REPORT" } = {}): Promise<ApiResult<{ notes: Note[]; truncated: boolean }>> {
  const notes: Note[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({ size: String(PAGE_SIZE) });
    if (tag) query.set("tag", tag);
    if (cursor) query.set("cursor", cursor);
    const result: ApiResult<CursorPageDto<NoteSummaryDto>> = await apiRequest<CursorPageDto<NoteSummaryDto>>({ path: `/me/notes?${query}`, signal });
    if (result.ok === false) return { ok: false, failure: result.failure };
    notes.push(...(result.data.items ?? []).filter((item) => item && isPositive(item.id)).map(toNoteSummary));
    if (!result.data.hasNext || !result.data.nextCursor) return { ok: true, data: { notes, truncated: false } };
    cursor = result.data.nextCursor;
  }
  return { ok: true, data: { notes, truncated: true } };
};

export const fetchNote = async ({ noteId, signal }: { noteId: string; signal?: AbortSignal }) => map(await apiRequest<NoteDto>({ path: notePath(noteId), signal }), toNote);

export const createNote = async ({ folderId, title, content = "", requestId }: { folderId: string | null; title: string; content?: string; requestId: string }) =>
  map(await apiRequest<NoteDto>({ method: "POST", path: "/me/notes", body: { requestId, folderId: folderId === null ? null : Number(folderId), title, content } }), toNote);

/** 바꿀 항목만 보낸다(서버는 빠진 항목을 그대로 둔다). tags는 데모 확장 */
export interface NotePatchInput {
  title?: string;
  content?: string;
  folderId?: string;
  tags?: string[];
}

export const updateNote = async function ({ noteId, patch }: { noteId: string; patch: NotePatchInput }) {
  const body: Record<string, unknown> = {};
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.content !== undefined) body.content = patch.content;
  if (patch.folderId !== undefined) body.folderId = Number(patch.folderId);
  if (patch.tags !== undefined) body.tags = patch.tags;
  return map(await apiRequest<NoteDto>({ method: "PATCH", path: notePath(noteId), body }), toNote);
};

export const deleteNote = async ({ noteId }: { noteId: string }) => map(await apiRequest<null>({ method: "DELETE", path: notePath(noteId) }), () => null);

/* ===== 연결 ===== */

export const fetchLinks = async ({ noteId, signal }: { noteId: string; signal?: AbortSignal }) =>
  map(await apiRequest<NoteLinkDto[]>({ path: `${notePath(noteId)}/links`, signal }), (items) => (items ?? []).map(toLink).filter((link): link is NoteLink => link !== null));

export const addLink = async function ({ noteId, link }: { noteId: string; link: NoteRelationLink }): Promise<ApiResult<NoteRelationLink>> {
  const result = await apiRequest<NoteLinkDto>({ method: "POST", path: `${notePath(noteId)}/links`, body: { targetType: LINK_TARGET[link.kind], targetId: Number(link.id) } });
  if (result.ok === false) return { ok: false, failure: result.failure };
  const saved = toLink(result.data);
  if (!saved || !isRelationLink(saved)) return { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
  return { ok: true, data: saved };
};

export const removeLink = async ({ noteId, linkId }: { noteId: string; linkId: string }) =>
  map(await apiRequest<null>({ method: "DELETE", path: `${notePath(noteId)}/links/${enc(linkId)}` }), () => null);

/* ===== 데모 확장: 끌어서 순서 바꾸기 ===== */

const refBody = (ref: TreeItemRef) => ({ kind: ref.kind, id: Number(ref.id) });

export const reorderTree = async ({ dragged, target, position }: { dragged: TreeItemRef; target: TreeItemRef; position: DropPosition }) =>
  map(await apiRequest<null>({ method: "POST", path: "/me/note-tree/reorder", body: { dragged: refBody(dragged), target: refBody(target), position } }), () => null);

export const shiftTreeItem = async ({ item, direction }: { item: TreeItemRef; direction: -1 | 1 }) =>
  map(await apiRequest<null>({ method: "POST", path: "/me/note-tree/shift", body: { item: refBody(item), direction } }), () => null);
