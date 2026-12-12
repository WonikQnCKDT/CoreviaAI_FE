import type { PermissionScope, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { PermissionLock } from "@/features/project/utils/actionPermissionRules";
import { defineLabels } from "@/shared/i18n/defineLabels";

/** 멤버·설정 '역할별 권한' 카드 문구 (FR-PRJ-15). {count} 등은 FE가 값을 넣는 자리 */
export const ACTION_PERMISSION_TEXT = defineLabels("project.actionPermission", {
  title: "역할별 권한",
  readOnlyNote: "읽기 전용 · 권한 변경은 PM만 할 수 있습니다",
  hint: "전체는 모든 항목, 본인은 본인이 작성한 항목만 할 수 있습니다. 역할이 여러 개인 멤버는 가장 넓은 권한을 씁니다.",
  tableLabel: "역할별 권한 표",
  actionColumn: "작업",
  commonGroup: "프로젝트 공통",
  cellLabel: "{action} · {actor}",
  noCell: "설정 없음",
  changed: "수정됨",
  loading: "역할별 권한을 불러오는 중입니다",
  loadFailed: "역할별 권한을 불러오지 못했습니다",
  retry: "다시 시도",
  empty: "표시할 권한이 없습니다",
  pending: "저장하지 않은 변경 {count}건",
  cancel: "변경 취소",
  save: "권한 저장",
  saving: "저장 중",
  saved: "역할별 권한을 저장했습니다",
});

export const PERMISSION_SCOPE_LABEL: Record<PermissionScope, string> = defineLabels("project.permissionScope", {
  all: "전체",
  own: "본인",
  none: "없음",
});

export const PERMISSION_LOCK_LABEL: Record<PermissionLock, string> = defineLabels("project.permissionLock", {
  pmRequired: "PM 필수 권한이라 바꿀 수 없습니다",
  pmOnly: "PM만 할 수 있는 작업입니다",
  selfApproval: "PM은 산출물을 승인할 수 없습니다",
  gateApprover: "게이트 승인 역할이라 바꿀 수 없습니다",
});

export const PROJECT_ACTION_LABEL: Record<ProjectAction, string> = defineLabels("project.action", {
  permissionManage: "권한 관리",
  memberManage: "멤버 관리",
  projectSettings: "프로젝트 설정 변경",
  wbsEdit: "WBS 편집",
  milestoneEdit: "마일스톤 편집",
  taskEdit: "업무 편집",
  calendarEdit: "캘린더 일정 등록",
  issueWorkflow: "이슈 상태 처리",
  kanbanMove: "칸반 카드 이동",
  commentWrite: "코멘트 작성",
  meetingEdit: "회의록 편집",
  boardPost: "게시글 작성",
  deliverableSubmit: "산출물 제출",
  deliverableReview: "산출물 승인·반려",
  issueEdit: "이슈 등록·수정",
  fileUpload: "파일 업로드",
  noteEdit: "프로젝트 노트 작성·편집",
});

/** 게시판·이슈·산출물·업무 상세에서 내 권한을 확인하지 못했을 때 */
export const ACTION_ACCESS_TEXT = defineLabels("project.actionAccess", {
  failed: "내 권한을 확인하지 못해 지금은 조회만 할 수 있습니다.",
  retry: "다시 시도",
});
