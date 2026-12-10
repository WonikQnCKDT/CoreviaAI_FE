import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 파일 API (Confluence 08 '프로젝트 파일', FR-DOC-09, SCRUM-181).
 * 올리기·목록·받기는 프로젝트 멤버, 삭제는 올린 사람 또는 PM.
 * 폴더 만들기·목록·같은 프로젝트 안 이동은 SCRUM-181.
 */

interface ProjectFileDto {
  id: number;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploaderId: number;
  createdAt: string;
  folderId?: number | null;
}

export interface ProjectFile {
  id: number;
  name: string;
  sizeBytes: number;
  uploaderId: number;
  createdAt: string;
  folderId: number | null;
}

export interface FileFolder {
  id: number;
  name: string;
  parentId: number | null;
}

export interface ProjectFilePage {
  items: ProjectFile[];
  /** 다음 쪽이 없으면 null */
  nextCursor: string | null;
}

/** 파일 본문이 오가는 요청의 제한 시간. 느린 회선에서 20MiB를 주고받을 수 있게 nginx의 proxy_read_timeout(300초)과 같게 둔다 */
export const FILE_TRANSFER_TIMEOUT_MS = 300_000;

const filesPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/files`;
const filePath = (projectId: number, fileId: number) => `${filesPath(projectId)}/${encodeURIComponent(String(fileId))}`;

const toFile = ({ id, originalName, sizeBytes, uploaderId, createdAt, folderId }: ProjectFileDto): ProjectFile => ({
  id,
  name: originalName,
  sizeBytes,
  uploaderId,
  createdAt,
  folderId: folderId ?? null,
});

/** GET — id 내림차순(최근에 올린 순) 커서 목록 */
export const fetchProjectFiles = async function ({
  projectId,
  cursor,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  signal?: AbortSignal;
}): Promise<ApiResult<ProjectFilePage>> {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const result = await apiRequest<{ items: ProjectFileDto[] | null; nextCursor: string | null; hasNext: boolean } | null>({
    path: `${filesPath(projectId)}${query}`,
    signal,
  });
  if (result.ok === false) return result;
  const { items, nextCursor, hasNext } = result.data ?? { items: null, nextCursor: null, hasNext: false };
  return { ok: true, data: { items: (items ?? []).map(toFile), nextCursor: hasNext ? nextCursor : null } };
};

/** POST multipart(파트 file) — 한 번에 한 파일. 멱등 키가 없으므로 결과를 모르는 실패를 자동으로 다시 보내지 않는다 */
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
  const result = await apiRequest<ProjectFileDto>({ method: "POST", path: filesPath(projectId), body, signal, timeoutMs: FILE_TRANSFER_TIMEOUT_MS });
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
export const createFileFolder = ({ projectId, name }: { projectId: number; name: string }) =>
  apiRequest<FileFolder>({ method: "POST", path: `${filesPath(projectId)}/folders`, body: { name } });

/** PATCH /{fileId}/folder — folderId가 null이면 폴더 밖으로 옮긴다 */
export const moveProjectFile = ({ projectId, fileId, folderId }: { projectId: number; fileId: number; folderId: number | null }) =>
  apiRequest<ProjectFileDto>({ method: "PATCH", path: `${filePath(projectId, fileId)}/folder`, body: { folderId } }).then((result) =>
    result.ok === true ? { ok: true as const, data: toFile(result.data) } : result,
  );
