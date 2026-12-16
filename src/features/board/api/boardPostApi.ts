import { apiRequest, type ApiFailure, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 게시글 API (FR-DOC-04, SCRUM-131, BE PR #129).
 * 경로에 /api를 붙이지 않는다. 목록은 서버가 고정 글부터 준다.
 * 첨부는 파일을 새로 올리지 않고 같은 프로젝트의 파일 id를 최대 10개 가리킨다.
 */

export const BOARD_POST_TITLE_MAX = 200;
export const BOARD_POST_BODY_MAX = 4_000;
export const BOARD_POST_FILE_MAX = 10;

const PAGE_SIZE = 20;
const MAX_CURSOR = 512;

export interface BoardPost {
  id: number;
  title: string;
  /** 서버가 본문을 비우면 null */
  body: string | null;
  pinned: boolean;
  authorUserId: number;
  fileIds: number[];
  version: number;
}

export interface BoardPostPage {
  items: BoardPost[];
  /** 다음 쪽이 없으면 null */
  nextCursor: string | null;
  hasNext: boolean;
}

export interface BoardPostInput {
  title: string;
  body: string | null;
  pinned: boolean;
  fileIds: readonly number[];
}

const postsPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/posts`;
const postPath = (projectId: number, postId: number) => `${postsPath(projectId)}/${encodeURIComponent(String(postId))}`;

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

/** 첨부 id. 빠지거나 0 이하·중복·11개 이상이면 null(일부를 빼면 수정 때 첨부가 지워진다) */
const fileIdsOf = function (raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length > BOARD_POST_FILE_MAX) return null;
  const ids: number[] = [];
  for (const value of raw) {
    const id = positive(value);
    if (id === null || ids.includes(id)) return null;
    ids.push(id);
  }
  return ids;
};

/** 목록·저장 응답의 게시글. 계약과 다르면 null */
export const toBoardPost = function (raw: unknown): BoardPost | null {
  if (!raw || typeof raw !== "object") return null;
  const dto = raw as Record<string, unknown>;
  const id = positive(dto.id);
  const authorUserId = positive(dto.authorUserId);
  const version = typeof dto.version === "number" && Number.isSafeInteger(dto.version) && dto.version >= 0 ? dto.version : null;
  const fileIds = fileIdsOf(dto.fileIds);
  const title = typeof dto.title === "string" ? dto.title : null;
  const body = dto.body === null || typeof dto.body === "string" ? dto.body : undefined;
  const pinned = typeof dto.pinned === "boolean" ? dto.pinned : null;
  if (id === null || authorUserId === null || version === null || fileIds === null) return null;
  if (title === null || pinned === null || body === undefined) return null;
  return { id, title, body: body as string | null, pinned, authorUserId, fileIds, version };
};

/**
 * 커서 페이지. 서버가 준 순서를 바꾸지 않는다(고정 글이 앞에 온다).
 * 계약에 맞지 않는 항목은 빼되, 맞는 항목의 상대 순서는 유지한다.
 */
export const toBoardPostPage = function (raw: unknown): BoardPostPage {
  const dto = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const items = Array.isArray(dto.items) ? dto.items.flatMap((item) => {
    const post = toBoardPost(item);
    return post ? [post] : [];
  }) : [];
  const cursor = typeof dto.nextCursor === "string" && dto.nextCursor.length > 0 && dto.nextCursor.length <= MAX_CURSOR ? dto.nextCursor : null;
  const hasNext = dto.hasNext === true && cursor !== null;
  return { items, nextCursor: hasNext ? cursor : null, hasNext };
};

/** 저장 본문. 제목은 앞뒤 공백을 빼고, 비어 있거나 길이를 넘기면 null */
export const toSaveBoardPost = function (input: BoardPostInput): Omit<BoardPostInput, "fileIds"> & { fileIds: number[] } | null {
  const title = input.title.trim();
  if (!title || title.length > BOARD_POST_TITLE_MAX) return null;
  if (input.body !== null && (typeof input.body !== "string" || input.body.length > BOARD_POST_BODY_MAX)) return null;
  if (typeof input.pinned !== "boolean") return null;
  const fileIds = fileIdsOf(input.fileIds);
  if (fileIds === null) return null;
  return { title, body: input.body, pinned: input.pinned, fileIds };
};

/** 쉼표·공백으로 나눈 파일 id. 비어 있으면 []. 형식·중복·11개 이상이면 null */
export const parseFileIds = function (raw: string): number[] | null {
  const parts = raw.trim().split(/[\s,]+/).filter((part) => part.length > 0);
  return fileIdsOf(parts.map((part) => (/^[1-9]\d*$/.test(part) ? Number(part) : Number.NaN)));
};

/** 고정 글이 먼저, 같으면 id가 큰 글이 먼저. 서버 목록과 같은 순서라 저장 뒤에 화면을 맞출 때 쓴다 */
export const orderBoardPosts = function (posts: readonly BoardPost[]): BoardPost[] {
  return [...posts].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.id - a.id);
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const mappedPost = function (result: ApiResult<unknown>): ApiResult<BoardPost> {
  if (result.ok === false) return result;
  const post = toBoardPost(result.data);
  // 저장은 됐을 수 있으나 응답을 게시글로 읽을 수 없으면 성공으로 넘기지 않는다
  if (!post) return { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
  return { ok: true, data: post };
};

const rejected = function (): ApiResult<BoardPost> {
  const failure: ApiFailure = { kind: "http", status: 400, code: null, message: null };
  return { ok: false, failure };
};

/** GET — 고정된 글이 먼저인 커서 페이지 */
export const fetchBoardPosts = async function ({
  projectId,
  cursor,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  signal?: AbortSignal;
}) {
  const search = new URLSearchParams({ size: String(PAGE_SIZE) });
  if (cursor) search.set("cursor", cursor);
  const result = await apiRequest<unknown>({ path: `${postsPath(projectId)}?${search}`, signal });
  return mapResult(result, toBoardPostPage);
};

/** POST — 201. 작성자가 된다 */
export const createBoardPost = async function ({
  projectId,
  input,
  requestId,
  signal,
}: {
  projectId: number;
  input: BoardPostInput;
  requestId: string;
  signal?: AbortSignal;
}) {
  const saved = toSaveBoardPost(input);
  if (!saved) return rejected();
  const body = { requestId, ...saved };
  return mappedPost(await apiRequest<unknown>({ method: "POST", path: postsPath(projectId), body, signal }));
};

/** PATCH — version이 다르면 409 */
export const updateBoardPost = async function ({
  projectId,
  postId,
  version,
  input,
  signal,
}: {
  projectId: number;
  postId: number;
  version: number;
  input: BoardPostInput;
  signal?: AbortSignal;
}) {
  const body = toSaveBoardPost(input);
  if (!body || !Number.isSafeInteger(version) || version < 0) return rejected();
  return mappedPost(await apiRequest<unknown>({ method: "PATCH", path: postPath(projectId, postId), body: { ...body, version }, signal }));
};

/** DELETE — 204. 소프트 삭제라 목록에서 빠진다 */
export const deleteBoardPost = function ({ projectId, postId }: { projectId: number; postId: number }) {
  return apiRequest<null>({ method: "DELETE", path: postPath(projectId, postId) });
};
