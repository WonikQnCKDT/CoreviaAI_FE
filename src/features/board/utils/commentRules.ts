import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { MAX_COMMENT_LENGTH, MAX_COMMENT_MENTIONS, type TaskComment } from "@/features/board/api/taskCommentApi";
import { TASK_COMMENT_TEXT } from "@/features/board/i18n/ko";
import { canActOnTask, type WbsViewer } from "@/features/wbs/utils/wbsRules";

/**
 * 업무 코멘트·멘션 화면 규칙(FR-TSK-06). 권한은 화면 표시용이고 최종 판정은 서버(COMMENT_WRITE, 작성자 확인)가 한다.
 * 멘션은 '@이름'을 넣을 때 고른 멤버 ID를 따로 들고 있다가, 보낼 때 본문에 '@이름'이 남은 사람만 보낸다.
 */

export interface MentionCandidate {
  userId: number;
  name: string;
}

type AssignedTask = Parameters<typeof canActOnTask>[2];

/** 코멘트 쓰기: 역할별 권한 표의 '코멘트 작성' 범위(본인 범위면 담당 업무만) */
export const canWriteComment = (viewer: WbsViewer, task: AssignedTask) => canActOnTask(viewer, "commentWrite", task);

/** 수정·삭제: 작성자 본인이고 그 업무에 코멘트를 쓸 수 있을 때 */
export const canChangeComment = (viewer: WbsViewer, task: AssignedTask, comment: Pick<TaskComment, "authorUserId">) =>
  viewer.userId !== null && comment.authorUserId === viewer.userId && canWriteComment(viewer, task);

/** 서버와 같이 코드 포인트로 센다(이모지 1개 = 1자) */
export const commentLength = (value: string) => [...value.trim()].length;

/** 보내기 전 확인. 문제가 없으면 null */
export const commentInputError = function (content: string, mentionUserIds: readonly number[]): string | null {
  const length = commentLength(content);
  if (length === 0) return TASK_COMMENT_TEXT.required;
  if (length > MAX_COMMENT_LENGTH) return formatLabel(TASK_COMMENT_TEXT.tooLong, { max: MAX_COMMENT_LENGTH.toLocaleString() });
  if (mentionUserIds.length > MAX_COMMENT_MENTIONS) return formatLabel(TASK_COMMENT_TEXT.tooManyMentions, { max: MAX_COMMENT_MENTIONS });
  return null;
};

/** 커서 바로 앞에서 입력 중인 '@검색어'. 줄 처음이나 공백 뒤의 @만 본다(메일 주소 등은 무시) */
const MENTION_QUERY = /(?:^|\s)@([^\s@]{0,30})$/u;

export const activeMentionQuery = function (value: string, caret: number): { start: number; query: string } | null {
  const match = MENTION_QUERY.exec(value.slice(0, caret));
  if (!match) return null;
  return { start: caret - match[1].length - 1, query: match[1] };
};

/** '@검색어'를 '@이름 '으로 바꾼다. 바뀐 값과 이름 뒤 커서 위치를 돌려준다 */
export const insertMention = function (value: string, start: number, caret: number, name: string) {
  const token = `@${name} `;
  return { value: value.slice(0, start) + token + value.slice(caret), caret: start + token.length };
};

/** 멘션 후보: 나를 뺀 멤버 중 이름에 검색어가 들어간 사람. 이름이 검색어로 시작하는 사람을 앞에 둔다 */
export const suggestMentions = function (members: readonly MentionCandidate[], query: string, selfId: number | null, limit = 8): MentionCandidate[] {
  const q = query.toLocaleLowerCase();
  return members
    .filter((m) => m.userId !== selfId && m.name && m.name.toLocaleLowerCase().includes(q))
    .sort((a, b) => Number(!a.name.toLocaleLowerCase().startsWith(q)) - Number(!b.name.toLocaleLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
    .slice(0, limit);
};

/** 보낼 멘션 ID: 고른 사람 중 본문에 '@이름'이 아직 남은 사람만, 고른 순서대로 한 번씩 */
export const mentionIdsIn = function (content: string, picked: readonly number[], members: readonly MentionCandidate[]): number[] {
  const seen = new Set<number>();
  return picked.filter((id) => {
    if (seen.has(id)) return false;
    const member = members.find((m) => m.userId === id);
    if (!member?.name || !content.includes(`@${member.name}`)) return false;
    seen.add(id);
    return true;
  });
};

export interface CommentSegment {
  text: string;
  mention: boolean;
}

/** 본문을 일반 글자와 '@이름'(멘션된 사람만) 조각으로 나눈다. 화면은 조각을 텍스트로만 그린다 */
export const commentSegments = function (content: string, mentionedNames: readonly string[]): CommentSegment[] {
  // 긴 이름부터 맞춰 봐야 '@김민'과 '@김민수'가 함께 있을 때 짧은 쪽에 먼저 걸리지 않는다
  const tokens = [...new Set(mentionedNames.filter(Boolean))].sort((a, b) => b.length - a.length).map((name) => `@${name}`);
  const segments: CommentSegment[] = [];
  let plain = "";
  let index = 0;
  while (index < content.length) {
    const token = content[index] === "@" ? tokens.find((t) => content.startsWith(t, index)) : undefined;
    if (token) {
      if (plain) segments.push({ text: plain, mention: false });
      segments.push({ text: token, mention: true });
      plain = "";
      index += token.length;
    } else {
      plain += content[index];
      index += 1;
    }
  }
  if (plain) segments.push({ text: plain, mention: false });
  return segments;
};

export interface CommentFailureView {
  message: string;
  /** 목록을 다시 받아야 하는지(지워졌거나 권한이 바뀐 경우) */
  reload: boolean;
}

/** 실패를 화면 문구로. 취소(aborted)는 null — 보여 주지 않는다 */
export const interpretCommentFailure = function (failure: ApiFailure): CommentFailureView | null {
  if (failure.kind === "aborted") return null;
  if (failure.kind === "network") return { message: TASK_COMMENT_TEXT.network, reload: false };
  if (failure.kind === "timeout") return { message: TASK_COMMENT_TEXT.timeout, reload: false };
  const { status, code } = failure;
  // 오류 본문에 code가 없을 수 있어(공통 규약 6절) 그때는 서버 문구(본문·멘션 검증 사유)를 그대로 쓴다
  if (status === 400) {
    if (code === "INVALID_TASK_MENTION") return { message: TASK_COMMENT_TEXT.invalidMention, reload: false };
    return { message: failure.message || TASK_COMMENT_TEXT.invalid, reload: false };
  }
  if (status === 403) return { message: TASK_COMMENT_TEXT.forbidden, reload: true };
  if (status === 404) return { message: TASK_COMMENT_TEXT.notFound, reload: true };
  return { message: status >= 500 ? TASK_COMMENT_TEXT.serverError : TASK_COMMENT_TEXT.invalid, reload: false };
};
