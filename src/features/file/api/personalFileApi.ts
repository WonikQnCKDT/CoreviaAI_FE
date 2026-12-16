import { apiRequest, type ApiResult } from "@/shared/api/client";
import {
  FILE_TRANSFER_TIMEOUT_MS,
  fileListSearch,
  toFilePage,
  type FileDto,
  type FileEntry,
  type FileFolder,
  type FilePageDto,
  type FileSpace,
} from "@/features/file/api/fileSpace";

/**
 * 개인 파일 API (Confluence 06-4 '파일 메뉴·개인 파일', SCRUM-206).
 * 로그인한 본인 파일만 다룬다(시스템 관리자 포함). 남의 파일·폴더나 없는 것은 서버가 같은 404로 답한다.
 */

const BASE = "/me/files";
const filePath = (fileId: number) => `${BASE}/${encodeURIComponent(String(fileId))}`;

const toFile = ({ id, originalName, sizeBytes, createdAt, folderId, favorite }: FileDto): FileEntry => ({
  id,
  name: originalName,
  sizeBytes,
  createdAt,
  folderId: folderId ?? null,
  favorite: favorite === true,
});

export const personalFileSpace: FileSpace = {
  ref: { kind: "personal" },
  /** 조건(검색어·정렬·종류·즐겨찾기)에 맞는 커서 목록. 기본은 최근에 올린 순 */
  list: async (query, cursor, signal, size) => {
    const result = await apiRequest<FilePageDto<FileDto> | null>({ path: `${BASE}${fileListSearch(query, cursor, size)}`, signal });
    return result.ok === true ? { ok: true, data: toFilePage(result.data, toFile) } : result;
  },
  /** multipart(파트 file) 한 번에 한 파일. 멱등 키가 없어 결과를 모르는 실패를 자동으로 다시 보내지 않는다 */
  upload: async (file, signal) => {
    const body = new FormData();
    body.append("file", file, file.name);
    const result = await apiRequest<FileDto>({ method: "POST", path: BASE, body, signal, timeoutMs: FILE_TRANSFER_TIMEOUT_MS });
    return result.ok === true ? { ok: true, data: toFile(result.data) } : result;
  },
  download: (fileId, signal) => apiRequest<Blob>({ path: `${filePath(fileId)}/download`, responseType: "blob", signal, timeoutMs: FILE_TRANSFER_TIMEOUT_MS }),
  remove: (fileId) => apiRequest<null>({ method: "DELETE", path: filePath(fileId) }),
  folders: async (signal): Promise<ApiResult<FileFolder[]>> => {
    const result = await apiRequest<FileFolder[] | null>({ path: `${BASE}/folders`, signal });
    return result.ok === true ? { ok: true, data: result.data ?? [] } : result;
  },
  createFolder: (name) => apiRequest<FileFolder>({ method: "POST", path: `${BASE}/folders`, body: { name } }),
  renameFolder: (folderId, name) => apiRequest<FileFolder>({ method: "PATCH", path: `${BASE}/folders/${folderId}`, body: { name } }),
  deleteFolder: (folderId) => apiRequest<null>({ method: "DELETE", path: `${BASE}/folders/${folderId}` }),
  move: async (fileId, folderId) => {
    const result = await apiRequest<FileDto>({ method: "PATCH", path: `${filePath(fileId)}/folder`, body: { folderId } });
    return result.ok === true ? { ok: true, data: toFile(result.data) } : result;
  },
  setFavorite: (fileId, favorite) => apiRequest<null>({ method: favorite ? "PUT" : "DELETE", path: `${filePath(fileId)}/favorite` }),
};
