import { apiRequest, type ApiResult } from "@/shared/api/client";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import {
  DEFAULT_FILE_QUERY,
  FILE_TRANSFER_TIMEOUT_MS,
  fileListSearch,
  toFilePage,
  type FileDto,
  type FileEntry,
  type FileFolder,
  type FilePage,
  type FilePageDto,
  type FileQuery,
  type FileSpace,
} from "@/features/file/api/fileSpace";

/**
 * 프로젝트 파일 API (Confluence 08 '프로젝트 파일', FR-DOC-09, SCRUM-181).
 * 올리기·목록·받기는 프로젝트 멤버, 삭제는 올린 사람 또는 PM.
 * 폴더 만들기·목록·같은 프로젝트 안 이동은 SCRUM-181.
 */

export type { FileFolder } from "@/features/file/api/fileSpace";
export { FILE_TRANSFER_TIMEOUT_MS } from "@/features/file/api/fileSpace";

export interface ProjectFile extends FileEntry {
  uploaderId: number;
}

export type ProjectFilePage = FilePage<ProjectFile>;

type ProjectFileDto = FileDto & { uploaderId: number };

const filesPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/files`;
const filePath = (projectId: number, fileId: number) => `${filesPath(projectId)}/${encodeURIComponent(String(fileId))}`;

const toFile = ({ id, originalName, sizeBytes, uploaderId, createdAt, folderId, favorite }: ProjectFileDto): ProjectFile => ({
  id,
  name: originalName,
  sizeBytes,
  uploaderId,
  createdAt,
  folderId: folderId ?? null,
  favorite: favorite === true,
});

/** GET — 조건(검색어·정렬·종류·즐겨찾기)에 맞는 커서 목록. 기본은 최근에 올린 순 */
export const fetchProjectFiles = async function ({
  projectId,
  query = DEFAULT_FILE_QUERY,
  cursor,
  signal,
  size,
}: {
  projectId: number;
  query?: FileQuery;
  cursor?: string | null;
  signal?: AbortSignal;
  size?: number;
}): Promise<ApiResult<ProjectFilePage>> {
  const result = await apiRequest<FilePageDto<ProjectFileDto> | null>({ path: `${filesPath(projectId)}${fileListSearch(query, cursor ?? null, size)}`, signal });
  if (result.ok === false) return result;
  return { ok: true, data: toFilePage(result.data, toFile) };
};

/**
 * 같은 파일 객체·같은 프로젝트의 재시도에는 같은 requestId를 보낸다(응답 유실 뒤 재업로드가 중복 저장되지 않도록).
 * 성공하면 버린다. 파일 객체가 바뀌면 새 requestId를 만든다.
 */
const pendingUploadIds = new WeakMap<File, { projectId: number; requestId: string }>();

const uploadRequestIdFor = function (projectId: number, file: File): string {
  const pending = pendingUploadIds.get(file);
  if (pending && pending.projectId === projectId) return pending.requestId;
  const requestId = newRequestId();
  pendingUploadIds.set(file, { projectId, requestId });
  return requestId;
};

/** POST multipart(파트 file·requestId) — 한 번에 한 파일. 결과를 모르는 실패를 자동으로 다시 보내지 않는다 */
export const uploadProjectFile = async function ({
  projectId,
  file,
  signal,
}: {
  projectId: number;
  file: File;
  signal?: AbortSignal;
}): Promise<ApiResult<ProjectFile>> {
  const body = new FormData();
  body.append("file", file, file.name);
  body.append("requestId", uploadRequestIdFor(projectId, file));
  const result = await apiRequest<ProjectFileDto>({ method: "POST", path: filesPath(projectId), body, signal, timeoutMs: FILE_TRANSFER_TIMEOUT_MS });
  if (result.ok === true) pendingUploadIds.delete(file);
  return result.ok === true ? { ok: true, data: toFile(result.data) } : result;
};

/** GET .../download — 원본 바이트. 받을 때마다 서버가 감사 로그를 남긴다 */
export const downloadProjectFile = ({ projectId, fileId, signal }: { projectId: number; fileId: number; signal?: AbortSignal }) =>
  apiRequest<Blob>({ path: `${filePath(projectId, fileId)}/download`, responseType: "blob", signal, timeoutMs: FILE_TRANSFER_TIMEOUT_MS });

/** DELETE — 되돌릴 수 없다 */
export const deleteProjectFile = ({ projectId, fileId }: { projectId: number; fileId: number }) =>
  apiRequest<null>({ method: "DELETE", path: filePath(projectId, fileId) });

/** GET /folders — 같은 프로젝트의 폴더 */
export const fetchFileFolders = async function ({
  projectId,
  signal,
}: {
  projectId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<FileFolder[]>> {
  const result = await apiRequest<FileFolder[] | null>({ path: `${filesPath(projectId)}/folders`, signal });
  if (result.ok === false) return result;
  return { ok: true, data: result.data ?? [] };
};

/** POST /folders — 이름에 슬래시가 있으면 서버가 거절한다 */
export const createFileFolder = ({ projectId, name, requestId }: { projectId: number; name: string; requestId: string }) =>
  apiRequest<FileFolder>({ method: "POST", path: `${filesPath(projectId)}/folders`, body: { requestId, name } });

/** PATCH /folders/{folderId} — 폴더 이름 바꾸기(SCRUM-208). 규칙은 만들기와 같다 */
export const renameFileFolder = ({ projectId, folderId, name }: { projectId: number; folderId: number; name: string }) =>
  apiRequest<FileFolder>({ method: "PATCH", path: `${filesPath(projectId)}/folders/${folderId}`, body: { name } });

/** DELETE /folders/{folderId} — 폴더를 지우고 안의 파일은 폴더 없음으로 옮긴다(SCRUM-208) */
export const deleteFileFolder = ({ projectId, folderId }: { projectId: number; folderId: number }) =>
  apiRequest<null>({ method: "DELETE", path: `${filesPath(projectId)}/folders/${folderId}` });

/** PATCH /{fileId}/folder — folderId가 null이면 폴더 밖으로 옮긴다 */
export const moveProjectFile = ({ projectId, fileId, folderId }: { projectId: number; fileId: number; folderId: number | null }) =>
  apiRequest<ProjectFileDto>({ method: "PATCH", path: `${filePath(projectId, fileId)}/folder`, body: { folderId } }).then((result) =>
    result.ok === true ? { ok: true as const, data: toFile(result.data) } : result,
  );

/** PUT·DELETE /{fileId}/favorite — 내 즐겨찾기 넣기·빼기. 본문 없이 204, 멱등 */
export const setProjectFileFavorite = ({ projectId, fileId, favorite }: { projectId: number; fileId: number; favorite: boolean }) =>
  apiRequest<null>({ method: favorite ? "PUT" : "DELETE", path: `${filePath(projectId, fileId)}/favorite` });

/** 파일 화면이 쓰는 프로젝트 파일 공간 */
export const projectFileSpace = (projectId: number): FileSpace<ProjectFile> => ({
  ref: { kind: "project", projectId },
  list: (query, cursor, signal, size) => fetchProjectFiles({ projectId, query, cursor, signal, size }),
  upload: (file, signal) => uploadProjectFile({ projectId, file, signal }),
  download: (fileId, signal) => downloadProjectFile({ projectId, fileId, signal }),
  remove: (fileId) => deleteProjectFile({ projectId, fileId }),
  folders: (signal) => fetchFileFolders({ projectId, signal }),
  createFolder: (name, requestId) => createFileFolder({ projectId, name, requestId }),
  renameFolder: (folderId, name) => renameFileFolder({ projectId, folderId, name }),
  deleteFolder: (folderId) => deleteFileFolder({ projectId, folderId }),
  move: (fileId, folderId) => moveProjectFile({ projectId, fileId, folderId }),
  setFavorite: (fileId, favorite) => setProjectFileFavorite({ projectId, fileId, favorite }),
});
