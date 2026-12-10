import { describe, expect, it } from "vitest";
import {
  activeMentionQuery,
  canChangeComment,
  canWriteComment,
  commentInputError,
  commentLength,
  commentSegments,
  insertMention,
  interpretCommentFailure,
  mentionIdsIn,
  suggestMentions,
} from "@/features/board/utils/commentRules";
import { TASK_COMMENT_TEXT } from "@/features/board/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { viewerOf } from "@test/support/actionPermissions";

const MEMBERS = [
  { userId: 5, name: "홍길동" },
  { userId: 11, name: "이개발" },
  { userId: 12, name: "이개발자" },
  { userId: 13, name: "박QA" },
];
const assigned = (id: number | null) => ({ assignee: id === null ? null : { id } });

describe("코멘트 권한", () => {
  it("코멘트 작성 범위가 전체면 남의 업무에도, 본인 범위면 담당 업무에만 쓴다", () => {
    const all = viewerOf(5, ["dev"]);
    expect(canWriteComment(all, assigned(11))).toBe(true);
    const own = viewerOf(5, ["dev"], { "dev:commentWrite": "own" });
    expect(canWriteComment(own, assigned(11))).toBe(false);
    expect(canWriteComment(own, assigned(5))).toBe(true);
    expect(canWriteComment(viewerOf(5, ["dev"], { "dev:commentWrite": "none" }), assigned(5))).toBe(false);
  });

  it("수정·삭제는 작성자 본인이고 쓸 권한이 있을 때만", () => {
    const viewer = viewerOf(5, ["dev"]);
    expect(canChangeComment(viewer, assigned(11), { authorUserId: 5 })).toBe(true);
    expect(canChangeComment(viewer, assigned(11), { authorUserId: 11 })).toBe(false);
    expect(canChangeComment(viewerOf(null, []), assigned(11), { authorUserId: 5 })).toBe(false);
    expect(canChangeComment(viewerOf(5, ["dev"], { "dev:commentWrite": "own" }), assigned(11), { authorUserId: 5 })).toBe(false);
  });
});

describe("입력 확인 (서버 상한 4,000자·멘션 20명)", () => {
  it("빈 값·공백만은 필수 안내", () => {
    expect(commentInputError("", [])).toBe(TASK_COMMENT_TEXT.required);
    expect(commentInputError("  \n ", [])).toBe(TASK_COMMENT_TEXT.required);
  });

  it("4,000자는 통과, 4,001자는 거절. 앞뒤 공백은 세지 않는다", () => {
    expect(commentInputError("가".repeat(4000), [])).toBeNull();
    expect(commentInputError(`  ${"가".repeat(4000)}  `, [])).toBeNull();
    expect(commentInputError("가".repeat(4001), [])).toBe(formatLabel(TASK_COMMENT_TEXT.tooLong, { max: (4000).toLocaleString() }));
  });

  it("이모지는 서버처럼 1자로 센다", () => {
    expect(commentLength("😀😀")).toBe(2);
    expect(commentInputError("😀".repeat(4000), [])).toBeNull();
  });

  it("멘션 20명은 통과, 21명은 거절", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(commentInputError("내용", ids(20))).toBeNull();
    expect(commentInputError("내용", ids(21))).toBe(formatLabel(TASK_COMMENT_TEXT.tooManyMentions, { max: 20 }));
  });
});

