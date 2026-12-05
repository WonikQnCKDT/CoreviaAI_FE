import { apiRequest, type ApiResult } from "@/shared/api/client";

export interface NoteFolderDto {
  id: number;
  parentId: number | null;
  name: string;
  sortOrder: number;
  defaultFolder: boolean;
}
export interface NoteSummaryDto {
  id: number;
  folderId: number;
  title: string;
  updatedAt: string;
}
export interface NoteDto extends NoteSummaryDto {
  content: string;
  createdAt: string;
  readOnly: boolean;
}
export interface NoteShareDto {
  id: number;
  shareType: "USER" | "PROJECT";
  targetId: number;
  targetName: string;
  createdAt: string;
}
interface CursorPageDto<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}
const query = (values: Record<string, string | number | null | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  });
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
};

/** Folders are always scoped to the authenticated owner; server-created inbox is immutable. */
export const fetchNoteFolders = (signal?: AbortSignal) =>
  apiRequest<NoteFolderDto[]>({ path: "/me/note-folders", signal });

export const createNoteFolder = (name: string, parentId: number | null, signal?: AbortSignal) =>
  apiRequest<NoteFolderDto>({
    method: "POST",
    path: "/me/note-folders",
    body: { name, parentId },
    signal,
  });

export const renameNoteFolder = (folderId: number, name: string, signal?: AbortSignal) =>
  apiRequest<NoteFolderDto>({
    method: "PATCH",
    path: `/me/note-folders/${folderId}`,
    body: { name },
    signal,
  });

export const moveNoteFolder = (folderId: number, parentId: number | null, signal?: AbortSignal) =>
  apiRequest<NoteFolderDto>({
    method: "PATCH",
    path: `/me/note-folders/${folderId}/move`,
    body: { parentId },
    signal,
  });

export const deleteNoteFolder = (folderId: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/me/note-folders/${folderId}`, signal });

export async function fetchNotes(folderId: number | null, signal?: AbortSignal): Promise<ApiResult<NoteSummaryDto[]>> {
  const items: NoteSummaryDto[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 50; page += 1) {
    const result = await apiRequest<CursorPageDto<NoteSummaryDto>>({
      path: `/me/notes${query({ folderId, cursor, size: 100 })}`,
      signal,
    });
    if (result.ok === false) return { ok: false, failure: result.failure };
    items.push(...(result.data?.items ?? []));
    if (!result.data?.hasNext || !result.data.nextCursor) break;
    cursor = result.data.nextCursor;
  }
  return { ok: true, data: items };
}

export const fetchNote = (noteId: number, signal?: AbortSignal) =>
  apiRequest<NoteDto>({ path: `/me/notes/${noteId}`, signal });

export const createNote = (input: { title: string; content?: string; folderId?: number | null }, signal?: AbortSignal) =>
  apiRequest<NoteDto>({
    method: "POST",
    path: "/me/notes",
    body: { title: input.title, content: input.content ?? "", folderId: input.folderId ?? null },
    signal,
  });

export const updateNote = (noteId: number, input: { title?: string; content?: string; folderId?: number }, signal?: AbortSignal) =>
  apiRequest<NoteDto>({
    method: "PATCH",
    path: `/me/notes/${noteId}`,
    body: input,
    signal,
  });

export const deleteNote = (noteId: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/me/notes/${noteId}`, signal });

export const exportNoteMarkdown = (noteId: number, signal?: AbortSignal) =>
  apiRequest<Blob>({ path: `/me/notes/${noteId}/export`, responseType: "blob", signal });

export const listNoteShares = (noteId: number, signal?: AbortSignal) =>
  apiRequest<NoteShareDto[]>({ path: `/me/notes/${noteId}/shares`, signal });

export const shareNote = (noteId: number, shareType: NoteShareDto["shareType"], targetId: number, signal?: AbortSignal) =>
  apiRequest<NoteShareDto>({
    method: "POST",
    path: `/me/notes/${noteId}/shares`,
    body: { shareType, targetId },
    signal,
  });

export const revokeNoteShare = (noteId: number, shareId: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/me/notes/${noteId}/shares/${shareId}`, signal });

export const fetchNotesSharedWithMe = async function (signal?: AbortSignal): Promise<ApiResult<NoteSummaryDto[]>> {
  const items: NoteSummaryDto[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 50; page += 1) {
    const result = await apiRequest<CursorPageDto<{ id: number; title: string; updatedAt: string }>>({
      path: `/me/shared-notes${query({ cursor, size: 100 })}`,
      signal,
    });
    if (result.ok === false) return { ok: false, failure: result.failure };
    items.push(...(result.data?.items ?? []).map(({ id, title, updatedAt }) => ({
      id,
      title,
      updatedAt,
      folderId: 0,
    })));
    if (!result.data?.hasNext || !result.data.nextCursor) break;
    cursor = result.data.nextCursor;
  }
  return { ok: true, data: items };
};

/** 프로젝트가 공유 대상으로 등록한 노트 ID 목록(FR-PSN-05). */
export const fetchProjectNoteIds = (projectId: number, signal?: AbortSignal) =>
  apiRequest<number[]>({ path: `/projects/${projectId}/notes`, signal });

/** 프로젝트에 노트를 만들고 프로젝트 읽기 공유를 함께 등록한다. */
export const createProjectNote = (projectId: number, title: string, content: string, signal?: AbortSignal) =>
  apiRequest<number>({
    method: "POST",
    path: `/projects/${projectId}/notes`,
    body: { title, content },
    signal,
  });
