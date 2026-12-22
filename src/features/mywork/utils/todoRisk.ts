import type { TodoItem } from "@/features/mywork/api/todoApi";
import { MY_RISK_TEXT as T, TODO_TEXT } from "@/features/mywork/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";
import type { TaskCompletion } from "@/features/mywork/api/taskCompletion";

/** 내 할 일 배정 업무 줄의 AI 리스크 링크·진척률 수정 규칙(SCRUM-89) */

/** 판정 배지가 여는 주소: AI 리스크 지연 탭에서 이 업무와 그 판정을 낸 공식 분석 */
export const riskLinkOf = (item: TodoItem) =>
  item.risk && item.projectId !== null ? `/projects/${item.projectId}/risk?tab=delay&taskId=${item.id}&snapshotId=${item.risk.snapshotId}` : null;

/** 진척률을 고칠 수 있는 줄: 배정 업무 + 말단 + version과 프로젝트를 앎 */
export const canEditProgress = (item: TodoItem) =>
  item.source === "task" && item.leafTask === true && typeof item.taskVersion === "number" && item.projectId !== null && !item.done;

const PROGRESS = /^\d{1,3}$/;
export const parseProgress = (raw: string): number | null => {
  const text = raw.trim();
  if (!PROGRESS.test(text)) return null;
  const value = Number(text);
  return value >= 0 && value <= 100 ? value : null;
};

/** 진척률 저장 실패 안내. reload면 목록을 다시 받는다(충돌·없음·시간 초과) */
export const progressFailureView = (failure: ApiFailure): { message: string; reload: boolean } => {
  if (failure.kind === "http") {
    if (failure.status === 409) return { message: T.progressConflict, reload: true };
    if (failure.status === 404) return { message: T.progressNotFound, reload: true };
    if (failure.status === 403) return { message: T.progressForbidden, reload: false };
    if (failure.status === 400) return { message: failure.message || T.progressInvalid, reload: false };
  }
  // 시간 초과는 서버에 반영됐는지 알 수 없어 목록을 다시 받는다
  if (failure.kind === "timeout") return { message: T.progressTimeout, reload: true };
  if (failure.kind === "network") return { message: TODO_TEXT.network, reload: false };
  return { message: failure.kind === "http" && failure.status >= 500 ? TODO_TEXT.serverError : TODO_TEXT.unknown, reload: false };
};

/** 진척률 100% 저장 뒤 완료 처리하지 못한 이유. 완료됐으면 null */
export const completionFailureReason = (completion: TaskCompletion): string | null => {
  if (completion.kind === "done") return null;
  if (completion.kind === "kanbanOff") return T.statusKanbanOff;
  if (completion.kind === "noColumn") return T.statusNoColumn;
  const { failure } = completion;
  if (failure.kind === "http" && failure.status === 403) return T.statusForbidden;
  if (failure.kind === "http" && failure.status === 409) return T.statusConflict;
  return T.statusFailed;
};
