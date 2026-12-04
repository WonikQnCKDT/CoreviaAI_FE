import { canDo, canDoOn, type ActionScopes } from "@/features/project/utils/actionScopes";
import type { Project, Task } from "@/types";
import { isAssignedTo } from "@/utils/assignee";
import { hasProjectRole } from "@/utils/permission";

/** 업무 상세 패널에서 할 수 있는 일 */
export interface TaskPanelAccess {
  /** 담당자 변경·삭제: PM만 */
  manage: boolean;
  /** 일정·예상 작업량: WBS 편집 */
  schedule: boolean;
  /** 우선순위·진척률·완료 처리: 업무 편집 */
  edit: boolean;
  /** 상태 변경·완료 취소: 칸반 카드 이동 */
  move: boolean;
  comment: boolean;
}

/** WBS·칸반 화면과 같은 규칙. 개인 할 일은 프로젝트 권한과 무관하다 */
export const taskPanelAccess = function ({
  task,
  project,
  scopes,
  userId,
}: {
  task: Task;
  project: Project | null | undefined;
  scopes: ActionScopes;
  userId: string;
}): TaskPanelAccess {
  if (!task.projectId) return { manage: true, schedule: true, edit: true, move: true, comment: true };
  const isPm = Boolean(project) && hasProjectRole(project, userId, ["pm"]);
  // 본인 범위는 담당한 업무만. PM은 권한이 남아 있으면 모든 업무
  const own = isPm || isAssignedTo(task, userId);
  return {
    manage: isPm && canDo(scopes, "wbsEdit"),
    schedule: canDoOn(scopes, "wbsEdit", own),
    edit: canDoOn(scopes, "taskEdit", own),
    move: canDoOn(scopes, "kanbanMove", own),
    comment: canDo(scopes, "commentWrite"),
  };
};
