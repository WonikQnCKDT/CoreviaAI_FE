import type { FileKind } from "@/features/file/utils/fileKinds";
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
  /** 내가 즐겨찾기한 파일인지(사용자마다 다르다, SCRUM-207) */
  favorite: boolean;
  /** 프로젝트 파일에만 있다 */
  uploaderId?: number;
}

/** 파일 공간을 가리키는 값. 복사의 원본·대상과 끌어 놓기에 쓴다(SCRUM-209) */
export type FileSpaceRef = { kind: "personal" } | { kind: "project"; projectId: number };

export const sameSpace = (left: FileSpaceRef, right: FileSpaceRef) =>
  left.kind === right.kind && (left.kind === "personal" || left.projectId === (right as { projectId: number }).projectId);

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

export type FileSort = "latest" | "oldest";

/** 목록 조건(SCRUM-207). 커서는 같은 조건에서만 쓸 수 있어 조건이 바뀌면 처음 쪽부터 다시 받는다 */
export interface FileQuery {
  /** 파일 이름 검색어. 앞뒤 공백은 보내기 전에 걷고, 비면 거르지 않는다 */
  q: string;
  sort: FileSort;
  /** null이면 모든 종류 */
  type: FileKind | null;
  /** true면 즐겨찾기한 파일만 */
  favorite: boolean;
}

/** 검색어 최대 길이(08 명세 q 1~100자) */
export const FILE_SEARCH_MAX = 100;
export const DEFAULT_FILE_QUERY: FileQuery = { q: "", sort: "latest", type: null, favorite: false };

export const isDefaultFileQuery = (query: FileQuery) => query.q.trim() === "" && query.sort === "latest" && query.type === null && !query.favorite;

/** 기본값이 아닌 조건만 쿼리에 넣는다. 서버가 같은 기본값을 쓰므로 빠진 값은 기본값과 같다 */
/** size를 주면 그만큼만 받는다(검색 추천, SCRUM-210). 없으면 서버 기본값 */
export const fileListSearch = function (query: FileQuery, cursor: string | null, size?: number): string {
  const params = new URLSearchParams();
  const q = query.q.trim();
  if (q !== "") params.set("q", q);
  if (query.sort !== "latest") params.set("sort", query.sort);
  if (query.type !== null) params.set("type", query.type);
  if (query.favorite) params.set("favorite", "true");
  if (cursor) params.set("cursor", cursor);
  if (size !== undefined) params.set("size", String(size));
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
};

export interface FileSpace<F extends FileEntry = FileEntry> {
  /** 이 공간이 어디인지. 복사 대상에서 자기 공간을 빼고 원본을 알리는 데 쓴다 */
  ref: FileSpaceRef;
  list: (query: FileQuery, cursor: string | null, signal: AbortSignal, size?: number) => Promise<ApiResult<FilePage<F>>>;
  upload: (file: File, signal: AbortSignal) => Promise<ApiResult<F>>;
  download: (fileId: number, signal: AbortSignal) => Promise<ApiResult<Blob>>;
  remove: (fileId: number) => Promise<ApiResult<null>>;
  folders: (signal: AbortSignal) => Promise<ApiResult<FileFolder[]>>;
  /** requestId는 같은 이름의 재시도에 같은 값이다. 멱등 키를 받지 않는 공간(개인 파일 06-4)은 쓰지 않는다 */
  createFolder: (name: string, requestId: string) => Promise<ApiResult<FileFolder>>;
  /** 이름 규칙은 만들기와 같다(앞뒤 공백 제거 후 1~100자, 슬래시 불가). PATCH는 멱등이라 다시 보내도 결과가 같다 */
  renameFolder: (folderId: number, name: string) => Promise<ApiResult<FileFolder>>;
  /** 폴더만 지우고 안의 파일은 폴더 없음으로 옮긴다(SCRUM-208). 되돌릴 수 없다 */
  deleteFolder: (folderId: number) => Promise<ApiResult<null>>;
  move: (fileId: number, folderId: number | null) => Promise<ApiResult<F>>;
  /** 즐겨찾기 넣기(PUT)·빼기(DELETE). 둘 다 멱등이라 같은 요청을 다시 보내도 결과가 같다 */
  setFavorite: (fileId: number, favorite: boolean) => Promise<ApiResult<null>>;
}

/** 서버 파일 응답(두 API 공통). 프로젝트 파일에는 uploaderId가 더 있다 */
export interface FileDto {
  id: number;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  folderId?: number | null;
  favorite?: boolean;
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
