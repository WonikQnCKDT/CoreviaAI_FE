import { defineLabels } from "@/shared/i18n/defineLabels";

/** api 모드 프로젝트 생성 화면 문구 (03. 프로젝트 API, FR-PRJ-01). {name}·{code} 등은 FE가 값을 넣는 자리 */
export const PROJECT_CREATE_TEXT = defineLabels("project.create", {
  title: "새 프로젝트",
  loadingOptions: "생성 선택지를 불러오는 중입니다",
  optionsFailed: "생성 선택지(템플릿·운영 방식·액터·기능)를 불러오지 못했습니다. 필수 항목이라 이 정보 없이는 만들 수 없습니다.",

  name: "프로젝트명",
  namePlaceholder: "예) 사내 업무포털 고도화",
  code: "프로젝트 코드",
  codeHint: "영문·숫자로 시작하는 영문·숫자·하이픈 2~20자. 대문자로 저장됩니다.",
  checkCode: "중복 확인",
  checkingCode: "확인 중",
  codeAvailable: "{code}는 사용할 수 있습니다. 최종 판정은 만들 때 한 번 더 합니다.",
  codeTaken: "{code}는 이미 사용 중입니다.",
  codeTakenGeneric: "이미 사용 중인 프로젝트 코드입니다.",
  startDate: "시작일 (선택)",
  endDate: "종료일 (선택)",
  periodHint: "기간은 비워 두고 만든 뒤 입력할 수 있습니다.",
  visibility: "공개 범위",
  template: "템플릿",
  actorsSection: "액터",
  featuresSection: "사용 기능",
  featuresSelected: "선택 {count}개",
  phasesTitle: "프로젝트 단계",
  phasesNone: "단계 없이 시작합니다.",
  phasesCount: "{count} / {max}",
  actorAuto: "자동",
  pmAutoNote: "PM은 {name} 님으로 자동 지정됩니다.",
  permissionsFromTemplate: "역할별 권한은 고른 템플릿의 기본 권한으로 정해집니다. 만든 뒤 프로젝트 설정에서 PM이 바꿀 수 있습니다.",
  featureUnavailable: "준비 중",
  featureNeedsWbs: "WBS를 먼저 선택해 주세요",
  featureNeedsPhases: "폭포수 전용",
  featureNeedsPhasesHint: "단계가 있는 템플릿에서만 쓸 수 있는 기능입니다.",
  pmSection: "PM",
  pmSelf: "{name} (나) — 만든 사람이 첫 PM이 됩니다.",
  actorInUse: "멤버 역할로 쓰는 액터는 해제할 수 없습니다. 그 멤버의 역할을 바꾸거나 제외해 주세요.",
  departmentsSection: "주관 부서 (선택)",
  departmentsHint: "여러 부서를 고를 수 있고(최대 20개), 비워 두고 만든 뒤 지정할 수도 있습니다.",
  departmentsFilter: "부서 이름으로 거르기",
  departmentsLoading: "부서 목록을 불러오는 중입니다",
  departmentsFailed: "부서 목록을 불러오지 못했습니다. 주관 부서 없이 만들거나 다시 시도해 주세요.",
  departmentsEmpty: "고를 수 있는 활성 부서가 없습니다.",
  departmentsNoMatch: "이름이 맞는 부서가 없습니다.",
  departmentsSelected: "{count}개 선택 (최대 20개)",
  departmentsLimit: "주관 부서는 최대 20개까지 지정할 수 있습니다.",
  removeDepartment: "{name} 주관 부서 해제",
  membersSection: "멤버 초대 (선택)",
  membersInvited: "초대 {count}명",
  creatorPm: "생성자 · PM",
  membersHint: "이름으로 찾아 추가합니다. 역할은 지정한 액터 중 PM을 뺀 것에서 하나 이상 고릅니다. 비워 두고 만든 뒤 초대할 수도 있습니다.",
  membersSearch: "초대할 사용자 찾기",
  membersNeedActor: "PM 외 액터를 하나 이상 지정해야 멤버를 초대할 수 있습니다.",
  membersLimit: "생성 시 초대할 수 있는 멤버는 최대 100명입니다.",
  membersEmpty: "아직 초대한 멤버가 없습니다.",
  memberRole: "{name} 역할",
  removeMember: "{name} 멤버 제외",
  memberRoleRequired: "역할을 고르지 않은 멤버가 있습니다. 멤버마다 역할을 하나 이상 골라 주세요.",
  memberRoleInvalid: "지정하지 않은 액터를 역할로 가진 멤버가 있습니다. 역할을 다시 골라 주세요.",
  approver: "게이트 승인 역할",
  approverPlaceholder: "산출물을 승인할 역할을 골라 주세요",
  approverRequired: "게이트 승인 역할을 골라 주세요.",
  approverNeedsActor: "PM 외 참여 역할을 먼저 골라 주세요.",
  submit: "프로젝트 만들기",
  submitting: "만드는 중",
  cancel: "취소",
  blockedTitle: "다음 필수 항목을 선택할 수 없어 만들 수 없습니다",
  nameRequired: "프로젝트명을 입력해 주세요.",
  nameTooLong: "프로젝트명은 100자 이하로 입력해 주세요.",
  codeRequired: "프로젝트 코드를 입력해 주세요.",
  codeFormat: "프로젝트 코드는 영문·숫자로 시작하는 영문·숫자·하이픈(-) 2~20자로 입력해 주세요.",
  periodInvalid: "시작일은 종료일보다 늦을 수 없습니다.",
  actorsRequired: "PM 액터는 반드시 포함되어야 합니다.",
  noTemplate: "템플릿 — 서버가 고를 수 있는 템플릿을 주지 않았습니다.",
  noMethodology: "운영 방식 — 쓸 수 있는(활성) 운영 방식이 없습니다.",
  noDepartmentType: "부서 유형 — SW 부서 유형이 활성 상태가 아닙니다.",
  noPmActor: "액터 — 필수 PM 액터를 고를 수 없습니다.",
  created: "{name} 프로젝트를 만들었습니다.",
  openCreated: "프로젝트 열기",
  forbidden: "이 계정은 프로젝트를 만들 수 없습니다. 활성 일반 사용자만 만들 수 있습니다.",
  unsavedMessage: "저장하지 않은 프로젝트 정보가 있습니다.",
  stepsNavAria: "프로젝트 생성 단계",
  stepProgress: "{current} / {total} 단계",
  stepBasic: "기본 정보",
  stepTemplate: "템플릿",
  stepActors: "참여 역할",
  stepFeatures: "사용 기능",
  stepMembers: "멤버 초대",
  prevStep: "이전",
  nextStep: "다음 단계",
  noAccessTitle: "프로젝트를 만들 수 없는 계정입니다",
  noAccessDescription:
    "프로젝트는 활성 상태의 일반 사용자라면 누구나 만들 수 있습니다. 경영진은 프로젝트를 조회만 하고, 시스템 관리자는 프로젝트 데이터에 접근하지 않습니다.",
});

