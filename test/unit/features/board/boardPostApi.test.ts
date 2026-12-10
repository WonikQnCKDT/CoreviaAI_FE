import { describe, expect, it } from "vitest";
import { parseFileIds, toBoardPost } from "@/features/board/api/boardPostApi";

describe("게시글 API 매핑", () => {
  it("첨부 id는 10개까지 양의 정수만 받고, 응답을 게시글로 만든다", () => {
    expect(parseFileIds("1, 2, 3")).toEqual([1, 2, 3]);
    expect(parseFileIds("1,2,3,4,5,6,7,8,9,10,11")).toBeNull();
    expect(parseFileIds("0")).toBeNull();
    expect(toBoardPost({
      id: 8,
      title: "공지",
      body: null,
      pinned: true,
      authorUserId: 2,
      fileIds: [3],
      version: 1,
    })).toEqual({ id: 8, title: "공지", body: null, pinned: true, authorUserId: 2, fileIds: [3], version: 1 });
  });
});
