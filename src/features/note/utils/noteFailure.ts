import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 노트 API 실패를 사용자 문구로 바꾼다. 4xx는 서버가 보낸 업무 오류 문구(공통 규약의 사용자 메시지)를 그대로 쓰고,
 * 서버 오류·연결 실패는 내부 내용을 드러내지 않는 일반 문구를 쓴다. 취소(aborted)는 알리지 않는다(null).
 */
export const noteFailureMessage = function (failure: ApiFailure): string | null {
  if (failure.kind === "aborted") return null;
  if (failure.kind === "network") return NOTE_TEXT.errorNetwork;
  if (failure.kind === "timeout") return NOTE_TEXT.errorTimeout;
  if (failure.status >= 500) return NOTE_TEXT.errorServer;
  return failure.message?.trim() || NOTE_TEXT.errorUnknown;
};