describe("@멘션 입력", () => {
  it("줄 처음이나 공백 뒤의 @만 검색어로 본다(메일 주소는 무시)", () => {
    expect(activeMentionQuery("@", 1)).toEqual({ start: 0, query: "" });
    expect(activeMentionQuery("확인 @이개", 6)).toEqual({ start: 3, query: "이개" });
    expect(activeMentionQuery("확인\n@박", 5)).toEqual({ start: 3, query: "박" });
    expect(activeMentionQuery("mail@a.com", 10)).toBeNull();
    expect(activeMentionQuery("@이개발 다음", 8)).toBeNull();
    expect(activeMentionQuery("", 0)).toBeNull();
  });

  it("커서 앞만 본다: 커서가 @검색어 가운데여도 그 앞까지로 찾는다", () => {
    expect(activeMentionQuery("@이개발", 2)).toEqual({ start: 0, query: "이" });
  });

  it("검색어를 '@이름 '으로 바꾸고 커서를 이름 뒤로", () => {
    expect(insertMention("확인 @이개 부탁", 3, 6, "이개발")).toEqual({ value: "확인 @이개발  부탁", caret: 8 });
    expect(insertMention("@", 0, 1, "박QA")).toEqual({ value: "@박QA ", caret: 5 });
  });

  it("후보에서 나를 빼고, 이름이 검색어로 시작하는 사람을 앞에, 최대 개수까지", () => {
    expect(suggestMentions(MEMBERS, "", 5).map((m) => m.userId)).toEqual([13, 11, 12]);
    expect(suggestMentions(MEMBERS, "개발", 5).map((m) => m.userId)).toEqual([11, 12]);
    expect(suggestMentions(MEMBERS, "qa", 5).map((m) => m.userId)).toEqual([13]);
    expect(suggestMentions(MEMBERS, "없음", 5)).toEqual([]);
    expect(suggestMentions(MEMBERS, "", null, 2)).toHaveLength(2);
  });

  it("보낼 멘션은 본문에 '@이름'이 남은 사람만, 한 번씩", () => {
    expect(mentionIdsIn("@이개발 확인", [11, 11, 13], MEMBERS)).toEqual([11]);
    expect(mentionIdsIn("@박QA @이개발", [11, 13], MEMBERS)).toEqual([11, 13]);
    expect(mentionIdsIn("멘션을 지웠다", [11], MEMBERS)).toEqual([]);
    expect(mentionIdsIn("@없는사람", [99], MEMBERS)).toEqual([]);
  });
});

describe("본문 조각 (멘션 강조, 텍스트로만)", () => {
  it("멘션된 이름만 강조하고, 긴 이름을 먼저 맞춘다", () => {
    expect(commentSegments("@이개발자 님과 @이개발 님", ["이개발", "이개발자"])).toEqual([
      { text: "@이개발자", mention: true },
      { text: " 님과 ", mention: false },
      { text: "@이개발", mention: true },
      { text: " 님", mention: false },
    ]);
  });

  it("멘션되지 않은 @이름·HTML은 그대로 글자", () => {
    expect(commentSegments("@박QA <b>굵게</b>", [])).toEqual([{ text: "@박QA <b>굵게</b>", mention: false }]);
    expect(commentSegments("", ["이개발"])).toEqual([]);
  });
});

describe("실패 해석", () => {
  const http = (status: number, code: string | null = null) => ({ kind: "http" as const, status, code, message: null });

  it("400 멘션 오류는 멘션 안내, 그 밖 400은 서버 사유(없으면 입력 확인)", () => {
    expect(interpretCommentFailure(http(400, "INVALID_TASK_MENTION"))).toEqual({ message: TASK_COMMENT_TEXT.invalidMention, reload: false });
    expect(interpretCommentFailure({ ...http(400), message: "코멘트는 1자 이상 4,000자 이하로 입력해 주세요" })?.message).toBe("코멘트는 1자 이상 4,000자 이하로 입력해 주세요");
    expect(interpretCommentFailure(http(400, "INVALID_TASK_COMMENT"))?.message).toBe(TASK_COMMENT_TEXT.invalid);
  });

  it("403·404는 목록을 다시 받는다", () => {
    expect(interpretCommentFailure(http(403))).toEqual({ message: TASK_COMMENT_TEXT.forbidden, reload: true });
    expect(interpretCommentFailure(http(404))).toEqual({ message: TASK_COMMENT_TEXT.notFound, reload: true });
  });

  it("네트워크·시간 초과·서버 오류는 다시 시도 안내, 취소는 보여 주지 않는다", () => {
    expect(interpretCommentFailure({ kind: "network" })?.message).toBe(TASK_COMMENT_TEXT.network);
    expect(interpretCommentFailure({ kind: "timeout" })?.message).toBe(TASK_COMMENT_TEXT.timeout);
    expect(interpretCommentFailure(http(500))?.message).toBe(TASK_COMMENT_TEXT.serverError);
    expect(interpretCommentFailure({ kind: "aborted" })).toBeNull();
  });
});
