/**
 * 행위·권한 범위의 서버 enum ↔ 화면 값 (FR-PRJ-15).
 * 프로젝트 생성(projectApi)과 권한 API(actionPermissionApi)가 함께 써서, 서로 import하지 않게 따로 둔다.
 */

export type ScopeDto = "ALL" | "OWN" | "NONE";

/** all 모든 항목, own 본인이 작성한 항목, none 할 수 없음 */
export type PermissionScope = "all" | "own" | "none";

export const SCOPE_FROM_DTO: Record<ScopeDto, PermissionScope> = { ALL: "all", OWN: "own", NONE: "none" };
export const SCOPE_TO_DTO: Record<PermissionScope, ScopeDto> = { all: "ALL", own: "OWN", none: "NONE" };

export const ACTION_FROM_DTO = {
  PERMISSION_MANAGE: "permissionManage",
  MEMBER_MANAGE: "memberManage",
  PROJECT_SETTINGS: "projectSettings",
  WBS_EDIT: "wbsEdit",
  MILESTONE_EDIT: "milestoneEdit",
  TASK_EDIT: "taskEdit",
  CALENDAR_EDIT: "calendarEdit",
  ISSUE_WORKFLOW: "issueWorkflow",
  KANBAN_MOVE: "kanbanMove",
  COMMENT_WRITE: "commentWrite",
  MEETING_EDIT: "meetingEdit",
  BOARD_POST: "boardPost",
  DELIVERABLE_SUBMIT: "deliverableSubmit",
  DELIVERABLE_REVIEW: "deliverableReview",
  ISSUE_EDIT: "issueEdit",
  FILE_UPLOAD: "fileUpload",
  NOTE_EDIT: "noteEdit",
} as const;

export type ActionDto = keyof typeof ACTION_FROM_DTO;
export type ProjectAction = (typeof ACTION_FROM_DTO)[ActionDto];

export const ACTION_TO_DTO = Object.fromEntries(Object.entries(ACTION_FROM_DTO).map(([dto, action]) => [action, dto])) as Record<ProjectAction, ActionDto>;