/** 템플릿 이름 */
export const PROJECT_TEMPLATE_LABEL = defineLabels("project.template", {
  empty: "빈 템플릿",
  itProject: "IT 프로젝트 템플릿",
});

/** 템플릿 카드 설명 */
export const PROJECT_TEMPLATE_DESC = defineLabels("project.templateDesc", {
  empty: "단계와 기능을 비워두고, 필요한 것만 직접 추가해요.",
  itProject: "분석·설계·개발·테스트·이행의 5단계로 시작해요.",
});

/** 참여 역할 카드 설명 */
export const PROJECT_ACTOR_DESC = defineLabels("project.actorDesc", {
  pm: "일정과 진척, 리스크를 관리하는 역할이에요.",
  biz: "요구사항과 완료 조건을 확인하는 역할이에요.",
  dev: "설계와 개발, 이행을 수행하는 역할이에요.",
  qa: "테스트와 결함 검증을 담당하는 역할이에요.",
});

/** 기능 모듈 이름 */
export const PROJECT_FEATURE_LABEL = defineLabels("project.feature", {
  wbs: "WBS·간트",
  kanban: "칸반",
  board: "게시판",
  meeting: "회의록",
  deliverable: "산출물·게이트",
  issue: "이슈",
  file: "파일",
  note: "노트",
  calendar: "캘린더",
  git: "Git 연동",
});

/** 사용 기능 카드 설명 */
export const PROJECT_FEATURE_DESC = defineLabels("project.featureDesc", {
  wbs: "업무를 계층으로 나눠 일정과 담당자를 관리해요.",
  kanban: "업무를 상태별 보드로 옮기며 진행을 확인해요.",
  board: "공지와 자료를 프로젝트 멤버에게 공유해요.",
  meeting: "회의록과 액션아이템을 남기고 업무로 연결해요.",
  deliverable: "단계별 산출물을 제출하고 승인받아요.",
  issue: "이슈와 결함을 등록하고 처리 상태를 관리해요.",
  file: "프로젝트 문서와 첨부 파일을 모아 둬요.",
  note: "프로젝트 노트를 이 프로젝트에서만 엽니다.",
  calendar: "중간보고·최종보고 같은 주요 일정과 업무 기간을 한 달력에서 봐요.",
  git: "저장소 연동은 다음 버전에서 지원할 예정이에요.",
});

