import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BOARD_POST_BODY_MAX,
  BOARD_POST_TITLE_MAX,
  createBoardPost,
  deleteBoardPost,
  fetchBoardPosts,
  orderBoardPosts,
  parseFileIds,
  toBoardPost,
  toBoardPostPage,
  toSaveBoardPost,
  updateBoardPost,
  type BoardPost,
} from "@/features/board/api/boardPostApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const postDto = (overrides: Record<string, unknown> = {}) => ({
  id: 4,
  title: "배포 안내",
  body: "본문",
  pinned: true,
  authorUserId: 11,
  fileIds: [8, 9],
  version: 2,
  ...overrides,
});

const post = (overrides: Partial<BoardPost> = {}): BoardPost => ({
  id: 4,
  title: "배포 안내",
  body: "본문",
  pinned: true,
  authorUserId: 11,
  fileIds: [8, 9],
  version: 2,
  ...overrides,
});

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("게시글 응답 매핑", () => {
  it("id·제목·본문·고정·작성자·첨부 id·version을 그대로 옮긴다", () => {
    expect(toBoardPost(postDto())).toEqual(post());
    expect(toBoardPost(postDto({ body: null, fileIds: [], pinned: false, version: 0 }))).toEqual(
      post({ body: null, fileIds: [], pinned: false, version: 0 }),
    );
  });

  it("첨부 순서를 유지하고, id·고정·첨부 계약이 아니면 버린다", () => {
    expect(toBoardPost(postDto({ fileIds: [3, 1] }))?.fileIds).toEqual([3, 1]);
    expect(toBoardPost(postDto({ id: 0 }))).toBeNull();
    expect(toBoardPost(postDto({ pinned: "true" }))).toBeNull();
    expect(toBoardPost(postDto({ fileIds: [9, 9] }))).toBeNull();
    expect(toBoardPost(postDto({ fileIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }))).toBeNull();
    expect(toBoardPost(postDto({ fileIds: null }))).toBeNull();
    expect(toBoardPost(postDto({ version: -1 }))).toBeNull();
  });

  it("페이지는 서버 순서를 유지하고, 깨진 항목만 빼며 다음 커서는 hasNext일 때만 남긴다", () => {
    const page = toBoardPostPage({
      items: [postDto({ id: 2, pinned: false }), postDto({ id: "x" }), postDto({ id: 9, pinned: true })],
      nextCursor: "c2",
      hasNext: true,
    });
    expect(page.items.map((item) => item.id)).toEqual([2, 9]);
    expect(page).toMatchObject({ nextCursor: "c2", hasNext: true });
    expect(toBoardPostPage({ items: [postDto()], nextCursor: "c2", hasNext: false })).toMatchObject({ nextCursor: null, hasNext: false });
    expect(toBoardPostPage({ items: null, hasNext: true })).toEqual({ items: [], nextCursor: null, hasNext: false });
  });
});

describe("게시글 저장 값", () => {
  it("제목 공백을 빼고 빈 본문·첨부를 허용한다", () => {
    expect(toSaveBoardPost({ title: "  안내  ", body: null, pinned: false, fileIds: [] })).toEqual({
      title: "안내",
      body: null,
      pinned: false,
      fileIds: [],
    });
    expect(toSaveBoardPost({ title: "  ", body: null, pinned: false, fileIds: [] })).toBeNull();
    expect(toSaveBoardPost({ title: "가".repeat(BOARD_POST_TITLE_MAX), body: "나".repeat(BOARD_POST_BODY_MAX), pinned: true, fileIds: [1] })?.title).toHaveLength(BOARD_POST_TITLE_MAX);
    expect(toSaveBoardPost({ title: "가".repeat(BOARD_POST_TITLE_MAX + 1), body: null, pinned: false, fileIds: [] })).toBeNull();
    expect(toSaveBoardPost({ title: "안내", body: "나".repeat(BOARD_POST_BODY_MAX + 1), pinned: false, fileIds: [] })).toBeNull();
    expect(toSaveBoardPost({ title: "안내", body: null, pinned: false, fileIds: [1, 1] })).toBeNull();
  });

  it("파일 id 문자를 10개까지 읽고 중복·0은 거절한다", () => {
    expect(parseFileIds(" 8, 9 10 ")).toEqual([8, 9, 10]);
    expect(parseFileIds("")).toEqual([]);
    expect(parseFileIds("1,1")).toBeNull();
    expect(parseFileIds("0")).toBeNull();
    expect(parseFileIds("1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11")).toBeNull();
  });

  it("고정 글, 그다음 큰 id 순으로 다시 맞춘다", () => {
    const source = [post({ id: 2, pinned: false }), post({ id: 8, pinned: true }), post({ id: 5, pinned: true })];
    expect(orderBoardPosts(source).map((item) => item.id)).toEqual([8, 5, 2]);
    expect(source.map((item) => item.id)).toEqual([2, 8, 5]);
  });
});

describe("게시글 API", () => {
  const saved = postDto({ version: 3 });

  it("목록은 size와 커서를 쿼리로 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/7/posts": () => jsonOk({ items: [postDto()], nextCursor: null, hasNext: false }),
    });
    const result = await fetchBoardPosts({ projectId: 7, cursor: "c1" });
    const url = new URL(calls[0].path, "http://x");
    expect(url.pathname).toBe("/api/projects/7/posts");
    expect(url.searchParams.get("size")).toBe("20");
    expect(url.searchParams.get("cursor")).toBe("c1");
    expect(result).toMatchObject({ ok: true, data: { items: [post()], nextCursor: null, hasNext: false } });
  });

  it("작성·수정은 title, body, pinned, fileIds를 보내고 수정에만 version을 넣는다", async () => {
    const created = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 201 });
    const { calls } = stubFetch({
      "POST /api/projects/7/posts": () => created(saved),
      "PATCH /api/projects/7/posts/4": () => jsonOk(saved),
    });
    await createBoardPost({ requestId: "test-request-id", projectId: 7, input: { title: " 배포 안내 ", body: null, pinned: true, fileIds: [8, 9] } });
    await updateBoardPost({ projectId: 7, postId: 4, version: 2, input: { title: "배포 안내", body: "본문", pinned: false, fileIds: [8, 9] } });
    expect(calls[0].body).toEqual({ requestId: expect.any(String), title: "배포 안내", body: null, pinned: true, fileIds: [8, 9] });
    expect(calls[1].body).toEqual({ title: "배포 안내", body: "본문", pinned: false, fileIds: [8, 9], version: 2 });
  });

  it("빈 제목은 요청하지 않고, 삭제는 204와 실패를 구분한다", async () => {
    const { calls } = stubFetch({
      "DELETE /api/projects/7/posts/4": () => new Response(null, { status: 204 }),
    });
    expect(await createBoardPost({ requestId: "test-request-id", projectId: 7, input: { title: " ", body: null, pinned: false, fileIds: [] } })).toMatchObject({ ok: false, failure: { status: 400 } });
    expect(calls).toHaveLength(0);
    expect(await deleteBoardPost({ projectId: 7, postId: 4 })).toEqual({ ok: true, data: null });
    stubFetch({ "DELETE /api/projects/7/posts/4": () => jsonFail(404, "게시글을 찾을 수 없습니다") });
    expect(await deleteBoardPost({ projectId: 7, postId: 4 })).toMatchObject({ ok: false, failure: { status: 404 } });
  });
});
