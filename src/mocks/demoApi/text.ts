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
  /** BE INVALID_EXTERNAL_ACCOUNT */
  invalidExternalAccount: "외부 계정의 만료일과 접근 프로젝트를 확인해 주세요",
  /** 409 PROJECT_ARCHIVED_READ_ONLY */
  projectArchivedReadOnly: "보관된 프로젝트는 복원 전까지 읽기 전용입니다",
  /** 404 NOTIFICATION_NOT_FOUND */
  notificationNotFound: "알림을 찾을 수 없습니다",
  /** 404 FEATURE_DISABLED */
  featureDisabled: "이 프로젝트에서 사용하지 않는 기능입니다",
  /** 400 ACTOR_NOT_AVAILABLE */
  actorNotAvailable: "선택할 수 없는 액터입니다",
  /** 400 ACTION_FEATURE_DISABLED */
  actionFeatureDisabled: "사용하지 않는 기능의 행위 권한은 설정할 수 없습니다",
  /** 400 PM_REQUIRED_PERMISSION_LOCKED */
  pmRequiredPermissionLocked: "PM 필수 권한은 PM에게 ALL로 고정되어 있어 낮출 수 없습니다",
  /** 400 PM_ONLY_PERMISSION */
  pmOnlyPermission: "PM 전용 권한은 PM 외 액터에게 줄 수 없습니다",
  /** 400 PM_CANNOT_REVIEW_DELIVERABLE */
  pmCannotReviewDeliverable: "PM은 산출물 승인 권한을 가질 수 없습니다. 자기 승인은 금지됩니다",
  /** 400 DUPLICATE_ACTION_PERMISSION */
  duplicateActionPermission: "같은 액터와 행위의 권한을 한 요청에 두 번 지정할 수 없습니다",
  /** 400 INVALID_TASK_COMMENT */
  invalidTaskComment: "코멘트는 1자 이상 4,000자 이하로 입력해 주세요",
  /** 400 INVALID_TASK_MENTION */
  invalidTaskMention: "멘션할 수 없는 사용자입니다. 활성 프로젝트 멤버만 20명까지 멘션할 수 있습니다",
  /** 403 TASK_COMMENT_FORBIDDEN */
  taskCommentForbidden: "코멘트는 작성자만 수정하거나 삭제할 수 있습니다",
  /** 404 TASK_COMMENT_NOT_FOUND */
  taskCommentNotFound: "코멘트를 찾을 수 없습니다",
  /** 403 PROJECT_ACTION_FORBIDDEN */
  actionForbidden: "이 행위를 할 권한이 없습니다",
  /** 403 PROJECT_PM_ONLY */
  pmOnly: "프로젝트 PM만 할 수 있는 작업입니다",
  /** 400 INVALID_WBS_HIERARCHY */
  invalidHierarchy: "WBS는 작업과 하위작업 2단계까지만 만들 수 있습니다. 하위작업 아래나 하위작업이 있는 작업을 다른 작업 아래로 둘 수 없습니다",
  /** 400 WBS_SCHEDULE_DERIVED */
  scheduleDerived: "하위작업이 있는 작업의 기간은 하위작업 기간으로 정해져 직접 바꿀 수 없습니다",
  /** 400 INVALID_WBS_SCHEDULE */
  invalidSchedule: "작업 기간을 확인해 주세요. 시작일은 종료일보다 늦을 수 없고 프로젝트 기간이 있으면 그 안이어야 합니다",
  /** 400 INVALID_TASK_ASSIGNEE */
  invalidAssignee: "담당자는 프로젝트 멤버 중에서만 지정할 수 있습니다",
  /** 400 INVALID_WBS_POSITION */
  invalidPosition: "옮길 위치가 올바르지 않습니다. 새로고침한 뒤 다시 시도해 주세요",
  /** 409 WBS_TASK_IN_USE */
  taskInUse: "하위작업·선후행 관계·마일스톤 연결이 있는 작업은 삭제할 수 없습니다. 연결을 먼저 정리해 주세요",
  /** 409 WBS_TASK_LIMIT_EXCEEDED */
  taskLimit: "프로젝트 WBS 항목은 최대 2,000개까지 등록할 수 있습니다",
  /** 400 진척률 직접 수정 불가(하위작업 있음)·완료 상태 진척률 */
  progressNotEditable: "하위작업이 있는 작업의 진척률은 하위작업으로 계산되어 직접 바꿀 수 없습니다",
  progressDoneMustBeFull: "완료 상태의 작업은 진척률이 100이어야 합니다",
  /** 400 INVALID_WBS_DEPENDENCY */
  invalidDependency: "선행 작업은 같은 프로젝트의 다른 WBS 작업만 지정할 수 있습니다",
  /** 400 WBS_DEPENDENCY_CYCLE */
  dependencyCycle: "선후행 관계에 순환이 있습니다",
  /** 404 MILESTONE_NOT_FOUND */
  milestoneNotFound: "마일스톤을 찾을 수 없습니다",
  /** 400 INVALID_MILESTONE_TASK */
  invalidMilestoneTask: "마일스톤에는 같은 프로젝트의 WBS 작업만 연결할 수 있습니다",
  /** 400 INVALID_MILESTONE_TARGET_DATE */
  invalidMilestoneDate: "마일스톤 목표일을 확인해 주세요. 프로젝트 기간이 있으면 그 안이어야 합니다",
  /** 409 MILESTONE_LIMIT_EXCEEDED */
  milestoneLimit: "프로젝트 마일스톤은 최대 200개까지 등록할 수 있습니다",
  /** 404 BOARD_COLUMN_NOT_FOUND */
  columnNotFound: "보드 컬럼을 찾을 수 없습니다",
  /** 409 BOARD_COLUMN_LIMIT_EXCEEDED */
  columnLimit: "보드 컬럼은 최대 20개까지 만들 수 있습니다",
  /** 409 BOARD_COLUMN_NOT_EMPTY */
  columnNotEmpty: "카드가 있는 컬럼은 삭제할 수 없습니다. 카드를 다른 컬럼으로 옮긴 뒤 다시 시도해 주세요",
  /** 409 BOARD_COLUMN_LAST_OF_STATUS */
  columnLastOfStatus: "상태마다 컬럼이 하나 이상 있어야 합니다. 같은 상태의 컬럼을 먼저 추가해 주세요",
  /** 400 INVALID_BOARD_COLUMN_ORDER */
  invalidColumnOrder: "컬럼 순서에는 보드의 모든 컬럼을 한 번씩 넣어야 합니다. 새로고침한 뒤 다시 시도해 주세요",
  /** AI 요약 경고: 데모는 규칙 기반 결과 */

  /* ----- 01 인증 ----- */
  /** 400 INVALID_CREDENTIALS(없는 아이디·틀린 비밀번호를 구분하지 않는다) */
  invalidCredentials: "아이디 또는 비밀번호가 올바르지 않습니다",
  /** 423 ACCOUNT_LOCKED */
  accountLocked: "비밀번호를 5회 연속 틀려 계정이 잠겼습니다. 시스템 관리자에게 비밀번호 초기화를 요청해 주세요",
  /** 403 ACCOUNT_DISABLED */
  accountDisabled: "비활성화된 계정입니다",
  /** 401 UNAUTHORIZED */
  unauthorized: "로그인이 필요합니다",
  /** 400 INVALID_PASSWORD */
  currentPasswordMismatch: "현재 비밀번호가 일치하지 않습니다",
  /** 400 INVALID_NEW_PASSWORD */
  invalidNewPassword: "새 비밀번호가 규칙에 맞지 않습니다. 영문·숫자·특수문자를 각 1자 이상 넣어 8~64자로 입력해 주세요",
  /** 400 SAME_AS_CURRENT_PASSWORD */
  samePassword: "현재 비밀번호와 다른 비밀번호를 입력해 주세요",
  /** 403 관리자 API를 시스템 관리자가 아닌 사용자가 부름 */
  adminOnly: "시스템 관리자만 사용할 수 있습니다",

  /* ----- 04 AI WBS 초안 ----- */
  /** 400 목적·요구사항 모두 없음 */
  draftInputRequired: "프로젝트 목적이나 요구사항 중 하나는 입력해야 합니다",
  /** 404 PHASES_NOT_AVAILABLE */
  phasesNotAvailable: "단계가 있는 폭포수 프로젝트에서만 AI WBS 초안을 쓸 수 있습니다",
  /** 404 AI_DRAFT_EXPIRED */
  draftExpired: "AI 초안이 만료되었거나 찾을 수 없습니다. 초안을 다시 생성해 주세요",
  /** 409 AI_DRAFT_ALREADY_APPLIED */
  draftAlreadyApplied: "이미 반영한 AI 초안입니다",
  /** 400 DUPLICATE_WBS_DRAFT_ITEM */
  duplicateDraftItem: "초안 항목 ID가 중복되었습니다",
  /** 400 INVALID_WBS_DRAFT_REFERENCE */
  invalidDraftReference: "선행 작업과 마일스톤 연결은 같은 요청의 작업만 지정할 수 있습니다",
  /** 400 INVALID_WBS_DRAFT_SCHEDULE */
  invalidDraftSchedule: "작업 기간을 확인해 주세요. 시작일은 종료일보다 늦을 수 없고, 프로젝트(하위작업은 상위 작업) 기간 안이어야 합니다",
  /** 400 INVALID_WBS_PHASE */
  invalidPhase: "같은 프로젝트의 단계만 지정할 수 있습니다",
  /** AI 초안 경고·근거(데모 규칙 기반 결과) */
  ruleBasedDraft: "데모 모드 결과입니다. 실제 AI 모델이 아니라 단계별 기본 작업 틀로 초안을 만들었습니다.",
  draftFeasible: "예상 공수 합계가 프로젝트 기간과 인원으로 소화할 수 있는 범위입니다.",
  draftAtRisk: "예상 공수 합계가 프로젝트 기간과 인원에 비해 많습니다. 범위나 기간을 조정해 주세요.",
  draftConstraintsNote: "입력한 제약 조건은 데모 초안에 반영하지 않았습니다. 검토하면서 기간과 범위를 직접 조정해 주세요.",
  draftNeedsRequirements: "요구사항 문서가 없어 일반적인 단계별 작업으로 제안했습니다. 주요 기능 목록을 알려 주시겠어요?",
  draftStageReason: "{stage} 단계 기본 작업 틀",
  draftMilestoneReason: "{stage} 단계 종료 확인",
  draftPeriodAssumption: "{start} ~ {end} 기간을 {count}개 단계로 나눴습니다.",
  draftNoteAssumption: "첨부 노트 '{title}'를 참고 자료로 받았습니다. 데모 초안은 노트 내용까지 분석하지 않습니다.",
  draftUntitledNote: "제목 없는 노트",

  /* ----- 08 프로젝트 파일 (BE ErrorCode 문구) ----- */
  fileNotFound: "프로젝트 파일을 찾을 수 없습니다",
  fileForbidden: "프로젝트 멤버만 파일을 올리거나 받을 수 있습니다",
  fileDeleteForbidden: "파일은 올린 사람 또는 PM만 삭제할 수 있습니다",
  fileEmpty: "빈 파일은 올릴 수 없습니다",
  fileTooLarge: "파일 크기가 허용 한도를 넘었습니다",
  folderNameInvalid: "폴더 이름은 1~100자로, / \\ 없이 입력해 주세요",
  folderNotFound: "폴더를 찾을 수 없습니다",
  fileReadFailed: "데모 저장 공간에서 파일을 읽지 못했습니다. 브라우저 저장 공간을 확인해 주세요.",

  /* ----- 06-4 개인 파일 (BE ErrorCode 문구) ----- */
  /** 404 PERSONAL_FILE_NOT_FOUND */
  personalFileNotFound: "파일을 찾을 수 없습니다",

  /* ----- 08 회의록 ----- */
  /** 404 MEETING_NOT_FOUND */
  meetingNotFound: "회의록을 찾을 수 없습니다",
  /** 403 MEETING_WRITE_FORBIDDEN */
  meetingWriteForbidden: "회의록 작성·수정 권한이 없습니다",
  /** 409 MEETING_REQUEST_CONFLICT */
  meetingRequestConflict: "같은 요청 ID로 다른 내용의 회의록이 이미 등록되었습니다",
  /** 409 MEETING_REQUEST_DELETED */
  meetingRequestDeleted: "삭제된 회의록의 요청 ID입니다",
  /** 409 MEETING_ITEMS_PROTECTED */
  meetingItemsProtected: "AI 정리 항목이나 업무로 전환된 액션아이템이 있는 회의록은 수정·삭제할 수 없습니다",
  /** 400 INVALID_MEETING_CONTENT */
  invalidMeetingContent: "회의록 내용을 확인해 주세요",
  /** 400 INVALID_MEETING_ATTENDEE */
  invalidMeetingAttendee: "참석자를 확인해 주세요. 사내 참석자는 활성 사용자여야 하고 같은 참석자를 두 번 넣을 수 없습니다",
  /** 400 INVALID_CURSOR */
  invalidCursor: "목록 위치 정보가 올바르지 않습니다. 처음부터 다시 조회해 주세요",
  /** AI 회의록 정리 경고(데모 규칙 기반 결과) */
  ruleBasedMeeting: "데모 모드 결과입니다. 실제 AI 모델이 아니라 문장 규칙으로 요약·결정사항·액션아이템을 골랐습니다.",

  /* ----- 회의록 → 업무·지식 허브 (서버 API 없음, docs/backend-requests.md 14-3 제안 형식) ----- */
  /** 404 액션아이템 없음 */
  actionItemNotFound: "액션아이템을 찾을 수 없습니다",
  /** 409 이미 업무로 만든 액션아이템 */
  actionItemConverted: "이미 업무로 만든 액션아이템입니다",
  /** 400 기한 없음 */
  actionItemNeedsDue: "업무로 만들려면 기한을 지정해 주세요",
  /** 담당자 가용 인일 초과 경고(FR-DOC-03) */
  overloadWarning: "{name}의 {start} ~ {end} 할당 공수가 {allocated} MD로 가용 {capacity} MD를 넘습니다",
  /** 403 지식 문서 작성 권한 없음(KB-01: 멤버만 작성) */
  kbWriteForbidden: "지식 문서는 프로젝트 멤버만 저장할 수 있습니다",
  /* ----- 03 프로젝트 멤버·설정 ----- */
  /** 400 프로젝트에 지정하지 않은 액터 */
  actorNotInProject: "프로젝트에 지정한 역할(액터)만 고를 수 있습니다",
  /** 400 PM_ROLE_NOT_INVITABLE */
  pmNotInvitable: "PM은 초대로 지정할 수 없습니다. 멤버로 초대한 뒤 역할을 PM으로 바꿔 주세요",
  /** 409 ALREADY_PROJECT_MEMBER */
  alreadyMember: "이미 프로젝트 멤버입니다",
  /** 404 PROJECT_MEMBER_NOT_FOUND */
  memberNotFound: "프로젝트 멤버를 찾을 수 없습니다",
  /** 409 LAST_PM_REQUIRED */
  lastPmRequired: "프로젝트에는 PM이 한 명 이상 있어야 합니다",
  /** 409 PROJECT_MEMBER_HAS_TASKS */
  memberHasTasks: "미완료 담당 업무가 있어 제외할 수 없습니다. 업무를 다른 멤버에게 재배정해 주세요",
  /** 409 운영 방식 변경 불가(업무 있음) */
  methodologyLocked: "업무가 있는 프로젝트는 운영 방식을 바꿀 수 없습니다",
  /** 409 멤버가 있는 액터 해제 */
  actorInUse: "그 역할의 멤버가 있어 해제할 수 없습니다. 멤버 역할을 먼저 바꿔 주세요",
  /** 400 고를 수 없는 기능 */
  invalidFeature: "고를 수 없는 기능입니다. 산출물·게이트는 단계가 있는 프로젝트에서만 쓸 수 있습니다",
  /** 400 게이트 승인자 */
  gateApproverRequired: "게이트 승인 액터를 지정해 주세요",
  gateApproverNotAvailable: "단계가 없는 운영 방식에서는 게이트 승인자를 지정할 수 없습니다",
  approverCannotBePm: "PM은 게이트 승인자로 지정할 수 없습니다",
  /** 403 OVERLOAD_VIEW_FORBIDDEN */
  overloadForbidden: "인력 편중은 PM·개발자·QA·경영진만 볼 수 있습니다",
  missingForbidden: "누락 의심은 프로젝트 멤버만 볼 수 있습니다",
  /** 403 — AI 리스크 기준 계획·수동 분석·시뮬레이션은 프로젝트 PM만 */
  riskPmOnly: "프로젝트 PM만 사용할 수 있습니다",
  /** 404 RISK_SNAPSHOT_NOT_FOUND */
  riskSnapshotNotFound: "선택한 분석 결과를 찾을 수 없습니다",
  /** 400 INVALID_RISK_ANALYSIS_PERIOD */
  riskPeriodInvalid: "분석 기간을 확인해 주세요. 시작일이 종료일보다 늦거나 90일을 넘을 수 없습니다",
  /** 400 INVALID_RISK_SIMULATION */
  riskSimulationInvalid: "시뮬레이션 변경 조건을 확인해 주세요",
  /** 409 CONCURRENT_MODIFICATION — 기준 계획 */
  riskBaselineConflict: "다른 사람이 먼저 기준 계획을 바꿨습니다. 새로 불러온 뒤 다시 확정해 주세요",
  /** 403 — 리스크 상세(시뮬레이션·추천·대응안·시나리오·리포트)는 공개 범위 안 내부 사용자만 */
  riskDetailForbidden: "리스크 상세는 프로젝트를 볼 수 있는 내부 사용자만 사용할 수 있습니다",
  /** 404 RISK_SCENARIO_NOT_FOUND */
  riskScenarioNotFound: "선택한 시나리오를 찾을 수 없습니다",
  /** 400 RISK_SCENARIO_COMPARE_INVALID */
  riskScenarioCompareInvalid: "비교할 시나리오를 2~5개 골라 주세요",
  /** 400 — 시나리오 이름·변경 조건 */
  riskScenarioInvalid: "시나리오 이름(1~100자)과 변경 조건(1~30개)을 확인해 주세요",
  /** 409 REQUEST_ID_CONFLICT */
  riskRequestIdConflict: "같은 요청 번호로 다른 내용이 이미 저장됐습니다",
  /** 400 — 내 공수 전망 기간 */
  myOverloadPeriodInvalid: "기간을 확인해 주세요. 시작일이 종료일보다 늦거나 90일을 넘을 수 없습니다",
  /* ----- AI 리스크 데모 추천·대응안 문장(규칙 기반, LLM 미사용) ----- */
  riskCandidateSupport: "{task}에 {helper} 지원 투입",
  riskRationaleSupport: "{task}의 남은 공수를 {helper}와 나누면 예상 완료가 당겨집니다. 위험 점수 변화: {before}점 → {after}점",
  riskAssumptionSupport: "{helper}가 {start}부터 {md}MD를 이 업무에 쓸 수 있다고 가정합니다",
  riskResponseDelayEvidence: "{task}: 진척 {actual}% (계획 {planned}%), 예상 완료 {expected}",
  riskResponseDelayAction: "남은 작업을 나누거나 지원 인력을 배정해 마감 전 완료를 확보하세요",
  riskResponseOverloadEvidence: "{name}: 분석 기간 필요 {required}MD / 가용 {available}MD ({load}%)",
  riskResponseOverloadAction: "업무 일부를 여유 있는 담당자에게 넘기거나 일정 조정을 검토하세요",
  riskResponseImpactEvidence: "{task}의 지연이 후행 업무 {successors}개, 마일스톤 {milestones}개에 이어집니다",
  riskResponseImpactAction: "선행 업무를 먼저 끝낼 수 있게 우선순위를 올리세요",
  riskResponseAssumption: "데모 규칙 계산 결과입니다. 실제 서버는 LLM 설명을 함께 줄 수 있습니다",
  /** 인력 편중 부서 이름이 없을 때 */
  unaffiliated: "소속 없음",

  /* ----- AI 리스크 (서버 API 없음, docs/backend-requests.md 14-6 제안 형식) ----- */
  /** 점수 근거 템플릿 문장(FR-AIR-07, LLM 실패 때와 같은 방식) */
  riskExplanation: "기여 요인 상위 항목: {factors}. 규칙 계산 결과이며 데모 모드에서는 문장도 템플릿으로 만듭니다.",
  /** 404 대응 제안 없음 */
  riskResponseNotFound: "대응 제안을 찾을 수 없습니다",
  /** 409 이미 처리한 대응 제안 */
  riskResponseDecided: "이미 승인하거나 거절한 대응 제안입니다",
  /** 대응 제안 반영 이력 */
  riskResponseHistory: "리스크 제안 반영 · {label}",
  /** 액션아이템으로 만든 업무의 설명·이력 */
  meetingTaskDescription: "{title} ({date}) 회의 액션아이템",
  meetingTaskHistory: "{name} (회의록 액션아이템)",
  /** 회의록에서 만든 지식 문서 제목·본문 머리말 */
  kbMeetingTitle: "[회의록] {title}",
  kbMeetingLabels: {
    heldAt: "회의 일시",
    attendees: "참석자",
    content: "회의 내용",
    decisions: "결정사항",
    actionItems: "액션아이템",
    unassigned: "미지정",
    none: "없음",
    tag: "회의록",
    versionNote: "회의록에서 지식 허브로 저장",
  },

  /* ----- 개인 노트(FR-PSN-05) ----- */
  /** 404 NOTE_NOT_FOUND */
  noteNotFound: "노트를 찾을 수 없습니다",
  /** 404 NOTE_FOLDER_NOT_FOUND */
  noteFolderNotFound: "폴더를 찾을 수 없습니다",
  /** 400 NOTE_TITLE_REQUIRED */
  noteTitleRequired: "노트 제목을 입력해 주세요",
  /** 400 검증: 본문 길이 */
  noteContentTooLong: "노트 본문은 50,000자 이하로 입력해 주세요",
  /** 400 NOTE_FOLDER_NAME_REQUIRED */
  noteFolderNameRequired: "폴더 이름을 입력해 주세요",
  /** 409 NOTE_FOLDER_DEFAULT_DELETE_FORBIDDEN */
  noteFolderDefaultDelete: "기본 폴더(수신함)는 삭제할 수 없습니다",
  /** 409 NOTE_FOLDER_DEFAULT_MOVE_FORBIDDEN */
  noteFolderDefaultMove: "기본 폴더(수신함)는 옮길 수 없습니다",
  /** 409 PROJECT_NOTE_ROOT_FOLDER_DELETE_FORBIDDEN */
  projectNoteRootFolderDelete: "프로젝트 기본 폴더는 삭제할 수 없습니다",
  /** 409 NOTE_FOLDER_NOT_EMPTY */
  noteFolderNotEmpty: "하위 폴더나 노트가 있는 폴더는 삭제할 수 없습니다. 먼저 옮기거나 삭제해 주세요",
  /** 400 NOTE_FOLDER_CYCLE */
  noteFolderCycle: "폴더를 자기 하위 폴더 아래로 옮길 수 없습니다",
  /** 404 NOTE_LINK_TARGET_NOT_FOUND */
  noteLinkTargetNotFound: "연결할 업무·일정·마일스톤을 찾을 수 없습니다",
  /** 404 NOTE_LINK_NOT_FOUND */
  noteLinkNotFound: "연결을 찾을 수 없습니다",
  /** 409 NOTE_LINK_DUPLICATED */
  noteLinkDuplicated: "이미 연결된 항목입니다",
  /** 기본 폴더 이름(서버 NoteService.INBOX_NAME) */
  noteInbox: "수신함",

  /* ----- 지식 허브 등록·승인(FR-KB-05) — 서버 ErrorCode 문구 ----- */
  /** 403 KNOWLEDGE_HUB_ADMIN_REQUIRED */
  hubAdminRequired: "지식 허브 관리자 역할이 필요합니다",
  /** 404 KNOWLEDGE_REGISTRATION_NOT_FOUND */
  hubRegistrationNotFound: "등록 요청을 찾을 수 없습니다",
  /** 409 KNOWLEDGE_REGISTRATION_DUPLICATED */
  hubRegistrationDuplicated: "이미 등록 요청이 진행 중이거나 공개된 노트입니다",
  /** 409 KNOWLEDGE_REGISTRATION_INVALID_STATE */
  hubRegistrationInvalidState: "현재 상태에서는 수행할 수 없는 작업입니다",
  /** 403 KNOWLEDGE_SELF_APPROVAL_FORBIDDEN */
  hubSelfApprovalForbidden: "본인이 요청한 노트는 직접 승인할 수 없습니다",
  /** 404 KNOWLEDGE_COMPANY_NOTE_NOT_FOUND */
  hubCompanyNoteNotFound: "회사 노트를 찾을 수 없습니다",
  /** 400 검증: 반려 사유 길이 */
  hubRejectReasonTooLong: "반려 사유는 500자 이하로 입력해 주세요",

  /* ----- 프로젝트 노트(데모 확장: 목록 API는 서버에 아직 없다) ----- */
  /** 404 PROJECT_NOT_FOUND(볼 수 없는 프로젝트도 같은 404) */
  projectNoteProjectNotFound: "프로젝트를 찾을 수 없습니다",
  /** 403 프로젝트 멤버가 아니거나 노트 기능이 꺼져 있음 */
  projectNoteForbidden: "이 프로젝트의 노트를 작성할 권한이 없습니다",

  /* ----- 노트 템플릿(FR-PSN-08) ----- */
  /** 404 NOTE_TEMPLATE_NOT_FOUND */
  noteTemplateNotFound: "노트 템플릿을 찾을 수 없습니다",
  /** 400 NOTE_TEMPLATE_NAME_REQUIRED */
  noteTemplateNameRequired: "템플릿 이름은 1자 이상 100자 이하로 입력해 주세요",
  /** 400 NOTE_TEMPLATE_SCOPE_INVALID */
  noteTemplateScopeInvalid: "템플릿 범위와 요청 값이 맞지 않습니다",
  /** 403 NOTE_TEMPLATE_FORBIDDEN */
  noteTemplateForbidden: "이 템플릿을 변경할 권한이 없습니다",
  /** 400 NOTE_TEMPLATE_WORKLOG_FIELDS_REQUIRED */
  noteTemplateWorklogRequired: "업무일지 템플릿의 진척률, 소요 시간, 완료 상태를 입력해 주세요",
} as const;

/** "{name}" 같은 자리에 값을 넣는다(데모 서버 메시지용) */
export const demoText = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