/** 초대할 사용자 이름 검색(UserSearchPicker). {keyword}·{count}는 FE가 값을 넣는 자리 */
export const USER_SEARCH_TEXT = defineLabels("project.userSearch", {
  placeholder: "이름으로 찾기 (2자 이상)",
  tooShort: "이름을 2자 이상 입력하면 찾습니다.",
  loading: "찾는 중입니다",
  empty: "'{keyword}'(으)로 초대할 수 있는 사용자를 찾지 못했습니다.",
  failed: "사용자를 찾지 못했습니다.",
  resultCount: "{count}명을 찾았습니다.",
  limitNote: "최대 20명까지 보여 줍니다. 이름을 더 입력해 좁혀 주세요.",
  noDepartment: "부서 없음",
});

/** api 모드 멤버·설정 화면 문구 */
export const PROJECT_SETTINGS_TEXT = defineLabels("project.settings", {
  title: "멤버·설정",
  description: "멤버와 역할, 게이트 승인 역할, 역할별 권한을 관리합니다.",
  readOnlyPmOnly: "읽기 전용 · 설정 변경은 PM만 가능",
  notFoundTitle: "프로젝트를 찾을 수 없습니다",
  notFoundDescription: "삭제되었거나 접근 권한이 없는 프로젝트입니다. 프로젝트 목록에서 다시 확인해 주세요.",
  gateSectionTitle: "게이트 승인 역할 · 승인 상태",
  pmCardTitle: "프로젝트 PM",
  pmCannotBeApprover: "PM은 산출물을 승인할 수 없습니다.",
  pmChangeTitle: "PM 변경·위임",
  badgeCurrentPm: "현재 PM",
  badgeNoPermission: "권한 없음",
  pmDelegateGuide: "위임 전에 기존 PM과 새 PM을 확인합니다. 일반 멤버는 PM을 변경할 수 없습니다.",
  selectNewPm: "새 PM 선택",
  selectNewPmRequired: "새 PM으로 위임할 멤버를 선택해 주세요.",
  noPmCandidates: "위임할 수 있는 다른 활성 멤버가 없습니다. PM이 아닌 프로젝트 멤버만 위임 대상이 될 수 있습니다.",
  pmChangePermissionNote: "PM 변경은 현재 PM 또는 시스템 관리자만 수행할 수 있습니다.",
  assigneeVsApproverTitle: "업무 담당자와 승인자는 다릅니다",
  assigneeRoleDesc: "· 업무 담당자: 업무를 수행하는 사람 (내 업무·업무 목록에 표시)",
  approverRoleDesc: "· 게이트 승인 역할: 이 역할을 맡은 멤버가 산출물을 검수 (승인 요청에 표시)",
  approverNoAutoAssign: "· 승인 역할을 맡아도 업무 담당자로 자동 배정되지 않습니다.",
  delegateModalTitle: "PM을 위임하시겠습니까?",
  deleteSectionTitle: "프로젝트 삭제",
  deleteGuide: "PM만 삭제할 수 있습니다. 삭제하면 목록과 상세에서 사라지고 다시 열 수 없으며, 완료되지 않은 업무가 있으면 삭제할 수 없습니다.",
  deleteButton: "프로젝트 삭제",
  deleteModalTitle: "프로젝트를 삭제하시겠습니까?",
  deleteModalDescription: "삭제한 프로젝트는 복원할 수 없습니다. 삭제 기록은 감사 로그에 남습니다.",
  deleteConfirm: "삭제",
  deleteBlocked: "완료되지 않은 업무가 있어 삭제할 수 없습니다. 업무를 완료하거나 취소한 뒤 다시 시도해 주세요.",
  deleteFailed: "프로젝트를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  delegateModalDescription: "위임이 완료되면 프로젝트의 PM 표시와 PM 권한이 함께 바뀝니다.",
  previousPm: "기존 PM",
  newPm: "새 PM",
  inviteTitle: "멤버 초대",
  pmOnlyInvite: "멤버 초대는 프로젝트 PM만 할 수 있습니다.",
  serverMembers: "서버 멤버 목록 기준",
});

