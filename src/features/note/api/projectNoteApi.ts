import { apiRequest, type ApiResult } from "@/shared/api/client";

export interface ProjectNoteFolder {
  id: number;
  parentId: number | null;
  name: string;
  sortOrder: number;
  defaultFolder: boolean;
}

interface ProjectNoteDto {
  id: number;
  folderId: number | null;
  title: string;
  updatedAt: string;
  authorUserId?: number | null;
  authorName?: string | null;
}

export interface ProjectNoteSummary {
  id: string;
  folderId: number | null;
  title: string;
  updatedAt: string;
  authorName: string;
}

export const fetchProjectNoteFolders = async function (projectId: number, signal?: AbortSignal): Promise<ApiResult<ProjectNoteFolder[]>> {
  return apiRequest<ProjectNoteFolder[]>({ path: `/projects/${projectId}/note-folders`, signal });
};

export const renameProjectNoteFolder = async function (projectId: number, folderId: number, name: string, signal?: AbortSignal): Promise<ApiResult<ProjectNoteFolder>> {
  return apiRequest<ProjectNoteFolder>({
    method: "PATCH",
    path: `/projects/${projectId}/note-folders/${folderId}`,
    body: { name: name.trim() },
    signal,
  });
};

export const deleteProjectNoteFolder = async function (projectId: number, folderId: number, signal?: AbortSignal): Promise<ApiResult<null>> {
  return apiRequest<null>({ method: "DELETE", path: `/projects/${projectId}/note-folders/${folderId}`, signal });
};

export const fetchProjectNotes = async function (projectId: number, signal?: AbortSignal): Promise<ApiResult<ProjectNoteSummary[]>> {
  const result = await apiRequest<ProjectNoteDto[]>({ path: `/projects/${projectId}/project-notes`, signal });
  if (result.ok === false) return result;
  const items = Array.isArray(result.data) ? result.data : [];
  return {
    ok: true,
    data: items
      .filter((item) => Number.isInteger(item?.id) && item.id > 0)
      .map((item) => ({ id: String(item.id), folderId: item.folderId ?? null, title: typeof item.title === "string" ? item.title : "", updatedAt: item.updatedAt ?? "", authorName: item.authorName ?? "" })),
  };
};

export function createProjectNote(projectId: number, title: string, signal?: AbortSignal): Promise<ApiResult<string>>;
export function createProjectNote(projectId: number, folderId: number, title: string, signal?: AbortSignal): Promise<ApiResult<string>>;
export async function createProjectNote(projectId: number, folderIdOrTitle: number | string, titleOrSignal?: string | AbortSignal, signal?: AbortSignal): Promise<ApiResult<string>> {
  const folderId = typeof folderIdOrTitle === "number" ? folderIdOrTitle : null;
  const title = typeof folderIdOrTitle === "string" ? folderIdOrTitle : typeof titleOrSignal === "string" ? titleOrSignal : "";
  const requestSignal = titleOrSignal instanceof AbortSignal ? titleOrSignal : signal;
  const body = folderId === null ? { title, content: "" } : { folderId, title, content: "" };
  const result = await apiRequest<number>({ method: "POST", path: `/projects/${projectId}/project-notes`, body, signal: requestSignal });
  if (result.ok === false) return result;
  return Number.isInteger(result.data) && result.data > 0 ? { ok: true, data: String(result.data) } : { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
}
