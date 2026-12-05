import { apiRequest, type ApiResult } from "@/shared/api/client";

export interface ServerNote {
  id: number;
  folderId: number | null;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  readOnly: boolean;
}

export interface ServerNoteSummary {
  id: number;
  folderId: number | null;
  title: string;
  updatedAt: string;
}

export type TemplateScope = "PERSONAL" | "PROJECT" | "SYSTEM";
export interface ServerNoteTemplate {
  id: number;
  scope: TemplateScope;
  projectId: number | null;
  kind: string;
  name: string;
  content: string;
  updatedAt: string;
}

interface CursorPage<T> { items: T[]; nextCursor: string | null; hasNext: boolean }

const pageQuery = (cursor: string | null) => cursor ? `?cursor=${encodeURIComponent(cursor)}&size=100` : "?size=100";

export const fetchAllNotes = async function ({ signal }: { signal?: AbortSignal } = {}) {
  const all: ServerNoteSummary[] = [];
  let cursor: string | null = null;
  do {
    const result = await apiRequest<CursorPage<ServerNoteSummary>>({ path: `/me/notes${pageQuery(cursor)}`, signal });
    if (result.ok === false) return result;
    all.push(...(result.data?.items ?? []));
    cursor = result.data?.hasNext ? result.data.nextCursor : null;
  } while (cursor);
  return { ok: true as const, data: all };
};

export const getNote = (id: number, signal?: AbortSignal) => apiRequest<ServerNote>({ path: `/me/notes/${id}`, signal });
export const createNote = (input: { title: string; content: string }, signal?: AbortSignal) =>
  apiRequest<ServerNote>({ method: "POST", path: "/me/notes", body: input, signal });
export const updateNote = (id: number, input: { title?: string; content?: string }, signal?: AbortSignal) =>
  apiRequest<ServerNote>({ method: "PATCH", path: `/me/notes/${id}`, body: input, signal });
export const deleteNote = (id: number, signal?: AbortSignal) => apiRequest<null>({ method: "DELETE", path: `/me/notes/${id}`, signal });

export const fetchTemplates = async function (scope: TemplateScope, projectId?: number, signal?: AbortSignal) {
  const items: ServerNoteTemplate[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ scope, size: "100" });
    if (projectId !== undefined) query.set("projectId", String(projectId));
    if (cursor) query.set("cursor", cursor);
    const result = await apiRequest<CursorPage<ServerNoteTemplate>>({ path: `/me/note-templates?${query}`, signal });
    if (result.ok === false) return result;
    items.push(...(result.data?.items ?? []));
    cursor = result.data?.hasNext ? result.data.nextCursor : null;
  } while (cursor);
  return { ok: true as const, data: items };
};

export const createTemplate = (input: {
  scope: "PERSONAL" | "PROJECT"; projectId?: number; kind: string; name: string; content?: string; sourceNoteId?: number;
}, signal?: AbortSignal) => apiRequest<ServerNoteTemplate>({ method: "POST", path: "/me/note-templates", body: input, signal });
export const createSystemTemplate = (input: { kind: string; name: string; content: string }, signal?: AbortSignal) =>
  apiRequest<ServerNoteTemplate>({ method: "POST", path: "/admin/note-templates", body: input, signal });
export const updateTemplate = (id: number, input: { name?: string; content?: string }, signal?: AbortSignal) =>
  apiRequest<ServerNoteTemplate>({ method: "PATCH", path: `/me/note-templates/${id}`, body: input, signal });
export const updateSystemTemplate = (id: number, input: { name?: string; content?: string }, signal?: AbortSignal) =>
  apiRequest<ServerNoteTemplate>({ method: "PATCH", path: `/admin/note-templates/${id}`, body: input, signal });
export const removeTemplate = (id: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/me/note-templates/${id}`, signal });
export const removeSystemTemplate = (id: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/admin/note-templates/${id}`, signal });
export interface WorklogTemplateFields { linkedTask?: string; progress: number; durationMinutes: number; completed: boolean }
export const previewTemplate = (id: number, title: string, worklogFields?: WorklogTemplateFields, signal?: AbortSignal) => {
  const query = new URLSearchParams({ title });
  if (worklogFields) {
    query.set("linkedTask", worklogFields.linkedTask ?? "");
    query.set("progress", String(worklogFields.progress));
    query.set("durationMinutes", String(worklogFields.durationMinutes));
    query.set("completed", String(worklogFields.completed));
  }
  return apiRequest<{ content: string }>({ path: `/me/note-templates/${id}/preview?${query}`, signal });
};
export const applyTemplate = (id: number, title: string, worklogFields?: WorklogTemplateFields, signal?: AbortSignal) =>
  apiRequest<ServerNote>({ method: "POST", path: `/me/note-templates/${id}/notes`, body: { title, ...(worklogFields ? { worklogFields } : {}) }, signal });

export interface NoteHubRegistration {
  id: number; noteId: number; requesterUserId: number; status: "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
  approvedVersionId: number | null; changedAfterApproval: boolean; rejectReason: string | null;
  reviewedByUserId: number | null; reviewedAt: string | null;
}
export const requestHubRegistration = (noteId: number, signal?: AbortSignal) =>
  apiRequest<NoteHubRegistration>({ method: "POST", path: "/me/knowledge-hub/registrations", body: { noteId }, signal });

export const resultFailure = <T>(result: ApiResult<T>) => result.ok === false ? result.failure : null;