/** 프로젝트 완료·다시 진행 (FR-PRJ-05, SCRUM-133). 완료 조건은 삭제와 같다: 완료되지 않은 말단 업무가 없어야 한다 */
export const PROJECT_COMPLETION_TEXT = defineLabels("project.completion", {
  sectionTitle: "프로젝트 완료",
  guide: "모든 업무가 완료돼야 프로젝트를 완료할 수 있습니다. 완료하면 개요와 프로젝트 목록에 '완료'로 표시되고 AI 리스크 분석에서 빠집니다.",
  doneGuide: "완료된 프로젝트입니다. 다시 진행하면 진행 중으로 바뀌고 AI 리스크 분석 대상에 다시 포함됩니다.",
  completeButton: "프로젝트 완료",
  reopenButton: "다시 진행",
  completeModalTitle: "프로젝트를 완료하시겠습니까?",
  completeModalDescription: "완료 후에도 내용은 그대로 볼 수 있고 수정할 수 있습니다. 필요하면 멤버·설정에서 다시 진행으로 되돌릴 수 있습니다.",
  reopenModalTitle: "프로젝트를 다시 진행하시겠습니까?",
  reopenModalDescription: "프로젝트 상태가 진행 중으로 바뀌고 AI 리스크 분석 대상에 다시 포함됩니다.",
  completeConfirm: "완료",
  reopenConfirm: "다시 진행",
  completed: "프로젝트를 완료했습니다.",
  reopened: "프로젝트를 다시 진행 중으로 바꿨습니다.",
  activeTasks: "완료되지 않은 업무가 있어 프로젝트를 완료할 수 없습니다. WBS에서 업무를 모두 완료한 뒤 다시 시도해 주세요.",
  openWbs: "WBS에서 보기",
  conflict: "다른 사람이 먼저 프로젝트를 바꿨습니다. 화면을 새로 불러왔으니 다시 시도해 주세요.",
  forbidden: "프로젝트 PM만 완료하거나 다시 진행할 수 있습니다.",
  failed: "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  bannerReady: "모든 업무가 완료됐어요. 프로젝트를 완료할까요?",
  bannerOpenTasks: "진척률은 100%인데 완료 상태가 아닌 업무가 {count}건 있어요. 업무 상태를 완료로 바꾸면 프로젝트를 완료할 수 있어요.",
});

/** 서버 프로젝트 조회 상태 문구 */
export const PROJECT_LOAD_TEXT = defineLabels("project.load", {
  loadListFailed: "프로젝트 목록을 불러오지 못했습니다",
  loadDetailFailed: "프로젝트를 불러오지 못했습니다",
  loading: "프로젝트를 불러오는 중입니다",
  retry: "다시 시도",
  notFoundTitle: "프로젝트를 찾을 수 없거나 접근 권한이 없습니다",
  notFoundDescription: "삭제되었거나 공개 범위에서 제외된 프로젝트입니다. 프로젝트 목록에서 다시 확인해 주세요.",
  staleDetailBanner: "최신 프로젝트 정보를 불러오지 못해 마지막으로 받은 내용을 보여주고 있습니다. {message}",
});

export const PROJECT_INACTIVITY_TEXT = defineLabels("screen.project.inactivity", {
  archived: "보관된 프로젝트입니다. 복원 전까지 읽기 전용입니다.",
  approachingArchive: "프로젝트가 비활동 상태입니다. 계속 사용할 경우 사용 유지 처리를 해 주세요.",
  keepActive: "사용 유지",
  restore: "프로젝트 복원",
  updateFailed: "프로젝트 상태를 변경하지 못했습니다.",
});

/** 기능 구성(FR-PRJ-06)에서 끈 모듈에 들어왔을 때 */
export const PROJECT_FEATURE_OFF_TEXT = defineLabels("project.featureOff", {
  title: "이 프로젝트에서 사용하지 않는 기능입니다",
  description: "'{feature}' 기능이 꺼져 있습니다. PM이 설정에서 다시 켜면 기존 데이터가 그대로 보입니다.",
  goOverview: "프로젝트 개요로",
});

