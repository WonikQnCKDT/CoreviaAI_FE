import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 프로젝트 완료·다시 진행 실패 안내(SCRUM-133).
 * - activeTasks: 완료되지 않은 말단 업무가 있음(삭제와 같은 409 PROJECT_HAS_ACTIVE_TASKS) → WBS로 가는 링크를 함께 보인다
 * - reload: 버전 충돌이라 화면 프로젝트를 다시 받아야 함
 */
export interface CompletionFailureView {
  message: string;
  activeTasks: boolean;
  reload: boolean;
}

export const completionFailureView = function (failure: ApiFailure): CompletionFailureView {
  if (failure.kind === "http" && failure.status === 409) {
    if (failure.code === "PROJECT_HAS_ACTIVE_TASKS") return { message: T.activeTasks, activeTasks: true, reload: false };
    // 보관 프로젝트는 다시 불러와도 같은 결과라 새로고침 안내를 하지 않는다
    if (failure.code === "PROJECT_ARCHIVED_READ_ONLY") return { message: T.archived, activeTasks: false, reload: false };
    return { message: T.conflict, activeTasks: false, reload: true };
  }
  if (failure.kind === "http" && failure.status === 403) return { message: T.forbidden, activeTasks: false, reload: false };
  return { message: T.failed, activeTasks: false, reload: false };
};

/** 완료되지 않은 말단 업무 수. 개요 안내(모두 완료 / 남은 업무)를 고르는 데 쓴다 */
export const openLeafCount = (leaves: readonly { status: string }[]) => leaves.filter((item) => item.status !== "done").length;
