/**
 * 데모 API가 오류 본문 message로 돌려주는 문구. 명세의 ErrorCode마다 하나씩 둔다(주석이 ErrorCode).
 * 실제 서버 메시지를 흉내 낸 것이라 FE 라벨(defineLabels)로 등록하지 않는다.
 * 화면은 서버 메시지를 그대로 보여 주거나(adminErrorMessage), status에 따라 자기 문구로 바꾼다.
 */
export const DEMO_TEXT = {
  /** 400 검증 메시지(필수 누락·형식·길이·범위) */
  invalidRequest: "요청 파라미터 범위를 확인해주세요",
  /** 404 NOT_FOUND(매핑 없는 경로·메서드) */
  notFound: "요청한 대상을 찾을 수 없습니다.",
  /** 데모 API가 맡지 않은 경로 */
  unsupported: "데모 모드에서 지원하지 않는 요청입니다.",
  /** 데모 저장소(localStorage)에 쓰지 못함 */
  storageFailed: "데모 저장 공간에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.",
  /** 409 CONCURRENT_MODIFICATION */
  concurrentModification: "다른 관리자가 먼저 수정했습니다. 다시 불러온 뒤 시도해 주세요.",
  /** 409 DUPLICATE_LOGIN_ID */
  duplicateLoginId: "이미 사용 중인 아이디입니다.",
  /** 404 USER_NOT_FOUND */
  userNotFound: "사용자를 찾을 수 없습니다.",
  /** 404 DEPARTMENT_NOT_FOUND */
  departmentNotFound: "부서를 찾을 수 없습니다.",
  /** 400 DEPARTMENT_REQUIRED */
  departmentRequired: "시스템 관리자가 아니면 소속 부서를 지정해야 합니다.",
  /** 400 DEPARTMENT_INACTIVE */
  departmentInactive: "비활성 부서에는 배치할 수 없습니다.",
  /** 400 CANNOT_CHANGE_OWN_ACCOUNT */
  cannotChangeOwnAccount: "본인 계정의 역할·상태는 바꿀 수 없습니다.",
  /** 409 LAST_SYSTEM_ADMIN */
  lastSystemAdmin: "마지막 활성 시스템 관리자는 강등하거나 비활성화할 수 없습니다.",
  /** 409 DUPLICATE_DEPARTMENT_NAME */
  duplicateDepartmentName: "같은 상위 부서 안에 같은 이름의 부서가 있습니다.",
  /** 400 INVALID_DEPARTMENT_PARENT */
  invalidDepartmentParent: "상위 부서가 없거나 비활성이거나, 자기 자신·하위 부서를 상위로 지정했습니다.",
  /** 409 DEPARTMENT_IN_USE */
  departmentInUse: "활성 소속 사용자나 활성 하위 부서가 있어 비활성화할 수 없습니다.",
  /** 404 CODE_GROUP_NOT_FOUND */
  codeGroupNotFound: "코드 그룹을 찾을 수 없습니다.",
  /** 404 CODE_NOT_FOUND */
  codeNotFound: "공통 코드를 찾을 수 없습니다.",
  /** 409 DUPLICATE_LABEL_KEY */
  labelDuplicateKey: "이미 등록된 라벨 키입니다.",
  /** 404 LABEL_NOT_FOUND */
  labelNotFound: "라벨을 찾을 수 없습니다.",
  /** 404 MENU_NOT_FOUND */
  menuNotFound: "메뉴를 찾을 수 없습니다.",
  /** 404 TEMPLATE_NOT_FOUND */
  templateNotFound: "프로젝트 템플릿을 찾을 수 없습니다.",
  /** 400 INVALID_TEMPLATE_CONFIG 등 템플릿 규칙 위반 */
  invalidTemplateConfig: "템플릿 구성이 올바르지 않습니다.",
  /** 400 INVALID_PERIOD */
  invalidPeriod: "조회 시작 시각은 종료 시각보다 빨라야 합니다.",
  /** 404 ERROR_LOG_NOT_FOUND */
  errorLogNotFound: "에러 로그를 찾을 수 없습니다.",
  /** 409 PM_REASSIGN_NOT_ALLOWED */
  pmReassignNotAllowed: "활성 PM이 남아 있거나 없는 프로젝트 코드입니다.",
  /** 400 INVALID_PROJECT_MEMBER */
  invalidProjectMember: "새 PM은 활성 일반 사용자여야 합니다.",
  /** 400 PM_TARGET_IS_GATE_APPROVER */
  pmTargetIsGateApprover: "게이트 승인자는 PM으로 지정할 수 없습니다. 승인자 지정을 먼저 해제해 주세요.",
  /** 404 ACCOUNT_REQUEST_NOT_FOUND */
  accountRequestNotFound: "계정 신청을 찾을 수 없습니다.",
  /** 409 ACCOUNT_REQUEST_ALREADY_REVIEWED */
  accountRequestReviewed: "이미 처리된 신청입니다.",
  /** 409 DUPLICATE_ACCOUNT_REQUEST */
  duplicateAccountRequest: "같은 아이디로 대기 중인 신청이 있습니다.",
  /** 400 반려 사유 누락 */
  rejectReasonRequired: "반려 사유를 입력해 주세요.",
  /** 데모 저장소 연결 없음(데모 화면을 다시 열어야 함) */
  demoStoreUnavailable: "데모 데이터를 불러오지 못했습니다. 화면을 새로 고쳐 주세요.",
  /** 400 INVALID_QUERY_RANGE */
  invalidQueryRange: "조회 기간을 확인해 주세요. 시작은 끝보다 앞서야 하고 366일 이내여야 합니다.",
  /** 400 INVALID_SCHEDULE_PERIOD */
  invalidSchedulePeriod: "일정 시작 시각은 종료 시각보다 앞서야 합니다.",
  /** 404 SCHEDULE_NOT_FOUND */
  scheduleNotFound: "일정을 찾을 수 없습니다.",
  /** 404 TODO_NOT_FOUND */
  todoNotFound: "할 일을 찾을 수 없습니다",
  /** 400 INVALID_TODO_DATE */
  invalidTodoDate: "할 일 마감일은 0001-01-01부터 9999-12-31까지 입력해 주세요",
  /** 409 TODO_REQUEST_CONFLICT */
  todoRequestConflict: "같은 요청 ID로 다른 할 일을 등록할 수 없습니다",
  /** 409 TODO_DELETED */
  todoDeleted: "삭제한 할 일의 등록 요청입니다. 새 할 일은 새 요청 ID로 등록해 주세요",
  /** 404 WORKLOG_NOT_FOUND */
  worklogNotFound: "업무일지를 찾을 수 없습니다.",
  /** 400 업무일지 본문 10,000자 초과 */
  worklogTooLong: "업무일지는 10,000자 이하로 입력해 주세요.",
  /** 404 WBS_TASK_NOT_FOUND */
  taskNotFound: "WBS 작업을 찾을 수 없습니다",
  /** 403 WBS_TASK_ASSIGNEE_ONLY */
  assigneeOnly: "본인이 담당한 작업만 수정하거나 하위작업을 추가할 수 있습니다",
  /** 404 PROJECT_NOT_FOUND */
  projectNotFound: "프로젝트를 찾을 수 없습니다",
  /** 404 NOTIFICATION_NOT_FOUND */
  notificationNotFound: "알림을 찾을 수 없습니다",
  /** AI 요약 경고: 데모는 규칙 기반 결과 */
  ruleBasedSummary: "데모 모드 결과입니다. 실제 AI 모델이 아니라 문장 규칙으로 완료·진행·이슈를 나눴습니다.",
} as const;