/** 프로젝트 목록 화면 문구 */
export const PROJECT_LIST_TEXT = defineLabels("project.list", {
  progressFormulaNote: "진척률은 WBS 최하위 업무의 예상 작업량 가중 평균입니다",
  hintOngoing: "완료 전 프로젝트",
  hintRisk: "마일스톤 목표일 경과·7일 안, 종료일 경과",
  hintDone: "이행까지 종료된 프로젝트",
  scopeLabel: "보는 범위",
  focusGroupLabel: "요약 필터",
  scopeMine: "내 프로젝트",
  scopeMineExec: "담당 부서 프로젝트",
  scopeAll: "볼 수 있는 전체",
  sortLabel: "정렬",
  emptyMineTitle: "참여 중인 프로젝트가 없습니다",
  emptyMineDescription: "프로젝트 멤버로 추가되면 이곳에 표시됩니다.",
  emptyMineExecTitle: "담당 부서의 프로젝트가 없습니다",
  emptyMineExecDescription: "본인 부서와 하위 부서가 주관하는 프로젝트가 이곳에 표시됩니다.",
  emptyMineCreateDescription: "프로젝트 멤버로 추가되면 이곳에 표시됩니다. 새 프로젝트를 직접 만들 수도 있습니다.",
  showAll: "볼 수 있는 전체 보기",
  reasonMilestoneOverdue: "{milestone} 목표일 {days}일 지남",
  reasonMilestoneSoon: "{milestone} 목표일 {days}일 남음",
  reasonMilestoneToday: "{milestone} 목표일 오늘",
  reasonEndOverdue: "종료일 {days}일 지남",
  searchPlaceholder: "프로젝트명, 코드, 부서로 검색",
  allStatuses: "상태 전체",
  archiveOnly: "보관 프로젝트",
  allDepartments: "부서 전체",
  allPms: "PM 전체",
  emptyTitle: "볼 수 있는 프로젝트가 없습니다",
  emptyAdminDescription:
    "시스템 관리자 역할로는 프로젝트 데이터에 접근할 수 없습니다. 프로젝트 멤버로 참여한 계정으로 확인해 주세요.",
  emptyUserDescription: "참여 중이거나 공개 범위에 포함된 프로젝트가 여기에 표시됩니다. 새 프로젝트를 직접 만들 수도 있습니다.",
  noMatchTitle: "검색 결과가 없습니다",
  noMatchDescription: "검색어나 필터 조건을 변경해 다시 시도해 주세요.",
  colNameCode: "프로젝트명 · 코드",
  colDepartment: "주관 부서",
  colPm: "PM",
  colStage: "현재 단계",
  colPeriod: "기간",
  colProgress: "진척률",
  colStatus: "상태",
  stageNone: "단계 없음",
  stageUnknownHint: "상세 화면에서 단계를 불러오면 표시됩니다",
  footerCount: "총 {total}건 중 {shown}건 표시",
  footerRowHint: "행을 클릭하면 프로젝트 개요로 이동합니다",
});

/** 프로젝트 화면의 '내 프로젝트' 참여 확인 문구(예전 전체 현황에서 옮김) */
export const PORTFOLIO_TEXT = defineLabels("portfolio", {
  membershipChecking: "참여한 프로젝트를 확인하고 있습니다",
  membershipFailed: "참여 여부를 확인하지 못한 프로젝트 {count}개는 빠져 있습니다.",
  membershipTruncated: "프로젝트가 많아 앞의 {max}개만 참여 여부를 확인했습니다.",
});

/** 프로젝트 캘린더(FR-PRJ-06). {year}·{month}·{date}·{count}·{max}는 FE가 값을 넣는 자리 */
export const PROJECT_CALENDAR_TEXT = defineLabels("project.calendar", {
  add: "일정 추가",
  addTitle: "프로젝트 일정 추가",
  legendLabel: "캘린더 범례",
  legendEvent: "프로젝트 일정",
  legendTask: "업무 기간(업무마다 다른 색)",
  dayTitle: "{date} 일정",
  dayEmpty: "이 날짜에 일정이 없습니다.",
  openTask: "업무 상세 열기: {title}",
  allDay: "종일",
  noEdit: "등록한 일정의 수정·삭제는 아직 지원하지 않습니다.",
  created: "일정을 추가했습니다.",
  loadFailed: "캘린더를 불러오지 못했습니다.",
  serverOnly: "서버에 저장된 프로젝트에서만 캘린더를 쓸 수 있습니다.",
  disabled: "이 프로젝트에서 캘린더 기능이 꺼져 있습니다. PM이 설정에서 켜면 기존 일정이 그대로 보입니다.",
  notFound: "프로젝트를 찾을 수 없거나 볼 권한이 없습니다.",
  archived: "보관된 프로젝트는 복원 전까지 일정을 추가할 수 없습니다.",
  rangeInvalid: "조회 기간을 확인해 주세요.",
  taskLoadFailed: "업무 상세를 열 준비를 하지 못했습니다. 다시 시도해 주세요.",
});
