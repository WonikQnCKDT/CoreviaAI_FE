import { defineLabels } from "@/shared/i18n/defineLabels";
import { RECORD_STATUS_LABEL, SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";

/**
 * 시스템 관리 화면 문구. 값은 한국어 기본 문구이고, 화면은 라벨 키(admin.*)로 다국어 문구를 읽는다(02-4, FR-ADM-06).
 * 객체에서 값을 읽을 때마다 현재 언어로 바뀌므로 모듈 상단에서 값을 미리 꺼내 두지 않는다.
 */
export const ADMIN_TEXT = defineLabels("admin", {
  // 공통
  loading: "불러오는 중입니다",
  loadMore: "더 보기",
  loadingMore: "더 불러오는 중",
  retry: "다시 시도",
  cancel: "취소",
  save: "저장",
  saving: "저장 중",
  close: "닫기",
  none: "없음",
  serverAppliedNote: "변경 사항은 서버에 바로 반영되고 감사 로그에 기록됩니다.",

  // 사용자
  usersTitle: "사용자",
  usersDescription: "계정·부서·직무·시스템 역할을 관리합니다. 사용자는 삭제하지 않고 비활성화합니다.",
  addUser: "사용자 추가",
  searchPlaceholder: "아이디 또는 이름 검색",
  allDepartments: "부서 전체",
  allRoles: "시스템 역할 전체",
  allStatuses: "상태 전체",
  emptyUsers: "조건에 맞는 사용자가 없습니다",
  emptyUsersHint: "검색어나 필터를 바꿔 다시 시도해 주세요.",
  resetFilters: "필터 초기화",
  loadUsersFailed: "사용자 목록을 불러오지 못했습니다",
  neverLoggedIn: "로그인 기록 없음",
  self: "나",
  ownAccountLocked: "본인 계정의 역할과 상태는 바꿀 수 없습니다.",
  roleChangeConfirmTitle: "시스템 역할 변경",
  roleChangeConfirmBody: "역할을 바꾸면 대상 사용자의 모든 세션이 즉시 종료되어 다시 로그인해야 합니다.",
  deactivateConfirmTitle: "계정 비활성화",
  deactivateConfirmBody: "비활성화하면 대상 사용자의 모든 세션이 즉시 종료되고 이후 로그인할 수 없습니다.",
  activateConfirmTitle: "계정 활성화",
  activateConfirmBody: "활성화하면 다시 로그인할 수 있습니다.",
  createdThenReset: "계정을 만들었습니다. 비밀번호가 없어 아직 로그인할 수 없으니 이어서 임시 비밀번호를 발급해 주세요.",
  editUser: "사용자 정보 수정",
  history: "변경 이력",
  emptyHistory: "변경 이력이 없습니다",
  loadHistoryFailed: "변경 이력을 불러오지 못했습니다",

  // 사용자 입력 검증
  loginIdRequired: "아이디를 입력해 주세요.",
  loginIdFormat: "아이디는 50자 이하의 영문·숫자·마침표(.)·밑줄(_)·하이픈(-)만 쓸 수 있습니다.",
  nameRequired: "이름을 입력해 주세요.",
  nameTooLong: "이름은 50자 이하로 입력해 주세요.",
  departmentRequired: "시스템 관리자가 아니면 부서를 선택해야 합니다.",
  jobTitleTooLong: "직무는 50자 이하로 입력해 주세요.",

  // 부서
  departmentsTitle: "부서",
  departmentsDescription: "부서를 트리로 관리합니다. 부서는 삭제하지 않고 비활성화합니다.",
  addDepartment: "부서 추가",
  addChildDepartment: "하위 부서 추가",
  editDepartment: "부서 수정",
  topLevel: "최상위",
  emptyDepartments: "등록된 부서가 없습니다",
  emptyDepartmentsHint: "첫 부서를 추가해 조직을 구성해 주세요.",
  loadDepartmentsFailed: "부서 목록을 불러오지 못했습니다",
  departmentNameRequired: "부서 이름을 입력해 주세요.",
  departmentNameTooLong: "부서 이름은 50자 이하로 입력해 주세요.",
  showInactive: "비활성 부서 보기",

  // 관리자 페이지 공통
  noAccessTitle: "시스템 관리 권한이 없습니다",
  noAccessDescription:
    "시스템 관리는 시스템 관리자 역할에게만 표시되는 메뉴입니다. 권한이 필요하면 관리자에게 요청해 주세요. 시스템 관리자 역할은 프로젝트 데이터 접근 권한을 자동으로 부여하지 않습니다.",
  apiHeaderNote: "시스템 관리자 전용 · 사용자·부서·공통 코드·다국어 라벨 변경은 서버에 바로 반영되고 감사 로그에 기록됩니다",
  demoHeaderNote: "시스템 관리자 전용 · 데모 모드: api 모드와 같은 화면이며, 변경 사항은 이 브라우저의 데모 API 저장소에만 반영됩니다",

  // 사용자 테이블·필터·확인
  usersListAria: "사용자 목록",
  colUser: "사용자",
  colAccountType: "계정 유형",
  colExternalExpiry: "만료일",
  /** 만료일 열을 숨긴 좁은 폭에서 계정 유형 아래에 붙는 한 줄 */
  expiryInline: "만료 {date}",
  /** 마지막 로그인 열을 숨긴 좁은 폭에서 이름 아래에 붙는 한 줄 */
  lastLoginInline: "마지막 로그인 {time}",
  accountTypeInternal: "사내",
  accountTypeExternal: "외부 협력사",
  fieldAccountType: "계정 유형",
  fieldExternalExpiresOn: "사용 만료일",
  fieldExternalProjects: "허용 프로젝트",
  externalProjectsHint: "외부 사용자는 선택한 프로젝트만 조회할 수 있습니다.",
  externalProjectsLoading: "프로젝트 목록을 불러오는 중입니다.",
  externalProjectsLoadFailed: "프로젝트 목록을 불러오지 못했습니다.",
  externalProjectsEmpty: "선택할 수 있는 프로젝트가 없습니다.",
  externalProjectRequired: "프로젝트를 하나 이상 선택해 주세요.",
  externalExpiryRequired: "사용 만료일을 선택해 주세요.",
  externalAccountButton: "외부 계정 설정",
  externalAccountTitle: "외부 계정 설정",
  externalAccountDescription: "계정 유형과 외부 사용자의 만료일 및 접근 가능한 프로젝트를 설정합니다.",
  externalAccountSaved: "계정 유형과 외부 접근 범위를 저장했습니다.",
  externalAccountSaveFailed: "외부 계정 설정을 저장하지 못했습니다.",
  colDepartment: "부서",
  colJobTitle: "직무",
  colSystemRole: "시스템 역할",
  colStatus: "상태",
  colLastLogin: "마지막 로그인",
  colManage: "관리",
  userRoleAria: "{name} 시스템 역할",
  colHubAdmin: "지식 허브 관리자",
  hubAdminAria: "{name} 지식 허브 관리자",
  /** 지식 허브 열을 숨긴 좁은 폭에서 이름 옆에 붙는 배지 */
  hubAdminBadge: "허브 관리자",
  hubAdminGrantMenu: "지식 허브 관리자 지정",
  hubAdminRevokeMenu: "지식 허브 관리자 해제",
  /** 좁은 폭에서 관리 버튼을 모은 ⋯ 메뉴의 이름 */
  userMenu: "사용자 관리",
  hubAdminNote: "지식 허브 관리자는 시스템 역할과 별도로 줄 수 있는 추가 역할이며, 켜고 끄면 바로 저장되고 이력에 남습니다.",
  inactiveSuffix: " (비활성)",
  deptFilterExcludesChildren: "부서 필터는 하위 부서를 포함하지 않습니다.",
  roleChangeConfirmLead: "{name}님의 시스템 역할을 {from}에서 {to}(으)로 바꿉니다.",
  statusChangeConfirmLead: "{name} 계정을 {status} 상태로 바꿉니다.",

  // 사용자 생성·수정 폼
  userCreateDescription: "계정만 만들어집니다. 만든 뒤 임시 비밀번호를 발급해야 로그인할 수 있습니다.",
  userEditDescription: "시스템 역할과 상태는 목록에서 따로 바꿉니다.",
  fieldLoginId: "아이디",
  fieldName: "이름",
  fieldDepartmentOptional: "부서 (선택)",
  fieldDepartmentSelect: "부서 선택",
  fieldJobTitleOptional: "직무 (선택)",
  loginIdFixedNote: "아이디 {loginId}는 바꿀 수 없습니다.",

  // 사용자 변경 이력
  historyDescription: "최신 변경이 위에 옵니다. 비밀번호 초기화는 기록만 남고 내용은 저장하지 않습니다.",
  historyArrowAria: "에서",
  actorUnknown: "알 수 없는 사용자",
  booleanTrue: "있음",
  booleanFalse: "없음",

  // 비밀번호 초기화 모달
  resetTitle: "비밀번호 초기화",
  resetDescription: "임시 비밀번호를 발급하고 계정 잠금을 해제합니다. 대상 사용자는 다음 로그인 후 비밀번호를 변경해야 합니다.",
  resetIssuedLead: "{name} 사용자의 임시 비밀번호입니다. 이 창을 닫으면 다시 볼 수 없으니 지금 대상 사용자에게 안전하게 전달해 주세요.",
  resetCopied: "클립보드에 복사했습니다.",
  resetCopyFailed: "복사하지 못했습니다. 직접 선택해 복사해 주세요.",
  resetConfirmLead: "{name} 사용자의 비밀번호를 초기화합니다. 기존 세션은 모두 종료됩니다.",
  resetServerUserIdLabel: "서버 사용자 ID",
  resetServerUserIdHint:
    "사용자 목록 API가 연결되기 전까지는 인증 서버의 사용자 ID를 직접 입력합니다. 이 브라우저에서 서버로 로그인한 적이 있는 사용자는 자동으로 채워집니다.",

  // 부서 테이블·폼·확인
  departmentsListAria: "부서 목록",
  colActiveMembers: "활성 인원",
  depthSubDepartment: "{depth}단계 하위 부서",
  topLevelDepartment: "최상위 부서",
  memberCountUnit: "{count}명",
  activeMembersNote: "활성 인원은 그 부서에 직접 소속된 사람만 셉니다.",
  deactivateDepartmentTitle: "부서 비활성화",
  activateDepartmentTitle: "부서 활성화",
  deactivateDepartmentLead: "{name} 부서를 비활성화합니다.",
  activateDepartmentLead: "{name} 부서를 활성화합니다.",
  deactivateDepartmentBody:
    "비활성 부서에는 사용자를 새로 배치하거나 하위 부서를 만들 수 없습니다. 활성 사용자나 활성 하위 부서가 있으면 비활성화할 수 없습니다.",
  departmentCreateDescription: "같은 상위 부서 안에서는 이름이 겹칠 수 없습니다.",
  departmentEditDescription: "이름을 바꾸거나 다른 상위 부서 밑으로 옮깁니다.",
  fieldDepartmentName: "부서 이름",
  fieldParentDepartment: "상위 부서",
  parentDepartmentCreateHint: "활성 부서만 상위 부서로 고를 수 있습니다.",
  parentDepartmentEditHint: "활성 부서만 상위 부서로 고를 수 있습니다. 자기 자신과 하위 부서 밑으로는 옮길 수 없습니다.",
});

/** 변경 성공 안내. {name}·{role}·{status}는 FE가 값을 넣는 자리 */
export const ADMIN_NOTICE_TEXT = defineLabels("admin.notice", {
  userSaved: "{name} 사용자 정보를 저장했습니다.",
  userRoleChanged: "{name} 사용자의 역할을 {role}(으)로 바꿨습니다. 대상 사용자는 다시 로그인해야 합니다.",
  userStatusChanged: "{name} 계정을 {status} 상태로 바꿨습니다.",
  hubAdminGranted: "{name} 사용자를 지식 허브 관리자로 지정했습니다.",
  hubAdminRevoked: "{name} 사용자의 지식 허브 관리자 지정을 해제했습니다.",
  departmentStatusChanged: "{name} 부서를 {status} 상태로 바꿨습니다.",
  departmentCreated: "{name} 부서를 추가했습니다.",
  departmentSaved: "{name} 부서를 저장했습니다.",
  codeSortOrderChanged: "{code} 코드의 정렬 순서를 {sortOrder}(으)로 바꿨습니다.",
});

/** 공통 코드 화면 문구 (02-3) */
export const ADMIN_CODE_TEXT = defineLabels("admin.code", {
  title: "공통 코드",
  description: "상태값을 코드로 관리합니다. 관리자는 그룹 안 표시 순서만 바꿀 수 있습니다.",
  groupsLabel: "코드 그룹",
  loadGroupsFailed: "코드 그룹을 불러오지 못했습니다",
  emptyGroups: "등록된 코드 그룹이 없습니다",
  emptyGroupsHint: "코드 그룹은 서버 마이그레이션으로만 추가됩니다.",
  selectGroup: "왼쪽에서 코드 그룹을 고르세요",
  loadCodesFailed: "코드를 불러오지 못했습니다",
  emptyCodes: "이 그룹에는 코드가 없습니다",
  inUse: "사용",
  notInUse: "사용 안 함",
  sortOrderRequired: "정렬 순서를 입력해 주세요.",
  sortOrderRange: "정렬 순서는 0 이상 9999 이하의 정수로 입력해 주세요.",
  fixedNote:
    "코드 값·라벨 키·사용 여부는 바꿀 수 없습니다(서버 마이그레이션으로만 변경). 표시 텍스트는 다국어 라벨에서 라벨 키로 관리합니다. 정렬 순서를 바꾸면 감사 로그에 기록됩니다.",
  lastWriteWins: "다른 관리자가 같은 코드의 순서를 동시에 바꾸면 나중에 저장한 값이 남습니다.",
  displayText: "표시 문구",
  colCodeValue: "코드 값",
  colLabelKey: "라벨 키",
  colActive: "사용 여부",
  colSortOrder: "정렬 순서",
  colUpdatedAt: "수정일",
  sortOrderInputAria: "{code} 정렬 순서",
  codeListAria: "코드 목록",
  groupCodeListAria: "{groupCode} 코드 목록",
  historyDescription: "정렬 순서 변경 이력을 최신순으로 봅니다.",
  historyButtonAria: "{code} 변경 이력",
});

/** 다국어 라벨 화면 문구 (02-4) */
export const ADMIN_LABEL_TEXT = defineLabels("admin.label", {
  title: "다국어 라벨",
  description: "화면 문구를 언어별로 관리합니다. 라벨 키는 바꾸거나 지울 수 없고, 문구만 고칩니다.",
  add: "라벨 등록",
  edit: "문구 수정",
  searchPlaceholder: "라벨 키 또는 한국어 문구 검색",
  missingAll: "번역 누락 필터 없음",
  missingEn: "영어 번역 누락",
  missingZhTw: "번체 중국어 번역 누락",
  missingFilter: "번역 누락 필터",
  key: "라벨 키",
  textKo: "한국어",
  textEn: "영어",
  textZhTw: "번체 중국어",
  missing: "번역 누락",
  updatedAt: "수정일",
  empty: "조건에 맞는 라벨이 없습니다",
  emptyHint: "검색어나 누락 필터를 바꿔 보세요.",
  loadFailed: "라벨을 불러오지 못했습니다",
  keyRequired: "라벨 키를 입력해 주세요.",
  keyFormat: "라벨 키는 영문자로 시작하고 점(.)으로 구분한 영문·숫자·밑줄·하이픈 100자 이하로 입력해 주세요.",
  textKoRequired: "한국어 문구를 입력해 주세요.",
  textTooLong: "문구는 500자 이하로 입력해 주세요.",
  textControlCharacter: "문구에는 줄바꿈·탭 같은 제어 문자를 넣을 수 없습니다.",
  keyFixed: "라벨 키는 바꿀 수 없습니다.",
  cellAria: "{key} {language} 문구 수정",
  cellInputAria: "{key} {language} 문구 (Enter 저장, Esc 취소)",
  editAria: "{key} 문구 수정",
  emptyMeansMissing: "영어·번체 중국어를 비우면 번역 누락으로 저장되고 화면에는 한국어로 표시됩니다.",
  concurrentModification: "다른 관리자가 먼저 수정했습니다. 최신 문구를 불러왔으니 확인 후 다시 저장해 주세요.",
  saved: "{key} 라벨을 저장했습니다. 다른 사용자 화면에는 다음에 문구를 불러올 때 반영됩니다.",
  created: "{key} 라벨을 등록했습니다.",
  applyNow: "지금 화면에 적용",
  textOnlyNote: "문구는 HTML로 해석하지 않고 글자 그대로 표시합니다. 변경 이력은 감사 로그에 남습니다.",
  historyDescription: "라벨 등록 및 언어별 문구 수정 이력을 최신순으로 봅니다.",
  historyButtonAria: "{key} 변경 이력",
  groupNav: "화면별 라벨",
  groupOption: "{name} {count}개",
  pageNav: "{name} 라벨 쪽 이동",
  prevPage: "이전 쪽",
  nextPage: "다음 쪽",
  pageButton: "{page}쪽",
  pageStatus: "{page} / {total}쪽 · {count}개",
  loadingAll: "라벨을 모두 불러오는 중입니다 ({count}개)",
});

/** 다국어 라벨을 화면별로 묶을 때 쓰는 묶음 이름(SCRUM-169). 라벨 키 앞부분으로 정한다(labelGroups) */
export const ADMIN_LABEL_GROUP_TEXT = defineLabels("admin.labelGroup", {
  menuBar: "메뉴바",
  auth: "로그인·계정",
  portfolio: "전체 현황",
  mywork: "내 업무",
  note: "노트",
  knowledge: "지식 허브",
  project: "프로젝트",
  work: "WBS·업무",
  meeting: "회의록",
  board: "게시판",
  risk: "리스크",
  notification: "알림",
  admin: "시스템 관리",
  common: "공통",
  other: "기타",
});

/** 에러 로그 화면 문구 (02-5) */
export const ADMIN_ERROR_LOG_TEXT = defineLabels("admin.errorLog", {
  title: "에러 로그",
  description: "서버에서 처리하지 못한 예외를 최신순으로 봅니다. 기록은 고칠 수 없고 1년 보관합니다.",
  filterTitle: "조회 조건",
  fromDate: "시작일",
  toDate: "종료일",
  errorType: "예외 유형",
  errorTypeHint: "클래스 전체 이름과 정확히 일치",
  apiPath: "API 경로",
  apiPathHint: "앞부분 일치, 대소문자 구분",
  search: "조회",
  occurredAt: "발생 시각",
  request: "요청",
  message: "메시지",
  user: "사용자",
  anonymous: "로그인 전",
  noMessage: "메시지 없음",
  noStackTrace: "스택 트레이스가 없습니다",
  stackTrace: "스택 트레이스",
  detailTitle: "에러 로그 상세",
  openDetail: "상세 보기",
  loadFailed: "에러 로그를 불러오지 못했습니다",
  empty: "조건에 맞는 에러 로그가 없습니다",
  emptyHint: "기간이나 조건을 바꿔 다시 조회해 보세요.",
  notFound: "에러 로그를 찾을 수 없습니다. 목록을 새로 불러와 주세요.",
  invalidDate: "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.",
  invalidPeriod: "시작일은 종료일보다 늦을 수 없습니다.",
  errorTypeTooLong: "예외 유형은 200자 이하로 입력해 주세요.",
  apiPathTooLong: "API 경로는 300자 이하로 입력해 주세요.",
  maskedNote:
    "메시지와 스택 트레이스의 비밀번호·토큰·이메일·전화번호 같은 값은 서버가 저장 전에 **** 로 가렸습니다. 요청 본문·헤더는 저장하지 않습니다.",
  periodNote: "기간은 이 브라우저의 시간대 기준으로, 종료일 하루를 포함해 조회합니다.",
  userIdFallback: "사용자 #{id}",
});

/**
 * 서버 메시지 대신 FE가 조치 안내를 붙여 보여 줄 상황 문구.
 * 오류 본문에 code가 없어(API 공통 규약 6절) 상황은 호출한 API와 HTTP status로 정한다(utils/adminUserFailure.ts).
 */
export const ADMIN_ERROR_TEXT = defineLabels("admin.error", {
  /** PATCH /api/admin/users/{userId} 409 CONCURRENT_MODIFICATION */
  concurrentModification: "다른 관리자가 먼저 변경했습니다. 최신 내용을 불러왔으니 확인 후 다시 시도해 주세요.",
  /** 역할·상태 변경 503 EXTERNAL_SERVICE_UNAVAILABLE — DB에는 반영됨 */
  sessionRevokeFailed: "변경은 저장됐지만 대상 사용자의 세션을 끊지 못했습니다. 다시 시도하면 세션 종료를 다시 요청합니다.",
});

/** 시스템 역할·상태 문구는 공통 상태 카탈로그와 같은 키를 쓴다. */
export const SYSTEM_ROLE_TEXT = SYSTEM_ROLE_LABEL;
export const STATUS_TEXT = RECORD_STATUS_LABEL;

export const HISTORY_ACTION_TEXT: Record<string, string> = defineLabels("admin.history.action", {
  USER_CREATED: "계정 생성",
  USER_PROFILE_CHANGED: "정보 수정",
  USER_ROLE_CHANGED: "시스템 역할 변경",
  USER_ADDITIONAL_ROLES_CHANGED: "추가 역할 변경",
  USER_ACTIVATED: "활성화",
  USER_DEACTIVATED: "비활성화",
  PASSWORD_RESET: "비밀번호 초기화",
  // 프로젝트 생성 권한은 폐지됐지만(FR-PRJ-01, BE V5 마이그레이션) 그 전에 쌓인 감사 로그를 읽을 수 있게 남긴다.
  PROJECT_CREATION_GRANTED: "프로젝트 생성 권한 부여 (폐지된 기능)",
  PROJECT_CREATION_REVOKED: "프로젝트 생성 권한 회수 (폐지된 기능)",
  CODE_CHANGED: "정렬 순서 변경",
  I18N_LABEL_CREATED: "라벨 등록",
  I18N_LABEL_CHANGED: "문구 수정",
});

export const HISTORY_FIELD_TEXT: Record<string, string> = defineLabels("admin.history.field", {
  name: "이름",
  departmentId: "부서",
  departmentName: "부서",
  jobTitle: "직무",
  systemRole: "시스템 역할",
  additionalRoles: "추가 역할",
  status: "상태",
  /** 폐지 전 감사 로그의 details 표시용 */
  canCreateProject: "프로젝트 생성 권한",
  loginId: "아이디",
});

/** 추가 역할 값(서버 AdditionalRole, FR-ADM-13) → 문구. 모르는 값은 서버 값 그대로 보인다 */
export const ADDITIONAL_ROLE_TEXT: Record<string, string> = defineLabels("admin.additionalRole", {
  KNOWLEDGE_HUB_ADMIN: "지식 허브 관리자",
});

/** 메뉴 관리 (FR-ADM-08, SCRUM-177). 문구는 메뉴에 연결된 다국어 라벨에 저장된다 */
export const ADMIN_MENU_TEXT = defineLabels("admin.menu", {
  title: "메뉴 관리",
  description: "주 메뉴에 보이는 문구를 언어별로 바꿉니다. 메뉴 키·경로·노출 역할은 바꿀 수 없습니다. 바꾼 문구는 재배포 없이 반영됩니다.",
  loadFailed: "메뉴 목록을 불러오지 못했습니다.",
  empty: "등록된 메뉴가 없습니다.",
  colMenu: "메뉴",
  colPath: "경로",
  colRole: "노출 대상",
  colStatus: "상태",
  roleAll: "로그인한 전원",
  roleSystemAdmin: "시스템 관리자",
  roleExecutive: "경영진",
  roleUser: "일반 사용자",
  active: "사용",
  inactive: "숨김",
  edit: "메뉴 문구 수정",
  editAria: "{key} 메뉴 문구 수정",
  historyAria: "{key} 메뉴 문구 변경 이력",
  historyLoading: "이력을 찾는 중",
  historyNotFound: "이 메뉴의 라벨 이력을 찾지 못했습니다. 다국어 라벨 탭에서 {key}를 검색해 확인해 주세요.",
  saved: "{key} 메뉴 문구를 저장했습니다. 다른 사용자 화면에는 다음에 문구를 불러올 때 반영됩니다.",
  fixedFields: "메뉴 키 {menuKey} · 라벨 키 {labelKey} · 경로 {path}",
  parentMenu: "상위 메뉴 {key}",
});

/** 프로젝트 템플릿 관리 (FR-PRJ-09, SCRUM-173). {count}·{max}는 FE가 값을 넣는 자리 */
export const ADMIN_TEMPLATE_TEXT = defineLabels("admin.template", {
  title: "프로젝트 템플릿",
  description: "프로젝트를 만들 때 템플릿을 고르면 채워지는 기본값입니다. 바꾸면 이후에 만드는 프로젝트에만 적용되고, 이미 만든 프로젝트는 바뀌지 않습니다.",
  loadFailed: "템플릿을 불러오지 못했습니다.",
  empty: "사용 중인 템플릿이 없습니다.",
  create: "템플릿 등록",
  edit: "템플릿 수정",
  editAria: "{name} 템플릿 수정",
  name: "템플릿 이름",
  methodology: "운영 방식",
  departmentType: "부서 유형",
  departmentNone: "없음(공통 액터만)",
  departmentSw: "SW 부서",
  phases: "기본 단계",
  phasesHint: "단계 순서대로 프로젝트에 만들어집니다. 단계가 없으면 산출물·게이트 기능을 쓸 수 없습니다.",
  phaseName: "단계 이름 {index}",
  addPhase: "단계 추가",
  removePhase: "단계 {index} 삭제",
  moveUp: "단계 {index} 위로",
  moveDown: "단계 {index} 아래로",
  noPhases: "기본 단계 없음",
  actors: "액터",
  actorsHint: "PM은 항상 포함됩니다. 부서 유형이 없으면 공통 액터(PM)만 고를 수 있습니다.",
  features: "기능 모듈",
  featureNeedsPhases: "단계가 있어야 쓸 수 있습니다",
  deliverables: "단계별 필수 산출물",
  deliverablePhase: "산출물 {index} 단계",
  deliverableName: "산출물 {index} 이름",
  addDeliverable: "산출물 추가",
  removeDeliverable: "산출물 {index} 삭제",
  noDeliverables: "필수 산출물 없음",
  permissions: "역할별 기본 권한",
  permissionsHint: "이 템플릿으로 만드는 프로젝트가 처음 쓰는 권한입니다. 고른 역할과 사용 기능의 칸만 보입니다. 만든 뒤에는 프로젝트 PM이 설정에서 바꿉니다.",
  permissionsReset: "공통 기본값으로 되돌리기",
  summaryPhases: "단계 {count}개",
  summaryDeliverables: "필수 산출물 {count}개",
  saved: "{name} 템플릿을 저장했습니다. 이후에 만드는 프로젝트부터 적용됩니다.",
  nameRequired: "템플릿 이름을 입력해 주세요.",
  nameTooLong: "템플릿 이름은 100자 이하로 입력해 주세요.",
  controlCharacter: "줄바꿈·탭 같은 제어 문자는 쓸 수 없습니다.",
  phaseRequired: "단계 이름을 입력해 주세요.",
  emptyTemplateNoPhases: "빈 템플릿에는 단계를 둘 수 없습니다. 단계를 지워 주세요.",
  phaseTooLong: "단계 이름은 100자 이하로 입력해 주세요.",
  phaseDuplicate: "단계 이름이 겹칩니다.",
  phasesTooMany: "단계는 최대 {max}개까지 지정할 수 있습니다.",
  pmRequired: "PM은 반드시 포함해야 합니다.",
  actorNotAvailable: "이 부서 유형에서 고를 수 없는 액터가 있습니다.",
  featureNotAvailable: "단계가 없으면 산출물·게이트 기능을 쓸 수 없습니다.",
  deliverablePhaseRequired: "산출물이 속한 단계를 골라 주세요.",
  deliverableNameRequired: "산출물 이름을 입력해 주세요.",
  deliverableNameTooLong: "산출물 이름은 100자 이하로 입력해 주세요.",
  deliverableDuplicate: "같은 단계에 같은 이름의 산출물이 있습니다.",
  deliverablesTooMany: "필수 산출물은 최대 {max}개까지 지정할 수 있습니다.",
  concurrent: "다른 관리자가 먼저 수정했습니다. 최신 내용을 다시 불러왔으니 확인한 뒤 다시 저장해 주세요.",
  notFound: "템플릿을 찾을 수 없습니다. 목록을 다시 불러왔습니다.",
});
