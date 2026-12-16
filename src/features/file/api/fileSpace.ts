import type { ApiResult } from "@/shared/api/client";

/**
 * 파일 화면이 다루는 공간(프로젝트 파일 08, 개인 파일 06-4)의 공통 모양.
 * 두 API는 응답 모양이 같아 화면 하나로 그리고, 공간마다 요청 경로만 다르다.
 */
export interface FileEntry {
  id: number;
  name: string;
  sizeBytes: number;
  createdAt: string;
  folderId: number | null;
  /** 프로젝트 파일에만 있다 */
  uploaderId?: number;
}

export interface FileFolder {
  id: number;
  name: string;
  parentId: number | null;
}

export interface FilePage<F extends FileEntry = FileEntry> {
  items: F[];
  /** 다음 쪽이 없으면 null */
  nextCursor: string | null;
}

export interface FileSpace<F extends FileEntry = FileEntry> {
  list: (cursor: string | null, signal: AbortSignal) => Promise<ApiResult<FilePage<F>>>;
  upload: (file: File, signal: AbortSignal) => Promise<ApiResult<F>>;
  download: (fileId: number, signal: AbortSignal) => Promise<ApiResult<Blob>>;
  remove: (fileId: number) => Promise<ApiResult<null>>;
  folders: (signal: AbortSignal) => Promise<ApiResult<FileFolder[]>>;
  /** requestId는 같은 이름의 재시도에 같은 값이다. 멱등 키를 받지 않는 공간(개인 파일 06-4)은 쓰지 않는다 */
  createFolder: (name: string, requestId: string) => Promise<ApiResult<FileFolder>>;
  move: (fileId: number, folderId: number | null) => Promise<ApiResult<F>>;
}

/** 서버 파일 응답(두 API 공통). 프로젝트 파일에는 uploaderId가 더 있다 */
export interface FileDto {
  id: number;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  folderId?: number | null;
  uploaderId?: number;
}

export interface FilePageDto<D> {
  items: D[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

/** 커서 쪽 응답을 화면 모양으로. 다음 쪽이 없으면 커서를 버린다 */
export const toFilePage = function <D, F extends FileEntry>(dto: FilePageDto<D> | null, toFile: (item: D) => F): FilePage<F> {
  const { items, nextCursor, hasNext } = dto ?? { items: null, nextCursor: null, hasNext: false };
  return { items: (items ?? []).map(toFile), nextCursor: hasNext ? nextCursor : null };
};

/** 파일 본문이 오가는 요청의 제한 시간. 느린 회선에서 20MiB를 주고받을 수 있게 nginx의 proxy_read_timeout(300초)과 같게 둔다 */
export const FILE_TRANSFER_TIMEOUT_MS = 300_000;
