# FE 다국어 라벨 키 목록

> 자동 생성 문서입니다. 직접 고치지 말고 FE에서 `UPDATE_LABEL_DOC=1 npm test`로 다시 만드세요.
> 원본: `src/**/i18n/` 의 `defineLabels`·`defineLabelMap` 정의 (Confluence 02-4. 다국어 라벨, FR-ADM-06)

## 사용 방법 (BE 담당자)

- 아래 **등록 필요** 표의 키를 `i18n_labels`에 시드하거나 관리 화면(시스템 관리 › 다국어 라벨)에서 등록합니다.
- `text_ko`는 표의 한국어 기본 문구를 그대로 쓰면 화면이 지금과 같게 보입니다. `text_en`·`text_zh_tw`는 번역이 준비되면 채웁니다(비우면 한국어로 표시).
- 등록하지 않은 키도 FE는 한국어 기본 문구로 표시하므로 화면이 깨지지 않습니다.
- `{name}`처럼 중괄호로 감싼 부분은 FE가 값을 넣는 자리입니다. 번역문에도 같은 이름으로 남겨 주세요.

## 등록 필요

| 라벨 키 | 한국어 기본 문구 | 구분 |
| --- | --- | --- |
| `account.adminDescription` | 소속과 사용 목적을 확인한 뒤 역할·부서·직무를 지정해 승인하거나, 사유를 적어 반려합니다. | account |
| `account.adminTitle` | 계정 신청 | account |
| `account.alreadyReviewed` | 이미 처리된 신청입니다. | account |
| `account.applyDescription` | 이름, 소속, 사용 목적을 남기면 시스템 관리자가 확인한 뒤 승인합니다. 승인 전에는 로그인할 수 없습니다. | account |
| `account.applyTitle` | 계정 신청 | account |
| `account.approve` | 승인 | account |
| `account.approved` | 승인했습니다. 로그인하려면 사용자 화면에서 비밀번호를 초기화해 주세요. | account |
| `account.approvedNeedsPassword` | 계정이 만들어졌습니다. 로그인하려면 시스템 관리자의 비밀번호 초기화가 필요합니다. | account |
| `account.approving` | 승인 중 | account |
| `account.backToLogin` | 로그인으로 돌아가기 | account |
| `account.department` | 소속 | account |
| `account.departmentEmpty` | 소속 없음 | account |
| `account.departmentFailed` | 소속 목록을 불러오지 못했습니다. 소속 없이 신청하거나 다시 시도해 주세요. | account |
| `account.departmentLoading` | 소속 목록을 불러오는 중입니다 | account |
| `account.departmentOptional` | 소속 (선택) | account |
| `account.departmentRequired` | 시스템 관리자가 아닌 역할은 부서를 선택해 주세요. | account |
| `account.duplicate` | 같은 아이디로 대기 중인 신청이 있습니다. | account |
| `account.duplicateLoginId` | 이미 등록된 아이디입니다. | account |
| `account.empty` | 대기 중인 계정 신청이 없습니다. | account |
| `account.failed` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | account |
| `account.historyNote` | 신청·승인·반려·활성화 처리자와 일시는 감사 로그에 남습니다. | account |
| `account.jobTitle` | 직무 | account |
| `account.jobTitleHint` | 50자 이하. 비워 둘 수 있습니다. | account |
| `account.loadFailed` | 신청 목록을 불러오지 못했습니다. | account |
| `account.loading` | 신청 목록을 불러오는 중입니다 | account |
| `account.loginId` | 아이디 | account |
| `account.loginIdHint` | 영문, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용할 수 있습니다. | account |
| `account.loginIdInvalid` | 아이디는 영문, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용할 수 있습니다. | account |
| `account.loginIdRequired` | 아이디를 입력해 주세요. | account |
| `account.loginIdTooLong` | 아이디는 50자 이하로 입력해 주세요. | account |
| `account.lookingUp` | 조회 중 | account |
| `account.lookup` | 조회 | account |
| `account.name` | 이름 | account |
| `account.nameRequired` | 이름을 입력해 주세요. | account |
| `account.nameTooLong` | 이름은 50자 이하로 입력해 주세요. | account |
| `account.network` | 네트워크에 연결할 수 없습니다. | account |
| `account.notFound` | 일치하는 신청이 없습니다. 아이디와 이름을 다시 확인해 주세요. | account |
| `account.openApply` | 계정 신청 | account |
| `account.openStatus` | 신청 상태 조회 | account |
| `account.pendingCannotLogin` | 승인 전에는 로그인할 수 없습니다. | account |
| `account.purpose` | 사용 목적 | account |
| `account.purposeLabel` | 사용 목적 | account |
| `account.purposeRequired` | 사용 목적을 입력해 주세요. | account |
| `account.purposeTooLong` | 사용 목적은 500자 이하로 입력해 주세요. | account |
| `account.reject` | 반려 | account |
| `account.rejected` | 반려했습니다. 신청자는 상태 조회에서 사유를 볼 수 있습니다. | account |
| `account.rejecting` | 반려 중 | account |
| `account.rejectReason` | 반려 사유 | account |
| `account.rejectReasonRequired` | 반려 사유를 입력해 주세요. | account |
| `account.rejectReasonTooLong` | 반려 사유는 500자 이하로 입력해 주세요. | account |
| `account.retry` | 다시 시도 | account |
| `account.reviewer` | 처리자 | account |
| `account.role` | 시스템 역할 | account |
| `account.statusAppliedAt` | 신청 일시 | account |
| `account.statusApproved` | 승인됨 | account |
| `account.statusDescription` | 신청할 때 적은 아이디와 이름이 모두 같아야 상태를 볼 수 있습니다. | account |
| `account.statusPending` | 승인 대기 | account |
| `account.statusRejected` | 반려됨 | account |
| `account.statusReviewedAt` | 처리 일시 | account |
| `account.statusTitle` | 신청 상태 조회 | account |
| `account.submit` | 신청 | account |
| `account.submitted` | 신청을 접수했습니다. 승인 전에는 로그인할 수 없습니다. | account |
| `account.submitting` | 신청 중 | account |
| `account.versionConflict` | 다른 관리자가 먼저 처리했습니다. 목록을 다시 불러 주세요. | account |
| `admin.accountTypeExternal` | 외부 협력사 | admin |
| `admin.accountTypeInternal` | 사내 | admin |
| `admin.activateConfirmBody` | 활성화하면 다시 로그인할 수 있습니다. | admin |
| `admin.activateConfirmTitle` | 계정 활성화 | admin |
| `admin.activateDepartmentLead` | {name} 부서를 활성화합니다. | admin |
| `admin.activateDepartmentTitle` | 부서 활성화 | admin |
| `admin.activeMembersNote` | 활성 인원은 그 부서에 직접 소속된 사람만 셉니다. | admin |
| `admin.actorUnknown` | 알 수 없는 사용자 | admin |
| `admin.addChildDepartment` | 하위 부서 추가 | admin |
| `admin.addDepartment` | 부서 추가 | admin |
| `admin.additionalRole.KNOWLEDGE_HUB_ADMIN` | 지식 허브 관리자 | admin.additionalRole |
| `admin.addUser` | 사용자 추가 | admin |
| `admin.allDepartments` | 부서 전체 | admin |
| `admin.allRoles` | 시스템 역할 전체 | admin |
| `admin.allStatuses` | 상태 전체 | admin |
| `admin.apiHeaderNote` | 시스템 관리자 전용 · 사용자·부서·공통 코드·다국어 라벨 변경은 서버에 바로 반영되고 감사 로그에 기록됩니다 | admin |
| `admin.booleanFalse` | 없음 | admin |
| `admin.booleanTrue` | 있음 | admin |
| `admin.cancel` | 취소 | admin |
| `admin.close` | 닫기 | admin |
| `admin.code.codeListAria` | 코드 목록 | admin.code |
| `admin.code.colActive` | 사용 여부 | admin.code |
| `admin.code.colCodeValue` | 코드 값 | admin.code |
| `admin.code.colLabelKey` | 라벨 키 | admin.code |
| `admin.code.colSortOrder` | 정렬 순서 | admin.code |
| `admin.code.colUpdatedAt` | 수정일 | admin.code |
| `admin.code.description` | 상태값을 코드로 관리합니다. 관리자는 그룹 안 표시 순서만 바꿀 수 있습니다. | admin.code |
| `admin.code.displayText` | 표시 문구 | admin.code |
| `admin.code.emptyCodes` | 이 그룹에는 코드가 없습니다 | admin.code |
| `admin.code.emptyGroups` | 등록된 코드 그룹이 없습니다 | admin.code |
| `admin.code.emptyGroupsHint` | 코드 그룹은 서버 마이그레이션으로만 추가됩니다. | admin.code |
| `admin.code.fixedNote` | 코드 값·라벨 키·사용 여부는 바꿀 수 없습니다(서버 마이그레이션으로만 변경). 표시 텍스트는 다국어 라벨에서 라벨 키로 관리합니다. 정렬 순서를 바꾸면 감사 로그에 기록됩니다. | admin.code |
| `admin.code.groupCodeListAria` | {groupCode} 코드 목록 | admin.code |
| `admin.code.groupsLabel` | 코드 그룹 | admin.code |
| `admin.code.historyButtonAria` | {code} 변경 이력 | admin.code |
| `admin.code.historyDescription` | 정렬 순서 변경 이력을 최신순으로 봅니다. | admin.code |
| `admin.code.inUse` | 사용 | admin.code |
| `admin.code.lastWriteWins` | 다른 관리자가 같은 코드의 순서를 동시에 바꾸면 나중에 저장한 값이 남습니다. | admin.code |
| `admin.code.loadCodesFailed` | 코드를 불러오지 못했습니다 | admin.code |
| `admin.code.loadGroupsFailed` | 코드 그룹을 불러오지 못했습니다 | admin.code |
| `admin.code.notInUse` | 사용 안 함 | admin.code |
| `admin.code.selectGroup` | 왼쪽에서 코드 그룹을 고르세요 | admin.code |
| `admin.code.sortOrderInputAria` | {code} 정렬 순서 | admin.code |
| `admin.code.sortOrderRange` | 정렬 순서는 0 이상 9999 이하의 정수로 입력해 주세요. | admin.code |
| `admin.code.sortOrderRequired` | 정렬 순서를 입력해 주세요. | admin.code |
| `admin.code.title` | 공통 코드 | admin.code |
| `admin.colAccountType` | 계정 유형 | admin |
| `admin.colActiveMembers` | 활성 인원 | admin |
| `admin.colDepartment` | 부서 | admin |
| `admin.colExternalExpiry` | 만료일 | admin |
| `admin.colHubAdmin` | 지식 허브 관리자 | admin |
| `admin.colJobTitle` | 직무 | admin |
| `admin.colLastLogin` | 마지막 로그인 | admin |
| `admin.colManage` | 관리 | admin |
| `admin.colStatus` | 상태 | admin |
| `admin.colSystemRole` | 시스템 역할 | admin |
| `admin.colUser` | 사용자 | admin |
| `admin.createdThenReset` | 계정을 만들었습니다. 비밀번호가 없어 아직 로그인할 수 없으니 이어서 임시 비밀번호를 발급해 주세요. | admin |
| `admin.deactivateConfirmBody` | 비활성화하면 대상 사용자의 모든 세션이 즉시 종료되고 이후 로그인할 수 없습니다. | admin |
| `admin.deactivateConfirmTitle` | 계정 비활성화 | admin |
| `admin.deactivateDepartmentBody` | 비활성 부서에는 사용자를 새로 배치하거나 하위 부서를 만들 수 없습니다. 활성 사용자나 활성 하위 부서가 있으면 비활성화할 수 없습니다. | admin |
| `admin.deactivateDepartmentLead` | {name} 부서를 비활성화합니다. | admin |
| `admin.deactivateDepartmentTitle` | 부서 비활성화 | admin |
| `admin.demoHeaderNote` | 시스템 관리자 전용 · 데모 모드: api 모드와 같은 화면이며, 변경 사항은 이 브라우저의 데모 API 저장소에만 반영됩니다 | admin |
| `admin.departmentCreateDescription` | 같은 상위 부서 안에서는 이름이 겹칠 수 없습니다. | admin |
| `admin.departmentEditDescription` | 이름을 바꾸거나 다른 상위 부서 밑으로 옮깁니다. | admin |
| `admin.departmentNameRequired` | 부서 이름을 입력해 주세요. | admin |
| `admin.departmentNameTooLong` | 부서 이름은 50자 이하로 입력해 주세요. | admin |
| `admin.departmentRequired` | 시스템 관리자가 아니면 부서를 선택해야 합니다. | admin |
| `admin.departmentsDescription` | 부서를 트리로 관리합니다. 부서는 삭제하지 않고 비활성화합니다. | admin |
| `admin.departmentsListAria` | 부서 목록 | admin |
| `admin.departmentsTitle` | 부서 | admin |
| `admin.deptFilterExcludesChildren` | 부서 필터는 하위 부서를 포함하지 않습니다. | admin |
| `admin.depthSubDepartment` | {depth}단계 하위 부서 | admin |
| `admin.editDepartment` | 부서 수정 | admin |
| `admin.editUser` | 사용자 정보 수정 | admin |
| `admin.emptyDepartments` | 등록된 부서가 없습니다 | admin |
| `admin.emptyDepartmentsHint` | 첫 부서를 추가해 조직을 구성해 주세요. | admin |
| `admin.emptyHistory` | 변경 이력이 없습니다 | admin |
| `admin.emptyUsers` | 조건에 맞는 사용자가 없습니다 | admin |
| `admin.emptyUsersHint` | 검색어나 필터를 바꿔 다시 시도해 주세요. | admin |
| `admin.error.concurrentModification` | 다른 관리자가 먼저 변경했습니다. 최신 내용을 불러왔으니 확인 후 다시 시도해 주세요. | admin.error |
| `admin.error.sessionRevokeFailed` | 변경은 저장됐지만 대상 사용자의 세션을 끊지 못했습니다. 다시 시도하면 세션 종료를 다시 요청합니다. | admin.error |
| `admin.errorLog.anonymous` | 로그인 전 | admin.errorLog |
| `admin.errorLog.apiPath` | API 경로 | admin.errorLog |
| `admin.errorLog.apiPathHint` | 앞부분 일치, 대소문자 구분 | admin.errorLog |
| `admin.errorLog.apiPathTooLong` | API 경로는 300자 이하로 입력해 주세요. | admin.errorLog |
| `admin.errorLog.description` | 서버에서 처리하지 못한 예외를 최신순으로 봅니다. 기록은 고칠 수 없고 1년 보관합니다. | admin.errorLog |
| `admin.errorLog.detailTitle` | 에러 로그 상세 | admin.errorLog |
| `admin.errorLog.empty` | 조건에 맞는 에러 로그가 없습니다 | admin.errorLog |
| `admin.errorLog.emptyHint` | 기간이나 조건을 바꿔 다시 조회해 보세요. | admin.errorLog |
| `admin.errorLog.errorType` | 예외 유형 | admin.errorLog |
| `admin.errorLog.errorTypeHint` | 클래스 전체 이름과 정확히 일치 | admin.errorLog |
| `admin.errorLog.errorTypeTooLong` | 예외 유형은 200자 이하로 입력해 주세요. | admin.errorLog |
| `admin.errorLog.filterTitle` | 조회 조건 | admin.errorLog |
| `admin.errorLog.fromDate` | 시작일 | admin.errorLog |
| `admin.errorLog.invalidDate` | 날짜를 YYYY-MM-DD 형식으로 입력해 주세요. | admin.errorLog |
| `admin.errorLog.invalidPeriod` | 시작일은 종료일보다 늦을 수 없습니다. | admin.errorLog |
| `admin.errorLog.loadFailed` | 에러 로그를 불러오지 못했습니다 | admin.errorLog |
| `admin.errorLog.maskedNote` | 메시지와 스택 트레이스의 비밀번호·토큰·이메일·전화번호 같은 값은 서버가 저장 전에 \*\*\*\* 로 가렸습니다. 요청 본문·헤더는 저장하지 않습니다. | admin.errorLog |
| `admin.errorLog.message` | 메시지 | admin.errorLog |
| `admin.errorLog.noMessage` | 메시지 없음 | admin.errorLog |
| `admin.errorLog.noStackTrace` | 스택 트레이스가 없습니다 | admin.errorLog |
| `admin.errorLog.notFound` | 에러 로그를 찾을 수 없습니다. 목록을 새로 불러와 주세요. | admin.errorLog |
| `admin.errorLog.occurredAt` | 발생 시각 | admin.errorLog |
| `admin.errorLog.openDetail` | 상세 보기 | admin.errorLog |
| `admin.errorLog.periodNote` | 기간은 이 브라우저의 시간대 기준으로, 종료일 하루를 포함해 조회합니다. | admin.errorLog |
| `admin.errorLog.request` | 요청 | admin.errorLog |
| `admin.errorLog.search` | 조회 | admin.errorLog |
| `admin.errorLog.stackTrace` | 스택 트레이스 | admin.errorLog |
| `admin.errorLog.title` | 에러 로그 | admin.errorLog |
| `admin.errorLog.toDate` | 종료일 | admin.errorLog |
| `admin.errorLog.user` | 사용자 | admin.errorLog |
| `admin.errorLog.userIdFallback` | 사용자 #{id} | admin.errorLog |
| `admin.expiryInline` | 만료 {date} | admin |
| `admin.externalAccountButton` | 외부 계정 설정 | admin |
| `admin.externalAccountDescription` | 계정 유형과 외부 사용자의 만료일 및 접근 가능한 프로젝트를 설정합니다. | admin |
| `admin.externalAccountSaved` | 계정 유형과 외부 접근 범위를 저장했습니다. | admin |
| `admin.externalAccountSaveFailed` | 외부 계정 설정을 저장하지 못했습니다. | admin |
| `admin.externalAccountTitle` | 외부 계정 설정 | admin |
| `admin.externalExpiryRequired` | 사용 만료일을 선택해 주세요. | admin |
| `admin.externalProjectRequired` | 프로젝트를 하나 이상 선택해 주세요. | admin |
| `admin.externalProjectsEmpty` | 선택할 수 있는 프로젝트가 없습니다. | admin |
| `admin.externalProjectsHint` | 외부 사용자는 선택한 프로젝트만 조회할 수 있습니다. | admin |
| `admin.externalProjectsLoadFailed` | 프로젝트 목록을 불러오지 못했습니다. | admin |
| `admin.externalProjectsLoading` | 프로젝트 목록을 불러오는 중입니다. | admin |
| `admin.fieldAccountType` | 계정 유형 | admin |
| `admin.fieldDepartmentName` | 부서 이름 | admin |
| `admin.fieldDepartmentOptional` | 부서 (선택) | admin |
| `admin.fieldDepartmentSelect` | 부서 선택 | admin |
| `admin.fieldExternalExpiresOn` | 사용 만료일 | admin |
| `admin.fieldExternalProjects` | 허용 프로젝트 | admin |
| `admin.fieldJobTitleOptional` | 직무 (선택) | admin |
| `admin.fieldLoginId` | 아이디 | admin |
| `admin.fieldName` | 이름 | admin |
| `admin.fieldParentDepartment` | 상위 부서 | admin |
| `admin.history` | 변경 이력 | admin |
| `admin.history.action.CODE_CHANGED` | 정렬 순서 변경 | admin.history.action |
| `admin.history.action.I18N_LABEL_CHANGED` | 문구 수정 | admin.history.action |
| `admin.history.action.I18N_LABEL_CREATED` | 라벨 등록 | admin.history.action |
| `admin.history.action.PASSWORD_RESET` | 비밀번호 초기화 | admin.history.action |
| `admin.history.action.PROJECT_CREATION_GRANTED` | 프로젝트 생성 권한 부여 (폐지된 기능) | admin.history.action |
| `admin.history.action.PROJECT_CREATION_REVOKED` | 프로젝트 생성 권한 회수 (폐지된 기능) | admin.history.action |
| `admin.history.action.USER_ACTIVATED` | 활성화 | admin.history.action |
| `admin.history.action.USER_ADDITIONAL_ROLES_CHANGED` | 추가 역할 변경 | admin.history.action |
| `admin.history.action.USER_CREATED` | 계정 생성 | admin.history.action |
| `admin.history.action.USER_DEACTIVATED` | 비활성화 | admin.history.action |
| `admin.history.action.USER_PROFILE_CHANGED` | 정보 수정 | admin.history.action |
| `admin.history.action.USER_ROLE_CHANGED` | 시스템 역할 변경 | admin.history.action |
| `admin.history.field.additionalRoles` | 추가 역할 | admin.history.field |
| `admin.history.field.canCreateProject` | 프로젝트 생성 권한 | admin.history.field |
| `admin.history.field.departmentId` | 부서 | admin.history.field |
| `admin.history.field.departmentName` | 부서 | admin.history.field |
| `admin.history.field.jobTitle` | 직무 | admin.history.field |
| `admin.history.field.loginId` | 아이디 | admin.history.field |
| `admin.history.field.name` | 이름 | admin.history.field |
| `admin.history.field.status` | 상태 | admin.history.field |
| `admin.history.field.systemRole` | 시스템 역할 | admin.history.field |
| `admin.historyArrowAria` | 에서 | admin |
| `admin.historyDescription` | 최신 변경이 위에 옵니다. 비밀번호 초기화는 기록만 남고 내용은 저장하지 않습니다. | admin |
| `admin.hubAdminAria` | {name} 지식 허브 관리자 | admin |
| `admin.hubAdminBadge` | 허브 관리자 | admin |
| `admin.hubAdminGrantMenu` | 지식 허브 관리자 지정 | admin |
| `admin.hubAdminNote` | 지식 허브 관리자는 시스템 역할과 별도로 줄 수 있는 추가 역할이며, 켜고 끄면 바로 저장되고 이력에 남습니다. | admin |
| `admin.hubAdminRevokeMenu` | 지식 허브 관리자 해제 | admin |
| `admin.inactiveSuffix` |  (비활성) | admin |
| `admin.jobTitleTooLong` | 직무는 50자 이하로 입력해 주세요. | admin |
| `admin.label.add` | 라벨 등록 | admin.label |
| `admin.label.applyNow` | 지금 화면에 적용 | admin.label |
| `admin.label.cellAria` | {key} {language} 문구 수정 | admin.label |
| `admin.label.cellInputAria` | {key} {language} 문구 (Enter 저장, Esc 취소) | admin.label |
| `admin.label.concurrentModification` | 다른 관리자가 먼저 수정했습니다. 최신 문구를 불러왔으니 확인 후 다시 저장해 주세요. | admin.label |
| `admin.label.created` | {key} 라벨을 등록했습니다. | admin.label |
| `admin.label.description` | 화면 문구를 언어별로 관리합니다. 라벨 키는 바꾸거나 지울 수 없고, 문구만 고칩니다. | admin.label |
| `admin.label.edit` | 문구 수정 | admin.label |
| `admin.label.editAria` | {key} 문구 수정 | admin.label |
| `admin.label.empty` | 조건에 맞는 라벨이 없습니다 | admin.label |
| `admin.label.emptyHint` | 검색어나 누락 필터를 바꿔 보세요. | admin.label |
| `admin.label.emptyMeansMissing` | 영어·번체 중국어를 비우면 번역 누락으로 저장되고 화면에는 한국어로 표시됩니다. | admin.label |
| `admin.label.groupNav` | 화면별 라벨 | admin.label |
| `admin.label.groupOption` | {name} {count}개 | admin.label |
| `admin.label.historyButtonAria` | {key} 변경 이력 | admin.label |
| `admin.label.historyDescription` | 라벨 등록 및 언어별 문구 수정 이력을 최신순으로 봅니다. | admin.label |
| `admin.label.key` | 라벨 키 | admin.label |
| `admin.label.keyFixed` | 라벨 키는 바꿀 수 없습니다. | admin.label |
| `admin.label.keyFormat` | 라벨 키는 영문자로 시작하고 점(.)으로 구분한 영문·숫자·밑줄·하이픈 100자 이하로 입력해 주세요. | admin.label |
| `admin.label.keyRequired` | 라벨 키를 입력해 주세요. | admin.label |
| `admin.label.loadFailed` | 라벨을 불러오지 못했습니다 | admin.label |
| `admin.label.loadingAll` | 라벨을 모두 불러오는 중입니다 ({count}개) | admin.label |
| `admin.label.missing` | 번역 누락 | admin.label |
| `admin.label.missingAll` | 번역 누락 필터 없음 | admin.label |
| `admin.label.missingEn` | 영어 번역 누락 | admin.label |
| `admin.label.missingFilter` | 번역 누락 필터 | admin.label |
| `admin.label.missingZhTw` | 번체 중국어 번역 누락 | admin.label |
| `admin.label.nextPage` | 다음 쪽 | admin.label |
| `admin.label.pageButton` | {page}쪽 | admin.label |
| `admin.label.pageNav` | {name} 라벨 쪽 이동 | admin.label |
| `admin.label.pageStatus` | {page} / {total}쪽 · {count}개 | admin.label |
| `admin.label.prevPage` | 이전 쪽 | admin.label |
| `admin.label.saved` | {key} 라벨을 저장했습니다. 다른 사용자 화면에는 다음에 문구를 불러올 때 반영됩니다. | admin.label |
| `admin.label.searchPlaceholder` | 라벨 키 또는 한국어 문구 검색 | admin.label |
| `admin.label.textControlCharacter` | 문구에는 줄바꿈·탭 같은 제어 문자를 넣을 수 없습니다. | admin.label |
| `admin.label.textEn` | 영어 | admin.label |
| `admin.label.textKo` | 한국어 | admin.label |
| `admin.label.textKoRequired` | 한국어 문구를 입력해 주세요. | admin.label |
| `admin.label.textOnlyNote` | 문구는 HTML로 해석하지 않고 글자 그대로 표시합니다. 변경 이력은 감사 로그에 남습니다. | admin.label |
| `admin.label.textTooLong` | 문구는 500자 이하로 입력해 주세요. | admin.label |
| `admin.label.textZhTw` | 번체 중국어 | admin.label |
| `admin.label.title` | 다국어 라벨 | admin.label |
| `admin.label.updatedAt` | 수정일 | admin.label |
| `admin.labelGroup.admin` | 시스템 관리 | admin.labelGroup |
| `admin.labelGroup.auth` | 로그인·계정 | admin.labelGroup |
| `admin.labelGroup.board` | 게시판 | admin.labelGroup |
| `admin.labelGroup.common` | 공통 | admin.labelGroup |
| `admin.labelGroup.knowledge` | 지식 허브 | admin.labelGroup |
| `admin.labelGroup.meeting` | 회의록 | admin.labelGroup |
| `admin.labelGroup.menuBar` | 메뉴바 | admin.labelGroup |
| `admin.labelGroup.mywork` | 내 업무 | admin.labelGroup |
| `admin.labelGroup.note` | 노트 | admin.labelGroup |
| `admin.labelGroup.notification` | 알림 | admin.labelGroup |
| `admin.labelGroup.other` | 기타 | admin.labelGroup |
| `admin.labelGroup.portfolio` | 전체 현황 | admin.labelGroup |
| `admin.labelGroup.project` | 프로젝트 | admin.labelGroup |
| `admin.labelGroup.risk` | 리스크 | admin.labelGroup |
| `admin.labelGroup.work` | WBS·업무 | admin.labelGroup |
| `admin.lastLoginInline` | 마지막 로그인 {time} | admin |
| `admin.loadDepartmentsFailed` | 부서 목록을 불러오지 못했습니다 | admin |
| `admin.loadHistoryFailed` | 변경 이력을 불러오지 못했습니다 | admin |
| `admin.loading` | 불러오는 중입니다 | admin |
| `admin.loadingMore` | 더 불러오는 중 | admin |
| `admin.loadMore` | 더 보기 | admin |
| `admin.loadUsersFailed` | 사용자 목록을 불러오지 못했습니다 | admin |
| `admin.loginIdFixedNote` | 아이디 {loginId}는 바꿀 수 없습니다. | admin |
| `admin.loginIdFormat` | 아이디는 50자 이하의 영문·숫자·마침표(.)·밑줄(_)·하이픈(-)만 쓸 수 있습니다. | admin |
| `admin.loginIdRequired` | 아이디를 입력해 주세요. | admin |
| `admin.memberCountUnit` | {count}명 | admin |
| `admin.menu.active` | 사용 | admin.menu |
| `admin.menu.colMenu` | 메뉴 | admin.menu |
| `admin.menu.colPath` | 경로 | admin.menu |
| `admin.menu.colRole` | 노출 대상 | admin.menu |
| `admin.menu.colStatus` | 상태 | admin.menu |
| `admin.menu.description` | 주 메뉴에 보이는 문구를 언어별로 바꿉니다. 메뉴 키·경로·노출 역할은 바꿀 수 없습니다. 바꾼 문구는 재배포 없이 반영됩니다. | admin.menu |
| `admin.menu.edit` | 메뉴 문구 수정 | admin.menu |
| `admin.menu.editAria` | {key} 메뉴 문구 수정 | admin.menu |
| `admin.menu.empty` | 등록된 메뉴가 없습니다. | admin.menu |
| `admin.menu.fixedFields` | 메뉴 키 {menuKey} · 라벨 키 {labelKey} · 경로 {path} | admin.menu |
| `admin.menu.historyAria` | {key} 메뉴 문구 변경 이력 | admin.menu |
| `admin.menu.historyLoading` | 이력을 찾는 중 | admin.menu |
| `admin.menu.historyNotFound` | 이 메뉴의 라벨 이력을 찾지 못했습니다. 다국어 라벨 탭에서 {key}를 검색해 확인해 주세요. | admin.menu |
| `admin.menu.inactive` | 숨김 | admin.menu |
| `admin.menu.loadFailed` | 메뉴 목록을 불러오지 못했습니다. | admin.menu |
| `admin.menu.parentMenu` | 상위 메뉴 {key} | admin.menu |
| `admin.menu.roleAll` | 로그인한 전원 | admin.menu |
| `admin.menu.roleExecutive` | 경영진 | admin.menu |
| `admin.menu.roleSystemAdmin` | 시스템 관리자 | admin.menu |
| `admin.menu.roleUser` | 일반 사용자 | admin.menu |
| `admin.menu.saved` | {key} 메뉴 문구를 저장했습니다. 다른 사용자 화면에는 다음에 문구를 불러올 때 반영됩니다. | admin.menu |
| `admin.menu.title` | 메뉴 관리 | admin.menu |
| `admin.nameRequired` | 이름을 입력해 주세요. | admin |
| `admin.nameTooLong` | 이름은 50자 이하로 입력해 주세요. | admin |
| `admin.neverLoggedIn` | 로그인 기록 없음 | admin |
| `admin.noAccessDescription` | 시스템 관리는 시스템 관리자 역할에게만 표시되는 메뉴입니다. 권한이 필요하면 관리자에게 요청해 주세요. 시스템 관리자 역할은 프로젝트 데이터 접근 권한을 자동으로 부여하지 않습니다. | admin |
| `admin.noAccessTitle` | 시스템 관리 권한이 없습니다 | admin |
| `admin.none` | 없음 | admin |
| `admin.notice.codeSortOrderChanged` | {code} 코드의 정렬 순서를 {sortOrder}(으)로 바꿨습니다. | admin.notice |
| `admin.notice.departmentCreated` | {name} 부서를 추가했습니다. | admin.notice |
| `admin.notice.departmentSaved` | {name} 부서를 저장했습니다. | admin.notice |
| `admin.notice.departmentStatusChanged` | {name} 부서를 {status} 상태로 바꿨습니다. | admin.notice |
| `admin.notice.hubAdminGranted` | {name} 사용자를 지식 허브 관리자로 지정했습니다. | admin.notice |
| `admin.notice.hubAdminRevoked` | {name} 사용자의 지식 허브 관리자 지정을 해제했습니다. | admin.notice |
| `admin.notice.userRoleChanged` | {name} 사용자의 역할을 {role}(으)로 바꿨습니다. 대상 사용자는 다시 로그인해야 합니다. | admin.notice |
| `admin.notice.userSaved` | {name} 사용자 정보를 저장했습니다. | admin.notice |
| `admin.notice.userStatusChanged` | {name} 계정을 {status} 상태로 바꿨습니다. | admin.notice |
| `admin.ownAccountLocked` | 본인 계정의 역할과 상태는 바꿀 수 없습니다. | admin |
| `admin.parentDepartmentCreateHint` | 활성 부서만 상위 부서로 고를 수 있습니다. | admin |
| `admin.parentDepartmentEditHint` | 활성 부서만 상위 부서로 고를 수 있습니다. 자기 자신과 하위 부서 밑으로는 옮길 수 없습니다. | admin |
| `admin.pmReassign.clearSelection` | 선택 해제 | admin.pmReassign |
| `admin.pmReassign.code` | 프로젝트 코드 | admin.pmReassign |
| `admin.pmReassign.codeFormat` | 프로젝트 코드는 영문·숫자로 시작하는 영문·숫자·하이픈(-) 2~20자입니다. | admin.pmReassign |
| `admin.pmReassign.codePlaceholder` | 예) PRT-2026-001 | admin.pmReassign |
| `admin.pmReassign.codeRequired` | 프로젝트 코드를 입력해 주세요. | admin.pmReassign |
| `admin.pmReassign.confirmBody` | {code} 프로젝트의 PM으로 {name}을(를) 지정합니다. | admin.pmReassign |
| `admin.pmReassign.confirmNote` | 활성 PM이 남아 있는 프로젝트이거나 코드가 없으면 서버가 거부합니다. 남아 있던 비활성 PM은 멤버에서 제외됩니다. | admin.pmReassign |
| `admin.pmReassign.confirmTitle` | PM을 재지정하시겠습니까? | admin.pmReassign |
| `admin.pmReassign.description` | 활성 PM이 한 명도 남지 않은 프로젝트(퇴사·비활성화 등)에만 새 PM을 지정합니다. 남아 있던 비활성 PM은 멤버에서 제외되고, 처리 내용은 프로젝트 멤버 이력과 감사 로그에 남습니다. | admin.pmReassign |
| `admin.pmReassign.done` | {code} 프로젝트의 PM을 재지정했습니다. 현재 PM: {names} | admin.pmReassign |
| `admin.pmReassign.notAllowed` | 재지정할 수 없습니다. 활성 PM이 남아 있는 프로젝트이거나 없는 프로젝트 코드입니다. 코드를 확인하고, 활성 PM이 있으면 그 PM이 직접 PM을 추가·해제하도록 안내해 주세요. | admin.pmReassign |
| `admin.pmReassign.privacyNote` | 시스템 관리자는 프로젝트 데이터를 볼 수 없어 프로젝트 코드로만 지정합니다. 활성 PM이 있는 프로젝트는 PM이 직접 PM을 추가·해제합니다. | admin.pmReassign |
| `admin.pmReassign.selected` | 선택됨: {name} | admin.pmReassign |
| `admin.pmReassign.submit` | PM 재지정 | admin.pmReassign |
| `admin.pmReassign.title` | PM 재지정 | admin.pmReassign |
| `admin.pmReassign.user` | 새 PM | admin.pmReassign |
| `admin.pmReassign.userEmpty` | 조건에 맞는 활성 일반 사용자가 없습니다 | admin.pmReassign |
| `admin.pmReassign.userFailed` | 사용자 목록을 불러오지 못했습니다 | admin.pmReassign |
| `admin.pmReassign.userLoading` | 사용자를 찾는 중입니다 | admin.pmReassign |
| `admin.pmReassign.userRequired` | 새 PM으로 지정할 사용자를 선택해 주세요. | admin.pmReassign |
| `admin.pmReassign.userSearch` | 새 PM 이름 또는 아이디 검색 | admin.pmReassign |
| `admin.pmReassign.userSearchHint` | 활성 일반 사용자만 PM으로 지정할 수 있습니다. | admin.pmReassign |
| `admin.resetConfirmLead` | {name} 사용자의 비밀번호를 초기화합니다. 기존 세션은 모두 종료됩니다. | admin |
| `admin.resetCopied` | 클립보드에 복사했습니다. | admin |
| `admin.resetCopyFailed` | 복사하지 못했습니다. 직접 선택해 복사해 주세요. | admin |
| `admin.resetDescription` | 임시 비밀번호를 발급하고 계정 잠금을 해제합니다. 대상 사용자는 다음 로그인 후 비밀번호를 변경해야 합니다. | admin |
| `admin.resetFilters` | 필터 초기화 | admin |
| `admin.resetIssuedLead` | {name} 사용자의 임시 비밀번호입니다. 이 창을 닫으면 다시 볼 수 없으니 지금 대상 사용자에게 안전하게 전달해 주세요. | admin |
| `admin.resetServerUserIdHint` | 사용자 목록 API가 연결되기 전까지는 인증 서버의 사용자 ID를 직접 입력합니다. 이 브라우저에서 서버로 로그인한 적이 있는 사용자는 자동으로 채워집니다. | admin |
| `admin.resetServerUserIdLabel` | 서버 사용자 ID | admin |
| `admin.resetTitle` | 비밀번호 초기화 | admin |
| `admin.retry` | 다시 시도 | admin |
| `admin.roleChangeConfirmBody` | 역할을 바꾸면 대상 사용자의 모든 세션이 즉시 종료되어 다시 로그인해야 합니다. | admin |
| `admin.roleChangeConfirmLead` | {name}님의 시스템 역할을 {from}에서 {to}(으)로 바꿉니다. | admin |
| `admin.roleChangeConfirmTitle` | 시스템 역할 변경 | admin |
| `admin.save` | 저장 | admin |
| `admin.saving` | 저장 중 | admin |
| `admin.searchPlaceholder` | 아이디 또는 이름 검색 | admin |
| `admin.self` | 나 | admin |
| `admin.serverAppliedNote` | 변경 사항은 서버에 바로 반영되고 감사 로그에 기록됩니다. | admin |
| `admin.showInactive` | 비활성 부서 보기 | admin |
| `admin.statusChangeConfirmLead` | {name} 계정을 {status} 상태로 바꿉니다. | admin |
| `admin.template.actorNotAvailable` | 이 부서 유형에서 고를 수 없는 액터가 있습니다. | admin.template |
| `admin.template.actors` | 액터 | admin.template |
| `admin.template.actorsHint` | PM은 항상 포함됩니다. 부서 유형이 없으면 공통 액터(PM)만 고를 수 있습니다. | admin.template |
| `admin.template.addDeliverable` | 산출물 추가 | admin.template |
| `admin.template.addPhase` | 단계 추가 | admin.template |
| `admin.template.concurrent` | 다른 관리자가 먼저 수정했습니다. 최신 내용을 다시 불러왔으니 확인한 뒤 다시 저장해 주세요. | admin.template |
| `admin.template.controlCharacter` | 줄바꿈·탭 같은 제어 문자는 쓸 수 없습니다. | admin.template |
| `admin.template.create` | 템플릿 등록 | admin.template |
| `admin.template.deliverableDuplicate` | 같은 단계에 같은 이름의 산출물이 있습니다. | admin.template |
| `admin.template.deliverableName` | 산출물 {index} 이름 | admin.template |
| `admin.template.deliverableNameRequired` | 산출물 이름을 입력해 주세요. | admin.template |
| `admin.template.deliverableNameTooLong` | 산출물 이름은 100자 이하로 입력해 주세요. | admin.template |
| `admin.template.deliverablePhase` | 산출물 {index} 단계 | admin.template |
| `admin.template.deliverablePhaseRequired` | 산출물이 속한 단계를 골라 주세요. | admin.template |
| `admin.template.deliverables` | 단계별 필수 산출물 | admin.template |
| `admin.template.deliverablesTooMany` | 필수 산출물은 최대 {max}개까지 지정할 수 있습니다. | admin.template |
| `admin.template.departmentNone` | 없음(공통 액터만) | admin.template |
| `admin.template.departmentSw` | SW 부서 | admin.template |
| `admin.template.departmentType` | 부서 유형 | admin.template |
| `admin.template.description` | 프로젝트를 만들 때 템플릿을 고르면 채워지는 기본값입니다. 바꾸면 이후에 만드는 프로젝트에만 적용되고, 이미 만든 프로젝트는 바뀌지 않습니다. | admin.template |
| `admin.template.edit` | 템플릿 수정 | admin.template |
| `admin.template.editAria` | {name} 템플릿 수정 | admin.template |
| `admin.template.empty` | 사용 중인 템플릿이 없습니다. | admin.template |
| `admin.template.emptyTemplateNoPhases` | 빈 템플릿에는 단계를 둘 수 없습니다. 단계를 지워 주세요. | admin.template |
| `admin.template.featureNeedsPhases` | 단계가 있어야 쓸 수 있습니다 | admin.template |
| `admin.template.featureNotAvailable` | 단계가 없으면 산출물·게이트 기능을 쓸 수 없습니다. | admin.template |
| `admin.template.features` | 기능 모듈 | admin.template |
| `admin.template.loadFailed` | 템플릿을 불러오지 못했습니다. | admin.template |
| `admin.template.methodology` | 운영 방식 | admin.template |
| `admin.template.moveDown` | 단계 {index} 아래로 | admin.template |
| `admin.template.moveUp` | 단계 {index} 위로 | admin.template |
| `admin.template.name` | 템플릿 이름 | admin.template |
| `admin.template.nameRequired` | 템플릿 이름을 입력해 주세요. | admin.template |
| `admin.template.nameTooLong` | 템플릿 이름은 100자 이하로 입력해 주세요. | admin.template |
| `admin.template.noDeliverables` | 필수 산출물 없음 | admin.template |
| `admin.template.noPhases` | 기본 단계 없음 | admin.template |
| `admin.template.notFound` | 템플릿을 찾을 수 없습니다. 목록을 다시 불러왔습니다. | admin.template |
| `admin.template.permissions` | 역할별 기본 권한 | admin.template |
| `admin.template.permissionsHint` | 이 템플릿으로 만드는 프로젝트가 처음 쓰는 권한입니다. 고른 역할과 사용 기능의 칸만 보입니다. 만든 뒤에는 프로젝트 PM이 설정에서 바꿉니다. | admin.template |
| `admin.template.permissionsReset` | 공통 기본값으로 되돌리기 | admin.template |
| `admin.template.phaseDuplicate` | 단계 이름이 겹칩니다. | admin.template |
| `admin.template.phaseName` | 단계 이름 {index} | admin.template |
| `admin.template.phaseRequired` | 단계 이름을 입력해 주세요. | admin.template |
| `admin.template.phases` | 기본 단계 | admin.template |
| `admin.template.phasesHint` | 단계 순서대로 프로젝트에 만들어집니다. 단계가 없으면 산출물·게이트 기능을 쓸 수 없습니다. | admin.template |
| `admin.template.phasesTooMany` | 단계는 최대 {max}개까지 지정할 수 있습니다. | admin.template |
| `admin.template.phaseTooLong` | 단계 이름은 100자 이하로 입력해 주세요. | admin.template |
| `admin.template.pmRequired` | PM은 반드시 포함해야 합니다. | admin.template |
| `admin.template.removeDeliverable` | 산출물 {index} 삭제 | admin.template |
| `admin.template.removePhase` | 단계 {index} 삭제 | admin.template |
| `admin.template.saved` | {name} 템플릿을 저장했습니다. 이후에 만드는 프로젝트부터 적용됩니다. | admin.template |
| `admin.template.summaryDeliverables` | 필수 산출물 {count}개 | admin.template |
| `admin.template.summaryPhases` | 단계 {count}개 | admin.template |
| `admin.template.title` | 프로젝트 템플릿 | admin.template |
| `admin.topLevel` | 최상위 | admin |
| `admin.topLevelDepartment` | 최상위 부서 | admin |
| `admin.userCreateDescription` | 계정만 만들어집니다. 만든 뒤 임시 비밀번호를 발급해야 로그인할 수 있습니다. | admin |
| `admin.userEditDescription` | 시스템 역할과 상태는 목록에서 따로 바꿉니다. | admin |
| `admin.userMenu` | 사용자 관리 | admin |
| `admin.userRoleAria` | {name} 시스템 역할 | admin |
| `admin.usersDescription` | 계정·부서·직무·시스템 역할을 관리합니다. 사용자는 삭제하지 않고 비활성화합니다. | admin |
| `admin.usersListAria` | 사용자 목록 | admin |
| `admin.usersTitle` | 사용자 | admin |
| `assistant.actionConfirm` | 저장 | assistant |
| `assistant.actionDone` | 노트에 저장했어요. | assistant |
| `assistant.actionExpired` | 저장 제안이 만료됐어요. 다시 요청해 주세요. | assistant |
| `assistant.actionFailed` | 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요. | assistant |
| `assistant.actionHint` | 저장을 누르기 전에는 아무것도 저장되지 않아요. | assistant |
| `assistant.actionQuestion` | '{title}' 노트를 내 개인 노트(수신함)에 저장할까요? | assistant |
| `assistant.actionReject` | 저장 안 함 | assistant |
| `assistant.actionRejected` | 저장하지 않았어요. | assistant |
| `assistant.actionTitle` | 노트 저장 제안 | assistant |
| `assistant.actionWorking` | 처리 중… | assistant |
| `assistant.aiGenerated` | AI가 만든 답이에요 · 중요한 내용은 원문을 확인해 주세요 | assistant |
| `assistant.askFailed` | 답을 가져오지 못했어요. 잠시 뒤 다시 물어봐 주세요. | assistant |
| `assistant.askTimeout` | 답이 너무 늦어 멈췄어요. 다시 물어봐 주세요. | assistant |
| `assistant.assistant` | Corevia AI | assistant |
| `assistant.button` | AI | assistant |
| `assistant.cardCompany` | 전사 문서 | assistant |
| `assistant.cardFile` | 파일 | assistant |
| `assistant.cardKb` | 지식 허브 | assistant |
| `assistant.cardNote` | 노트 | assistant |
| `assistant.cardVersion` | v{version} | assistant |
| `assistant.close` | AI 패널 닫기 | assistant |
| `assistant.contextNote` | 열린 노트 · {title} | assistant |
| `assistant.contextRemove` | 열린 노트 빼고 묻기 | assistant |
| `assistant.copied` | 답을 복사했어요. | assistant |
| `assistant.copy` | 답 복사 | assistant |
| `assistant.copyFailed` | 복사하지 못했어요. 직접 선택해 복사해 주세요. | assistant |
| `assistant.eventAllDay` | 종일 | assistant |
| `assistant.eventMeeting` | 회의 | assistant |
| `assistant.eventMilestone` | 마일스톤 | assistant |
| `assistant.eventOther` | 일정 | assistant |
| `assistant.eventPersonal` | 개인 일정 | assistant |
| `assistant.eventTask` | 업무 | assistant |
| `assistant.eventUntil` | ~{date} | assistant |
| `assistant.greeting` | 무엇을 도와드릴까요? | assistant |
| `assistant.greetingBody` | 내가 볼 수 있는 노트, 지식 허브, 프로젝트 파일, 캘린더에서 찾아 답해요. | assistant |
| `assistant.hint` | Enter 보내기 · Esc 닫기 | assistant |
| `assistant.noEvidence` | 관련 자료를 찾지 못했어요. 다른 낱말로 물어봐 주세요. | assistant |
| `assistant.open` | AI에게 물어보기 | assistant |
| `assistant.openEvent` | 캘린더에서 보기 | assistant |
| `assistant.openFile` | 파일 화면에서 열기 | assistant |
| `assistant.openNote` | 노트 열기 | assistant |
| `assistant.openSaved` | 노트 열기 | assistant |
| `assistant.panelTitle` | Corevia AI | assistant |
| `assistant.placeholder` | 궁금한 것을 물어보세요 | assistant |
| `assistant.presentationClose` | 발표자료 닫기 | assistant |
| `assistant.presentationHint` | ← → 넘기기 · Esc 닫기 | assistant |
| `assistant.presentationLoadFailed` | 이 쪽을 불러오지 못했어요. | assistant |
| `assistant.presentationNext` | 다음 쪽 | assistant |
| `assistant.presentationPage` | {page} / {total} | assistant |
| `assistant.presentationPrev` | 이전 쪽 | assistant |
| `assistant.presentationSlide` | 발표자료 {page}쪽 | assistant |
| `assistant.presentationTitle` | CoreviaAI 발표자료 | assistant |
| `assistant.presentationVideo` | CoreviaAI 시연 영상 | assistant |
| `assistant.questionTooLong` | 질문은 500자 이하로 입력해 주세요. | assistant |
| `assistant.resize` | AI 패널 폭 조절 | assistant |
| `assistant.resizeHint` | 끌어서 폭 조절 · 두 번 누르면 기본 폭 | assistant |
| `assistant.retry` | 다시 묻기 | assistant |
| `assistant.ruleBased` | 자료에서 찾은 내용을 그대로 보여 드려요 | assistant |
| `assistant.saved` | 내 노트에 저장했어요. | assistant |
| `assistant.savedAnswer` | 답변 | assistant |
| `assistant.savedQuestion` | 질문 | assistant |
| `assistant.savedSources` | 근거 자료 | assistant |
| `assistant.savedTitle` | AI 답변 · {question} | assistant |
| `assistant.saveFailed` | 노트로 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요. | assistant |
| `assistant.saveNote` | 노트로 저장 | assistant |
| `assistant.saving` | 저장 중… | assistant |
| `assistant.scope` | 지식 허브 · 노트 · 파일 · 캘린더 | assistant |
| `assistant.send` | 질문 보내기 | assistant |
| `assistant.steps` | 찾아본 곳 | assistant |
| `assistant.suggestFile` | 요구사항 파일 찾아줘 | assistant |
| `assistant.suggestions` | 이렇게 물어보세요 | assistant |
| `assistant.suggestKb` | 출장 경비 정산 기준 알려줘 | assistant |
| `assistant.suggestNote` | 주간회의 노트 찾아줘 | assistant |
| `assistant.suggestSchedule` | 이번 주 일정 어떻게 돼? | assistant |
| `assistant.suggestSummary` | 이 노트 요약해 줘 | assistant |
| `assistant.tagFile` | 파일 | assistant |
| `assistant.tagKb` | 지식 허브 | assistant |
| `assistant.tagNote` | 노트 | assistant |
| `assistant.tagSchedule` | 캘린더 | assistant |
| `assistant.tagSummary` | 요약 | assistant |
| `assistant.thinking` | 자료를 찾고 있어요… | assistant |
| `assistant.you` | 나 | assistant |
| `auth.accountDisabled` | 비활성화된 계정입니다. 시스템 관리자에게 문의해 주세요. | auth |
| `auth.accountLocked` | 비밀번호를 5회 연속 잘못 입력해 계정이 잠겼습니다. 시스템 관리자에게 비밀번호 초기화를 요청해 주세요. | auth |
| `auth.accountLockedShort` | 계정이 잠겨 있습니다. | auth |
| `auth.accountNotFound` | 계정 정보를 찾을 수 없습니다. 시스템 관리자에게 문의해 주세요. | auth |
| `auth.changeModalDescription` | 비밀번호는 {policy}여야 합니다. | auth |
| `auth.changeModalFooterNote` | 비밀번호 규칙: {policy}. 대문자는 필수가 아닙니다. 변경하면 모든 기기에서 로그아웃되며 새 비밀번호로 다시 로그인해야 합니다. | auth |
| `auth.changeModalTitle` | 비밀번호 변경 | auth |
| `auth.checkingSession` | 로그인 상태를 확인하는 중입니다 | auth |
| `auth.confirmPasswordLabel` | 새 비밀번호 확인 | auth |
| `auth.confirmPasswordMismatch` | 새 비밀번호와 일치하지 않습니다. | auth |
| `auth.confirmPasswordPlaceholder` | 새 비밀번호 다시 입력 | auth |
| `auth.confirmPasswordRequired` | 새 비밀번호 확인을 입력해 주세요. | auth |
| `auth.currentPasswordLabel` | 현재 비밀번호 | auth |
| `auth.currentPasswordMismatch` | 현재 비밀번호가 일치하지 않습니다. | auth |
| `auth.currentPasswordPlaceholder` | 현재(또는 임시) 비밀번호 입력 | auth |
| `auth.currentPasswordRequired` | 현재 비밀번호를 입력해 주세요. | auth |
| `auth.forcedChangeDescription` | 임시 비밀번호로 로그인했습니다. 비밀번호를 변경해야 다른 기능을 사용할 수 있습니다. | auth |
| `auth.forcedChangeTitle` | 비밀번호 변경 필요 | auth |
| `auth.goToLogin` | 로그인 화면으로 | auth |
| `auth.hideFieldPassword` | {label} 숨기기 | auth |
| `auth.invalidCredentials` | 아이디 또는 비밀번호가 올바르지 않습니다. | auth |
| `auth.lockoutHint` | 5회 연속 실패하면 계정이 잠깁니다. | auth |
| `auth.loginFooterPolicy` | 비밀번호 규칙: {policy} · 회원가입·소셜 로그인은 제공하지 않습니다. | auth |
| `auth.loginIdEmailLabel` | 아이디 (이메일) | auth |
| `auth.loginIdLabel` | 아이디 | auth |
| `auth.loginIdPlaceholder` | 아이디 입력 | auth |
| `auth.loginIdRequired` | 아이디를 입력해 주세요. | auth |
| `auth.loginIdTooLong` | 아이디는 50자 이하로 입력해 주세요. | auth |
| `auth.loginSubtitle` | 사내 계정으로 로그인해 주세요. | auth |
| `auth.loginTitle` | 로그인 | auth |
| `auth.network` | 서버에 연결하지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요. | auth |
| `auth.newPasswordInvalid` | 새 비밀번호가 비밀번호 규칙에 맞지 않습니다. | auth |
| `auth.newPasswordLabel` | 새 비밀번호 | auth |
| `auth.newPasswordPlaceholder` | 새 비밀번호 입력 | auth |
| `auth.newPasswordRequired` | 새 비밀번호를 입력해 주세요. | auth |
| `auth.newPasswordRulesUnmet` | 비밀번호 규칙을 모두 충족해야 합니다. | auth |
| `auth.passwordChangedNote` | 보안을 위해 모든 기기에서 로그아웃되었습니다. 새 비밀번호로 다시 로그인해 주세요. | auth |
| `auth.passwordChangedTitle` | 비밀번호가 변경되었습니다. | auth |
| `auth.passwordLabel` | 비밀번호 | auth |
| `auth.passwordPlaceholder` | 비밀번호 입력 | auth |
| `auth.passwordPolicy` | 영문·숫자·특수문자를 각 1자 이상 포함한 8~64자 (공백·한글 불가) | auth |
| `auth.passwordPolicyUnmet` | {missing} 조건을 충족해야 합니다. | auth |
| `auth.passwordRequired` | 비밀번호를 입력해 주세요. | auth |
| `auth.passwordRuleCharset` | 공백·한글 없음 | auth |
| `auth.passwordRuleDigit` | 숫자 포함 | auth |
| `auth.passwordRuleLength` | {min}~{max}자 | auth |
| `auth.passwordRuleLetter` | 영문 포함 | auth |
| `auth.passwordRulesAria` | 비밀번호 규칙 | auth |
| `auth.passwordRuleSpecial` | 특수문자 포함 | auth |
| `auth.passwordTooLong` | 비밀번호는 128자 이하로 입력해 주세요. | auth |
| `auth.resetDemoOnly` | 데모 모드에서는 실제 비밀번호를 변경하지 않습니다. | auth |
| `auth.resetForbidden` | 시스템 관리자만 비밀번호를 초기화할 수 있습니다. | auth |
| `auth.resetUserIdInvalid` | 서버 사용자 ID는 1 이상의 숫자로 입력해 주세요. | auth |
| `auth.resetUserNotFound` | 대상 사용자를 찾을 수 없습니다. 서버 사용자 ID를 확인해 주세요. | auth |
| `auth.retry` | 다시 시도 | auth |
| `auth.ruleMet` | 충족 | auth |
| `auth.ruleUnmet` | 미충족 | auth |
| `auth.sameAsCurrent` | 현재 비밀번호와 다른 비밀번호를 입력해 주세요. | auth |
| `auth.serviceUnavailable` | 로그인 서버에 일시적인 문제가 있습니다. 잠시 후 다시 시도해 주세요. | auth |
| `auth.sessionExpiredNote` | 일정 시간 동안 활동이 없어 세션이 종료되었습니다. 다시 로그인하면 이전에 보던 화면으로 이동합니다. | auth |
| `auth.sessionExpiredTitle` | 로그인이 만료되었습니다. 다시 로그인해주세요. | auth |
| `auth.showFieldPassword` | {label} 표시 | auth |
| `auth.timeout` | 서버 응답이 늦어 요청을 중단했습니다. 다시 시도해 주세요. | auth |
| `auth.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | auth |
| `auth.unreachableBody` | 로그인 상태를 확인할 수 없습니다. 네트워크와 서버 상태를 확인한 뒤 다시 시도해 주세요. | auth |
| `auth.unreachableTitle` | 서버에 연결하지 못했습니다 | auth |
| `board.column.add` | 추가 | board.column |
| `board.column.added` | 컬럼을 추가했습니다. | board.column |
| `board.column.addTitle` | 컬럼 추가 | board.column |
| `board.column.cannotDelete` | 카드가 있는 컬럼이나 그 상태의 마지막 컬럼은 삭제할 수 없습니다. | board.column |
| `board.column.close` | 닫기 | board.column |
| `board.column.confirmDelete` | '{name}' 컬럼을 삭제할까요? | board.column |
| `board.column.delete` | 삭제 | board.column |
| `board.column.deleted` | 컬럼을 삭제했습니다. | board.column |
| `board.column.description` | 컬럼 이름·WIP 한도·순서를 바꾸고 컬럼을 추가하거나 삭제합니다. 상태마다 컬럼이 하나 이상 있어야 합니다. | board.column |
| `board.column.limitExceeded` | 컬럼은 프로젝트당 최대 20개입니다. | board.column |
| `board.column.moveLeft` | 앞으로 | board.column |
| `board.column.moveRight` | 뒤로 | board.column |
| `board.column.name` | 이름 | board.column |
| `board.column.nameControl` | 컬럼 이름에는 줄바꿈·탭 같은 제어 문자를 쓸 수 없습니다. | board.column |
| `board.column.namePlaceholder` | 비우면 기본 이름 | board.column |
| `board.column.nameTooLong` | 컬럼 이름은 50자 이하로 입력해 주세요. | board.column |
| `board.column.reordered` | 컬럼 순서를 바꿨습니다. | board.column |
| `board.column.save` | 저장 | board.column |
| `board.column.saved` | 컬럼을 저장했습니다. | board.column |
| `board.column.status` | 상태 | board.column |
| `board.column.title` | 컬럼 관리 | board.column |
| `board.column.wipInvalid` | WIP 한도는 1~999 사이의 정수로 입력하거나 비워 주세요. | board.column |
| `board.column.wipLimit` | WIP 한도 | board.column |
| `board.column.wipPlaceholder` | 없음 | board.column |
| `board.server.assigneeAll` | 담당자 전체 | board.server |
| `board.server.assigneeFilter` | 담당자 | board.server |
| `board.server.cardCount` | {count}개 카드 | board.server |
| `board.server.concurrent` | 다른 사용자가 먼저 바꿨습니다. 최신 보드를 다시 불러왔으니 확인한 뒤 다시 시도해 주세요. | board.server |
| `board.server.dragHint` | 카드를 드래그하거나 '이동'에서 컬럼을 고르면 업무 상태가 바뀝니다. | board.server |
| `board.server.emptyColumn` | 카드가 없습니다. | board.server |
| `board.server.emptyFilteredDescription` | 단계·담당자 필터를 변경하거나 초기화해 주세요. | board.server |
| `board.server.emptyFilteredTitle` | 필터 조건에 해당하는 카드가 없습니다. | board.server |
| `board.server.forbidden` | 이 작업을 할 권한이 없습니다. 권한이 바뀌었을 수 있어 보드를 새로 불러왔습니다. | board.server |
| `board.server.invalid` | 입력값을 확인해 주세요. | board.server |
| `board.server.loadFailed` | 칸반 보드를 불러오지 못했습니다. | board.server |
| `board.server.loading` | 칸반 보드를 불러오는 중입니다 | board.server |
| `board.server.manageColumns` | 컬럼 관리 | board.server |
| `board.server.memberNote` | 본인이 담당한 카드만 옮길 수 있습니다. | board.server |
| `board.server.moved` | '{name}'을(를) '{column}'(으)로 옮겼습니다. | board.server |
| `board.server.moveTo` | 이동 | board.server |
| `board.server.moveToLabel` | '{name}' 카드를 옮길 컬럼 | board.server |
| `board.server.network` | 서버에 연결하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | board.server |
| `board.server.notFound` | 카드나 컬럼을 찾을 수 없습니다. 보드를 새로 불러왔습니다. | board.server |
| `board.server.openDetail` | 상세 보기 | board.server |
| `board.server.phaseAll` | 단계 전체 | board.server |
| `board.server.phaseFilter` | 단계 | board.server |
| `board.server.resetFilters` | 필터 초기화 | board.server |
| `board.server.retry` | 다시 시도 | board.server |
| `board.server.serverError` | 서버 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | board.server |
| `board.server.subtaskOf` | {name} 하위 | board.server |
| `board.server.timeout` | 응답이 늦어 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요. | board.server |
| `board.server.unassigned` | 미배정 | board.server |
| `board.server.unavailable` | 이 프로젝트에서는 칸반 보드를 사용할 수 없습니다. 기능 구성에서 칸반을 끈 프로젝트이거나 볼 수 없는 프로젝트입니다. | board.server |
| `board.server.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | board.server |
| `board.server.viewerNote` | 현재 역할로는 칸반 보드를 조회만 할 수 있습니다. | board.server |
| `board.server.wipExceeded` | WIP 한도 초과 | board.server |
| `board.server.wipLimit` | WIP {count} | board.server |
| `board.server.wipWarning` | '{column}' 컬럼이 WIP 한도를 넘었습니다. 이동은 반영되었습니다. | board.server |
| `button.acknowledged` | 확인했습니다 | button |
| `button.activate` | 활성화 | button |
| `button.add` | 추가 | button |
| `button.addComment` | 코멘트 등록 | button |
| `button.addItem` | 항목 추가 | button |
| `button.addPersonalSchedule` | 개인 일정 추가 | button |
| `button.addSubtask` | 하위작업 추가 | button |
| `button.addTask` | 업무 추가 | button |
| `button.addTerm` | 용어 등록 | button |
| `button.addTodo` | 할 일 추가 | button |
| `button.addUser` | 사용자 추가 | button |
| `button.addWork` | 작업 추가 | button |
| `button.advanceStage` | 다음 단계로 전환 | button |
| `button.aiOrganize` | AI 정리 | button |
| `button.applyAll` | 전체 적용 | button |
| `button.applyDraft` | 초안 반영 | button |
| `button.approve` | 승인 | button |
| `button.approveSelectedAddWbs` | 선택 항목 승인 · WBS 등록 | button |
| `button.approveSelectedCreateTasks` | 선택 항목 승인 · 업무 생성 | button |
| `button.approveWithEdit` | 수정 후 승인 | button |
| `button.calendarHelp` | 캘린더 사용 방법 | button |
| `button.cancel` | 취소 | button |
| `button.cancelInvite` | 초대 해제 | button |
| `button.categoryNotice` | 공지 | button |
| `button.categoryShare` | 자료 공유 | button |
| `button.change` | 변경 | button |
| `button.changePassword` | 비밀번호 변경 | button |
| `button.changing` | 변경 중 | button |
| `button.chatHistory` | 대화 기록 | button |
| `button.clearAll` | 전체 해제 | button |
| `button.clearDraft` | 초안 비우기 | button |
| `button.clearFilter` | 필터 해제 | button |
| `button.close` | 닫기 | button |
| `button.closeChatHistory` | 대화 기록 닫기 | button |
| `button.closeMenu` | 메뉴 닫기 | button |
| `button.closeNotice` | 안내 닫기 | button |
| `button.closeNotifications` | 알림 닫기 | button |
| `button.closeTaskDetail` | 업무 상세 닫기 | button |
| `button.closeUserMenu` | 사용자 메뉴 닫기 | button |
| `button.collapse` | 접기 | button |
| `button.collapseAll` | 전체 접기 | button |
| `button.collapseChatHistory` | 대화 기록 접기 | button |
| `button.collapseMenu` | 메뉴 접기 | button |
| `button.collapseStage` | 단계 접기 | button |
| `button.collapseSubtasks` | 하위작업 접기 | button |
| `button.completeLinkedTask` | 연결 업무 완료 처리 | button |
| `button.copied` | 복사됨 | button |
| `button.copiedDone` | 복사되었습니다 | button |
| `button.copy` | 복사 | button |
| `button.copyProjectCode` | 식별 코드 복사 | button |
| `button.createIssue` | 이슈 등록 | button |
| `button.createProject` | 프로젝트 생성 | button |
| `button.deactivate` | 비활성화 | button |
| `button.delegatePm` | PM 위임 | button |
| `button.delete` | 삭제 | button |
| `button.deleteSchedule` | 일정 삭제 | button |
| `button.deleteTask` | 업무 삭제 | button |
| `button.draft` | 작성중 | button |
| `button.edit` | 수정 | button |
| `button.executeDelegation` | 위임 실행 | button |
| `button.expand` | 펼치기 | button |
| `button.expandAll` | 전체 펼치기 | button |
| `button.expandChatHistory` | 대화 기록 펼치기 | button |
| `button.expandMenu` | 메뉴 펼치기 | button |
| `button.filterAll` | 전체 | button |
| `button.generateDraft` | 초안 생성 | button |
| `button.goBack` | 뒤로 가기 | button |
| `button.help` | 도움말 | button |
| `button.hide` | 숨기기 | button |
| `button.hidePassword` | 비밀번호 숨기기 | button |
| `button.hintActivateParentFirst` | 상위 부서를 먼저 활성화해야 합니다. | button |
| `button.hintAddScheduleAtTime` | 클릭하면 이 시간에 일정을 추가합니다 | button |
| `button.hintAddScheduleOnDate` | 클릭하면 이 날짜로 일정을 추가합니다 | button |
| `button.hintCalendarMonth` | 날짜 칸을 클릭하면 그 날짜로 일정이 열립니다. 날짜 숫자를 누르면 일간 보기로 이동합니다. | button |
| `button.hintCalendarTime` | 빈 시간대를 클릭하면 그 날짜·시간으로 일정이 열립니다. 등록된 일정을 누르면 수정할 수 있습니다. | button |
| `button.hintChildDepartmentBlocked` | 비활성 부서에는 하위 부서를 만들 수 없습니다. | button |
| `button.hintClickToChangeStatus` | 클릭하면 상태가 변경됩니다 | button |
| `button.hintGoBack` | 이전 화면으로 | button |
| `button.hintResetToolbar` | 툴바 위치를 기본 위치로 되돌립니다 | button |
| `button.hintSetWipLimit` | 컬럼별 WIP 한도 설정 | button |
| `button.hintWipPmOnly` | PM만 WIP 한도를 설정할 수 있습니다 | button |
| `button.history` | 이력 | button |
| `button.indent` | 하위작업으로 들여쓰기 | button |
| `button.inUse` | 사용 중 | button |
| `button.invite` | 초대 | button |
| `button.keepWriting` | 계속 작성 | button |
| `button.later` | 나중에 | button |
| `button.leave` | 나가기 | button |
| `button.logout` | 로그아웃 | button |
| `button.markAllRead` | 모두 읽음 | button |
| `button.markDone` | 완료 처리 | button |
| `button.meetingList` | 회의 목록 | button |
| `button.moveDown` | 아래로 이동 | button |
| `button.moveUp` | 위로 이동 | button |
| `button.newChat` | 새 대화 | button |
| `button.nextPeriod` | 다음 기간 | button |
| `button.nextStep` | 다음 단계 | button |
| `button.no` | 아니요 | button |
| `button.noApprover` | 승인자 미지정 | button |
| `button.notifications` | 알림 | button |
| `button.openChatHistory` | 대화 기록 열기 | button |
| `button.openDayView` | 이 날짜의 일간 보기 | button |
| `button.openIssues` | 이슈·결함 화면 | button |
| `button.openMenu` | 메뉴 열기 | button |
| `button.outdent` | 상위 레벨로 내어쓰기 | button |
| `button.pinTop` | 상단 고정 | button |
| `button.previous` | 이전 | button |
| `button.previousPeriod` | 이전 기간 | button |
| `button.register` | 등록 | button |
| `button.reject` | 거절 | button |
| `button.release` | 해제 | button |
| `button.reopen` | 재오픈 | button |
| `button.required` | 필수 | button |
| `button.reset` | 초기화 | button |
| `button.resetDemoData` | 데모 데이터 초기화 | button |
| `button.resetFilters` | 필터 초기화 | button |
| `button.resetPassword` | 비밀번호 초기화 | button |
| `button.resetPosition` | 위치 초기화 | button |
| `button.resetting` | 초기화 중 | button |
| `button.retry` | 다시 시도 | button |
| `button.retryShort` | 재시도 | button |
| `button.returnForRevision` | 반려 | button |
| `button.revert` | 되돌리기 | button |
| `button.review` | 검수 | button |
| `button.save` | 저장 | button |
| `button.saveChanges` | 수정 저장 | button |
| `button.saveJournal` | 업무일지 저장 | button |
| `button.saveReview` | 검수 저장 | button |
| `button.saveSchedule` | 일정 저장 | button |
| `button.saveSettings` | 설정 저장 | button |
| `button.saveToKb` | KB로 저장 | button |
| `button.selectAll` | 전체 선택 | button |
| `button.sendQuestion` | 질문 전송 | button |
| `button.setPredecessors` | 선행작업 설정 | button |
| `button.setWipLimit` | WIP 한도 설정 | button |
| `button.show` | 표시 | button |
| `button.showPassword` | 비밀번호 표시 | button |
| `button.signIn` | 로그인 | button |
| `button.signingIn` | 로그인 중 | button |
| `button.signingOut` | 로그아웃 중 | button |
| `button.submit` | 제출 | button |
| `button.submitNewVersion` | 새 버전 제출 | button |
| `button.switch` | 전환 | button |
| `button.taskDetail` | 업무 상세 | button |
| `button.today` | 오늘 | button |
| `button.undoDone` | 완료 취소 | button |
| `button.unlockDemoAccount` | 데모 계정 잠금 해제 | button |
| `button.unmarkApproval` | 승인 표시 해제 | button |
| `button.unpin` | 고정 해제 | button |
| `button.viewNotifications` | 알림 보기 | button |
| `button.work` | 작업 | button |
| `button.writeDoc` | 문서 작성 | button |
| `button.writeJournal` | 업무일지 작성 | button |
| `button.writePost` | 글쓰기 | button |
| `button.yes` | 네 | button |
| `common.processing.active` | 진행 중 | common.processing |
| `common.processing.analysisSelected` | 분석 기준 확인 | common.processing |
| `common.processing.answerReview` | 답변 확인 | common.processing |
| `common.processing.assistantTitle` | AI가 답변을 준비하고 있어요 | common.processing |
| `common.processing.done` | 완료 | common.processing |
| `common.processing.draftReview` | 보고서 초안 확인 | common.processing |
| `common.processing.effectReview` | 예상 효과 확인 | common.processing |
| `common.processing.explanationWriting` | AI 추천 근거 작성 | common.processing |
| `common.processing.manualAnalysis` | 별도 수동 분석 실행 | common.processing |
| `common.processing.noteSelected` | 참조 자료 선택 | common.processing |
| `common.processing.pdfPreview` | PDF 리포트 생성 | common.processing |
| `common.processing.pdfReview` | 리포트 확인 | common.processing |
| `common.processing.previousResult` | 이전 결과 · 새 응답을 기다리고 있습니다. | common.processing |
| `common.processing.questionPrepared` | 질문 입력 확인 | common.processing |
| `common.processing.recCalculation` | 개선 후보 계산 | common.processing |
| `common.processing.recommendationSelected` | 추천 결과 확인 | common.processing |
| `common.processing.reportWriting` | 내용 분석 · 보고서 초안 작성 | common.processing |
| `common.processing.responseHint` | 저장된 리스크 분석 근거를 바탕으로 대응 방안을 작성합니다. | common.processing |
| `common.processing.responseTitle` | AI가 대응 방안을 작성하고 있어요 | common.processing |
| `common.processing.responseWriting` | AI 대응안 생성 | common.processing |
| `common.processing.resultReview` | 결과 확인 | common.processing |
| `common.processing.riskReportHint` | 프로젝트 분석 결과를 바탕으로 보고서를 생성합니다. | common.processing |
| `common.processing.riskReportTitle` | AI가 리스크 분석 보고서를 작성하고 있어요 | common.processing |
| `common.processing.simulationCalc` | 가상 계산 | common.processing |
| `common.processing.simulationConditions` | 변경 조건 확인 | common.processing |
| `common.processing.waiting` | 대기 | common.processing |
| `common.processing.wbsHint` | 입력한 요구사항과 선택한 참조 자료를 활용합니다. | common.processing |
| `common.processing.wbsInput` | 입력 조건 확인 | common.processing |
| `common.processing.wbsReview` | 초안 검토 | common.processing |
| `common.processing.wbsTitle` | AI가 업무 계획 초안을 작성하고 있어요 | common.processing |
| `common.processing.wbsWriting` | AI 업무 계획 초안 생성 | common.processing |
| `common.ui.brandLogo` | CoreviaAI 로고 | common.ui |
| `common.ui.comingSoonBadge` | 준비 중 | common.ui |
| `common.ui.comingSoonNotice` | 이 화면은 아직 구현되지 않았습니다. 실제 동작 없이 완료 메시지를 표시하지 않으며, 다음 단계에서 데이터와 함께 제공될 예정입니다. | common.ui |
| `common.ui.countUnit` | 건 | common.ui |
| `common.ui.demoPermissionNote` | 데모 UI 권한 시뮬레이션입니다. 실제 서버 접근 제어가 아닙니다. | common.ui |
| `common.ui.demoPrototypeFooter` | CoreviaAI 데모 프로토타입 | common.ui |
| `common.ui.goToMyWork` | 내 업무로 이동 | common.ui |
| `common.ui.goToProjects` | 프로젝트 목록 | common.ui |
| `common.ui.goToProjectsBack` | 프로젝트 목록으로 | common.ui |
| `common.ui.infoTipLabel` | 설명 보기 | common.ui |
| `common.ui.itemUnit` | 개 | common.ui |
| `common.ui.noAccessDescription` | 현재 계정에는 이 화면을 볼 수 있는 권한이 없습니다. 필요한 경우 프로젝트 PM 또는 시스템 관리자에게 권한을 요청해 주세요. | common.ui |
| `common.ui.noAccessTitle` | 이 화면에 접근할 권한이 없습니다 | common.ui |
| `common.ui.notFoundPathPrefix` | 요청한 경로 | common.ui |
| `common.ui.notFoundPathSuffix` | 가 존재하지 않습니다. | common.ui |
| `common.ui.notFoundTitle` | 페이지를 찾을 수 없습니다 | common.ui |
| `common.ui.personUnit` | 명 | common.ui |
| `common.ui.requiredRolePrefix` | 필요한 권한 | common.ui |
| `common.ui.unassigned` | 미지정 | common.ui |
| `files.menu.myFiles` | 내 파일 | files.menu |
| `files.menu.nav` | 파일 공간 | files.menu |
| `files.menu.projectFiles` | 프로젝트 파일 | files.menu |
| `files.menu.projectMissing` | 이 프로젝트의 파일을 볼 수 없습니다 | files.menu |
| `files.menu.projectMissingHint` | 멤버가 아니거나 파일 기능이 꺼진 프로젝트입니다. 왼쪽 목록에서 다시 골라 주세요. | files.menu |
| `files.menu.projectsEmpty` | 파일을 쓰는 프로젝트가 없습니다 | files.menu |
| `files.menu.projectsFailed` | 프로젝트 목록을 불러오지 못했습니다 | files.menu |
| `files.menu.projectsLoading` | 프로젝트를 불러오는 중입니다 | files.menu |
| `files.personal.deleteBody` | 목록에서 사라지고 되돌릴 수 없습니다. | files.personal |
| `files.personal.description` | 나만 볼 수 있는 파일입니다. 파일 하나에 {size}까지 올릴 수 있습니다. | files.personal |
| `files.personal.empty` | 올린 파일이 없습니다 | files.personal |
| `files.personal.emptyHint` | 파일을 올리면 나만 볼 수 있게 보관됩니다. | files.personal |
| `files.personal.listAria` | 내 파일 목록 | files.personal |
| `files.personal.title` | 내 파일 | files.personal |
| `i18n.language.changeFailed` | 언어를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요. | i18n.language |
| `i18n.language.changing` | 언어를 바꾸는 중 | i18n.language |
| `i18n.language.label` | 표시 언어 | i18n.language |
| `i18n.language.savedButNotApplied` | 언어 설정은 저장했지만 문구를 불러오지 못했습니다. 새로고침하면 적용됩니다. | i18n.language |
| `knowledgeHub.approve` | 승인 | knowledgeHub |
| `knowledgeHub.approved` | 승인됨 | knowledgeHub |
| `knowledgeHub.approvedNotice` | 승인 버전을 공개했습니다. | knowledgeHub |
| `knowledgeHub.cancel` | 취소 | knowledgeHub |
| `knowledgeHub.changed` | 원본 변경, 재승인 필요 | knowledgeHub |
| `knowledgeHub.company` | 회사 문서 | knowledgeHub |
| `knowledgeHub.companyCreate` | 회사 문서 작성 | knowledgeHub |
| `knowledgeHub.companyNoteNotice` | 회사 문서는 승인 절차 없이 바로 공개됩니다. | knowledgeHub |
| `knowledgeHub.confirmDelete` | 회사 문서 삭제 확인 | knowledgeHub |
| `knowledgeHub.confirmDeleteNamed` | '{name}' 회사 문서를 삭제할까요? | knowledgeHub |
| `knowledgeHub.contentLabel` | 본문(Markdown) | knowledgeHub |
| `knowledgeHub.contentTooLong` | 본문은 50,000자 이하로 입력해 주세요. | knowledgeHub |
| `knowledgeHub.delete` | 삭제 | knowledgeHub |
| `knowledgeHub.deleted` | 회사 문서를 삭제했습니다. | knowledgeHub |
| `knowledgeHub.discardCompany` | 공개하지 않은 문서 변경사항을 버릴까요? | knowledgeHub |
| `knowledgeHub.edit` | 편집 | knowledgeHub |
| `knowledgeHub.empty` | 표시할 항목이 없습니다. | knowledgeHub |
| `knowledgeHub.failed` | 요청을 처리하지 못했습니다. 권한과 연결 상태를 확인해 주세요. | knowledgeHub |
| `knowledgeHub.loading` | 불러오는 중입니다. | knowledgeHub |
| `knowledgeHub.manageTitle` | 지식허브 관리 | knowledgeHub |
| `knowledgeHub.noteId` | 원본 노트 #{id} | knowledgeHub |
| `knowledgeHub.pending` | 승인 대기 | knowledgeHub |
| `knowledgeHub.publishChanges` | 변경사항 공개 | knowledgeHub |
| `knowledgeHub.publishCompany` | 전사에 공개 | knowledgeHub |
| `knowledgeHub.reasonFor` | 원본 노트 #{id} 반려 사유 | knowledgeHub |
| `knowledgeHub.reasonOptional` | 반려 사유(선택, 500자 이하) | knowledgeHub |
| `knowledgeHub.reasonShown` | 반려 사유: {reason} | knowledgeHub |
| `knowledgeHub.reject` | 반려 | knowledgeHub |
| `knowledgeHub.rejected` | 반려됨 | knowledgeHub |
| `knowledgeHub.rejectedNotice` | 반려했습니다. 작성자가 다시 요청할 수 있습니다. | knowledgeHub |
| `knowledgeHub.requester` | 요청 사용자 #{id} | knowledgeHub |
| `knowledgeHub.review` | 승인 관리 | knowledgeHub |
| `knowledgeHub.revoke` | 공개 해제 | knowledgeHub |
| `knowledgeHub.revoked` | 공개 해제됨 | knowledgeHub |
| `knowledgeHub.revokedNotice` | 공개를 해제했습니다. 원본 노트는 유지됩니다. | knowledgeHub |
| `knowledgeHub.save` | 저장 | knowledgeHub |
| `knowledgeHub.saved` | 저장했습니다. | knowledgeHub |
| `knowledgeHub.titleInvalid` | 제목은 1자 이상 200자 이하로 입력해 주세요. | knowledgeHub |
| `knowledgeHub.titleLabel` | 제목 | knowledgeHub |
| `knowledgeHub.viewSource` | 원본 노트 검토 | knowledgeHub |
| `layout.topbar.currentStage` | 현재 단계 {stage} | layout.topbar |
| `layout.topbar.demoSessionNote` | 데모 세션입니다. 실제 인증·세션 관리는 연결되어 있지 않습니다. | layout.topbar |
| `layout.topbar.progress` | 진척률 | layout.topbar |
| `layout.topbar.unsavedBody` | 저장하지 않은 입력이 있을 때만 이 확인을 표시합니다. 입력을 마무리하려면 계속 작성하기를 선택해 주세요. | layout.topbar |
| `layout.topbar.unsavedDescription` | 이 화면에서 나가면 작성 중인 내용은 저장되지 않습니다. | layout.topbar |
| `layout.topbar.unsavedTitle` | 저장하지 않은 내용이 있습니다 | layout.topbar |
| `meeting.notes.cancel` | 취소 | meeting.notes |
| `meeting.notes.count` | 회의록 {count}개 | meeting.notes |
| `meeting.notes.create` | 만들기 | meeting.notes |
| `meeting.notes.createDescription` | 프로젝트 '회의록' 폴더에 회의록 태그를 단 노트를 만들고 노트 편집기에서 엽니다. | meeting.notes |
| `meeting.notes.createForbidden` | 이 프로젝트에서 회의록을 만들 권한이 없습니다. | meeting.notes |
| `meeting.notes.creating` | 만드는 중… | meeting.notes |
| `meeting.notes.description` | 이 프로젝트에 공유된 '회의록' 태그 노트입니다. | meeting.notes |
| `meeting.notes.detailFailed` | 본문을 불러오지 못했습니다. | meeting.notes |
| `meeting.notes.detailLoading` | 본문을 불러오는 중입니다 | meeting.notes |
| `meeting.notes.empty` | 회의록이 없습니다. | meeting.notes |
| `meeting.notes.emptyBody` | 본문이 없습니다. | meeting.notes |
| `meeting.notes.emptyHint` | [새 회의록]으로 만들거나, 노트에서 '회의록' 태그를 달고 이 프로젝트에 공유하면 여기에 보입니다. | meeting.notes |
| `meeting.notes.emptySearch` | 검색에 맞는 회의록이 없습니다. | meeting.notes |
| `meeting.notes.folderMissing` | 프로젝트 노트에 '회의록' 폴더가 없어 만들 수 없습니다. 노트 화면에서 프로젝트 폴더를 확인해 주세요. | meeting.notes |
| `meeting.notes.loadFailed` | 회의록을 불러오지 못했습니다. | meeting.notes |
| `meeting.notes.loading` | 회의록을 불러오는 중입니다 | meeting.notes |
| `meeting.notes.newMeeting` | 새 회의록 | meeting.notes |
| `meeting.notes.openInNotes` | 노트에서 열기 | meeting.notes |
| `meeting.notes.readOnlyNote` | 다른 멤버가 쓴 회의록이라 읽기만 할 수 있습니다. | meeting.notes |
| `meeting.notes.retry` | 다시 시도 | meeting.notes |
| `meeting.notes.searchLabel` | 회의록 제목 검색 | meeting.notes |
| `meeting.notes.searchPlaceholder` | 제목으로 검색 | meeting.notes |
| `meeting.notes.select` | 회의록을 고르면 여기에 보입니다. | meeting.notes |
| `meeting.notes.title` | 회의록 | meeting.notes |
| `meeting.notes.titleLabel` | 제목 | meeting.notes |
| `meeting.notes.titlePlaceholder` | 예: 2차 스프린트 회의 | meeting.notes |
| `meeting.notes.titleRequired` | 제목을 입력해 주세요. | meeting.notes |
| `meeting.notes.unavailable` | 이 프로젝트는 노트 기능을 쓰지 않아 회의록을 볼 수 없습니다. | meeting.notes |
| `meeting.notes.untitled` | 제목 없음 | meeting.notes |
| `meeting.notes.updated` | {date} ({weekday}) 수정 | meeting.notes |
| `menu.admin.accountRequests` | 계정 신청 | menu.admin |
| `menu.admin.adminOnly` | 시스템 관리자 | menu.admin |
| `menu.admin.audit` | 보안 · 접속 로그 | menu.admin |
| `menu.admin.codes` | 공통 코드 | menu.admin |
| `menu.admin.departments` | 부서 | menu.admin |
| `menu.admin.errorLogs` | 에러 로그 | menu.admin |
| `menu.admin.labels` | 다국어 라벨 | menu.admin |
| `menu.admin.menus` | 메뉴 | menu.admin |
| `menu.admin.nav` | 시스템 관리 | menu.admin |
| `menu.admin.pmReassign` | PM 재지정 | menu.admin |
| `menu.admin.risk` | AI · 리스크 설정 | menu.admin |
| `menu.admin.templates` | 프로젝트 템플릿 | menu.admin |
| `menu.admin.users` | 사용자 | menu.admin |
| `menu.admin.usersAndOrg` | 사용자 · 조직 | menu.admin |
| `menu.demoEnvironment` | 데모 환경 | menu |
| `menu.demoSettings` | 데모 설정 | menu |
| `menu.hintResizeMenu` | 드래그해서 메뉴 폭 조절 | menu |
| `menu.home` | CoreviaAI 홈 | menu |
| `menu.mainNav` | 주요 메뉴 | menu |
| `menu.missing.all` | 전체 | menu.missing |
| `menu.missing.meeting` | 회의 액션 미등록 | menu.missing |
| `menu.missing.overdue` | 마감 경과 | menu.missing |
| `menu.missing.stale` | 진척 기록 없음 | menu.missing |
| `menu.missing.unassigned` | 담당자·기한 미지정 | menu.missing |
| `menu.mywork.approval` | 승인 요청 | menu.mywork |
| `menu.mywork.journal` | 업무일지 | menu.mywork |
| `menu.mywork.todo` | 할 일 | menu.mywork |
| `menu.mywork.views` | 내 업무 보기 | menu.mywork |
| `menu.nav.admin` | 시스템 관리 | menu.nav |
| `menu.nav.calendar` | 캘린더 | menu.nav |
| `menu.nav.files` | 파일 | menu.nav |
| `menu.nav.knowledge` | 지식 허브 | menu.nav |
| `menu.nav.myWork` | 내 업무 | menu.nav |
| `menu.nav.notes` | 노트 | menu.nav |
| `menu.nav.portfolio` | 전체 현황 | menu.nav |
| `menu.nav.projectAdmin` | 프로젝트 관리 | menu.nav |
| `menu.nav.projects` | 프로젝트 | menu.nav |
| `menu.project.board` | 게시판 | menu.project |
| `menu.project.calendar` | 캘린더 | menu.project |
| `menu.project.deliverables` | 산출물·검수 | menu.project |
| `menu.project.files` | 파일 | menu.project |
| `menu.project.gantt` | 간트 | menu.project |
| `menu.project.issues` | 이슈·결함 | menu.project |
| `menu.project.kanban` | 칸반 | menu.project |
| `menu.project.meeting` | 회의록 | menu.project |
| `menu.project.missing` | 누락 의심 업무 | menu.project |
| `menu.project.nav` | 프로젝트 메뉴 | menu.project |
| `menu.project.overview` | 개요 | menu.project |
| `menu.project.projectNotes` | 노트 | menu.project |
| `menu.project.report` | 보고서 | menu.project |
| `menu.project.risk` | AI 리스크 | menu.project |
| `menu.project.settings` | 멤버·설정 | menu.project |
| `menu.project.wbs` | WBS | menu.project |
| `menu.project.wbsDraft` | AI WBS 초안 | menu.project |
| `menu.project.workPlan` | 업무 계획 | menu.project |
| `menu.project.workPlanViews` | 업무 보기 전환 | menu.project |
| `menu.projectCreate` | 프로젝트 생성 | menu |
| `menu.resizeMenu` | 메뉴 폭 조절 | menu |
| `menu.view.day` | 일 | menu.view |
| `menu.view.month` | 월 | menu.view |
| `menu.view.week` | 주 | menu.view |
| `mywork.risk.judgmentLink` | {judgment} — AI 리스크에서 이 업무 보기: {name} | mywork.risk |
| `mywork.risk.judgmentTitle` | {date} 기준 공식 분석 판정입니다. 누르면 AI 리스크의 지연 탭에서 이 업무를 엽니다. | mywork.risk |
| `mywork.risk.loadAvailable` | 가용 공수 | mywork.risk |
| `mywork.risk.loadExcess` | 초과 | mywork.risk |
| `mywork.risk.loadFailed` | 내 공수를 불러오지 못했습니다. | mywork.risk |
| `mywork.risk.loadHeading` | 내 공수 | mywork.risk |
| `mywork.risk.loadHelp` | 공수는 일을 끝내는 데 드는 일의 양입니다. 1MD는 한 사람이 하루 동안 하는 일의 양입니다. 필요 공수는 이번 주 남은 기간에 맡은 업무에 드는 양, 가용 공수는 남은 영업일 동안 할 수 있는 양(하루 1MD)입니다. | mywork.risk |
| `mywork.risk.loadHelpLabel` | 공수 뜻 보기 | mywork.risk |
| `mywork.risk.loadLoading` | 내 공수를 불러오는 중입니다 | mywork.risk |
| `mywork.risk.loadMd` | {value}MD | mywork.risk |
| `mywork.risk.loadNoInput` | 이번 주에 계산할 담당 업무가 없습니다. | mywork.risk |
| `mywork.risk.loadNormal` | 정상 범위 | mywork.risk |
| `mywork.risk.loadNoWorkdays` | 이번 주에는 남은 영업일이 없어 공수를 계산하지 않았습니다. | mywork.risk |
| `mywork.risk.loadOver` | 과부하 위험 | mywork.risk |
| `mywork.risk.loadPct` | 부하율 | mywork.risk |
| `mywork.risk.loadPctValue` | {value}% | mywork.risk |
| `mywork.risk.loadPeriod` | {start} ~ {end} · 남은 영업일 {days}일 · 업무 {count}건 · {base} 분석 기준 | mywork.risk |
| `mywork.risk.loadRequired` | 필요 공수 | mywork.risk |
| `mywork.risk.loadRestricted` | 볼 수 없는 업무의 공수도 합계에 들어 있습니다. | mywork.risk |
| `mywork.risk.loadRetry` | 내 공수 다시 불러오기 | mywork.risk |
| `mywork.risk.loadSpare` | 여유 | mywork.risk |
| `mywork.risk.loadTaskUnknown` | 내 할 일 목록에 없는 업무 | mywork.risk |
| `mywork.risk.loadThreshold` | 부하율이 {value}%를 넘으면 과부하 위험으로 봅니다. | mywork.risk |
| `mywork.risk.loadTitle` | 이번 주 내 공수 | mywork.risk |
| `mywork.risk.loadTopTitle` | 공수 큰 업무 | mywork.risk |
| `mywork.risk.loadUnavailable` | 서버에 내 공수 기능이 아직 없습니다. | mywork.risk |
| `mywork.risk.progressCancel` | 취소 | mywork.risk |
| `mywork.risk.progressConflict` | 다른 사람이 먼저 바꿔 저장하지 못했습니다. 목록을 새로 불러왔으니 다시 시도해 주세요. | mywork.risk |
| `mywork.risk.progressEdit` | 진척률 수정 | mywork.risk |
| `mywork.risk.progressEditLabel` | 진척률 수정: {name} | mywork.risk |
| `mywork.risk.progressForbidden` | 이 업무의 진척률을 바꿀 권한이 없습니다. | mywork.risk |
| `mywork.risk.progressInput` | 진척률(%): {name} | mywork.risk |
| `mywork.risk.progressInvalid` | 진척률은 0~100 사이의 정수로 입력해 주세요. | mywork.risk |
| `mywork.risk.progressNotFound` | 업무를 찾을 수 없습니다. 목록을 새로 불러왔습니다. | mywork.risk |
| `mywork.risk.progressSave` | 저장 | mywork.risk |
| `mywork.risk.progressSaved` | '{name}'의 진척률을 {value}%로 바꿨습니다. AI 판정은 다음 공식 분석부터 반영됩니다. | mywork.risk |
| `mywork.risk.progressSavedDone` | '{name}'의 진척률을 100%로 저장하고 상태를 완료로 바꿨습니다. | mywork.risk |
| `mywork.risk.progressSavedStatusFailed` | '{name}'의 진척률은 100%로 저장했지만 상태는 완료로 바꾸지 못했습니다. {reason} | mywork.risk |
| `mywork.risk.progressSaving` | 저장 중 | mywork.risk |
| `mywork.risk.progressTimeout` | 응답이 늦어 요청을 멈췄습니다. 목록을 새로 불러왔으니 반영됐는지 확인해 주세요. | mywork.risk |
| `mywork.risk.progressValue` | 진척 {value}% | mywork.risk |
| `mywork.risk.riskBoth` | {date} AI 분석 결과 {judged}이 있고, 이번 주 내 공수가 {value}%로 과부하 위험이에요. | mywork.risk |
| `mywork.risk.riskCalm` | {date} AI 분석 결과 위험 업무가 없어요. | mywork.risk |
| `mywork.risk.riskCalmBoth` | {date} AI 분석 결과 위험 업무가 없고 이번 주 공수도 정상이에요. | mywork.risk |
| `mywork.risk.riskCalmLoadFailed` | {date} AI 분석 결과 위험 업무는 없어요. 내 공수는 불러오지 못했어요. | mywork.risk |
| `mywork.risk.riskJudged` | {date} AI 분석 결과 {judged}이 있어요. | mywork.risk |
| `mywork.risk.riskJudgedPart` | {judgment} {count}건 | mywork.risk |
| `mywork.risk.riskLatest` | 최근 | mywork.risk |
| `mywork.risk.riskLoad` | {date} AI 분석 결과 이번 주 내 공수가 {value}%로 과부하 위험이에요. | mywork.risk |
| `mywork.risk.riskNotAnalyzed` | AI 리스크는 아직 분석 전이에요. | mywork.risk |
| `mywork.risk.riskUnknown` | AI 리스크를 확인하지 못했어요. | mywork.risk |
| `mywork.risk.statusConflict` | 다른 사람이 먼저 바꿨습니다. 목록을 새로 불러왔으니 다시 확인해 주세요. | mywork.risk |
| `mywork.risk.statusFailed` | 잠시 후 WBS나 칸반에서 다시 완료로 바꿔 주세요. | mywork.risk |
| `mywork.risk.statusForbidden` | 이 업무의 상태를 바꿀 권한이 없습니다. | mywork.risk |
| `mywork.risk.statusKanbanOff` | 칸반 기능이 꺼진 프로젝트라 상태를 바꿀 수 없습니다. PM에게 완료 처리를 요청해 주세요. | mywork.risk |
| `mywork.risk.statusNoColumn` | 칸반에 완료 컬럼이 없어 상태를 바꿀 수 없습니다. | mywork.risk |
| `mywork.schedule.add` | 일정 추가 | mywork.schedule |
| `mywork.schedule.addTitle` | 개인 일정 추가 | mywork.schedule |
| `mywork.schedule.addTodo` | 할 일 추가 | mywork.schedule |
| `mywork.schedule.allDay` | 종일 | mywork.schedule |
| `mywork.schedule.allDayBadge` | 종일 | mywork.schedule |
| `mywork.schedule.cancel` | 취소 | mywork.schedule |
| `mywork.schedule.concurrent` | 다른 요청과 겹쳐 처리하지 못했습니다. 새로 불러왔으니 다시 시도해 주세요. | mywork.schedule |
| `mywork.schedule.confirmDelete` | '{name}' 일정을 삭제할까요? | mywork.schedule |
| `mywork.schedule.created` | '{name}' 일정을 추가했습니다. | mywork.schedule |
| `mywork.schedule.dateRequired` | 시작일과 종료일을 입력해 주세요. | mywork.schedule |
| `mywork.schedule.dayDialogTitle` | {date} ({weekday}) | mywork.schedule |
| `mywork.schedule.dayEmpty` | 이 날짜에 일정이나 담당 업무가 없습니다. | mywork.schedule |
| `mywork.schedule.dayTitle` | {date} 일정 | mywork.schedule |
| `mywork.schedule.delete` | 일정 삭제 | mywork.schedule |
| `mywork.schedule.deleted` | '{name}' 일정을 삭제했습니다. | mywork.schedule |
| `mywork.schedule.deleteTodo` | 할 일 삭제 | mywork.schedule |
| `mywork.schedule.edit` | 수정 | mywork.schedule |
| `mywork.schedule.editTitle` | 개인 일정 수정 | mywork.schedule |
| `mywork.schedule.editTodo` | 할 일 수정 | mywork.schedule |
| `mywork.schedule.endDate` | 종료일 | mywork.schedule |
| `mywork.schedule.endTime` | 종료 시각 | mywork.schedule |
| `mywork.schedule.goProject` | 프로젝트로 이동 | mywork.schedule |
| `mywork.schedule.invalid` | 입력값을 확인해 주세요. | mywork.schedule |
| `mywork.schedule.legendLabel` | 일정 구분 | mywork.schedule |
| `mywork.schedule.legendProject` | 프로젝트 업무(프로젝트별 색) | mywork.schedule |
| `mywork.schedule.loadFailed` | 일정을 불러오지 못했습니다. | mywork.schedule |
| `mywork.schedule.loading` | 일정을 불러오는 중입니다 | mywork.schedule |
| `mywork.schedule.memo` | 메모 (선택) | mywork.schedule |
| `mywork.schedule.memoTooLong` | 메모는 2000자 이하로 입력해 주세요. | mywork.schedule |
| `mywork.schedule.monthTitle` | {year}년 {month}월 | mywork.schedule |
| `mywork.schedule.more` | +{count} | mywork.schedule |
| `mywork.schedule.network` | 서버에 연결하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | mywork.schedule |
| `mywork.schedule.nextMonth` | 다음 달 | mywork.schedule |
| `mywork.schedule.nextPeriod` | 다음 기간 | mywork.schedule |
| `mywork.schedule.noteLinkAdd` | 노트 연결 | mywork.schedule |
| `mywork.schedule.noteLinkPending` | 업무일지 말고 다른 노트를 날짜에 연결하는 기능은 서버 연동 후 사용할 수 있습니다. | mywork.schedule |
| `mywork.schedule.noteLinkTitle` | 노트 | mywork.schedule |
| `mywork.schedule.notFound` | 일정을 찾을 수 없습니다. 목록을 새로 불러왔습니다. | mywork.schedule |
| `mywork.schedule.openDay` | {date} 일정 보기 | mywork.schedule |
| `mywork.schedule.openProject` | 프로젝트에서 보기 | mywork.schedule |
| `mywork.schedule.openProjectOf` | {name} 프로젝트 열기 | mywork.schedule |
| `mywork.schedule.openTodo` | 할 일 보기 | mywork.schedule |
| `mywork.schedule.periodInvalid` | 종료는 시작보다 뒤여야 합니다. | mywork.schedule |
| `mywork.schedule.personal` | 개인 일정 | mywork.schedule |
| `mywork.schedule.pickerChooseYear` | {year}년, 연도 선택 | mywork.schedule |
| `mywork.schedule.pickerLabel` | 연·월 선택 | mywork.schedule |
| `mywork.schedule.pickerMonth` | {month}월 | mywork.schedule |
| `mywork.schedule.pickerNextYear` | 다음 해 | mywork.schedule |
| `mywork.schedule.pickerNextYears` | 다음 12년 | mywork.schedule |
| `mywork.schedule.pickerPrevYear` | 이전 해 | mywork.schedule |
| `mywork.schedule.pickerPrevYears` | 이전 12년 | mywork.schedule |
| `mywork.schedule.pickerYear` | {year}년 | mywork.schedule |
| `mywork.schedule.pickerYearRange` | {from}–{to}년 | mywork.schedule |
| `mywork.schedule.prevMonth` | 이전 달 | mywork.schedule |
| `mywork.schedule.prevPeriod` | 이전 기간 | mywork.schedule |
| `mywork.schedule.remove` | 삭제 | mywork.schedule |
| `mywork.schedule.retry` | 다시 시도 | mywork.schedule |
| `mywork.schedule.save` | 저장 | mywork.schedule |
| `mywork.schedule.saving` | 저장 중 | mywork.schedule |
| `mywork.schedule.selectDay` | {date} 선택 | mywork.schedule |
| `mywork.schedule.serverError` | 서버 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | mywork.schedule |
| `mywork.schedule.startDate` | 시작일 | mywork.schedule |
| `mywork.schedule.startTime` | 시작 시각 | mywork.schedule |
| `mywork.schedule.task` | 담당 업무 | mywork.schedule |
| `mywork.schedule.thisMonth` | 이번 달 | mywork.schedule |
| `mywork.schedule.timeout` | 응답이 늦어 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요. | mywork.schedule |
| `mywork.schedule.timeRequired` | 시작 시각과 종료 시각을 입력해 주세요. | mywork.schedule |
| `mywork.schedule.titleControl` | 제목에는 줄바꿈·탭 같은 제어 문자를 쓸 수 없습니다. | mywork.schedule |
| `mywork.schedule.titleLabel` | 제목 | mywork.schedule |
| `mywork.schedule.titleRequired` | 제목을 입력해 주세요. | mywork.schedule |
| `mywork.schedule.titleTooLong` | 제목은 200자 이하로 입력해 주세요. | mywork.schedule |
| `mywork.schedule.today` | 오늘 | mywork.schedule |
| `mywork.schedule.todo` | 할 일 | mywork.schedule |
| `mywork.schedule.todosFailed` | 할 일을 불러오지 못해 캘린더에 표시하지 않았습니다. | mywork.schedule |
| `mywork.schedule.truncated` | 항목이 많아 일부만 표시합니다. | mywork.schedule |
| `mywork.schedule.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | mywork.schedule |
| `mywork.schedule.updated` | '{name}' 일정을 수정했습니다. | mywork.schedule |
| `mywork.schedule.viewDay` | 일 | mywork.schedule |
| `mywork.schedule.viewLabel` | 보기 단위 | mywork.schedule |
| `mywork.schedule.viewMonth` | 월 | mywork.schedule |
| `mywork.schedule.viewWeek` | 주 | mywork.schedule |
| `mywork.schedule.weekFocus` | 이번 주({from} ~ {to}) 마감 {count}건 | mywork.schedule |
| `mywork.schedule.worklog` | 업무일지 | mywork.schedule |
| `mywork.schedule.worklogEmpty` | 아직 작성하지 않았습니다. | mywork.schedule |
| `mywork.schedule.worklogFailed` | 업무일지를 불러오지 못했습니다. | mywork.schedule |
| `mywork.schedule.worklogLoading` | 업무일지를 확인하는 중입니다 | mywork.schedule |
| `mywork.schedule.worklogOpen` | 열기 | mywork.schedule |
| `mywork.schedule.worklogWrite` | 작성하기 | mywork.schedule |
| `mywork.todo.add` | 할 일 추가 | mywork.todo |
| `mywork.todo.addTitle` | 개인 할 일 추가 | mywork.todo |
| `mywork.todo.approvalPendingDesc` | 승인 요청 목록은 후속 서버 연동 후 표시됩니다. | mywork.todo |
| `mywork.todo.approvalPendingTitle` | 승인 요청 연동 준비 중 | mywork.todo |
| `mywork.todo.cancel` | 취소 | mywork.todo |
| `mywork.todo.completed` | '{name}'을(를) 완료했습니다. | mywork.todo |
| `mywork.todo.concurrent` | 다른 요청과 겹쳐 처리하지 못했습니다. 목록을 새로 불러왔으니 다시 시도해 주세요. | mywork.todo |
| `mywork.todo.confirmDelete` | '{name}'을(를) 삭제할까요? | mywork.todo |
| `mywork.todo.createConflict` | 같은 등록 요청이 이미 처리되었거나 충돌했습니다. 목록을 새로 불러왔으니 확인한 뒤 다시 추가해 주세요. | mywork.todo |
| `mywork.todo.created` | '{name}'을(를) 추가했습니다. | mywork.todo |
| `mywork.todo.delete` | 삭제 | mywork.todo |
| `mywork.todo.deleted` | '{name}'을(를) 삭제했습니다. | mywork.todo |
| `mywork.todo.dueLabel` | 마감일 (선택) | mywork.todo |
| `mywork.todo.dueToday` | 오늘 마감 | mywork.todo |
| `mywork.todo.edit` | 수정 | mywork.todo |
| `mywork.todo.editTitle` | 할 일 수정 | mywork.todo |
| `mywork.todo.empty` | 표시할 항목이 없습니다. | mywork.todo |
| `mywork.todo.emptyHint` | 개인 할 일을 추가하거나, 프로젝트에서 업무를 배정받으면 여기에 표시됩니다. | mywork.todo |
| `mywork.todo.filterAll` | 전체 할 일 {count}건 | mywork.todo |
| `mywork.todo.filterReset` | 전체 보기 | mywork.todo |
| `mywork.todo.filterShowing` | {label} {count}건만 보고 있어요 | mywork.todo |
| `mywork.todo.firstGroup` | 먼저 할 일 {count}건 | mywork.todo |
| `mywork.todo.invalid` | 입력값을 확인해 주세요. | mywork.todo |
| `mywork.todo.kpiDone` | 완료한 할 일 | mywork.todo |
| `mywork.todo.kpiDoneHint` | 완료 처리한 개인 할 일입니다. 완료된 배정 업무는 목록에 나오지 않습니다. | mywork.todo |
| `mywork.todo.kpiGroup` | 할 일 보기 | mywork.todo |
| `mywork.todo.kpiLate` | 지연 | mywork.todo |
| `mywork.todo.kpiLateHint` | 마감일이 지난 미완료 항목입니다. 선택하면 해당 항목만 표시합니다. | mywork.todo |
| `mywork.todo.kpiOpen` | 전체 할 일 | mywork.todo |
| `mywork.todo.kpiOpenHint` | 완료하지 않은 할 일과 배정 업무 전체입니다. 선택하면 모두 표시합니다. | mywork.todo |
| `mywork.todo.kpiSoon` | 마감 임박 | mywork.todo |
| `mywork.todo.kpiSoonHint` | 1~3일 안에 마감되는 항목입니다. 선택하면 해당 항목만 표시합니다. | mywork.todo |
| `mywork.todo.kpiToday` | 오늘 할 일 | mywork.todo |
| `mywork.todo.kpiTodayHint` | 오늘 마감인 할 일과 배정 업무입니다. 선택하면 해당 항목만 표시합니다. | mywork.todo |
| `mywork.todo.listLabel` | 할 일 목록 | mywork.todo |
| `mywork.todo.loadFailed` | 할 일을 불러오지 못했습니다. | mywork.todo |
| `mywork.todo.loading` | 할 일을 불러오는 중입니다 | mywork.todo |
| `mywork.todo.markDone` | 완료 처리 | mywork.todo |
| `mywork.todo.markOpen` | 완료 취소 | mywork.todo |
| `mywork.todo.network` | 서버에 연결하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | mywork.todo |
| `mywork.todo.noDue` | 마감 없음 | mywork.todo |
| `mywork.todo.notFound` | 할 일을 찾을 수 없습니다. 이미 삭제되었을 수 있어 목록을 새로 불러왔습니다. | mywork.todo |
| `mywork.todo.openProject` | 프로젝트에서 보기 | mywork.todo |
| `mywork.todo.overdue` | 지연 | mywork.todo |
| `mywork.todo.reopened` | '{name}'의 완료를 해제했습니다. | mywork.todo |
| `mywork.todo.restGroup` | 그 밖의 할 일 {count}건 | mywork.todo |
| `mywork.todo.retry` | 다시 시도 | mywork.todo |
| `mywork.todo.save` | 저장 | mywork.todo |
| `mywork.todo.saving` | 저장 중 | mywork.todo |
| `mywork.todo.serverError` | 서버 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | mywork.todo |
| `mywork.todo.sourceApproval` | 산출물 승인 | mywork.todo |
| `mywork.todo.sourcePersonal` | 개인 | mywork.todo |
| `mywork.todo.sourceTask` | 배정 업무 | mywork.todo |
| `mywork.todo.timeout` | 응답이 늦어 요청을 멈췄습니다. 같은 내용으로 다시 저장하면 중복 없이 처리됩니다. | mywork.todo |
| `mywork.todo.titleControl` | 할 일에는 줄바꿈·탭 같은 제어 문자를 쓸 수 없습니다. | mywork.todo |
| `mywork.todo.titleLabel` | 할 일 | mywork.todo |
| `mywork.todo.titlePlaceholder` | 예) 주간 보고서 작성 | mywork.todo |
| `mywork.todo.titleRequired` | 할 일을 입력해 주세요. | mywork.todo |
| `mywork.todo.titleTooLong` | 할 일은 200자 이하로 입력해 주세요. | mywork.todo |
| `mywork.todo.truncated` | 항목이 많아 앞의 일부만 표시합니다. | mywork.todo |
| `mywork.todo.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | mywork.todo |
| `mywork.todo.updated` | '{name}'을(를) 수정했습니다. | mywork.todo |
| `mywork.worklog.completed` | 완료 | mywork.worklog |
| `mywork.worklog.completedLocked` | 이미 완료된 업무라 완료를 해제할 수 없습니다. | mywork.worklog |
| `mywork.worklog.completedNeeds100` | 완료하려면 진척률이 100이어야 합니다. | mywork.worklog |
| `mywork.worklog.concurrent` | 업무가 그 사이 바뀌었습니다. 최신 값을 다시 불러왔으니 확인한 뒤 다시 저장해 주세요. | mywork.worklog |
| `mywork.worklog.confirmLeave` | 저장하지 않은 노트가 있습니다. 저장하지 않고 다른 날짜로 이동할까요? | mywork.worklog |
| `mywork.worklog.contentTooLong` | 내용은 10,000자 이하로 입력해 주세요. | mywork.worklog |
| `mywork.worklog.counter` | {count} / 10,000자 | mywork.worklog |
| `mywork.worklog.date` | 날짜 | mywork.worklog |
| `mywork.worklog.editTab` | 입력 | mywork.worklog |
| `mywork.worklog.loadFailed` | 업무일지를 불러오지 못했습니다. | mywork.worklog |
| `mywork.worklog.loading` | 업무일지를 불러오는 중입니다 | mywork.worklog |
| `mywork.worklog.minutesInvalid` | 소요 시간은 0~1440분 사이의 정수로 입력해 주세요. | mywork.worklog |
| `mywork.worklog.nextDay` | 다음 날 | mywork.worklog |
| `mywork.worklog.notAssignee` | 이 업무를 기록할 권한이 없습니다. 담당이나 권한이 바뀌었을 수 있어 새로 불러왔습니다. | mywork.worklog |
| `mywork.worklog.noteHint` | Markdown으로 기록할 수 있습니다. 본인만 볼 수 있습니다. | mywork.worklog |
| `mywork.worklog.notePlaceholder` | 오늘 한 일, 진행 상황, 문제 해결 과정을 기록하세요. | mywork.worklog |
| `mywork.worklog.notesAll` | 노트에서 모두 보기 | mywork.worklog |
| `mywork.worklog.noteSaved` | {date} 업무 노트를 저장했습니다. | mywork.worklog |
| `mywork.worklog.notesCount` | 최근 {shown}개 / 전체 {total}개 | mywork.worklog |
| `mywork.worklog.notesEmpty` | 업무일지 노트가 없습니다. | mywork.worklog |
| `mywork.worklog.notesEmptyHint` | 노트에 업무일지 태그를 붙이면 여기에 보입니다. | mywork.worklog |
| `mywork.worklog.notesLoadFailed` | 업무일지 노트를 불러오지 못했습니다. | mywork.worklog |
| `mywork.worklog.notesLoading` | 업무일지 노트를 불러오는 중입니다 | mywork.worklog |
| `mywork.worklog.notesTitle` | 내 업무일지 노트 | mywork.worklog |
| `mywork.worklog.notesUpdated` | {date} ({weekday}) 수정 | mywork.worklog |
| `mywork.worklog.noteTitle` | {date} 업무 노트 | mywork.worklog |
| `mywork.worklog.openCalendar` | 캘린더에서 이 날 보기 | mywork.worklog |
| `mywork.worklog.openProject` | 프로젝트에서 보기 | mywork.worklog |
| `mywork.worklog.prevDay` | 전날 | mywork.worklog |
| `mywork.worklog.previewEmpty` | 미리볼 내용이 없습니다. | mywork.worklog |
| `mywork.worklog.previewTab` | 미리보기 | mywork.worklog |
| `mywork.worklog.progress` | 진척률(%) | mywork.worklog |
| `mywork.worklog.progressInvalid` | 진척률은 0~100 사이의 정수로 입력해 주세요. | mywork.worklog |
| `mywork.worklog.retry` | 다시 시도 | mywork.worklog |
| `mywork.worklog.saveNote` | 노트 저장 | mywork.worklog |
| `mywork.worklog.saveTask` | 기록 저장 | mywork.worklog |
| `mywork.worklog.saving` | 저장 중 | mywork.worklog |
| `mywork.worklog.spentMinutes` | 소요 시간(분) | mywork.worklog |
| `mywork.worklog.taskContent` | 업무 메모 (선택) | mywork.worklog |
| `mywork.worklog.taskNotFound` | 업무를 찾을 수 없습니다. 삭제되었거나 기능이 꺼졌을 수 있어 새로 불러왔습니다. | mywork.worklog |
| `mywork.worklog.taskSaved` | '{name}' 기록을 저장했습니다. | mywork.worklog |
| `mywork.worklog.tasksEmpty` | 이날 기간에 걸친 담당 업무가 없습니다. | mywork.worklog |
| `mywork.worklog.tasksHint` | 진척률·소요 시간을 기록하면 업무와 상위 작업 진척률에 바로 반영됩니다. 연결 기록은 그 프로젝트 PM도 볼 수 있습니다. | mywork.worklog |
| `mywork.worklog.tasksTitle` | 이날의 담당 업무 | mywork.worklog |
| `mywork.worklog.today` | 오늘 | mywork.worklog |
| `mywork.worklog.totalMinutes` | 누적 {minutes}분 | mywork.worklog |
| `mywork.worklog.unsaved` | 저장하지 않은 변경이 있습니다. | mywork.worklog |
| `mywork.worklog.untitled` | 제목 없음 | mywork.worklog |
| `note.addColumnEnd` | 맨 오른쪽에 열 추가 | note |
| `note.addColumnLeft` | 왼쪽에 열 추가 | note |
| `note.addColumnRight` | 오른쪽에 열 추가 | note |
| `note.addLink` | 연결 추가 | note |
| `note.addRowAbove` | 위에 행 추가 | note |
| `note.addRowBelow` | 아래에 행 추가 | note |
| `note.addRowEnd` | 맨 아래에 행 추가 | note |
| `note.addShare` | 공유 추가 | note |
| `note.blockStyle` | 문단 스타일 | note |
| `note.bodyLabel` | 노트 본문 | note |
| `note.bodyPlaceholder` | / 를 입력하면 블록을 고를 수 있습니다 | note |
| `note.bold` | 굵게 | note |
| `note.bulletList` | 글머리 목록 | note |
| `note.cancel` | 취소 | note |
| `note.checklist` | 체크리스트 | note |
| `note.clearSearch` | 검색어 지우기 | note |
| `note.closePanel` | 폴더 패널 접기 | note |
| `note.closeTab` | {name} 탭 닫기 | note |
| `note.codeBlock` | 코드 블록 | note |
| `note.collapseFolder` | {name} 접기 | note |
| `note.comingSoonDescription` | 사내 서버에 저장하는 개인 노트입니다. 서버 노트 API가 준비되면 연결됩니다. | note |
| `note.comingSoonFeatureEditor` | Markdown 편집기와 .md 저장·내보내기 | note |
| `note.comingSoonFeatureLinks` | 노트 ↔ 업무 ↔ 캘린더 연결 | note |
| `note.comingSoonFeatureTree` | 폴더·페이지 계층과 이동·이름 변경·삭제 | note |
| `note.comingSoonTitle` | 노트 | note |
| `note.confirmDelete` | 삭제 | note |
| `note.confirmMove` | 이동 | note |
| `note.contentTooLong` | 노트 본문은 50,000자까지 저장할 수 있습니다. | note |
| `note.copying` | 노트로 가져오는 중 | note |
| `note.copySaved` | 지식 문서를 내 노트로 가져왔습니다. | note |
| `note.copySelected` | 선택한 내용 내 노트로 | note |
| `note.copyWhole` | 전체 문서 내 노트로 | note |
| `note.createFolderAction` | 폴더 만들기 | note |
| `note.delete` | 삭제 | note |
| `note.deleteColumn` | 열 삭제 | note |
| `note.deleteFolderAction` | 폴더 삭제 | note |
| `note.deleteFolderBody` | '{name}' 폴더를 삭제합니다. 하위 폴더나 노트가 있으면 먼저 옮기거나 삭제해 주세요. | note |
| `note.deleteNoteBody` | '{name}' 노트를 삭제합니다. 삭제한 내용은 되돌릴 수 없습니다. | note |
| `note.deleteRow` | 행 삭제 | note |
| `note.deleteTable` | 표 삭제 | note |
| `note.dialogDeleteFolder` | 폴더 삭제 | note |
| `note.dialogDeleteNote` | 노트 삭제 | note |
| `note.dialogMoveFolder` | 폴더 이동 | note |
| `note.dialogMoveNote` | 노트 이동 | note |
| `note.dialogNewFolder` | 새 폴더 | note |
| `note.dialogRenameFolder` | 폴더 이름 변경 | note |
| `note.dialogRenameNote` | 노트 이름 변경 | note |
| `note.divider` | 구분선 | note |
| `note.dragHint` | 노트와 폴더를 끌어서 순서를 바꾸거나 폴더 안으로 옮길 수 있습니다. 항목 메뉴의 위로·아래로 이동으로도 바꿀 수 있습니다. | note |
| `note.emptyDescription` | 왼쪽 폴더에서 노트를 선택하거나 새 노트를 만들어 주세요. | note |
| `note.emptyTitle` | 열린 노트가 없습니다 | note |
| `note.errorNetwork` | 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요. | note |
| `note.errorServer` | 서버 오류로 요청을 마치지 못했습니다. 잠시 후 다시 시도해 주세요. | note |
| `note.errorTimeout` | 응답이 늦어 요청을 마치지 못했습니다. 다시 시도해 주세요. | note |
| `note.errorUnknown` | 요청을 처리하지 못했습니다. 다시 시도해 주세요. | note |
| `note.expandFolder` | {name} 펼치기 | note |
| `note.exportMd` | .md로 내보내기 | note |
| `note.folderCreated` | 폴더를 만들었습니다. | note |
| `note.folderName` | 폴더 이름 | note |
| `note.folderNameEmpty` | 폴더 이름을 입력해 주세요. | note |
| `note.folderNameTooLong` | 폴더 이름은 100자 이하로 입력해 주세요. | note |
| `note.footerCount` | 폴더 {folders}개 · 노트 {notes}개 | note |
| `note.footerSaved` | 최근 수정 {at} | note |
| `note.heading1` | 제목1 | note |
| `note.heading2` | 제목2 | note |
| `note.heading3` | 제목3 | note |
| `note.hub.cancel` | 취소 | note.hub |
| `note.hub.changedBanner` | 공개한 뒤 원본을 고쳐 재승인을 기다립니다. 승인 전까지는 이전에 승인한 버전이 공개됩니다. | note.hub |
| `note.hub.duplicated` | 이미 등록 요청이 진행 중이거나 공개된 노트입니다. | note.hub |
| `note.hub.failed` | 등록 요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요. | note.hub |
| `note.hub.projectShared` | 프로젝트에 공유한 노트도 내 노트라 신청할 수 있습니다. | note.hub |
| `note.hub.rejectedBanner` | 등록 요청이 반려되었습니다. | note.hub |
| `note.hub.rejectedReason` | 반려 사유: {reason} | note.hub |
| `note.hub.request` | 지식허브 등록 신청 | note.hub |
| `note.hub.requestAgain` | 다시 요청 | note.hub |
| `note.hub.requestBody` | 이 노트를 전사 공용 지식 허브에 올리도록 신청합니다. 지식 허브 관리자가 승인하면 그때 내용이 공개되고, 승인한 뒤에 고친 내용은 다시 승인받아야 공개됩니다. | note.hub |
| `note.hub.requestConfirm` | 신청 | note.hub |
| `note.hub.requested` | 등록을 신청했습니다. 관리자 승인을 기다립니다. | note.hub |
| `note.hub.requestTitle` | 지식허브 등록 신청 | note.hub |
| `note.hub.revokedBanner` | 지식 허브 공개가 해제되었습니다. 원본 노트는 그대로입니다. | note.hub |
| `note.hub.statusApproved` | 지식 허브 공개 중 | note.hub |
| `note.hub.statusChanged` | 재승인 대기 | note.hub |
| `note.hub.statusPending` | 승인 대기 | note.hub |
| `note.hub.statusRejected` | 반려됨 | note.hub |
| `note.hub.statusRevoked` | 공개 해제됨 | note.hub |
| `note.importHint` | 불러오면 이 노트 본문을 파일 내용으로 바꿉니다. | note |
| `note.importMd` | .md 불러오기 | note |
| `note.insertTable` | 표 삽입 | note |
| `note.italic` | 기울임 | note |
| `note.itemMenu` | {name} 메뉴 | note |
| `note.linkAll` | 전체 | note |
| `note.linkDialogDescription` | 이름으로 찾아 고릅니다. 업무·일정·마일스톤은 오늘 앞뒤 6개월 안의 항목에서 찾습니다. | note |
| `note.linkDialogTitle` | 항목 연결 | note |
| `note.linkDone` | 완료 | note |
| `note.linkKind` | 연결할 항목 종류 | note |
| `note.linkMilestones` | 마일스톤 | note |
| `note.linkMissing` | 찾을 수 없는 항목 | note |
| `note.linkMore` | 그 밖에 {count}개가 더 있습니다. 검색어로 좁혀 주세요. | note |
| `note.linkNotes` | 노트 | note |
| `note.linkRemove` | 링크 해제 | note |
| `note.linkResults` | 검색 결과 | note |
| `note.linkSchedules` | 일정 | note |
| `note.linkSearch` | 연결할 항목 검색 | note |
| `note.linkSearchEmpty` | 검색 결과가 없습니다. | note |
| `note.linksEmpty` | 연결된 항목이 없습니다. | note |
| `note.linksLoading` | 연결 항목을 불러오는 중입니다 | note |
| `note.linksTitle` | 연결 항목 | note |
| `note.linkTargetsFailed` | 연결할 업무·일정·마일스톤을 불러오지 못했습니다. | note |
| `note.linkTasks` | 업무 | note |
| `note.listMenu` | 목록 | note |
| `note.listTruncated` | 노트가 많아 최근에 만든 2,000개까지만 보입니다. | note |
| `note.loadFailed` | 노트 화면을 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | note |
| `note.loading` | 노트를 불러오는 중입니다 | note |
| `note.loadNotesFailed` | 노트를 불러오지 못했습니다. 다시 시도해 주세요. | note |
| `note.markdownEdit` | Markdown 본문 | note |
| `note.more` | 더 보기 | note |
| `note.move` | 이동 | note |
| `note.moveDown` | 아래로 이동 | note |
| `note.moveFolderAction` | 상위 폴더 | note |
| `note.moveNoteAction` | 폴더로 이동 | note |
| `note.moveTarget` | 옮길 위치 | note |
| `note.moveUp` | 위로 이동 | note |
| `note.myNotes` | 내 노트 | note |
| `note.newFolder` | 새 폴더 | note |
| `note.newNote` | 새 노트 | note |
| `note.newSubfolder` | 새 하위 폴더 | note |
| `note.noOpenTabs` | 노트를 선택하거나 새 노트를 만들어 주세요. | note |
| `note.noteCreated` | 노트를 만들었습니다. | note |
| `note.noteDeleted` | 노트를 삭제했습니다. | note |
| `note.noteLoadFailed` | 노트를 불러오지 못했습니다. | note |
| `note.noteName` | 노트 이름 | note |
| `note.noteNameEmpty` | 노트 이름을 입력해 주세요. | note |
| `note.noteSaved` | 노트를 저장했습니다. | note |
| `note.openMilestone` | {name} 마일스톤 열기 | note |
| `note.openNewWindow` | 새 창으로 열기 | note |
| `note.openNote` | {name} 노트 열기 | note |
| `note.openPanel` | 폴더 패널 열기 | note |
| `note.openSchedule` | {name} 일정 상세 열기 | note |
| `note.openTask` | {name} 업무 열기 | note |
| `note.orderedList` | 번호 목록 | note |
| `note.panelTitle` | 노트 | note |
| `note.paragraph` | 본문 | note |
| `note.privateOnly` | 나만 보기 | note |
| `note.privateOnlyHint` | 노트는 작성자 본인만 볼 수 있습니다. | note |
| `note.quote` | 인용 | note |
| `note.redo` | 다시 실행 | note |
| `note.removeLink` | {name} 연결 해제 | note |
| `note.rename` | 이름 변경 | note |
| `note.renameFolderAction` | 폴더 이름 변경 | note |
| `note.retry` | 다시 시도 | note |
| `note.revokeShare` | 공유 해제 | note |
| `note.rootFolder` | 최상위 | note |
| `note.save` | 저장 | note |
| `note.saved` | 저장됨 | note |
| `note.saveFailed` | 저장하지 못함 | note |
| `note.saveNote` | 저장 | note |
| `note.saving` | 저장 중… | note |
| `note.search` | 노트 검색 | note |
| `note.searchEmpty` | 검색 결과가 없습니다. | note |
| `note.searchPlaceholder` | 노트 검색 (#태그로 태그만) | note |
| `note.searchPlaceholderPlain` | 노트 검색 | note |
| `note.section.author` | 작성자 {name} | note.section |
| `note.section.close` | 닫기 | note.section |
| `note.section.companyDoc` | 회사 문서 | note.section |
| `note.section.deleteProjectNoteBody` | ‘{name}’ 노트 원본을 삭제할까요? 공유된 모든 위치에서 사라지며 복구할 수 없습니다. 폴더는 유지됩니다. | note.section |
| `note.section.hub` | 지식 허브 | note.section |
| `note.section.hubCompany` | 전사 공용 | note.section |
| `note.section.hubEmpty` | 공개된 문서가 없습니다. | note.section |
| `note.section.hubFailed` | 지식 허브를 불러오지 못했습니다. | note.section |
| `note.section.hubManage` | 지식허브 관리 | note.section |
| `note.section.loading` | 불러오는 중… | note.section |
| `note.section.localOrder` | 위·아래 이동은 현재 브라우저에만 저장됩니다. | note.section |
| `note.section.newProjectNote` | {name}에 새 노트 | note.section |
| `note.section.newProjectNoteTitle` | 새 프로젝트 노트 | note.section |
| `note.section.openOriginal` | 원본 노트 열기 | note.section |
| `note.section.personal` | 개인 | note.section |
| `note.section.projectNote` | 프로젝트 노트 | note.section |
| `note.section.projectNotesFailed` | 프로젝트 노트를 불러오지 못했습니다. | note.section |
| `note.section.projectNotesPending` | 서버 지원 전 · 프로젝트 노트 목록 API가 준비되면 여기에 표시됩니다. | note.section |
| `note.section.projects` | 프로젝트 | note.section |
| `note.section.projectsEmpty` | 노트를 쓸 수 있는 프로젝트가 없습니다. | note.section |
| `note.section.projectsFailed` | 프로젝트를 불러오지 못했습니다. | note.section |
| `note.section.projectTemplateMissing` | 이 폴더의 기본 양식을 찾을 수 없습니다. 시스템 관리자에게 확인해 주세요. | note.section |
| `note.section.retry` | 다시 시도 | note.section |
| `note.section.templates` | 템플릿 목록 | note.section |
| `note.section.toggle` | {name} 펼치기·접기 | note.section |
| `note.section.version` | v{number} | note.section |
| `note.section.versionHistory` | 승인 버전 이력 | note.section |
| `note.serverPending` | 서버 지원 전 | note |
| `note.shareAdded` | 노트를 공유했습니다. | note |
| `note.sharedNotes` | 나에게 공유된 노트 | note |
| `note.shareProject` | 프로젝트 | note |
| `note.shareSection` | 노트 공유 | note |
| `note.shareTargetId` | 공유 대상 ID | note |
| `note.shareTargetType` | 공유 대상 유형 | note |
| `note.shareUser` | 사용자 | note |
| `note.slashHintBullet` | 점 목록 | note |
| `note.slashHintCode` | 코드 | note |
| `note.slashHintDivider` | 가로선 | note |
| `note.slashHintH1` | 큰 제목 | note |
| `note.slashHintH2` | 중간 제목 | note |
| `note.slashHintH3` | 작은 제목 | note |
| `note.slashHintOrdered` | 1. 2. 3. | note |
| `note.slashHintQuote` | 인용문 | note |
| `note.slashHintTable` | 3 x 3 표 | note |
| `note.slashHintTask` | 할 일 목록 | note |
| `note.slashMenu` | 넣을 블록 | note |
| `note.slashTable` | 표 | note |
| `note.sortManual` | 정렬: 직접 정렬(끌어서 순서 변경) | note |
| `note.sortName` | 정렬: 이름순 | note |
| `note.sortUpdated` | 정렬: 최근 수정순 | note |
| `note.sourceImported` | 가져온 날짜 {date} | note |
| `note.sourceTitle` | 원본 출처 | note |
| `note.sourceVersion` | 버전 {number} | note |
| `note.strike` | 취소선 | note |
| `note.tableMenu` | 표 편집 | note |
| `note.tabsLabel` | 열린 노트 | note |
| `note.tag.MEETING` | 회의록 | note.tag |
| `note.tag.PROGRESS_REPORT` | 진행보고서 | note.tag |
| `note.tag.WEEKLY_REPORT` | 주간보고서 | note.tag |
| `note.tag.WORKLOG` | 업무일지 | note.tag |
| `note.tagsLabel` | 태그 | note |
| `note.task.open` | {name} 노트 열기 | note.task |
| `note.task.title` | 연결 노트 | note.task |
| `note.template.cancel` | 취소 | note.template |
| `note.template.completed` | 완료 | note.template |
| `note.template.confirmDelete` | 삭제 | note.template |
| `note.template.content` | 템플릿 본문 | note.template |
| `note.template.contentTooLong` | 템플릿 본문은 50,000자까지 저장할 수 있습니다. | note.template |
| `note.template.createNote` | 이 양식으로 작성 | note.template |
| `note.template.deleteConfirm` | '{name}' 템플릿을 삭제할까요? 이 템플릿으로 만든 노트는 그대로 남습니다. | note.template |
| `note.template.deleteOf` | {name} 삭제 | note.template |
| `note.template.deleteTitle` | 템플릿 삭제 | note.template |
| `note.template.discard` | 버리기 | note.template |
| `note.template.discardBody` | 저장하지 않은 템플릿 수정 내용이 있습니다. 버리고 계속할까요? | note.template |
| `note.template.discardTitle` | 수정 내용 버리기 | note.template |
| `note.template.durationMinutes` | 소요 시간 (분) | note.template |
| `note.template.editOf` | {name} 수정 | note.template |
| `note.template.editTab` | 템플릿 수정: {name} | note.template |
| `note.template.empty` | 템플릿이 없습니다. | note.template |
| `note.template.linkedTask` | 연결 업무 (선택) | note.template |
| `note.template.linkedTaskEmpty` | 고를 수 있는 담당 업무가 없습니다. | note.template |
| `note.template.linkedTaskFailed` | 담당 업무를 불러오지 못했습니다. 연결 없이 작성할 수 있습니다. | note.template |
| `note.template.linkedTaskHint` | 오늘 앞뒤 30일 안의 끝나지 않은 내 담당 업무에서 고릅니다. | note.template |
| `note.template.linkedTaskLoading` | 담당 업무를 불러오는 중입니다 | note.template |
| `note.template.linkedTaskNone` | 연결 안 함 | note.template |
| `note.template.listFailed` | 템플릿 목록을 불러오지 못했습니다. | note.template |
| `note.template.loading` | 템플릿을 불러오는 중입니다 | note.template |
| `note.template.name` | 템플릿 이름 | note.template |
| `note.template.nameInvalid` | 템플릿 이름은 1자 이상 100자 이하로 입력해 주세요. | note.template |
| `note.template.newNoteTab` | 새 노트 | note.template |
| `note.template.newTemplateIn` | {name}에 새 템플릿 | note.template |
| `note.template.newTemplateTab` | 새 템플릿 | note.template |
| `note.template.noProjects` | 볼 수 있는 프로젝트가 없습니다. | note.template |
| `note.template.open` | 템플릿으로 새 노트 | note.template |
| `note.template.pickHint` | 양식을 고르면 미리보기와 작성 버튼이 나옵니다. | note.template |
| `note.template.pickOther` | 다른 템플릿 고르기 | note.template |
| `note.template.pickTitle` | 템플릿으로 새 노트 만들기 | note.template |
| `note.template.placeholderHint` | {{date}}(오늘 날짜), {{title}}(노트 제목) 자리는 노트를 만들 때 채워집니다. | note.template |
| `note.template.preview` | 미리보기 | note.template |
| `note.template.previewEmpty` | 내용이 없는 템플릿입니다. | note.template |
| `note.template.previewOf` | 미리보기: {name} | note.template |
| `note.template.progress` | 진척률 (%) | note.template |
| `note.template.project` | 프로젝트 | note.template |
| `note.template.projectFallback` | 프로젝트 {id} | note.template |
| `note.template.projectsFailed` | 프로젝트 목록을 불러오지 못했습니다. | note.template |
| `note.template.save` | 저장 | note.template |
| `note.template.saveAsTemplate` | 템플릿으로 저장 | note.template |
| `note.template.saveAsTemplateBody` | 지금 노트 본문을 내 템플릿으로 저장합니다. 노트는 바뀌지 않습니다. | note.template |
| `note.template.saveAsTemplateTitle` | 내 템플릿으로 저장 | note.template |
| `note.template.saveLocation` | 저장 위치 | note.template |
| `note.template.tabPersonal` | 내 템플릿 | note.template |
| `note.template.tabProject` | 프로젝트 템플릿 | note.template |
| `note.template.tabSystem` | 기본 템플릿 | note.template |
| `note.template.toastCreated` | 템플릿을 만들었습니다. | note.template |
| `note.template.toastDeleted` | 템플릿을 삭제했습니다. | note.template |
| `note.template.toastNoteCreated` | 템플릿으로 노트를 만들었습니다. | note.template |
| `note.template.toastSavedFromNote` | 내 템플릿에 저장했습니다. | note.template |
| `note.template.toastUpdated` | 템플릿을 저장했습니다. | note.template |
| `note.template.worklogFields` | 업무일지 항목 | note.template |
| `note.template.worklogRequired` | 진척률(0~100)과 소요 시간(0~1440분)을 입력해 주세요. | note.template |
| `note.template.writerTitle` | 템플릿: {name} | note.template |
| `note.titleLabel` | 노트 제목 | note |
| `note.titlePlaceholder` | 제목 | note |
| `note.toastExported` | {file} 파일로 내보냈습니다. | note |
| `note.toastFolderCreated` | 폴더를 만들었습니다. | note |
| `note.toastFolderDeleted` | 폴더를 삭제했습니다. | note |
| `note.toastFolderRenamed` | 폴더 이름을 바꿨습니다. | note |
| `note.toastImported` | Markdown 파일을 불러왔습니다. | note |
| `note.toastImportEmpty` | 내용이 없는 파일입니다. | note |
| `note.toastImportFailed` | 파일을 읽지 못했습니다. 다시 시도해 주세요. | note |
| `note.toastImportSize` | 1MB 이하 파일만 불러올 수 있습니다. | note |
| `note.toastImportType` | .md, .markdown, .txt 파일만 불러올 수 있습니다. | note |
| `note.toastMoved` | 옮겼습니다. | note |
| `note.toastNoteDeleted` | 노트를 삭제했습니다. | note |
| `note.toastNoteRenamed` | 노트 이름을 바꿨습니다. | note |
| `note.toggleAll` | 전체 접기 또는 펼치기 | note |
| `note.toolbarLabel` | 서식 도구 | note |
| `note.treeLoadFailed` | 노트 목록을 불러오지 못했습니다. | note |
| `note.underline` | 밑줄 | note |
| `note.undo` | 실행 취소 | note |
| `note.unsavedDot` | 저장 중 | note |
| `note.untitled` | 무제 {index} | note |
| `notification.assigned` | '{taskName}' 업무가 배정되었습니다. | notification |
| `notification.demoFooter` | 데모 알림 · 예약 실행·실시간 발송 미연결 | notification |
| `notification.dueSoon` | '{taskName}' 업무가 내일({endDate}) 마감입니다. | notification |
| `notification.empty` | 알림이 없습니다. | notification |
| `notification.emptyHint` | 업무 배정·검수 요청이 생기면 이곳에 표시됩니다. | notification |
| `notification.evidence` | 근거 · {text} | notification |
| `notification.loadFailed` | 알림을 불러오지 못했습니다. | notification |
| `notification.loading` | 알림을 불러오는 중입니다. | notification |
| `notification.meetingSavedToKb` | 회의록을 지식 허브에 저장했습니다. 원본 링크가 유지됩니다. | notification |
| `notification.offline` | 네트워크 연결이 끊겼습니다. 일시적인 통신 오류는 로그아웃 사유가 아니며, 연결이 복구되면 자동으로 다시 확인합니다. | notification |
| `notification.project.inactive.preDelete` | 보관된 프로젝트가 {daysRemaining}일 후 삭제 예정입니다. | notification.project.inactive |
| `notification.project.inactive.warning` | 프로젝트가 비활동 상태입니다. 유예 기간 내 사용 유지를 처리해 주세요. | notification.project.inactive |
| `notification.server.fallbackApprovalRequested` | 승인 요청이 있습니다. | notification.server |
| `notification.server.fallbackAssigned` | 업무가 배정되었습니다. | notification.server |
| `notification.server.fallbackDueSoon` | 내일 마감인 업무가 있습니다. | notification.server |
| `notification.server.fallbackMentioned` | 회원님을 멘션했습니다. | notification.server |
| `notification.server.fallbackMissingTask` | 누락이 의심되는 업무가 있습니다. | notification.server |
| `notification.server.fallbackProjectInactive` | 프로젝트가 비활성 상태입니다. | notification.server |
| `notification.server.fallbackRiskUp` | 프로젝트 위험 등급이 올라갔습니다. | notification.server |
| `notification.server.fallbackStatusChanged` | 업무 상태가 바뀌었습니다. | notification.server |
| `notification.server.fallbackWbsScheduleChanged` | 업무 일정이 바뀌었습니다. | notification.server |
| `notification.server.live` | 실시간 연결됨 | notification.server |
| `notification.server.markAllFailed` | {count}건을 읽음 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | notification.server |
| `notification.server.markAllRemaining` | 한 번에 {limit}건까지 처리합니다. 남은 {count}건은 다시 눌러 주세요. | notification.server |
| `notification.server.markingAll` | 읽음 처리 중 | notification.server |
| `notification.server.more` | 더 보기 | notification.server |
| `notification.server.polling` | 1분마다 새로 확인합니다 | notification.server |
| `notification.server.readFailed` | 읽음 처리를 하지 못했습니다. 잠시 후 다시 시도해 주세요. | notification.server |
| `notification.server.unavailable` | 알림 서버가 아직 준비되지 않았습니다. 서버에 알림 기능이 반영된 뒤 화면을 새로 고치면 표시됩니다. | notification.server |
| `notification.statusChanged` | '{taskName}' 업무 상태가 '{status}'(으)로 바뀌었습니다. | notification |
| `notification.title` | 알림 | notification |
| `notification.type.assign` | 배정 | notification.type |
| `notification.type.deliverable` | 검수 | notification.type |
| `notification.type.due` | 마감 | notification.type |
| `notification.type.mention` | 멘션 | notification.type |
| `notification.type.missing` | 누락 | notification.type |
| `notification.type.risk` | 리스크 | notification.type |
| `notification.type.status` | 상태 | notification.type |
| `notification.typeSuffix` | {type} 알림 | notification |
| `notification.unreadCount` | 읽지 않음 {count}건 | notification |
| `notification.unreadNotice` | 확인하지 않은 알림 {count}건이 있습니다 | notification |
| `notification.wbsScheduleChanged` | '{taskName}' 업무의 일정이 변경되었습니다. | notification |
| `portfolio.membershipChecking` | 참여한 프로젝트를 확인하고 있습니다 | portfolio |
| `portfolio.membershipFailed` | 참여 여부를 확인하지 못한 프로젝트 {count}개는 빠져 있습니다. | portfolio |
| `portfolio.membershipTruncated` | 프로젝트가 많아 앞의 {max}개만 참여 여부를 확인했습니다. | portfolio |
| `portfolio.mywork.agendaAllDay` | 종일 | portfolio.mywork |
| `portfolio.mywork.agendaEmpty` | 오늘 일정이 없어요. | portfolio.mywork |
| `portfolio.mywork.agendaEmptyWeekend` | 주말이라 오늘 일정이 없어요. | portfolio.mywork |
| `portfolio.mywork.agendaFailed` | 오늘 일정을 불러오지 못했어요. | portfolio.mywork |
| `portfolio.mywork.agendaHours` | {hours}시간 | portfolio.mywork |
| `portfolio.mywork.agendaHoursMinutes` | {hours}시간 {minutes}분 | portfolio.mywork |
| `portfolio.mywork.agendaMinutes` | {minutes}분 | portfolio.mywork |
| `portfolio.mywork.agendaMore` | 나머지 {count}건 더 보기 | portfolio.mywork |
| `portfolio.mywork.agendaNext` | 다음 일정 | portfolio.mywork |
| `portfolio.mywork.agendaNoUpcoming` | 앞으로 {days}일 안에도 일정이 없어요. | portfolio.mywork |
| `portfolio.mywork.agendaOpen` | 캘린더 보기 | portfolio.mywork |
| `portfolio.mywork.agendaTitle` | 오늘 일정 {count}건 | portfolio.mywork |
| `portfolio.mywork.agendaTitleNone` | 오늘 일정 | portfolio.mywork |
| `portfolio.mywork.bannerCalm` | {name}님, 밀린 업무가 없어요. | portfolio.mywork |
| `portfolio.mywork.bannerCalmDetail` | 이번 주 남은 업무는 {count}건이에요. | portfolio.mywork |
| `portfolio.mywork.bannerEmpty` | {name}님, 아직 할 일이 없어요. | portfolio.mywork |
| `portfolio.mywork.bannerEmptyDetail` | 프로젝트에 배정되면 업무가 여기에 모여요. | portfolio.mywork |
| `portfolio.mywork.bannerLabel` | 내 업무 요약 | portfolio.mywork |
| `portfolio.mywork.bannerLate` | {name}님, 밀린 업무가 {count}건 있어요. | portfolio.mywork |
| `portfolio.mywork.bannerLateDetail` | 오늘 마감은 {today}건이에요. 가장 오래 밀린 업무({title})부터 확인해 주세요. | portfolio.mywork |
| `portfolio.mywork.bannerToday` | {name}님, 오늘 마감인 업무가 {count}건 있어요. | portfolio.mywork |
| `portfolio.mywork.bannerTodayDetail` | 먼저 확인할 업무: {title} | portfolio.mywork |
| `portfolio.mywork.cardWeekHint` | 이번 주 마감 {total}건 중 {done}건을 완료했어요. | portfolio.mywork |
| `portfolio.mywork.cardWorklog` | 오늘 업무일지 | portfolio.mywork |
| `portfolio.mywork.cardWorklogDone` | 작성함 | portfolio.mywork |
| `portfolio.mywork.cardWorklogHintDone` | 오늘 업무일지를 작성했어요. | portfolio.mywork |
| `portfolio.mywork.cardWorklogHintTodo` | 오늘 진행한 업무를 기록해 주세요. | portfolio.mywork |
| `portfolio.mywork.cardWorklogHintWeekend` | 주말이에요. 필요할 때만 작성하세요. | portfolio.mywork |
| `portfolio.mywork.cardWorklogTodo` | 미작성 | portfolio.mywork |
| `portfolio.mywork.cardWorklogUnknown` | 업무일지 작성 여부를 확인하지 못했어요. | portfolio.mywork |
| `portfolio.mywork.loading` | 내 업무를 불러오는 중입니다. | portfolio.mywork |
| `portfolio.mywork.projectsEmpty` | 아직 참여한 프로젝트가 없어요. 배정되면 여기에 보여요. | portfolio.mywork |
| `portfolio.mywork.projectsFailed` | 참여 프로젝트를 불러오지 못했어요. | portfolio.mywork |
| `portfolio.mywork.projectsLoading` | 참여 프로젝트를 불러오는 중입니다. | portfolio.mywork |
| `portfolio.mywork.projectsTitle` | 참여 프로젝트 | portfolio.mywork |
| `portfolio.mywork.retry` | 다시 시도 | portfolio.mywork |
| `portfolio.mywork.startHint` | 업무가 배정되기 전에 이것부터 해 보세요. | portfolio.mywork |
| `portfolio.mywork.startProjects` | 프로젝트 둘러보기 | portfolio.mywork |
| `portfolio.mywork.startProjectsAction` | 프로젝트 보기 | portfolio.mywork |
| `portfolio.mywork.startProjectsHint` | 볼 수 있는 프로젝트와 진행 상황을 확인해요. | portfolio.mywork |
| `portfolio.mywork.startTitle` | 시작하기 | portfolio.mywork |
| `portfolio.mywork.startTodo` | 개인 할 일 적어 보기 | portfolio.mywork |
| `portfolio.mywork.startTodoAction` | 할 일 적기 | portfolio.mywork |
| `portfolio.mywork.startTodoHint` | 직접 적은 할 일도 마감일 순서대로 이 목록에 모여요. | portfolio.mywork |
| `portfolio.mywork.startWorklog` | 오늘 업무일지 쓰기 | portfolio.mywork |
| `portfolio.mywork.startWorklogAction` | 일지 쓰기 | portfolio.mywork |
| `portfolio.mywork.startWorklogHint` | 오늘 한 일을 짧게 남겨 두세요. | portfolio.mywork |
| `portfolio.mywork.todayTitle` | 오늘 | portfolio.mywork |
| `portfolio.mywork.viewWorklog` | 일지 보기 | portfolio.mywork |
| `portfolio.mywork.weekCalendar` | 캘린더에서 보기 | portfolio.mywork |
| `portfolio.mywork.weekDayCount` | {count}건 | portfolio.mywork |
| `portfolio.mywork.weekDayLabel` | {date} 마감 {count}건 | portfolio.mywork |
| `portfolio.mywork.weekDueHeading` | 마감 | portfolio.mywork |
| `portfolio.mywork.weekEmpty` | 이번 주 마감인 업무가 없어요. | portfolio.mywork |
| `portfolio.mywork.weekRange` | {from} ~ {to} · 마감 건수 | portfolio.mywork |
| `portfolio.mywork.weekTitle` | 이번 주 | portfolio.mywork |
| `portfolio.mywork.writeWorklog` | 일지 작성 | portfolio.mywork |
| `portfolio.project.bannerCalm` | 진행 중인 프로젝트 {total}개의 주요 일정에 확인할 위험이 없습니다. | portfolio.project |
| `portfolio.project.bannerCalmDetail` | 다가오는 7일 동안 주요 일정 {count}건이 있습니다. | portfolio.project |
| `portfolio.project.bannerEmpty` | 진행 중인 프로젝트가 없습니다. | portfolio.project |
| `portfolio.project.bannerEndDetail` | {project}의 종료일이 {days}일 지났습니다. | portfolio.project |
| `portfolio.project.bannerLabel` | 프로젝트 요약 | portfolio.project |
| `portfolio.project.bannerOverdueDetail` | {project}의 {milestone} 목표일이 {days}일 지났습니다. 미완료 작업 {count}건이 남았습니다. | portfolio.project |
| `portfolio.project.bannerRisk` | 진행 중인 프로젝트 {total}개 중 {risk}개에서 주요 일정 확인이 필요합니다. | portfolio.project |
| `portfolio.project.bannerSoonDetail` | {project}의 {milestone} 목표일이 {days}일 남았습니다. 미완료 작업 {count}건이 남았습니다. | portfolio.project |
| `portfolio.project.cardUpcomingHint` | 향후 7일 · {from} ~ {to} | portfolio.project |
| `portfolio.project.loadingSchedules` | 프로젝트별 일정과 업무 편중을 계산하는 중입니다. | portfolio.project |
| `portfolio.project.overloadCount` | {count}개 | portfolio.project |
| `portfolio.project.overloadCriteria` | 배정 {threshold}% 초과 인원이 있는 프로젝트 수 | portfolio.project |
| `portfolio.project.overloadEmpty` | 기준을 넘은 부서가 없습니다. | portfolio.project |
| `portfolio.project.overloadNote` | 한 프로젝트에서 여러 명이 기준을 넘어도 1개로 집계합니다. | portfolio.project |
| `portfolio.project.overloadTitle` | 부서별 업무 편중 | portfolio.project |
| `portfolio.project.partialFailed` | {count}개 프로젝트의 일정·업무 편중을 받지 못해 계산에서 뺐습니다. | portfolio.project |
| `portfolio.project.retry` | 다시 받기 | portfolio.project |
| `portfolio.project.truncated` | 프로젝트가 많아 앞의 {count}개만 일정·업무 편중을 계산했습니다. | portfolio.project |
| `project.action.boardPost` | 게시글 작성 | project.action |
| `project.action.calendarEdit` | 캘린더 일정 등록 | project.action |
| `project.action.commentWrite` | 코멘트 작성 | project.action |
| `project.action.deliverableReview` | 산출물 승인·반려 | project.action |
| `project.action.deliverableSubmit` | 산출물 제출 | project.action |
| `project.action.fileUpload` | 파일 업로드 | project.action |
| `project.action.issueEdit` | 이슈 등록·수정 | project.action |
| `project.action.issueWorkflow` | 이슈 상태 처리 | project.action |
| `project.action.kanbanMove` | 칸반 카드 이동 | project.action |
| `project.action.meetingEdit` | 회의록 편집 | project.action |
| `project.action.memberManage` | 멤버 관리 | project.action |
| `project.action.milestoneEdit` | 마일스톤 편집 | project.action |
| `project.action.noteEdit` | 프로젝트 노트 작성·편집 | project.action |
| `project.action.permissionManage` | 권한 관리 | project.action |
| `project.action.projectSettings` | 프로젝트 설정 변경 | project.action |
| `project.action.taskEdit` | 업무 편집 | project.action |
| `project.action.wbsEdit` | WBS 편집 | project.action |
| `project.actionAccess.failed` | 내 권한을 확인하지 못해 지금은 조회만 할 수 있습니다. | project.actionAccess |
| `project.actionAccess.retry` | 다시 시도 | project.actionAccess |
| `project.actionPermission.actionColumn` | 작업 | project.actionPermission |
| `project.actionPermission.cancel` | 변경 취소 | project.actionPermission |
| `project.actionPermission.cellLabel` | {action} · {actor} | project.actionPermission |
| `project.actionPermission.changed` | 수정됨 | project.actionPermission |
| `project.actionPermission.commonGroup` | 프로젝트 공통 | project.actionPermission |
| `project.actionPermission.empty` | 표시할 권한이 없습니다 | project.actionPermission |
| `project.actionPermission.hint` | 전체는 모든 항목, 본인은 본인이 작성한 항목만 할 수 있습니다. 역할이 여러 개인 멤버는 가장 넓은 권한을 씁니다. | project.actionPermission |
| `project.actionPermission.loadFailed` | 역할별 권한을 불러오지 못했습니다 | project.actionPermission |
| `project.actionPermission.loading` | 역할별 권한을 불러오는 중입니다 | project.actionPermission |
| `project.actionPermission.noCell` | 설정 없음 | project.actionPermission |
| `project.actionPermission.pending` | 저장하지 않은 변경 {count}건 | project.actionPermission |
| `project.actionPermission.readOnlyNote` | 읽기 전용 · 권한 변경은 PM만 할 수 있습니다 | project.actionPermission |
| `project.actionPermission.retry` | 다시 시도 | project.actionPermission |
| `project.actionPermission.save` | 권한 저장 | project.actionPermission |
| `project.actionPermission.saved` | 역할별 권한을 저장했습니다 | project.actionPermission |
| `project.actionPermission.saving` | 저장 중 | project.actionPermission |
| `project.actionPermission.tableLabel` | 역할별 권한 표 | project.actionPermission |
| `project.actionPermission.title` | 역할별 권한 | project.actionPermission |
| `project.actorDesc.biz` | 요구사항과 완료 조건을 확인하는 역할이에요. | project.actorDesc |
| `project.actorDesc.dev` | 설계와 개발, 이행을 수행하는 역할이에요. | project.actorDesc |
| `project.actorDesc.pm` | 일정과 진척, 리스크를 관리하는 역할이에요. | project.actorDesc |
| `project.actorDesc.qa` | 테스트와 결함 검증을 담당하는 역할이에요. | project.actorDesc |
| `project.calendar.add` | 일정 추가 | project.calendar |
| `project.calendar.addTitle` | 프로젝트 일정 추가 | project.calendar |
| `project.calendar.allDay` | 종일 | project.calendar |
| `project.calendar.archived` | 보관된 프로젝트는 복원 전까지 일정을 추가할 수 없습니다. | project.calendar |
| `project.calendar.created` | 일정을 추가했습니다. | project.calendar |
| `project.calendar.dayEmpty` | 이 날짜에 일정이 없습니다. | project.calendar |
| `project.calendar.dayTitle` | {date} 일정 | project.calendar |
| `project.calendar.disabled` | 이 프로젝트에서 캘린더 기능이 꺼져 있습니다. PM이 설정에서 켜면 기존 일정이 그대로 보입니다. | project.calendar |
| `project.calendar.legendEvent` | 프로젝트 일정 | project.calendar |
| `project.calendar.legendLabel` | 캘린더 범례 | project.calendar |
| `project.calendar.legendTask` | 업무 기간(업무마다 다른 색) | project.calendar |
| `project.calendar.loadFailed` | 캘린더를 불러오지 못했습니다. | project.calendar |
| `project.calendar.noEdit` | 등록한 일정의 수정·삭제는 아직 지원하지 않습니다. | project.calendar |
| `project.calendar.notFound` | 프로젝트를 찾을 수 없거나 볼 권한이 없습니다. | project.calendar |
| `project.calendar.openTask` | 업무 상세 열기: {title} | project.calendar |
| `project.calendar.rangeInvalid` | 조회 기간을 확인해 주세요. | project.calendar |
| `project.calendar.serverOnly` | 서버에 저장된 프로젝트에서만 캘린더를 쓸 수 있습니다. | project.calendar |
| `project.calendar.taskLoadFailed` | 업무 상세를 열 준비를 하지 못했습니다. 다시 시도해 주세요. | project.calendar |
| `project.completion.activeTasks` | 완료되지 않은 업무가 있어 프로젝트를 완료할 수 없습니다. WBS에서 업무를 모두 완료한 뒤 다시 시도해 주세요. | project.completion |
| `project.completion.archived` | 보관된 프로젝트는 복원한 뒤에 완료하거나 다시 진행할 수 있습니다. | project.completion |
| `project.completion.bannerOpenTasks` | 진척률은 100%인데 완료 상태가 아닌 업무가 {count}건 있어요. 업무 상태를 완료로 바꾸면 프로젝트를 완료할 수 있어요. | project.completion |
| `project.completion.bannerReady` | 모든 업무가 완료됐어요. 프로젝트를 완료할까요? | project.completion |
| `project.completion.completeButton` | 프로젝트 완료 | project.completion |
| `project.completion.completeConfirm` | 완료 | project.completion |
| `project.completion.completed` | 프로젝트를 완료했습니다. | project.completion |
| `project.completion.completeModalDescription` | 완료 후에도 내용은 그대로 볼 수 있고 수정할 수 있습니다. 필요하면 멤버·설정에서 다시 진행으로 되돌릴 수 있습니다. | project.completion |
| `project.completion.completeModalTitle` | 프로젝트를 완료하시겠습니까? | project.completion |
| `project.completion.conflict` | 다른 사람이 먼저 프로젝트를 바꿨습니다. 화면을 새로 불러왔으니 다시 시도해 주세요. | project.completion |
| `project.completion.doneGuide` | 완료된 프로젝트입니다. 다시 진행하면 진행 중으로 바뀌고 AI 리스크 분석 대상에 다시 포함됩니다. | project.completion |
| `project.completion.failed` | 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | project.completion |
| `project.completion.forbidden` | 프로젝트 PM만 완료하거나 다시 진행할 수 있습니다. | project.completion |
| `project.completion.guide` | 모든 업무가 완료돼야 프로젝트를 완료할 수 있습니다. 완료하면 개요와 프로젝트 목록에 '완료'로 표시되고 AI 리스크 분석에서 빠집니다. | project.completion |
| `project.completion.openWbs` | WBS에서 보기 | project.completion |
| `project.completion.reopenButton` | 다시 진행 | project.completion |
| `project.completion.reopenConfirm` | 다시 진행 | project.completion |
| `project.completion.reopened` | 프로젝트를 다시 진행 중으로 바꿨습니다. | project.completion |
| `project.completion.reopenModalDescription` | 프로젝트 상태가 진행 중으로 바뀌고 AI 리스크 분석 대상에 다시 포함됩니다. | project.completion |
| `project.completion.reopenModalTitle` | 프로젝트를 다시 진행하시겠습니까? | project.completion |
| `project.completion.sectionTitle` | 프로젝트 완료 | project.completion |
| `project.create.actorAuto` | 자동 | project.create |
| `project.create.actorInUse` | 멤버 역할로 쓰는 액터는 해제할 수 없습니다. 그 멤버의 역할을 바꾸거나 제외해 주세요. | project.create |
| `project.create.actorsRequired` | PM 액터는 반드시 포함되어야 합니다. | project.create |
| `project.create.actorsSection` | 액터 | project.create |
| `project.create.approver` | 게이트 승인 역할 | project.create |
| `project.create.approverNeedsActor` | PM 외 참여 역할을 먼저 골라 주세요. | project.create |
| `project.create.approverPlaceholder` | 산출물을 승인할 역할을 골라 주세요 | project.create |
| `project.create.approverRequired` | 게이트 승인 역할을 골라 주세요. | project.create |
| `project.create.blockedTitle` | 다음 필수 항목을 선택할 수 없어 만들 수 없습니다 | project.create |
| `project.create.cancel` | 취소 | project.create |
| `project.create.checkCode` | 중복 확인 | project.create |
| `project.create.checkingCode` | 확인 중 | project.create |
| `project.create.code` | 프로젝트 코드 | project.create |
| `project.create.codeAvailable` | {code}는 사용할 수 있습니다. 최종 판정은 만들 때 한 번 더 합니다. | project.create |
| `project.create.codeFormat` | 프로젝트 코드는 영문·숫자로 시작하는 영문·숫자·하이픈(-) 2~20자로 입력해 주세요. | project.create |
| `project.create.codeHint` | 영문·숫자로 시작하는 영문·숫자·하이픈 2~20자. 대문자로 저장됩니다. | project.create |
| `project.create.codeRequired` | 프로젝트 코드를 입력해 주세요. | project.create |
| `project.create.codeTaken` | {code}는 이미 사용 중입니다. | project.create |
| `project.create.codeTakenGeneric` | 이미 사용 중인 프로젝트 코드입니다. | project.create |
| `project.create.created` | {name} 프로젝트를 만들었습니다. | project.create |
| `project.create.creatorPm` | 생성자 · PM | project.create |
| `project.create.departmentsEmpty` | 고를 수 있는 활성 부서가 없습니다. | project.create |
| `project.create.departmentsFailed` | 부서 목록을 불러오지 못했습니다. 주관 부서 없이 만들거나 다시 시도해 주세요. | project.create |
| `project.create.departmentsFilter` | 부서 이름으로 거르기 | project.create |
| `project.create.departmentsHint` | 여러 부서를 고를 수 있고(최대 20개), 비워 두고 만든 뒤 지정할 수도 있습니다. | project.create |
| `project.create.departmentsLimit` | 주관 부서는 최대 20개까지 지정할 수 있습니다. | project.create |
| `project.create.departmentsLoading` | 부서 목록을 불러오는 중입니다 | project.create |
| `project.create.departmentsNoMatch` | 이름이 맞는 부서가 없습니다. | project.create |
| `project.create.departmentsSection` | 주관 부서 (선택) | project.create |
| `project.create.departmentsSelected` | {count}개 선택 (최대 20개) | project.create |
| `project.create.endDate` | 종료일 (선택) | project.create |
| `project.create.featureNeedsPhases` | 폭포수 전용 | project.create |
| `project.create.featureNeedsPhasesHint` | 단계가 있는 템플릿에서만 쓸 수 있는 기능입니다. | project.create |
| `project.create.featureNeedsWbs` | WBS를 먼저 선택해 주세요 | project.create |
| `project.create.featuresSection` | 사용 기능 | project.create |
| `project.create.featuresSelected` | 선택 {count}개 | project.create |
| `project.create.featureUnavailable` | 준비 중 | project.create |
| `project.create.forbidden` | 이 계정은 프로젝트를 만들 수 없습니다. 활성 일반 사용자만 만들 수 있습니다. | project.create |
| `project.create.loadingOptions` | 생성 선택지를 불러오는 중입니다 | project.create |
| `project.create.memberRole` | {name} 역할 | project.create |
| `project.create.memberRoleInvalid` | 지정하지 않은 액터를 역할로 가진 멤버가 있습니다. 역할을 다시 골라 주세요. | project.create |
| `project.create.memberRoleRequired` | 역할을 고르지 않은 멤버가 있습니다. 멤버마다 역할을 하나 이상 골라 주세요. | project.create |
| `project.create.membersEmpty` | 아직 초대한 멤버가 없습니다. | project.create |
| `project.create.membersHint` | 이름으로 찾아 추가합니다. 역할은 지정한 액터 중 PM을 뺀 것에서 하나 이상 고릅니다. 비워 두고 만든 뒤 초대할 수도 있습니다. | project.create |
| `project.create.membersInvited` | 초대 {count}명 | project.create |
| `project.create.membersLimit` | 생성 시 초대할 수 있는 멤버는 최대 100명입니다. | project.create |
| `project.create.membersNeedActor` | PM 외 액터를 하나 이상 지정해야 멤버를 초대할 수 있습니다. | project.create |
| `project.create.membersSearch` | 초대할 사용자 찾기 | project.create |
| `project.create.membersSection` | 멤버 초대 (선택) | project.create |
| `project.create.name` | 프로젝트명 | project.create |
| `project.create.namePlaceholder` | 예) 사내 업무포털 고도화 | project.create |
| `project.create.nameRequired` | 프로젝트명을 입력해 주세요. | project.create |
| `project.create.nameTooLong` | 프로젝트명은 100자 이하로 입력해 주세요. | project.create |
| `project.create.nextStep` | 다음 단계 | project.create |
| `project.create.noAccessDescription` | 프로젝트는 활성 상태의 일반 사용자라면 누구나 만들 수 있습니다. 경영진은 프로젝트를 조회만 하고, 시스템 관리자는 프로젝트 데이터에 접근하지 않습니다. | project.create |
| `project.create.noAccessTitle` | 프로젝트를 만들 수 없는 계정입니다 | project.create |
| `project.create.noDepartmentType` | 부서 유형 — SW 부서 유형이 활성 상태가 아닙니다. | project.create |
| `project.create.noMethodology` | 운영 방식 — 쓸 수 있는(활성) 운영 방식이 없습니다. | project.create |
| `project.create.noPmActor` | 액터 — 필수 PM 액터를 고를 수 없습니다. | project.create |
| `project.create.noTemplate` | 템플릿 — 서버가 고를 수 있는 템플릿을 주지 않았습니다. | project.create |
| `project.create.openCreated` | 프로젝트 열기 | project.create |
| `project.create.optionsFailed` | 생성 선택지(템플릿·운영 방식·액터·기능)를 불러오지 못했습니다. 필수 항목이라 이 정보 없이는 만들 수 없습니다. | project.create |
| `project.create.periodHint` | 기간은 비워 두고 만든 뒤 입력할 수 있습니다. | project.create |
| `project.create.periodInvalid` | 시작일은 종료일보다 늦을 수 없습니다. | project.create |
| `project.create.permissionsFromTemplate` | 역할별 권한은 고른 템플릿의 기본 권한으로 정해집니다. 만든 뒤 프로젝트 설정에서 PM이 바꿀 수 있습니다. | project.create |
| `project.create.phasesCount` | {count} / {max} | project.create |
| `project.create.phasesNone` | 단계 없이 시작합니다. | project.create |
| `project.create.phasesTitle` | 프로젝트 단계 | project.create |
| `project.create.pmAutoNote` | PM은 {name} 님으로 자동 지정됩니다. | project.create |
| `project.create.pmSection` | PM | project.create |
| `project.create.pmSelf` | {name} (나) — 만든 사람이 첫 PM이 됩니다. | project.create |
| `project.create.prevStep` | 이전 | project.create |
| `project.create.removeDepartment` | {name} 주관 부서 해제 | project.create |
| `project.create.removeMember` | {name} 멤버 제외 | project.create |
| `project.create.startDate` | 시작일 (선택) | project.create |
| `project.create.stepActors` | 참여 역할 | project.create |
| `project.create.stepBasic` | 기본 정보 | project.create |
| `project.create.stepFeatures` | 사용 기능 | project.create |
| `project.create.stepMembers` | 멤버 초대 | project.create |
| `project.create.stepProgress` | {current} / {total} 단계 | project.create |
| `project.create.stepsNavAria` | 프로젝트 생성 단계 | project.create |
| `project.create.stepTemplate` | 템플릿 | project.create |
| `project.create.submit` | 프로젝트 만들기 | project.create |
| `project.create.submitting` | 만드는 중 | project.create |
| `project.create.template` | 템플릿 | project.create |
| `project.create.title` | 새 프로젝트 | project.create |
| `project.create.unsavedMessage` | 저장하지 않은 프로젝트 정보가 있습니다. | project.create |
| `project.create.visibility` | 공개 범위 | project.create |
| `project.delegate.addPmHint` | PM은 여러 명일 수 있습니다. 위임하지 않고 PM만 추가하려면 아래 멤버 목록의 '역할 변경'에서 PM을 켜세요. | project.delegate |
| `project.delegate.currentPms` | 현재 PM | project.delegate |
| `project.delegate.done` | {name}님에게 PM을 위임했습니다. 내 역할은 {role}(으)로 바뀌었습니다. | project.delegate |
| `project.delegate.loading` | 멤버를 불러오는 중입니다 | project.delegate |
| `project.delegate.myNextRole` | 위임 후 내 역할 | project.delegate |
| `project.delegate.noOtherRole` | PM 말고 고를 역할이 없어 위임할 수 없습니다. 프로젝트 설정에서 역할(액터)을 추가해 주세요. | project.delegate |
| `project.delegate.partial` | {name}님을 PM으로 추가했지만 내 PM 해제는 하지 못했습니다({reason}). 아래 멤버 목록에서 내 역할을 바꿔 주세요. | project.delegate |
| `project.demoCreate.actors` | 참여 역할 | project.demoCreate |
| `project.demoCreate.actorsInfo` | 6단계에서 초대한 멤버에게 부여할 역할을 미리 정해요. | project.demoCreate |
| `project.demoCreate.apply` | 적용 | project.demoCreate |
| `project.demoCreate.auto` | 자동 | project.demoCreate |
| `project.demoCreate.cancel` | 취소 | project.demoCreate |
| `project.demoCreate.checkCode` | 중복 확인 | project.demoCreate |
| `project.demoCreate.checkRequired` | 필수 항목을 확인해 주세요. | project.demoCreate |
| `project.demoCreate.close` | 창 닫기 | project.demoCreate |
| `project.demoCreate.code` | 프로젝트 코드 | project.demoCreate |
| `project.demoCreate.codeAvailable` | 사용 가능한 코드입니다. | project.demoCreate |
| `project.demoCreate.codeRequired` | 프로젝트 코드를 입력해 주세요. | project.demoCreate |
| `project.demoCreate.codeTaken` | 이미 사용 중인 코드입니다. | project.demoCreate |
| `project.demoCreate.create` | 프로젝트 생성 | project.demoCreate |
| `project.demoCreate.creatorPm` | 생성자 · PM | project.demoCreate |
| `project.demoCreate.dialog` | 프로젝트 생성 | project.demoCreate |
| `project.demoCreate.endBeforeStart` | 종료일이 시작일보다 빠를 수 없습니다. | project.demoCreate |
| `project.demoCreate.endDate` | 종료일 | project.demoCreate |
| `project.demoCreate.features` | 사용 기능 | project.demoCreate |
| `project.demoCreate.featuresInfo` | 프로젝트에서 사용할 기능이에요. | project.demoCreate |
| `project.demoCreate.featuresSelected` | 선택 {count}개 | project.demoCreate |
| `project.demoCreate.infoAbout` | {name} 설명 | project.demoCreate |
| `project.demoCreate.memberInvite` | {name} 초대 | project.demoCreate |
| `project.demoCreate.memberRole` | {name} 역할 | project.demoCreate |
| `project.demoCreate.members` | 멤버 초대 | project.demoCreate |
| `project.demoCreate.memberSearch` | 이름으로 검색 | project.demoCreate |
| `project.demoCreate.memberSearchAria` | 멤버 이름 검색 | project.demoCreate |
| `project.demoCreate.membersInfo` | 이름으로 검색해 멤버를 추가하고 역할을 지정해요. | project.demoCreate |
| `project.demoCreate.membersInvited` | 초대 {count}명 | project.demoCreate |
| `project.demoCreate.membersNeedRole` | 4단계에서 PM 외 역할을 선택해야 멤버를 초대할 수 있어요. | project.demoCreate |
| `project.demoCreate.memberUninvite` | {name} 초대 해제 | project.demoCreate |
| `project.demoCreate.name` | 프로젝트명 | project.demoCreate |
| `project.demoCreate.namePlaceholder` | 구매 발주 시스템 구축 | project.demoCreate |
| `project.demoCreate.nameRequired` | 프로젝트명을 입력해 주세요. | project.demoCreate |
| `project.demoCreate.next` | 다음 단계 | project.demoCreate |
| `project.demoCreate.noResults` | 검색 결과가 없습니다. | project.demoCreate |
| `project.demoCreate.phaseAdd` | 단계 추가 | project.demoCreate |
| `project.demoCreate.phaseDefault` | 단계 {n} | project.demoCreate |
| `project.demoCreate.phaseDelete` | 단계 삭제 | project.demoCreate |
| `project.demoCreate.phaseDown` | 아래로 이동 | project.demoCreate |
| `project.demoCreate.phaseDuplicate` | 같은 이름의 단계가 있습니다. | project.demoCreate |
| `project.demoCreate.phaseName` | 단계 이름 | project.demoCreate |
| `project.demoCreate.phaseNameAria` | {n}번째 단계 이름 | project.demoCreate |
| `project.demoCreate.phases` | 프로젝트 단계 | project.demoCreate |
| `project.demoCreate.phasesCount` | {count} / {max}개 | project.demoCreate |
| `project.demoCreate.phasesEmpty` | 등록된 단계가 없습니다. | project.demoCreate |
| `project.demoCreate.phasesNone` | 단계 없이 시작합니다. | project.demoCreate |
| `project.demoCreate.phasesSetting` | 단계 설정 | project.demoCreate |
| `project.demoCreate.phaseUp` | 위로 이동 | project.demoCreate |
| `project.demoCreate.pm` | PM | project.demoCreate |
| `project.demoCreate.pmAutoNote` | PM은 {name} 님으로 자동 지정됩니다. | project.demoCreate |
| `project.demoCreate.previous` | 이전 | project.demoCreate |
| `project.demoCreate.progressAria` | 프로젝트 생성 진행 {current} / {total} 단계 | project.demoCreate |
| `project.demoCreate.progressOf` | / {total} 단계 | project.demoCreate |
| `project.demoCreate.soon` | 준비 중 | project.demoCreate |
| `project.demoCreate.startDate` | 시작일 | project.demoCreate |
| `project.demoCreate.stepActors` | 참여 역할 | project.demoCreate |
| `project.demoCreate.stepBasic` | 기본 정보 | project.demoCreate |
| `project.demoCreate.stepFeatures` | 사용 기능 | project.demoCreate |
| `project.demoCreate.stepMembers` | 멤버 초대 | project.demoCreate |
| `project.demoCreate.stepTemplate` | 템플릿 | project.demoCreate |
| `project.demoCreate.template` | 템플릿 | project.demoCreate |
| `project.demoCreate.templateAria` | 템플릿 선택 | project.demoCreate |
| `project.demoCreate.unsaved` | 저장하지 않은 프로젝트 정보가 있습니다. | project.demoCreate |
| `project.demoCreate.visibility` | 공개 범위 | project.demoCreate |
| `project.demoCreate.visibilityCompanyTip` | 전 직원이 프로젝트 개요를 볼 수 있어요. | project.demoCreate |
| `project.demoCreate.visibilityDepartmentTip` | 주관 부서와 참여 부서만 볼 수 있어요. | project.demoCreate |
| `project.demoCreate.visibilityMembersTip` | 초대된 멤버만 볼 수 있어요. | project.demoCreate |
| `project.demoCreate.visibilityRequired` | 공개 범위를 선택해 주세요. | project.demoCreate |
| `project.demoCreate.waterfallOnly` | 폭포수 전용 | project.demoCreate |
| `project.demoCreate.waterfallOnlyHint` | 폭포수 전용 기능 | project.demoCreate |
| `project.demoFeatures.hint` | 켜고 끈 기능은 상단 메뉴에 바로 반영됩니다 | project.demoFeatures |
| `project.demoFeatures.keepData` | 기능을 해제해도 입력한 데이터는 삭제되지 않으며, 다시 켜면 그대로 나타납니다. | project.demoFeatures |
| `project.demoFeatures.saved` | 사용 기능을 저장했습니다. 상단 메뉴에 반영했습니다. | project.demoFeatures |
| `project.demoFeatures.title` | 사용 기능 | project.demoFeatures |
| `project.demoFeatures.unavailable` | 지금은 켤 수 없는 기능입니다. | project.demoFeatures |
| `project.feature.board` | 게시판 | project.feature |
| `project.feature.calendar` | 캘린더 | project.feature |
| `project.feature.deliverable` | 산출물·게이트 | project.feature |
| `project.feature.file` | 파일 | project.feature |
| `project.feature.git` | Git 연동 | project.feature |
| `project.feature.issue` | 이슈 | project.feature |
| `project.feature.kanban` | 칸반 | project.feature |
| `project.feature.meeting` | 회의록 | project.feature |
| `project.feature.note` | 노트 | project.feature |
| `project.feature.wbs` | WBS·간트 | project.feature |
| `project.featureDesc.board` | 공지와 자료를 프로젝트 멤버에게 공유해요. | project.featureDesc |
| `project.featureDesc.calendar` | 중간보고·최종보고 같은 주요 일정과 업무 기간을 한 달력에서 봐요. | project.featureDesc |
| `project.featureDesc.deliverable` | 단계별 산출물을 제출하고 승인받아요. | project.featureDesc |
| `project.featureDesc.file` | 프로젝트 문서와 첨부 파일을 모아 둬요. | project.featureDesc |
| `project.featureDesc.git` | 저장소 연동은 다음 버전에서 지원할 예정이에요. | project.featureDesc |
| `project.featureDesc.issue` | 이슈와 결함을 등록하고 처리 상태를 관리해요. | project.featureDesc |
| `project.featureDesc.kanban` | 업무를 상태별 보드로 옮기며 진행을 확인해요. | project.featureDesc |
| `project.featureDesc.meeting` | 회의록과 액션아이템을 남기고 업무로 연결해요. | project.featureDesc |
| `project.featureDesc.note` | 프로젝트 노트를 이 프로젝트에서만 엽니다. | project.featureDesc |
| `project.featureDesc.wbs` | 업무를 계층으로 나눠 일정과 담당자를 관리해요. | project.featureDesc |
| `project.featureOff.description` | '{feature}' 기능이 꺼져 있습니다. PM이 설정에서 다시 켜면 기존 데이터가 그대로 보입니다. | project.featureOff |
| `project.featureOff.goOverview` | 프로젝트 개요로 | project.featureOff |
| `project.featureOff.title` | 이 프로젝트에서 사용하지 않는 기능입니다 | project.featureOff |
| `project.file.cancelled` | 취소했습니다 | project.file |
| `project.file.cancelUpload` | 올리기 취소 | project.file |
| `project.file.close` | 닫기 | project.file |
| `project.file.colCreatedAt` | 게시일 | project.file |
| `project.file.colFolder` | 폴더 | project.file |
| `project.file.colManage` | 관리 | project.file |
| `project.file.colName` | 파일 이름 | project.file |
| `project.file.colSize` | 크기 | project.file |
| `project.file.colUploader` | 올린 사람 | project.file |
| `project.file.copied` | '{name}' 파일을 '{target}'에 복사했습니다. | project.file |
| `project.file.copy` | 복사 | project.file |
| `project.file.copyAria` | {name} 복사 | project.file |
| `project.file.copyFolder` | 폴더 | project.file |
| `project.file.copyFoldersFailed` | 폴더 목록을 불러오지 못해 기본 폴더에만 복사할 수 있습니다. | project.file |
| `project.file.copyFoldersLoading` | 폴더를 불러오는 중입니다 | project.file |
| `project.file.copyLead` | '{name}' 파일을 다른 곳에 복사합니다. 원본은 그대로 남습니다. | project.file |
| `project.file.copyNoTarget` | 보낼 수 있는 곳이 없습니다. 파일을 올릴 수 있는 프로젝트가 있어야 합니다. | project.file |
| `project.file.copyTarget` | 보낼 곳 | project.file |
| `project.file.copyTargetsFailed` | 프로젝트 목록을 불러오지 못해 내 파일로만 보낼 수 있습니다. | project.file |
| `project.file.copyTargetsLoading` | 보낼 수 있는 곳을 불러오는 중입니다 | project.file |
| `project.file.copyTitle` | 파일 복사 | project.file |
| `project.file.createdAtTitle` | {date} {time} (한국 시간) | project.file |
| `project.file.createFolder` | 폴더 만들기 | project.file |
| `project.file.delete` | 삭제 | project.file |
| `project.file.deleteAria` | {name} 삭제 | project.file |
| `project.file.deleteBody` | 모든 멤버의 목록에서 사라지고 되돌릴 수 없습니다. | project.file |
| `project.file.deleted` | '{name}' 파일을 삭제했습니다. | project.file |
| `project.file.deleteLead` | '{name}' 파일을 삭제할까요? | project.file |
| `project.file.deleteTitle` | 파일 삭제 | project.file |
| `project.file.description` | 프로젝트 멤버끼리 파일을 올리고 내려받습니다. 파일 하나에 {size}까지 올릴 수 있습니다. | project.file |
| `project.file.download` | 내려받기 | project.file |
| `project.file.downloadAria` | {name} 내려받기 | project.file |
| `project.file.downloading` | 받는 중 | project.file |
| `project.file.empty` | 올린 파일이 없습니다 | project.file |
| `project.file.emptyFile` | 빈 파일은 올릴 수 없습니다. | project.file |
| `project.file.emptyHint` | 파일을 올리면 프로젝트 멤버가 함께 볼 수 있습니다. | project.file |
| `project.file.favoriteAdded` | '{name}' 파일을 즐겨찾기에 넣었습니다. | project.file |
| `project.file.favoriteAria` | {name} 즐겨찾기 | project.file |
| `project.file.favoriteOnly` | 즐겨찾기 | project.file |
| `project.file.favoriteRemoved` | '{name}' 파일을 즐겨찾기에서 뺐습니다. | project.file |
| `project.file.filtering` | 조건에 맞는 파일을 불러오는 중입니다 | project.file |
| `project.file.folderAll` | 전체 | project.file |
| `project.file.folderCreated` | '{name}' 폴더를 만들었습니다. | project.file |
| `project.file.folderCreateSubmit` | 만들기 | project.file |
| `project.file.folderDelete` | 폴더 삭제 | project.file |
| `project.file.folderDeleteAria` | '{name}' 폴더 삭제 | project.file |
| `project.file.folderDeleteBody` | 폴더만 지우고, 안에 있던 파일은 지우지 않고 '기본 폴더'로 옮깁니다. 폴더 삭제는 되돌릴 수 없습니다. | project.file |
| `project.file.folderDeleted` | '{name}' 폴더를 삭제했습니다. 안의 파일은 기본 폴더로 옮겼습니다. | project.file |
| `project.file.folderDeleteLead` | '{name}' 폴더를 삭제할까요? | project.file |
| `project.file.folderEmpty` | 이 폴더에 파일이 없습니다 | project.file |
| `project.file.folderEmptyHint` | 파일 목록의 폴더 칸에서 파일을 이 폴더로 옮길 수 있습니다. | project.file |
| `project.file.folderEmptyMore` | 지금까지 불러온 파일 중에는 없습니다. 아래 더 보기로 이어서 확인해 주세요. | project.file |
| `project.file.folderFilterAria` | 폴더별로 보기 | project.file |
| `project.file.folderManageAria` | '{name}' 폴더 관리 | project.file |
| `project.file.folderMoved` | 파일을 옮겼습니다. | project.file |
| `project.file.folderName` | 폴더 이름 | project.file |
| `project.file.folderNamePlaceholder` | 새 폴더 이름 | project.file |
| `project.file.folderNone` | 기본 폴더 | project.file |
| `project.file.folderNotFound` | '{name}' 폴더가 이미 삭제되었습니다. | project.file |
| `project.file.folderRename` | 이름 바꾸기 | project.file |
| `project.file.folderRenameAria` | '{name}' 폴더 이름 바꾸기 | project.file |
| `project.file.folderRenameCancel` | 취소 | project.file |
| `project.file.folderRenamed` | 폴더 이름을 '{name}'(으)로 바꿨습니다. | project.file |
| `project.file.folderRenameSubmit` | 저장 | project.file |
| `project.file.listAria` | 프로젝트 파일 목록 | project.file |
| `project.file.loadFailed` | 파일 목록을 불러오지 못했습니다 | project.file |
| `project.file.loading` | 파일 목록을 불러오는 중입니다 | project.file |
| `project.file.loadingMore` | 불러오는 중 | project.file |
| `project.file.memberOnly` | 프로젝트 멤버만 파일을 볼 수 있습니다 | project.file |
| `project.file.memberOnlyHint` | 파일이 필요하면 PM에게 멤버 초대를 요청해 주세요. | project.file |
| `project.file.more` | 더 보기 | project.file |
| `project.file.move` | 옮기기 | project.file |
| `project.file.noMatch` | 조건에 맞는 파일이 없습니다 | project.file |
| `project.file.noMatchHint` | 검색어나 필터를 바꿔 보세요. | project.file |
| `project.file.notFound` | '{name}' 파일이 이미 삭제되었습니다. | project.file |
| `project.file.resetQuery` | 조건 초기화 | project.file |
| `project.file.resultUnknown` | 올라갔는지 확인하지 못했습니다. 목록에 없으면 다시 올려 주세요. | project.file |
| `project.file.retry` | 다시 시도 | project.file |
| `project.file.searchAria` | 파일 찾기 | project.file |
| `project.file.searchLabel` | 파일 이름 검색 | project.file |
| `project.file.searchPlaceholder` | 파일 이름으로 검색 | project.file |
| `project.file.searchSubmit` | 검색 | project.file |
| `project.file.serverTooLarge` | 서버가 허용하는 파일 크기를 넘었습니다. | project.file |
| `project.file.sortLabel` | 정렬 | project.file |
| `project.file.sortLatest` | 최신순 | project.file |
| `project.file.sortOldest` | 오래된순 | project.file |
| `project.file.sortToggleAria` | 정렬: {current}. 누르면 {next}으로 바꿉니다 | project.file |
| `project.file.suggestAria` | 검색 추천 | project.file |
| `project.file.suggestEmpty` | 맞는 파일이 없습니다 | project.file |
| `project.file.title` | 파일 | project.file |
| `project.file.tooLarge` | 파일 하나에 {size}까지 올릴 수 있습니다. | project.file |
| `project.file.typeAll` | 전체 | project.file |
| `project.file.typeArchive` | 압축 파일 | project.file |
| `project.file.typeExcel` | 엑셀 | project.file |
| `project.file.typeHwp` | 한글 | project.file |
| `project.file.typeImage` | 이미지 | project.file |
| `project.file.typeLabel` | 파일 종류 | project.file |
| `project.file.typeOther` | 기타 | project.file |
| `project.file.typePdf` | PDF | project.file |
| `project.file.typePpt` | 파워포인트 | project.file |
| `project.file.typeWord` | 워드 | project.file |
| `project.file.unavailable` | 이 프로젝트에서는 파일을 사용할 수 없습니다 | project.file |
| `project.file.unavailableHint` | 기능 구성에서 파일을 끈 프로젝트이거나 볼 수 없는 프로젝트입니다. | project.file |
| `project.file.undo` | 되돌리기 | project.file |
| `project.file.undone` | 되돌렸습니다. | project.file |
| `project.file.unknownUploader` | 알 수 없는 사용자 | project.file |
| `project.file.upload` | 파일 올리기 | project.file |
| `project.file.uploaded` | 올렸습니다 | project.file |
| `project.file.uploading` | 올리는 중 | project.file |
| `project.file.uploadInput` | 올릴 파일 선택 | project.file |
| `project.file.uploadsAria` | 올리기 진행 상황 | project.file |
| `project.file.uploadsNote` | 올리는 중에 이 화면을 떠나면 남은 파일은 올라가지 않습니다. | project.file |
| `project.file.waiting` | 대기 중 | project.file |
| `project.gate.approver` | 승인 역할 | project.gate |
| `project.gate.featureOff` | 산출물·게이트 기능을 쓰지 않는 프로젝트입니다. | project.gate |
| `project.gate.gateStatus` | 게이트 | project.gate |
| `project.gate.loadFailed` | 게이트 승인 역할을 불러오지 못했습니다. | project.gate |
| `project.gate.loading` | 단계를 불러오는 중입니다 | project.gate |
| `project.gate.none` | 미지정 | project.gate |
| `project.gate.noOptions` | 산출물 승인 권한이 있는 역할이 없습니다 | project.gate |
| `project.gate.noPhases` | 단계가 없는 프로젝트라 게이트 승인을 쓰지 않습니다. | project.gate |
| `project.gate.notSet` | 승인 역할이 아직 없습니다. 역할을 정하면 단계별 승인 상태가 여기에 보입니다. | project.gate |
| `project.gate.passed` | 통과 | project.gate |
| `project.gate.pending` | 검수 전 | project.gate |
| `project.gate.phase` | 단계 | project.gate |
| `project.gate.rejected` | 반려 | project.gate |
| `project.gate.retry` | 다시 시도 | project.gate |
| `project.gate.save` | 저장 | project.gate |
| `project.gate.saved` | 모든 단계의 승인 역할을 {actor}(으)로 바꿨습니다. | project.gate |
| `project.gate.saving` | 저장 중 | project.gate |
| `project.list.allDepartments` | 부서 전체 | project.list |
| `project.list.allPms` | PM 전체 | project.list |
| `project.list.allStatuses` | 상태 전체 | project.list |
| `project.list.archiveOnly` | 보관 프로젝트 | project.list |
| `project.list.colDepartment` | 주관 부서 | project.list |
| `project.list.colNameCode` | 프로젝트명 · 코드 | project.list |
| `project.list.colPeriod` | 기간 | project.list |
| `project.list.colPm` | PM | project.list |
| `project.list.colProgress` | 진척률 | project.list |
| `project.list.colStage` | 현재 단계 | project.list |
| `project.list.colStatus` | 상태 | project.list |
| `project.list.emptyAdminDescription` | 시스템 관리자 역할로는 프로젝트 데이터에 접근할 수 없습니다. 프로젝트 멤버로 참여한 계정으로 확인해 주세요. | project.list |
| `project.list.emptyMineCreateDescription` | 프로젝트 멤버로 추가되면 이곳에 표시됩니다. 새 프로젝트를 직접 만들 수도 있습니다. | project.list |
| `project.list.emptyMineDescription` | 프로젝트 멤버로 추가되면 이곳에 표시됩니다. | project.list |
| `project.list.emptyMineExecDescription` | 본인 부서와 하위 부서가 주관하는 프로젝트가 이곳에 표시됩니다. | project.list |
| `project.list.emptyMineExecTitle` | 담당 부서의 프로젝트가 없습니다 | project.list |
| `project.list.emptyMineTitle` | 참여 중인 프로젝트가 없습니다 | project.list |
| `project.list.emptyTitle` | 볼 수 있는 프로젝트가 없습니다 | project.list |
| `project.list.emptyUserDescription` | 참여 중이거나 공개 범위에 포함된 프로젝트가 여기에 표시됩니다. 새 프로젝트를 직접 만들 수도 있습니다. | project.list |
| `project.list.focusGroupLabel` | 요약 필터 | project.list |
| `project.list.footerCount` | 총 {total}건 중 {shown}건 표시 | project.list |
| `project.list.footerRowHint` | 행을 클릭하면 프로젝트 개요로 이동합니다 | project.list |
| `project.list.hintDone` | 이행까지 종료된 프로젝트 | project.list |
| `project.list.hintOngoing` | 완료 전 프로젝트 | project.list |
| `project.list.hintRisk` | 마일스톤 목표일 경과·7일 안, 종료일 경과 | project.list |
| `project.list.noMatchDescription` | 검색어나 필터 조건을 변경해 다시 시도해 주세요. | project.list |
| `project.list.noMatchTitle` | 검색 결과가 없습니다 | project.list |
| `project.list.progressFormulaNote` | 진척률은 WBS 최하위 업무의 예상 작업량 가중 평균입니다 | project.list |
| `project.list.reasonEndOverdue` | 종료일 {days}일 지남 | project.list |
| `project.list.reasonMilestoneOverdue` | {milestone} 목표일 {days}일 지남 | project.list |
| `project.list.reasonMilestoneSoon` | {milestone} 목표일 {days}일 남음 | project.list |
| `project.list.reasonMilestoneToday` | {milestone} 목표일 오늘 | project.list |
| `project.list.scopeAll` | 볼 수 있는 전체 | project.list |
| `project.list.scopeLabel` | 보는 범위 | project.list |
| `project.list.scopeMine` | 내 프로젝트 | project.list |
| `project.list.scopeMineExec` | 담당 부서 프로젝트 | project.list |
| `project.list.searchPlaceholder` | 프로젝트명, 코드, 부서로 검색 | project.list |
| `project.list.showAll` | 볼 수 있는 전체 보기 | project.list |
| `project.list.sortLabel` | 정렬 | project.list |
| `project.list.stageNone` | 단계 없음 | project.list |
| `project.list.stageUnknownHint` | 상세 화면에서 단계를 불러오면 표시됩니다 | project.list |
| `project.load.loadDetailFailed` | 프로젝트를 불러오지 못했습니다 | project.load |
| `project.load.loading` | 프로젝트를 불러오는 중입니다 | project.load |
| `project.load.loadListFailed` | 프로젝트 목록을 불러오지 못했습니다 | project.load |
| `project.load.notFoundDescription` | 삭제되었거나 공개 범위에서 제외된 프로젝트입니다. 프로젝트 목록에서 다시 확인해 주세요. | project.load |
| `project.load.notFoundTitle` | 프로젝트를 찾을 수 없거나 접근 권한이 없습니다 | project.load |
| `project.load.retry` | 다시 시도 | project.load |
| `project.load.staleDetailBanner` | 최신 프로젝트 정보를 불러오지 못해 마지막으로 받은 내용을 보여주고 있습니다. {message} | project.load |
| `project.member.actor.customerLiaison` | 고객 담당자 | project.member.actor |
| `project.member.actor.deptStaff` | 부서 담당자 | project.member.actor |
| `project.member.alreadyMember` | 이미 프로젝트 멤버인 사용자가 있어 아무도 초대하지 않았습니다. 멤버 목록을 다시 불러왔으니 확인 후 다시 시도해 주세요. | project.member |
| `project.member.assignedTasks` | 담당 업무 {count}건 | project.member |
| `project.member.cancel` | 취소 | project.member |
| `project.member.change.invited` | 초대 | project.member.change |
| `project.member.change.pmAdded` | PM 추가 | project.member.change |
| `project.member.change.pmDelegated` | PM 위임(이전 기록) | project.member.change |
| `project.member.change.pmReassigned` | PM 재지정(관리자) | project.member.change |
| `project.member.change.pmReleased` | PM 해제 | project.member.change |
| `project.member.change.removed` | 제외 | project.member.change |
| `project.member.change.roleChanged` | 역할 변경 | project.member.change |
| `project.member.confirmChange` | 변경 | project.member |
| `project.member.confirmRemove` | 제외 | project.member |
| `project.member.confirmRemoveBody` | {name}을(를) 프로젝트 멤버에서 제외합니다. 제외한 기록은 변경 이력에 남습니다. | project.member |
| `project.member.confirmRemoveTitle` | 멤버에서 제외하시겠습니까? | project.member |
| `project.member.confirmRoleBody` | 변경: {before} → {after} | project.member |
| `project.member.confirmRoleGuide` | {name}님이 맡을 역할을 모두 고르세요. 여러 역할을 함께 맡을 수 있습니다. | project.member |
| `project.member.confirmRoleTitle` | 역할 변경 | project.member |
| `project.member.empty` | 아직 멤버가 없습니다 | project.member |
| `project.member.hasTasks` | 담당 중인 업무가 있어 제외할 수 없습니다. 아래 업무를 다른 멤버에게 먼저 재배정해 주세요. | project.member |
| `project.member.historyBy` | 처리: {name} | project.member |
| `project.member.historyDescription` | 초대·역할 변경·PM 추가·해제·재지정·제외를 최신순으로 보여 줍니다. | project.member |
| `project.member.historyEmpty` | 아직 멤버 변경 이력이 없습니다 | project.member |
| `project.member.historyFailed` | 변경 이력을 불러오지 못했습니다 | project.member |
| `project.member.historyLoading` | 변경 이력을 불러오는 중입니다 | project.member |
| `project.member.historySubRoles` | 함께 맡은 역할 변경 | project.member |
| `project.member.historyTitle` | 멤버·역할 변경 이력 | project.member |
| `project.member.invited` | {count}명을 초대했습니다. | project.member |
| `project.member.inviteEmpty` | 아직 고른 사용자가 없습니다. | project.member |
| `project.member.inviteHint` | 이름으로 찾아 추가하고 각자 역할을 하나 이상 고른 뒤 한 번에 초대합니다. 역할은 프로젝트에 지정한 액터 중 PM을 뺀 것에서 고릅니다. PM은 초대한 뒤 역할 변경으로 추가합니다. | project.member |
| `project.member.inviteLimit` | 한 번에 최대 {max}명까지 초대할 수 있습니다. | project.member |
| `project.member.inviteNeedActor` | PM 외 액터가 지정되어 있지 않아 초대할 수 없습니다. | project.member |
| `project.member.inviteRejected` | 초대할 수 없는 사용자이거나 고를 수 없는 역할이 있어 아무도 초대하지 않았습니다. | project.member |
| `project.member.inviteRemove` | {name}을(를) 초대 목록에서 빼기 | project.member |
| `project.member.inviteRole` | {name} 초대 역할 | project.member |
| `project.member.inviteSearch` | 초대할 사용자 찾기 | project.member |
| `project.member.inviteSubmit` | {count}명 초대 | project.member |
| `project.member.inviting` | 초대 중 | project.member |
| `project.member.lastPm` | 프로젝트에는 PM이 1명 이상 있어야 해서 마지막 PM은 해제하거나 제외할 수 없습니다. 다른 멤버를 먼저 PM으로 추가해 주세요. | project.member |
| `project.member.lastPmHint` | 마지막 PM은 PM을 해제하거나 제외할 수 없습니다. 다른 멤버를 먼저 PM으로 추가해 주세요. | project.member |
| `project.member.loadFailed` | 멤버 목록을 불러오지 못했습니다 | project.member |
| `project.member.loading` | 멤버를 불러오는 중입니다 | project.member |
| `project.member.loadingMore` | 더 불러오는 중 | project.member |
| `project.member.loadMore` | 더 보기 | project.member |
| `project.member.me` | 나 | project.member |
| `project.member.memberGone` | 이미 제외되었거나 없는 멤버입니다. 목록을 다시 불러왔습니다. | project.member |
| `project.member.noActor` | 없음 | project.member |
| `project.member.pmAddNote` | PM으로 추가합니다. PM이 되면 멤버·단계·업무를 편집할 수 있습니다. | project.member |
| `project.member.pmCount` | PM {count}명 | project.member |
| `project.member.pmGuide` | PM 추가·해제는 아래 멤버 목록에서 '역할 변경'을 눌러 PM을 켜거나 꺼서 합니다. PM은 1명 이상 남아야 합니다. 활성 PM이 모두 없어진 프로젝트는 시스템 관리자가 PM을 재지정합니다. | project.member |
| `project.member.pmGuideReadOnly` | PM 추가·해제는 현재 PM만 할 수 있습니다. 활성 PM이 모두 없어진 프로젝트는 시스템 관리자가 PM을 재지정합니다. | project.member |
| `project.member.pmOnly` | PM 권한이 없어 처리하지 못했습니다. 다른 PM이 먼저 역할을 바꿨을 수 있어 목록을 다시 불러왔습니다. | project.member |
| `project.member.pmReleaseNote` | PM을 해제합니다. 이 멤버는 PM만 할 수 있는 일을 더 이상 할 수 없습니다. | project.member |
| `project.member.pmReleaseSelfNote` | 본인의 PM을 해제하면 이 프로젝트의 PM 권한이 바로 사라집니다. | project.member |
| `project.member.pmTargetRejected` | 이 멤버는 PM으로 지정할 수 없습니다. 비활성 계정인지 확인해 주세요. | project.member |
| `project.member.readOnly` | 읽기 전용 · 역할 변경과 제외는 PM만 할 수 있습니다 | project.member |
| `project.member.remove` | 제외 | project.member |
| `project.member.removeAria` | {name}을(를) 멤버에서 제외 | project.member |
| `project.member.removeConflict` | 마지막 PM은 제외할 수 없습니다. 다른 PM을 먼저 추가해 주세요. | project.member |
| `project.member.removed` | {name}을(를) 멤버에서 제외했습니다. | project.member |
| `project.member.retry` | 다시 시도 | project.member |
| `project.member.roleChanged` | {name}의 역할을 {after}(으)로 바꿨습니다. | project.member |
| `project.member.roleEdit` | 역할 변경 | project.member |
| `project.member.roleEditAria` | {name}의 역할 변경 | project.member |
| `project.member.roleRejected` | 선택한 역할로 바꿀 수 없습니다. 프로젝트에 지정한 액터인지 확인해 주세요. | project.member |
| `project.member.roleRequired` | 역할을 하나 이상 골라 주세요. | project.member |
| `project.member.roleSelect` | {name}의 역할 | project.member |
| `project.member.submitting` | 처리 중 | project.member |
| `project.member.title` | 현재 멤버 ({count}명) | project.member |
| `project.member.unknownName` | (이름 없음) | project.member |
| `project.permissionLock.gateApprover` | 게이트 승인 역할이라 바꿀 수 없습니다 | project.permissionLock |
| `project.permissionLock.pmOnly` | PM만 할 수 있는 작업입니다 | project.permissionLock |
| `project.permissionLock.pmRequired` | PM 필수 권한이라 바꿀 수 없습니다 | project.permissionLock |
| `project.permissionLock.selfApproval` | PM은 산출물을 승인할 수 없습니다 | project.permissionLock |
| `project.permissionScope.all` | 전체 | project.permissionScope |
| `project.permissionScope.none` | 없음 | project.permissionScope |
| `project.permissionScope.own` | 본인 | project.permissionScope |
| `project.settings.approverNoAutoAssign` | · 승인 역할을 맡아도 업무 담당자로 자동 배정되지 않습니다. | project.settings |
| `project.settings.approverRoleDesc` | · 게이트 승인 역할: 이 역할을 맡은 멤버가 산출물을 검수 (승인 요청에 표시) | project.settings |
| `project.settings.assigneeRoleDesc` | · 업무 담당자: 업무를 수행하는 사람 (내 업무·업무 목록에 표시) | project.settings |
| `project.settings.assigneeVsApproverTitle` | 업무 담당자와 승인자는 다릅니다 | project.settings |
| `project.settings.badgeCurrentPm` | 현재 PM | project.settings |
| `project.settings.badgeNoPermission` | 권한 없음 | project.settings |
| `project.settings.delegateModalDescription` | 위임이 완료되면 프로젝트의 PM 표시와 PM 권한이 함께 바뀝니다. | project.settings |
| `project.settings.delegateModalTitle` | PM을 위임하시겠습니까? | project.settings |
| `project.settings.deleteBlocked` | 완료되지 않은 업무가 있어 삭제할 수 없습니다. 업무를 완료하거나 취소한 뒤 다시 시도해 주세요. | project.settings |
| `project.settings.deleteButton` | 프로젝트 삭제 | project.settings |
| `project.settings.deleteConfirm` | 삭제 | project.settings |
| `project.settings.deleteFailed` | 프로젝트를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요. | project.settings |
| `project.settings.deleteGuide` | PM만 삭제할 수 있습니다. 삭제하면 목록과 상세에서 사라지고 다시 열 수 없으며, 완료되지 않은 업무가 있으면 삭제할 수 없습니다. | project.settings |
| `project.settings.deleteModalDescription` | 삭제한 프로젝트는 복원할 수 없습니다. 삭제 기록은 감사 로그에 남습니다. | project.settings |
| `project.settings.deleteModalTitle` | 프로젝트를 삭제하시겠습니까? | project.settings |
| `project.settings.deleteSectionTitle` | 프로젝트 삭제 | project.settings |
| `project.settings.description` | 멤버와 역할, 게이트 승인 역할, 역할별 권한을 관리합니다. | project.settings |
| `project.settings.gateSectionTitle` | 게이트 승인 역할 · 승인 상태 | project.settings |
| `project.settings.inviteTitle` | 멤버 초대 | project.settings |
| `project.settings.newPm` | 새 PM | project.settings |
| `project.settings.noPmCandidates` | 위임할 수 있는 다른 활성 멤버가 없습니다. PM이 아닌 프로젝트 멤버만 위임 대상이 될 수 있습니다. | project.settings |
| `project.settings.notFoundDescription` | 삭제되었거나 접근 권한이 없는 프로젝트입니다. 프로젝트 목록에서 다시 확인해 주세요. | project.settings |
| `project.settings.notFoundTitle` | 프로젝트를 찾을 수 없습니다 | project.settings |
| `project.settings.pmCannotBeApprover` | PM은 산출물을 승인할 수 없습니다. | project.settings |
| `project.settings.pmCardTitle` | 프로젝트 PM | project.settings |
| `project.settings.pmChangePermissionNote` | PM 변경은 현재 PM 또는 시스템 관리자만 수행할 수 있습니다. | project.settings |
| `project.settings.pmChangeTitle` | PM 변경·위임 | project.settings |
| `project.settings.pmDelegateGuide` | 위임 전에 기존 PM과 새 PM을 확인합니다. 일반 멤버는 PM을 변경할 수 없습니다. | project.settings |
| `project.settings.pmOnlyInvite` | 멤버 초대는 프로젝트 PM만 할 수 있습니다. | project.settings |
| `project.settings.previousPm` | 기존 PM | project.settings |
| `project.settings.readOnlyPmOnly` | 읽기 전용 · 설정 변경은 PM만 가능 | project.settings |
| `project.settings.selectNewPm` | 새 PM 선택 | project.settings |
| `project.settings.selectNewPmRequired` | 새 PM으로 위임할 멤버를 선택해 주세요. | project.settings |
| `project.settings.serverMembers` | 서버 멤버 목록 기준 | project.settings |
| `project.settings.title` | 멤버·설정 | project.settings |
| `project.settingsEdit.actorRequired` | 필수 | project.settingsEdit |
| `project.settingsEdit.actorsTitle` | 액터 | project.settingsEdit |
| `project.settingsEdit.basicInfoTitle` | 기본 정보 | project.settingsEdit |
| `project.settingsEdit.endDate` | 종료일 | project.settingsEdit |
| `project.settingsEdit.featureNeedsPhases` | 단계가 있어야 사용할 수 있습니다 | project.settingsEdit |
| `project.settingsEdit.featureRemoveNote` | 기능을 끄면 기존 데이터는 지워지지 않습니다. | project.settingsEdit |
| `project.settingsEdit.featuresTitle` | 기능 모듈 | project.settingsEdit |
| `project.settingsEdit.loadFailed` | 설정을 불러오지 못했습니다 | project.settingsEdit |
| `project.settingsEdit.loading` | 설정을 불러오는 중입니다 | project.settingsEdit |
| `project.settingsEdit.methodologyLocked` | 업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다. 업무를 모두 지운 뒤 다시 시도해 주세요. | project.settingsEdit |
| `project.settingsEdit.methodologyNote` | 업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다. | project.settingsEdit |
| `project.settingsEdit.methodologyTitle` | 운영 방식 | project.settingsEdit |
| `project.settingsEdit.methodologyUnavailable` | 준비 중 | project.settingsEdit |
| `project.settingsEdit.noChange` | 바뀐 항목이 없습니다 | project.settingsEdit |
| `project.settingsEdit.periodOptional` | 기간은 비워 둘 수 있습니다 | project.settingsEdit |
| `project.settingsEdit.readOnlyNote` | 읽기 전용 · 설정 변경은 PM만 할 수 있습니다 | project.settingsEdit |
| `project.settingsEdit.retry` | 다시 시도 | project.settingsEdit |
| `project.settingsEdit.save` | 변경 저장 | project.settingsEdit |
| `project.settingsEdit.saved` | 설정을 저장했습니다 | project.settingsEdit |
| `project.settingsEdit.saving` | 저장 중 | project.settingsEdit |
| `project.settingsEdit.startAfterEnd` | 시작일은 종료일보다 늦을 수 없습니다. | project.settingsEdit |
| `project.settingsEdit.startDate` | 시작일 | project.settingsEdit |
| `project.settingsEdit.title` | 프로젝트 설정 | project.settingsEdit |
| `project.settingsEdit.visibility` | 공개 범위 | project.settingsEdit |
| `project.settingsHistory.by` | 처리자 {name} | project.settingsHistory |
| `project.settingsHistory.description` | 기본 정보·운영 방식·액터·기능·게이트 승인 역할 변경 전후 값과 처리자, 일시를 보여 줍니다. | project.settingsHistory |
| `project.settingsHistory.empty` | 아직 설정 변경 이력이 없습니다 | project.settingsHistory |
| `project.settingsHistory.failed` | 설정 변경 이력을 불러오지 못했습니다 | project.settingsHistory |
| `project.settingsHistory.loading` | 이력을 불러오는 중입니다 | project.settingsHistory |
| `project.settingsHistory.loadingMore` | 불러오는 중 | project.settingsHistory |
| `project.settingsHistory.loadMore` | 더 보기 | project.settingsHistory |
| `project.settingsHistory.noValue` | 없음 | project.settingsHistory |
| `project.settingsHistory.personApprover` | 사람으로 지정(이전 방식) | project.settingsHistory |
| `project.settingsHistory.retry` | 다시 시도 | project.settingsHistory |
| `project.settingsHistory.title` | 설정 변경 이력 | project.settingsHistory |
| `project.settingsHistory.unknownName` | 알 수 없음 | project.settingsHistory |
| `project.template.empty` | 빈 템플릿 | project.template |
| `project.template.itProject` | IT 프로젝트 템플릿 | project.template |
| `project.templateDesc.empty` | 단계와 기능을 비워두고, 필요한 것만 직접 추가해요. | project.templateDesc |
| `project.templateDesc.itProject` | 분석·설계·개발·테스트·이행의 5단계로 시작해요. | project.templateDesc |
| `project.userSearch.empty` | '{keyword}'(으)로 초대할 수 있는 사용자를 찾지 못했습니다. | project.userSearch |
| `project.userSearch.failed` | 사용자를 찾지 못했습니다. | project.userSearch |
| `project.userSearch.limitNote` | 최대 20명까지 보여 줍니다. 이름을 더 입력해 좁혀 주세요. | project.userSearch |
| `project.userSearch.loading` | 찾는 중입니다 | project.userSearch |
| `project.userSearch.noDepartment` | 부서 없음 | project.userSearch |
| `project.userSearch.placeholder` | 이름으로 찾기 (2자 이상) | project.userSearch |
| `project.userSearch.resultCount` | {count}명을 찾았습니다. | project.userSearch |
| `project.userSearch.tooShort` | 이름을 2자 이상 입력하면 찾습니다. | project.userSearch |
| `report.editor.aiDraftBadge` | AI 초안 | report.editor |
| `report.editor.bodyLabel` | 보고서 본문(Markdown) | report.editor |
| `report.editor.bodyRequired` | 본문을 입력해 주세요. 최대 {max}자입니다. | report.editor |
| `report.editor.cancel` | 취소 | report.editor |
| `report.editor.charCount` | {count} / {max}자 | report.editor |
| `report.editor.clickToEdit` | 제목이나 내용을 클릭하여 바로 수정 | report.editor |
| `report.editor.confirmCancelBody` | 저장하지 않은 내용은 사라집니다. | report.editor |
| `report.editor.confirmCancelTitle` | 수정한 내용을 취소할까요? | report.editor |
| `report.editor.confirmDiscardDraft` | 생성한 초안을 저장하지 않고 닫을까요? | report.editor |
| `report.editor.conflict` | 다른 곳에서 먼저 수정했습니다. 최신 내용을 확인한 뒤 다시 저장해 주세요. | report.editor |
| `report.editor.discard` | 취소하기 | report.editor |
| `report.editor.doneEditing` | 미리보기 | report.editor |
| `report.editor.doneSubtitle` | AI 생성 완료 | report.editor |
| `report.editor.editBody` | 본문 수정 | report.editor |
| `report.editor.editSubtitle` | 보고서 수정 | report.editor |
| `report.editor.expired` | 보고서를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다. | report.editor |
| `report.editor.footerHint` | 변경한 내용은 저장 시 반영됩니다. | report.editor |
| `report.editor.generatedBadge` | 생성된 보고서 | report.editor |
| `report.editor.generatingHint` | 선택한 자료 양에 따라 시간이 걸릴 수 있습니다. | report.editor |
| `report.editor.generatingTitle` | AI가 보고서를 작성하고 있어요 | report.editor |
| `report.editor.keepEditing` | 계속 수정 | report.editor |
| `report.editor.loadFailed` | 보고서를 불러오지 못했습니다. | report.editor |
| `report.editor.loading` | 보고서를 불러오는 중입니다 | report.editor |
| `report.editor.personalWarning` | 개인 노트에서 반영된 내용을 확인하세요. 저장하면 프로젝트 구성원이 보고서를 열람할 수 있습니다. | report.editor |
| `report.editor.rankedNote` | AI가 근거를 검증하지 못한 항목은 원문으로 보완했습니다. | report.editor |
| `report.editor.save` | 보고서 저장 | report.editor |
| `report.editor.saved` | 보고서를 저장했습니다. | report.editor |
| `report.editor.saveFailed` | 보고서를 저장하지 못했습니다. | report.editor |
| `report.editor.saving` | 저장 중… | report.editor |
| `report.editor.stepActive` | 진행 중 | report.editor |
| `report.editor.stepAnalyze` | 내용 분석 · 분류 | report.editor |
| `report.editor.stepCollect` | 참조 자료 수집 | report.editor |
| `report.editor.stepDone` | 완료 | report.editor |
| `report.editor.stepDraft` | 보고서 초안 작성 | report.editor |
| `report.editor.stepWaiting` | 대기 | report.editor |
| `report.editor.titleLabel` | 보고서 제목 | report.editor |
| `report.editor.titleRequired` | 제목을 입력해 주세요. 최대 {max}자입니다. | report.editor |
| `report.generator.aiFailed` | AI가 초안을 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요. | report.generator |
| `report.generator.aiTimeout` | 초안 생성 시간이 초과되었습니다. 자료 수를 줄여 다시 시도해 주세요. | report.generator |
| `report.generator.clearAll` | 표시된 자료 해제 | report.generator |
| `report.generator.conflict` | 생성하는 동안 선택한 자료가 바뀌었습니다. 목록을 다시 불러왔습니다. | report.generator |
| `report.generator.emptyGroup` | 이 기간에 #{tag} 태그가 붙은 노트가 없습니다. | report.generator |
| `report.generator.forbidden` | 이 프로젝트에서 보고서를 만들 권한이 없습니다. | report.generator |
| `report.generator.generate` | AI로 생성 | report.generator |
| `report.generator.generating` | 생성 중… | report.generator |
| `report.generator.groupCount` | {count}건 | report.generator |
| `report.generator.hint` | 프로젝트 노트가 기본 선택됩니다. 내 개인 노트는 필요한 경우 별도로 선택하세요. | report.generator |
| `report.generator.invalid` | 선택한 기간이나 자료를 확인해 주세요. 내용이 너무 길면 자료 수를 줄여 주세요. | report.generator |
| `report.generator.nextWeek` | 다음 주 | report.generator |
| `report.generator.noteNotFound` | 선택한 노트 중 읽을 수 없거나 바뀐 노트가 있습니다. 목록을 다시 불러왔습니다. | report.generator |
| `report.generator.period` | 보고 기간 | report.generator |
| `report.generator.periodPending` | 자료를 선택하면 기간이 정해집니다 | report.generator |
| `report.generator.periodValue` | {start} ~ {end} | report.generator |
| `report.generator.personalBadge` | 나만 보기 | report.generator |
| `report.generator.personalGroup` | 내 개인 노트 | report.generator |
| `report.generator.prevWeek` | 이전 주 | report.generator |
| `report.generator.projectBadge` | 프로젝트 공유 | report.generator |
| `report.generator.projectGroup` | 프로젝트 노트 | report.generator |
| `report.generator.retry` | 다시 시도 | report.generator |
| `report.generator.riskIncluded` | AI 리스크 분석 · {start} ~ {end} | report.generator |
| `report.generator.selectAll` | 표시된 자료 전체 선택 | report.generator |
| `report.generator.selectedCount` | {selected} / {total}건 선택 | report.generator |
| `report.generator.selectSome` | 참조 자료를 1건 이상 선택해 주세요. | report.generator |
| `report.generator.sourceMeta` | {date} · {author} | report.generator |
| `report.generator.sources` | 참조 자료 | report.generator |
| `report.generator.sourcesFailed` | 참조 자료를 불러오지 못했습니다. | report.generator |
| `report.generator.sourcesLoading` | 참조 자료를 불러오는 중입니다 | report.generator |
| `report.generator.sourceTag` | 참조 태그: #{tag} | report.generator |
| `report.generator.tagHint` | 노트에 #{tag} 태그를 붙이면 여기에 나타납니다. | report.generator |
| `report.generator.thisWeek` | 금주로 | report.generator |
| `report.generator.tooMany` | 참조 자료는 최대 {max}건까지 선택할 수 있습니다. | report.generator |
| `report.kind.MEETING` | 회의록 | report.kind |
| `report.kind.MEETING_hint` | 회의 내용 · 결정 사항 · 후속 조치 | report.kind |
| `report.kind.MEETING_period` | 선택한 회의 기록의 최초 작성일부터 마지막 작성일까지 | report.kind |
| `report.kind.PROGRESS` | 진행 보고서 | report.kind |
| `report.kind.PROGRESS_hint` | 프로젝트 누적 진행 현황 및 주요 이슈 | report.kind |
| `report.kind.PROGRESS_period` | 선택 자료의 최초 작성일부터 오늘까지 | report.kind |
| `report.kind.RISK` | AI 리스크 분석 보고서 | report.kind |
| `report.kind.RISK_hint` | 일정 지연 · 업무 과부하 · 일정 영향도 | report.kind |
| `report.kind.WEEKLY` | 주간 보고서 | report.kind |
| `report.kind.WEEKLY_hint` | 주간 실적 및 다음 주 계획 | report.kind |
| `report.kind.WEEKLY_period` | 선택한 주의 월요일부터 일요일까지 | report.kind |
| `report.list.allKinds` | 전체 유형 | report.list |
| `report.list.archived` | 보관된 프로젝트는 읽기 전용입니다. | report.list |
| `report.list.close` | 닫기 | report.list |
| `report.list.colAuthor` | 작성자 | report.list |
| `report.list.colManage` | 관리 | report.list |
| `report.list.colNote` | 노트 반영 | report.list |
| `report.list.colPeriod` | 보고 기간 | report.list |
| `report.list.colReport` | 보고서 | report.list |
| `report.list.colSaved` | 저장일시 | report.list |
| `report.list.conflict` | 다른 곳에서 먼저 수정했습니다. 목록을 다시 불러왔습니다. | report.list |
| `report.list.copied` | 프로젝트 노트에 반영했습니다. | report.list |
| `report.list.copyToNote` | 노트에 반영 | report.list |
| `report.list.count` | {count}건 | report.list |
| `report.list.delete` | 삭제 | report.list |
| `report.list.deleteBody` | 이미 반영된 프로젝트 노트는 삭제하지 않고 보존합니다. | report.list |
| `report.list.deleteConfirm` | 삭제 | report.list |
| `report.list.deleted` | 보고서를 삭제했습니다. | report.list |
| `report.list.deleteFailed` | 보고서를 삭제하지 못했습니다. | report.list |
| `report.list.deleteTitle` | 보고서를 삭제할까요? | report.list |
| `report.list.downloadFailed` | 파일을 내려받지 못했습니다. | report.list |
| `report.list.downloadMarkdown` | Markdown 다운로드 | report.list |
| `report.list.downloadPdf` | PDF 다운로드 | report.list |
| `report.list.edit` | 수정 | report.list |
| `report.list.empty` | 저장된 보고서가 없습니다. | report.list |
| `report.list.emptySearch` | 조건에 맞는 보고서가 없습니다. | report.list |
| `report.list.footer` | 전체 {total}건 · {from}–{to}건 표시 | report.list |
| `report.list.footerUnknown` | {from}–{to}건 표시 | report.list |
| `report.list.kindLabel` | 보고서 유형 | report.list |
| `report.list.latest` | 최신 저장순 | report.list |
| `report.list.loadFailed` | 저장된 보고서를 불러오지 못했습니다. | report.list |
| `report.list.loading` | 저장된 보고서를 불러오는 중입니다 | report.list |
| `report.list.more` | {title} 더보기 | report.list |
| `report.list.network` | 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요. | report.list |
| `report.list.nextPage` | 다음 쪽 | report.list |
| `report.list.noFolder` | 반영할 프로젝트 노트 폴더가 없습니다. 노트 화면에서 폴더를 확인해 주세요. | report.list |
| `report.list.noteDone` | 반영 완료 | report.list |
| `report.list.noteFailed` | 프로젝트 노트에 반영하지 못했습니다. | report.list |
| `report.list.noteForbidden` | 프로젝트 노트를 편집할 권한이 없습니다. | report.list |
| `report.list.noteNone` | 미반영 | report.list |
| `report.list.noteOutdated` | 변경 미반영 | report.list |
| `report.list.oldest` | 오래된 저장순 | report.list |
| `report.list.open` | 열기 | report.list |
| `report.list.openNote` | 연결 노트 보기 | report.list |
| `report.list.pageLabel` | {page}쪽 | report.list |
| `report.list.pageSize` | {size}개씩 보기 | report.list |
| `report.list.pagination` | 쪽 이동 | report.list |
| `report.list.pdfForbidden` | 리스크 분석 보고서는 리스크 상세를 볼 수 있는 내부 사용자만 열 수 있습니다. | report.list |
| `report.list.previewFrame` | 리스크 분석 보고서 PDF | report.list |
| `report.list.prevPage` | 이전 쪽 | report.list |
| `report.list.print` | PDF 저장 / 인쇄 | report.list |
| `report.list.printFailed` | 인쇄 창을 열지 못했습니다. 브라우저의 팝업 차단을 확인해 주세요. | report.list |
| `report.list.reset` | 초기화 | report.list |
| `report.list.resyncBody` | 보고서의 현재 제목과 본문으로 연결된 프로젝트 노트를 덮어씁니다. | report.list |
| `report.list.resynced` | 연결 노트를 다시 반영했습니다. | report.list |
| `report.list.resyncNote` | 노트 다시 반영 | report.list |
| `report.list.resyncTitle` | 연결 노트를 다시 반영할까요? | report.list |
| `report.list.retry` | 다시 시도 | report.list |
| `report.list.search` | 검색 | report.list |
| `report.list.searchLabel` | 보고서 제목 | report.list |
| `report.list.searchPlaceholder` | 보고서 제목 검색 | report.list |
| `report.list.serverError` | 서버 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요. | report.list |
| `report.list.sortLabel` | 정렬 | report.list |
| `report.list.timeout` | 응답 시간이 초과되었습니다. 잠시 뒤 다시 시도해 주세요. | report.list |
| `report.list.title` | 저장된 보고서 | report.list |
| `report.list.unknown` | 요청을 처리하지 못했습니다. | report.list |
| `report.list.unknownAuthor` | 알 수 없음 | report.list |
| `report.list.viewNote` | 노트 보기 | report.list |
| `report.page.archived` | 보관된 프로젝트는 읽기 전용이라 보고서를 만들거나 고칠 수 없습니다. | report.page |
| `report.page.description` | 내 개인 노트, 프로젝트 노트 및 분석 결과를 바탕으로 보고서를 작성합니다. | report.page |
| `report.page.kindGroup` | 보고서 종류 | report.page |
| `report.page.noteOff` | 이 프로젝트는 노트 기능을 쓰지 않아 노트로 보고서를 만들 수 없습니다. | report.page |
| `report.page.riskNoDetail` | AI 리스크 분석 보고서는 리스크 상세를 볼 수 있는 내부 사용자만 이용할 수 있습니다. | report.page |
| `report.page.riskOnlyPm` | AI 리스크 분석 보고서는 프로젝트 PM만 만들 수 있습니다. | report.page |
| `report.page.riskWbsOff` | 이 프로젝트는 업무 계획(WBS) 기능을 쓰지 않아 리스크 분석 보고서를 만들 수 없습니다. | report.page |
| `report.page.title` | 보고서 | report.page |
| `report.risk.asOf` | 분석 기준일 | report.risk |
| `report.risk.created` | 리스크 분석 보고서를 저장했습니다. | report.risk |
| `report.risk.defaultTitle` | AI 리스크 분석 · {start} ~ {end} | report.risk |
| `report.risk.end` | 분석 종료일 | report.risk |
| `report.risk.failed` | 리스크 분석 보고서를 만들지 못했습니다. 저장된 보고서 목록을 확인한 뒤 다시 시도해 주세요. | report.risk |
| `report.risk.generate` | 보고서 생성 | report.risk |
| `report.risk.generating` | 생성 중… | report.risk |
| `report.risk.help` | 기준일: 현재일 자동 적용 · 시작일: 다음 영업일 고정 · 계획 종료일 {projectEnd} · 최대 {max}일 | report.risk |
| `report.risk.helpNoEnd` | 기준일: 현재일 자동 적용 · 시작일: 다음 영업일 고정 · 최대 {max}일 | report.risk |
| `report.risk.invalidPeriod` | 분석 종료일을 확인해 주세요. 시작일 이후, 최대 {max}일, 프로젝트 종료일 이내여야 합니다. | report.risk |
| `report.risk.periodFailed` | 분석 기간을 불러오지 못했습니다. | report.risk |
| `report.risk.periodLoading` | 분석 기간을 확인하는 중입니다 | report.risk |
| `report.risk.pmOnly` | 프로젝트 PM만 리스크 분석 보고서를 만들 수 있습니다. | report.risk |
| `report.risk.progressTitle` | AI 리스크 분석 보고서 | report.risk |
| `report.risk.showSaved` | 기존 분석 보고서 보기 | report.risk |
| `report.risk.snapshotMissing` | 분석 결과를 찾을 수 없습니다. 다시 생성해 주세요. | report.risk |
| `report.risk.start` | 분석 시작일 | report.risk |
| `report.risk.stepAnalyze` | 리스크 분석 실행 | report.risk |
| `report.risk.stepPdf` | PDF 보고서 저장 | report.risk |
| `report.risk.stepPeriod` | 분석 기간 확인 | report.risk |
| `report.risk.workdays` | 영업일 {count}일 | report.risk |
| `risk.brief.cardApiMissing` | AI 리스크 API를 아직 사용할 수 없습니다. | risk.brief |
| `risk.brief.colScore` | 위험 점수 | risk.brief |
| `risk.brief.colSummary` | 위험 요약 | risk.brief |
| `risk.brief.counts` | 지연 {occurred} · 위험 {risk} · 부진 {behind} | risk.brief |
| `risk.brief.endDelay` | 종료 +{days}영업일 | risk.brief |
| `risk.brief.endOnTime` | 종료 일정 내 | risk.brief |
| `risk.brief.failed` | 불러오지 못함 | risk.brief |
| `risk.brief.loading` | … | risk.brief |
| `risk.brief.notAnalyzed` | 미분석 | risk.brief |
| `risk.brief.overloaded` | 과부하 {count}명 | risk.brief |
| `risk.brief.overloadRestricted` | 과부하 조회 제한 | risk.brief |
| `risk.brief.scoreValue` | {value}점 | risk.brief |
| `risk.brief.unavailable` | - | risk.brief |
| `risk.dashboard.actionBehind` | 계획 대비 {gap}%p · 진척률과 남은 공수 확인 | risk.dashboard |
| `risk.dashboard.actionDelayOccurred` | 마감 {days}영업일 경과 · 남은 업무 마무리 | risk.dashboard |
| `risk.dashboard.actionDelayRisk` | 부족 공수 {md}MD 확보 | risk.dashboard |
| `risk.dashboard.actionPredecessor` | 선행 업무에서 전달된 지연 · 후행 일정 확인 | risk.dashboard |
| `risk.dashboard.afterScore` | 대응안 적용 후 | risk.dashboard |
| `risk.dashboard.allAssignees` | 전체 담당자 | risk.dashboard |
| `risk.dashboard.allTasks` | 전체 업무 | risk.dashboard |
| `risk.dashboard.analysisBusinessDate` | 일정 판정 기준일: {date} | risk.dashboard |
| `risk.dashboard.analysisFirstHint` | 업무 일정·담당자·공수를 등록한 뒤 AI 리스크 분석을 실행해 주세요. 최초 실행 시 기준 계획이 확정됩니다. | risk.dashboard |
| `risk.dashboard.analysisInputPending` | 이 분석에는 시뮬레이션 원본 입력이 없습니다. 최신 자동 분석이 완료되면 새로고침해 주세요. | risk.dashboard |
| `risk.dashboard.analysisPmHint` | PM이 AI 리스크 분석을 실행하면 결과를 확인할 수 있습니다. | risk.dashboard |
| `risk.dashboard.analysisQueued` | 최신 업무 데이터로 분석을 요청했습니다. 분석이 완료되면 갱신됩니다. | risk.dashboard |
| `risk.dashboard.analysisRequest` | AI 리스크 분석 실행 | risk.dashboard |
| `risk.dashboard.analysisRequestFailed` | 분석 요청 접수 정보를 확인하지 못했습니다. | risk.dashboard |
| `risk.dashboard.analysisRunning` | 리스크 분석 중… | risk.dashboard |
| `risk.dashboard.analysisTime` | 마지막 분석 시각: {time} (KST) | risk.dashboard |
| `risk.dashboard.analysisUnavailable` | 이 분석에서는 가상 계산을 사용할 수 없습니다. PM에게 최신 분석 실행을 요청하거나 새로고침해 주세요. | risk.dashboard |
| `risk.dashboard.analysisWaitExpired` | 분석이 아직 완료되지 않았습니다. 잠시 후 분석 새로고침으로 확인해 주세요. | risk.dashboard |
| `risk.dashboard.assumptionNote` | 위 값은 가정에 따른 계산 결과이며 실제 완료를 보장하지 않습니다. | risk.dashboard |
| `risk.dashboard.baselineConfirmed` | 기준 계획 {version}을 확정했습니다. 다음 분석부터 반영됩니다. | risk.dashboard |
| `risk.dashboard.baselineConflict` | 다른 사람이 먼저 기준 계획을 바꿨습니다. 새로 불러온 뒤 다시 확정해 주세요. | risk.dashboard |
| `risk.dashboard.baselineFailed` | 기준 계획을 확정하지 못했습니다. | risk.dashboard |
| `risk.dashboard.baselinePmOnly` | 기준 계획은 PM이 확정합니다. | risk.dashboard |
| `risk.dashboard.baselineWaitExpired` | 자동 분석에 시간이 더 필요합니다. 잠시 후 분석 새로고침을 눌러 주세요. | risk.dashboard |
| `risk.dashboard.baselineWaiting` | 기준 계획을 확정했습니다. 새 자동 분석 결과를 기다리고 있습니다. | risk.dashboard |
| `risk.dashboard.causeNone` | 지연 없음 | risk.dashboard |
| `risk.dashboard.causePredecessor` | 앞 업무로 인한 지연 | risk.dashboard |
| `risk.dashboard.causeSelf` | 해당 업무에서 추가 지연 | risk.dashboard |
| `risk.dashboard.causeTitle` | 예상 지연 원인 | risk.dashboard |
| `risk.dashboard.changesPending` | 변경 사항 조회 API가 준비되면 직전 분석 이후 바뀐 내용을 보여 줍니다. | risk.dashboard |
| `risk.dashboard.changesTitle` | 최근 프로젝트 변경 사항 | risk.dashboard |
| `risk.dashboard.close` | 닫기 | risk.dashboard |
| `risk.dashboard.colAfterEnd` | 예상 종료일 | risk.dashboard |
| `risk.dashboard.colAfterScore` | 적용 후 점수 | risk.dashboard |
| `risk.dashboard.colAssignee` | 담당자 | risk.dashboard |
| `risk.dashboard.colAvailable` | W02 가용 | risk.dashboard |
| `risk.dashboard.colCause` | 지연 원인 | risk.dashboard |
| `risk.dashboard.colCreatedAt` | 저장일 | risk.dashboard |
| `risk.dashboard.colDelay` | I03 예상 지연 | risk.dashboard |
| `risk.dashboard.colEndOver` | I12 종료 초과 | risk.dashboard |
| `risk.dashboard.colExcess` | W03 차이 | risk.dashboard |
| `risk.dashboard.colExpected` | 예상일 | risk.dashboard |
| `risk.dashboard.colGap` | D05 차이 | risk.dashboard |
| `risk.dashboard.colInherited` | I05 전달 지연 | risk.dashboard |
| `risk.dashboard.colJudgment` | 판정 | risk.dashboard |
| `risk.dashboard.colLoad` | W04 부하율 | risk.dashboard |
| `risk.dashboard.colMilestone` | 마일스톤 | risk.dashboard |
| `risk.dashboard.colMilestones` | I07 마일스톤 | risk.dashboard |
| `risk.dashboard.colOverdue` | D11 경과 | risk.dashboard |
| `risk.dashboard.colOwn` | I14 추가 지연 | risk.dashboard |
| `risk.dashboard.colPlannedEnd` | 계획 마감 | risk.dashboard |
| `risk.dashboard.colProgress` | 실제 / 계획 진척률 | risk.dashboard |
| `risk.dashboard.colReduction` | 점수 변화 | risk.dashboard |
| `risk.dashboard.colRelated` | 관련 업무 | risk.dashboard |
| `risk.dashboard.colRequired` | W01 필요 | risk.dashboard |
| `risk.dashboard.colScenario` | 시나리오 | risk.dashboard |
| `risk.dashboard.colScope` | 영향 범위 | risk.dashboard |
| `risk.dashboard.colShortage` | D09 부족 MD | risk.dashboard |
| `risk.dashboard.colSuccessors` | I06 후행 | risk.dashboard |
| `risk.dashboard.colTarget` | 목표일 | risk.dashboard |
| `risk.dashboard.colTask` | 업무 | risk.dashboard |
| `risk.dashboard.confirmBaseline` | 기준 계획 확정 | risk.dashboard |
| `risk.dashboard.criteria` | 산정 기준 | risk.dashboard |
| `risk.dashboard.currentScore` | 현재 위험 점수 | risk.dashboard |
| `risk.dashboard.daysValue` | {value}일 | risk.dashboard |
| `risk.dashboard.delayDaysValue` | {value}영업일 | risk.dashboard |
| `risk.dashboard.delayDictionary` | 파생지표 사전 | risk.dashboard |
| `risk.dashboard.delayEmpty` | 지연 신호가 있는 업무가 없습니다. | risk.dashboard |
| `risk.dashboard.delayProcess` | 판정 과정 보기 | risk.dashboard |
| `risk.dashboard.description` | 카드를 선택하면 유형별 분석 결과를 볼 수 있습니다. 점수와 판정은 규칙으로 계산한 값입니다. | risk.dashboard |
| `risk.dashboard.detail` | 상세 | risk.dashboard |
| `risk.dashboard.detailOf` | {name} 상세 보기 | risk.dashboard |
| `risk.dashboard.detailOnly` | 프로젝트를 볼 수 있는 내부 사용자만 사용할 수 있습니다. | risk.dashboard |
| `risk.dashboard.dictionaryTitle` | 파생지표 사전 | risk.dashboard |
| `risk.dashboard.download` | 리포트 다운로드 | risk.dashboard |
| `risk.dashboard.downloadFailed` | 리포트를 내려받지 못했습니다. | risk.dashboard |
| `risk.dashboard.effectDescription` | 직접 설정한 대응 조건 또는 선택한 대안의 적용 결과를 비교합니다. 실제 업무는 바뀌지 않습니다. | risk.dashboard |
| `risk.dashboard.effectEmpty` | 가상 시뮬레이션을 실행하면 대응 후 예상 점수와 종료일을 보여 줍니다. | risk.dashboard |
| `risk.dashboard.effectPmOnly` | 가상 시뮬레이션은 프로젝트를 볼 수 있는 내부 사용자만 사용할 수 있습니다. | risk.dashboard |
| `risk.dashboard.effectTitle` | 가상 시뮬레이션 | risk.dashboard |
| `risk.dashboard.endDelayNotice` | 프로젝트 종료가 {days}영업일 늦어질 전망입니다. | risk.dashboard |
| `risk.dashboard.endPlanVsExpected` | 계획 {planned} · 예상 {expected} | risk.dashboard |
| `risk.dashboard.expectedEnd` | 예상 프로젝트 종료일 | risk.dashboard |
| `risk.dashboard.expectedReduction` | −{value}점 예상 | risk.dashboard |
| `risk.dashboard.filterAssignee` | 담당자 필터 | risk.dashboard |
| `risk.dashboard.filterTask` | 업무 필터 | risk.dashboard |
| `risk.dashboard.forbidden` | 이 프로젝트의 리스크 분석을 볼 권한이 없습니다. | risk.dashboard |
| `risk.dashboard.guideDelay` | 일정 지연: 지연 발생·지연 위험·진행 부진 업무가 전체 업무에서 차지하는 비율로 계산합니다. | risk.dashboard |
| `risk.dashboard.guideImpact` | 일정 영향도: 프로젝트 종료 초과 영업일, 늦어지는 마일스톤, 영향받는 후행 업무로 계산합니다. | risk.dashboard |
| `risk.dashboard.guideLoad` | 업무 과부하: 분석 기간에 필요한 공수가 가용 공수보다 많은 담당자 비율과 최고 부하율로 계산합니다. | risk.dashboard |
| `risk.dashboard.guidePriority` | 대응 우선순위: 지연 발생 → 지연 위험 → 진행 부진 순, 같으면 프로젝트 종료 → 마일스톤 → 후행 업무 영향 순, 그다음 추가 지연이 큰 순입니다. | risk.dashboard |
| `risk.dashboard.guideScore` | 위험 점수는 일정 지연(최대 30점), 업무 과부하(최대 25점), 일정 영향도(최대 45점)를 더한 값입니다. 점수가 높을수록 위험합니다. | risk.dashboard |
| `risk.dashboard.guideTitle` | 리스크 산정 기준 | risk.dashboard |
| `risk.dashboard.impactEmpty` | 일정 영향이 있는 업무가 없습니다. | risk.dashboard |
| `risk.dashboard.impactLine` | 후행 {successors}건 · 마일스톤 {milestones}건 · 종료일 {end}영업일 영향 | risk.dashboard |
| `risk.dashboard.increase` | {value}점 증가 예상 | risk.dashboard |
| `risk.dashboard.judgeBehind` | 진행 부진 | risk.dashboard |
| `risk.dashboard.judgeCompleted` | 완료 | risk.dashboard |
| `risk.dashboard.judgeDelayOccurred` | 지연 발생 | risk.dashboard |
| `risk.dashboard.judgeDelayRisk` | 지연 위험 | risk.dashboard |
| `risk.dashboard.judgeNormal` | 일정 정상 | risk.dashboard |
| `risk.dashboard.kpiBehind` | 진행 부진 | risk.dashboard |
| `risk.dashboard.kpiDelayDays` | 예상 지연일 | risk.dashboard |
| `risk.dashboard.kpiDelayOccurred` | 지연 발생 | risk.dashboard |
| `risk.dashboard.kpiDelayRisk` | 지연 위험 | risk.dashboard |
| `risk.dashboard.kpiExcess` | 총 초과 공수 | risk.dashboard |
| `risk.dashboard.kpiExpectedEnd` | 예상 종료일 | risk.dashboard |
| `risk.dashboard.kpiOverloaded` | 과부하 위험 담당자 | risk.dashboard |
| `risk.dashboard.kpiOverloadedValue` | {count} / {total}명 | risk.dashboard |
| `risk.dashboard.kpiPeak` | 최고 부하율 | risk.dashboard |
| `risk.dashboard.kpiPlannedEnd` | 계획 종료일 | risk.dashboard |
| `risk.dashboard.loadFailed` | 리스크 분석을 불러오지 못했습니다. | risk.dashboard |
| `risk.dashboard.loading` | 리스크 분석을 불러오는 중입니다 | risk.dashboard |
| `risk.dashboard.loadNormal` | 정상 | risk.dashboard |
| `risk.dashboard.loadOver` | 과부하 위험 | risk.dashboard |
| `risk.dashboard.mdValue` | {value}MD | risk.dashboard |
| `risk.dashboard.meta` | {date} 업무 종료 기준 · 승인 계획 {version} | risk.dashboard |
| `risk.dashboard.milestoneEmpty` | 마일스톤이 없습니다. | risk.dashboard |
| `risk.dashboard.milestoneFailed` | 마일스톤을 불러오지 못했습니다. 분석 새로고침으로 다시 시도해 주세요. | risk.dashboard |
| `risk.dashboard.milestoneLate` | 지연 예상 | risk.dashboard |
| `risk.dashboard.milestoneOnTime` | 목표 내 | risk.dashboard |
| `risk.dashboard.milestoneTitle` | 마일스톤 영향 | risk.dashboard |
| `risk.dashboard.moreScenarios` | 더 보기 | risk.dashboard |
| `risk.dashboard.noChange` | 점수 변화 없음 | risk.dashboard |
| `risk.dashboard.noInput` | 선택한 기간에 담당 업무가 없습니다. | risk.dashboard |
| `risk.dashboard.noScore` | 미산정 | risk.dashboard |
| `risk.dashboard.noScoreBody` | 승인된 기준 계획이 있어야 점수를 계산합니다. 기준 계획을 확정하면 다음 분석부터 점수가 나옵니다. | risk.dashboard |
| `risk.dashboard.noScoreTitle` | 아직 위험 점수를 산정하지 않았습니다 | risk.dashboard |
| `risk.dashboard.notFoundApi` | 리스크 분석 API를 아직 사용할 수 없습니다. 서버 배포 후 다시 시도해 주세요. | risk.dashboard |
| `risk.dashboard.noWorkdays` | 선택한 기간에 남은 영업일이 없습니다. | risk.dashboard |
| `risk.dashboard.overloadLoadFailed` | 과부하 전망을 불러오지 못했습니다. | risk.dashboard |
| `risk.dashboard.overloadPmOnly` | 업무 과부하는 프로젝트를 볼 수 있는 내부 사용자만 볼 수 있습니다. | risk.dashboard |
| `risk.dashboard.partDelay` | 일정 지연 | risk.dashboard |
| `risk.dashboard.partImpact` | 일정 영향도 | risk.dashboard |
| `risk.dashboard.partLoad` | 업무 과부하 | risk.dashboard |
| `risk.dashboard.partValue` | {value} / {max}점 | risk.dashboard |
| `risk.dashboard.periodEnd` | 분석 종료일 | risk.dashboard |
| `risk.dashboard.periodInvalid` | 분석 기간을 확인해 주세요. 시작일이 종료일보다 늦거나 90일을 넘을 수 없습니다. | risk.dashboard |
| `risk.dashboard.periodMeta` | 분석 기간 {start} ~ {end} · {workdays}영업일 · 기준 부하율 {threshold}% | risk.dashboard |
| `risk.dashboard.periodStart` | 분석 시작일 | risk.dashboard |
| `risk.dashboard.pointValue` | {value}%p | risk.dashboard |
| `risk.dashboard.preview` | 리포트 미리보기 | risk.dashboard |
| `risk.dashboard.previewDescription` | {date} 기준 분석으로 만든 리포트입니다. 확인한 뒤 내려받을 수 있습니다. | risk.dashboard |
| `risk.dashboard.previewFrame` | AI 리스크 리포트 PDF | risk.dashboard |
| `risk.dashboard.previewLoading` | 리포트를 만드는 중입니다 | risk.dashboard |
| `risk.dashboard.previewNoViewer` | 이 브라우저에서 PDF가 보이지 않으면 새 탭에서 열거나 내려받아 확인해 주세요. | risk.dashboard |
| `risk.dashboard.previewOpenTab` | 새 탭에서 열기 | risk.dashboard |
| `risk.dashboard.previewTitle` | AI 리스크 리포트 미리보기 | risk.dashboard |
| `risk.dashboard.priorityEmpty` | 대응이 필요한 업무가 없습니다. | risk.dashboard |
| `risk.dashboard.priorityTitle` | 대응 우선순위 | risk.dashboard |
| `risk.dashboard.processTitle` | 판정 과정 | risk.dashboard |
| `risk.dashboard.progressValue` | {actual}% / {planned}% | risk.dashboard |
| `risk.dashboard.recAlternative` | 대응 방안 | risk.dashboard |
| `risk.dashboard.recAssumption` | 가정 | risk.dashboard |
| `risk.dashboard.recDelayEffect` | 지연 {before} → {after}영업일 | risk.dashboard |
| `risk.dashboard.recDescription` | 서버가 현재 조회 중인 분석을 기준으로 개선 대안을 평가한 결과입니다. | risk.dashboard |
| `risk.dashboard.recDetail` | 시뮬레이션 | risk.dashboard |
| `risk.dashboard.recEffectDecrease` | −{value}점 | risk.dashboard |
| `risk.dashboard.recEffectNoDecrease` | 위험 감소 효과 없음 | risk.dashboard |
| `risk.dashboard.recEffectUnavailable` | 산정 불가 | risk.dashboard |
| `risk.dashboard.recEffectZero` | 0점 (변화 없음) | risk.dashboard |
| `risk.dashboard.recEmpty` | 적용할 개선 후보가 없습니다. | risk.dashboard |
| `risk.dashboard.recEnd` | 예상 종료 {before} → {after} | risk.dashboard |
| `risk.dashboard.recEndEffect` | 예상 종료일 영향 | risk.dashboard |
| `risk.dashboard.recExplain` | 추천 근거 보기 | risk.dashboard |
| `risk.dashboard.recExplainFailed` | 추천 근거를 불러오지 못했습니다. | risk.dashboard |
| `risk.dashboard.recExplaining` | 추천 근거를 만드는 중입니다 | risk.dashboard |
| `risk.dashboard.recFailed` | 대안별 예상 효과를 불러오지 못했습니다. | risk.dashboard |
| `risk.dashboard.recImproved` | 개선 | risk.dashboard |
| `risk.dashboard.recIndependent` | 대안은 각각 같은 기준 분석에 적용한 예상치이며, 감소량을 합산하지 않습니다. | risk.dashboard |
| `risk.dashboard.recLimited` | 후보가 많아 상위 {count}개만 평가했습니다. | risk.dashboard |
| `risk.dashboard.recLoading` | 대응 대안별 예상 효과를 계산하는 중입니다 | risk.dashboard |
| `risk.dashboard.recMaxImprovement` | 예상 최대 개선 효과 | risk.dashboard |
| `risk.dashboard.recNoChange` | 변화 없음 | risk.dashboard |
| `risk.dashboard.recNotScored` | 점수 미산정 | risk.dashboard |
| `risk.dashboard.recRank` | 대안 순위 | risk.dashboard |
| `risk.dashboard.recRationale` | 근거 | risk.dashboard |
| `risk.dashboard.recScore` | {before}점 → {after}점 | risk.dashboard |
| `risk.dashboard.recScoreEffect` | 예상 점수 변화 | risk.dashboard |
| `risk.dashboard.recScoreUnavailable` | 승인 계획이 없어 점수 변화는 계산하지 않았습니다. | risk.dashboard |
| `risk.dashboard.recSimulate` | 이 대안으로 시뮬레이션 | risk.dashboard |
| `risk.dashboard.recTitle` | 대응 우선순위별 예상 효과 | risk.dashboard |
| `risk.dashboard.recWorsened` | 악화 | risk.dashboard |
| `risk.dashboard.reduction` | {value}점 감소 예상 | risk.dashboard |
| `risk.dashboard.refresh` | 결과 새로고침 | risk.dashboard |
| `risk.dashboard.reportFileName` | AI리스크리포트_{project}_{date}.pdf | risk.dashboard |
| `risk.dashboard.requestTimeout` | 서버 응답 대기 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요. | risk.dashboard |
| `risk.dashboard.responseAction` | 대응 | risk.dashboard |
| `risk.dashboard.responseActionTitle` | 권장 대응 | risk.dashboard |
| `risk.dashboard.responseActual` | 실제 진척률 | risk.dashboard |
| `risk.dashboard.responseAssumption` | 가정 | risk.dashboard |
| `risk.dashboard.responseAvailable` | 가용 공수 | risk.dashboard |
| `risk.dashboard.responseCheckTitle` | 적용 전 확인 사항 | risk.dashboard |
| `risk.dashboard.responseDelay` | 일정 지연 | risk.dashboard |
| `risk.dashboard.responseDescription` | 지연·과부하·일정 영향 유형별로 근거와 대응 방안을 제시합니다. | risk.dashboard |
| `risk.dashboard.responseEmpty` | 대응이 필요한 항목이 없습니다. | risk.dashboard |
| `risk.dashboard.responseEndImpact` | 종료일 영향 | risk.dashboard |
| `risk.dashboard.responseEvidence` | 근거 | risk.dashboard |
| `risk.dashboard.responseEvidenceTitle` | 상세 산정 근거 보기 | risk.dashboard |
| `risk.dashboard.responseFailed` | AI 대응안을 받지 못했습니다. | risk.dashboard |
| `risk.dashboard.responseIdle` | AI 대응안 받기를 누르면 저장된 분석 근거를 설명합니다. | risk.dashboard |
| `risk.dashboard.responseImpact` | 일정 영향도 | risk.dashboard |
| `risk.dashboard.responseLoad` | 업무 부하율 | risk.dashboard |
| `risk.dashboard.responseMeta` | {date} 분석 기준 · 후보 지연 {delay}건 · 과부하 {overload}명 · 영향 {impact}건 | risk.dashboard |
| `risk.dashboard.responseMilestones` | 영향 마일스톤 | risk.dashboard |
| `risk.dashboard.responseNameContext` | 업무·담당자 표시명은 현재 WBS 기준입니다. | risk.dashboard |
| `risk.dashboard.responseNoType` | 이 유형의 대응안이 없습니다. | risk.dashboard |
| `risk.dashboard.responseOverload` | 업무 과부하 | risk.dashboard |
| `risk.dashboard.responseProgressGap` | 계획 대비 차이 | risk.dashboard |
| `risk.dashboard.responseReady` | AI 대응안 생성 완료 | risk.dashboard |
| `risk.dashboard.responseRequest` | AI 대응안 받기 | risk.dashboard |
| `risk.dashboard.responseRequesting` | AI 대응안을 만드는 중입니다 | risk.dashboard |
| `risk.dashboard.responseRequired` | 필요 공수 | risk.dashboard |
| `risk.dashboard.responseShortage` | 부족 공수 | risk.dashboard |
| `risk.dashboard.responseSuccessors` | 영향 후행 업무 | risk.dashboard |
| `risk.dashboard.responseTargetPerson` | 담당자 #{id} | risk.dashboard |
| `risk.dashboard.responseTargetTask` | 업무 #{id} | risk.dashboard |
| `risk.dashboard.responseTargetUnknown` | 대상 정보 미제공 | risk.dashboard |
| `risk.dashboard.responseTitle` | AI 대응안 | risk.dashboard |
| `risk.dashboard.responseTypeCount` | {type} {count}건 | risk.dashboard |
| `risk.dashboard.retry` | 다시 시도 | risk.dashboard |
| `risk.dashboard.scenarioBase` | 기준 분석 #{id} | risk.dashboard |
| `risk.dashboard.scenarioBest` | 가장 효과 큼 | risk.dashboard |
| `risk.dashboard.scenarioCompare` | 선택한 {count}개 비교 | risk.dashboard |
| `risk.dashboard.scenarioCompareFailed` | 시나리오를 비교하지 못했습니다. | risk.dashboard |
| `risk.dashboard.scenarioCompareHint` | 비교할 시나리오를 2~5개 고르세요. | risk.dashboard |
| `risk.dashboard.scenarioComparing` | 비교하는 중입니다 | risk.dashboard |
| `risk.dashboard.scenarioConflict` | 같은 요청이 다른 내용으로 이미 저장됐습니다. 다시 시뮬레이션한 뒤 저장해 주세요. | risk.dashboard |
| `risk.dashboard.scenarioDescription` | 시뮬레이션 결과를 이름을 붙여 저장하고 2~5개를 골라 비교합니다. | risk.dashboard |
| `risk.dashboard.scenarioEmpty` | 저장한 시나리오가 없습니다. | risk.dashboard |
| `risk.dashboard.scenarioFailed` | 시나리오를 불러오지 못했습니다. | risk.dashboard |
| `risk.dashboard.scenarioLoading` | 시나리오를 불러오는 중입니다 | risk.dashboard |
| `risk.dashboard.scenarioName` | 시나리오 이름 | risk.dashboard |
| `risk.dashboard.scenarioNameInvalid` | 이름을 1~100자로 입력해 주세요. | risk.dashboard |
| `risk.dashboard.scenarioNamePlaceholder` | 예: 결제 연동 지원 투입 | risk.dashboard |
| `risk.dashboard.scenarioPmOnly` | 시나리오 저장은 PM만 할 수 있습니다. | risk.dashboard |
| `risk.dashboard.scenarioSave` | 시나리오로 저장 | risk.dashboard |
| `risk.dashboard.scenarioSaved` | 시나리오 '{name}'을 저장했습니다. | risk.dashboard |
| `risk.dashboard.scenarioSaveFailed` | 시나리오를 저장하지 못했습니다. | risk.dashboard |
| `risk.dashboard.scenarioSaving` | 저장 중입니다 | risk.dashboard |
| `risk.dashboard.scenarioSelect` | {name} 비교에 넣기 | risk.dashboard |
| `risk.dashboard.scenarioTitle` | 저장한 시나리오 | risk.dashboard |
| `risk.dashboard.scopeMilestone` | 마일스톤 | risk.dashboard |
| `risk.dashboard.scopeNone` | 영향 없음 | risk.dashboard |
| `risk.dashboard.scopeProjectEnd` | 프로젝트 종료 | risk.dashboard |
| `risk.dashboard.scopeSuccessor` | 후행 업무 | risk.dashboard |
| `risk.dashboard.scopeTitle` | 영향 범위 | risk.dashboard |
| `risk.dashboard.scoreDown` | 직전 분석 대비 {value}점 감소 | risk.dashboard |
| `risk.dashboard.scoreHint` | 높을수록 위험 · 프로젝트 전체 기준 | risk.dashboard |
| `risk.dashboard.scoreRestricted` | 세부 점수는 프로젝트를 볼 수 있는 내부 사용자만 볼 수 있습니다. | risk.dashboard |
| `risk.dashboard.scoreSame` | 직전 분석과 같음 | risk.dashboard |
| `risk.dashboard.scoreTitle` | 프로젝트 위험 점수 | risk.dashboard |
| `risk.dashboard.scoreUnit` | / 100점 | risk.dashboard |
| `risk.dashboard.scoreUp` | 직전 분석 대비 {value}점 증가 | risk.dashboard |
| `risk.dashboard.scoreValue` | {value}점 | risk.dashboard |
| `risk.dashboard.simAssumeCatchUp` | {name} · 진척률 {value}% 가정 | risk.dashboard |
| `risk.dashboard.simAssumeHelper` | {name} · {helper} 지원 가정 | risk.dashboard |
| `risk.dashboard.simCatchUp` | 계획 진척률({value}%)까지 진행했다고 가정 | risk.dashboard |
| `risk.dashboard.simDescription` | 현재 분석을 기준으로 적용할 대응안을 고르세요. 실제 업무는 바뀌지 않습니다. | risk.dashboard |
| `risk.dashboard.simFailed` | 시뮬레이션을 실행하지 못했습니다. | risk.dashboard |
| `risk.dashboard.simHelper` | 지원 담당자 추가 | risk.dashboard |
| `risk.dashboard.simInvalid` | 변경 조건을 확인해 주세요. | risk.dashboard |
| `risk.dashboard.simManualChoice` | 선택한 공수 분석 기간으로 별도 수동 분석 실행(PM) | risk.dashboard |
| `risk.dashboard.simManualHint` | 별도 수동 분석 결과는 현재 공식 점수와 다를 수 있습니다. | risk.dashboard |
| `risk.dashboard.simNeedChange` | 대응안을 하나 이상 고르세요. (최대 {max}개) | risk.dashboard |
| `risk.dashboard.simNoHelper` | 추가 안 함 | risk.dashboard |
| `risk.dashboard.simNoTarget` | 시뮬레이션할 지연 업무가 없습니다. | risk.dashboard |
| `risk.dashboard.simOfficialBase` | 기준 분석 #{id} (현재 조회 중인 분석) | risk.dashboard |
| `risk.dashboard.simPeriod` | 분석 기간 | risk.dashboard |
| `risk.dashboard.simRun` | 시뮬레이션 실행 | risk.dashboard |
| `risk.dashboard.simRunning` | 계산 중입니다 | risk.dashboard |
| `risk.dashboard.simTitle` | 가상 시뮬레이션 | risk.dashboard |
| `risk.dashboard.simulate` | 조건 설정 | risk.dashboard |
| `risk.dashboard.snapshotFallback` | 요청한 분석 결과를 찾을 수 없어 최신 분석을 보여 줍니다. | risk.dashboard |
| `risk.dashboard.sourceLlm` | AI 설명 | risk.dashboard |
| `risk.dashboard.sourceMixed` | AI·규칙 기반 혼합 설명 | risk.dashboard |
| `risk.dashboard.sourceRule` | 규칙 기반 설명 | risk.dashboard |
| `risk.dashboard.tabCount` | {count}건 | risk.dashboard |
| `risk.dashboard.tabDelay` | 지연 신호 | risk.dashboard |
| `risk.dashboard.tabImpact` | 일정 영향도 | risk.dashboard |
| `risk.dashboard.tabOverload` | 업무 과부하 | risk.dashboard |
| `risk.dashboard.tabPeople` | {count}명 | risk.dashboard |
| `risk.dashboard.tabRestricted` | 조회 제한 | risk.dashboard |
| `risk.dashboard.tabSummary` | 종합 현황 | risk.dashboard |
| `risk.dashboard.timelineExpected` | 예상 완료 | risk.dashboard |
| `risk.dashboard.timelineGap` | 일정 차이 | risk.dashboard |
| `risk.dashboard.timelinePlan` | 계획 완료 | risk.dashboard |
| `risk.dashboard.timelineTitle` | 계획 대비 예상 일정 | risk.dashboard |
| `risk.dashboard.title` | AI 리스크 분석 | risk.dashboard |
| `risk.dashboard.trendChange` | 직전 분석 대비 | risk.dashboard |
| `risk.dashboard.trendCount` | 분석 {count}회 | risk.dashboard |
| `risk.dashboard.trendDelta` | 직전 대비 {value} | risk.dashboard |
| `risk.dashboard.trendDescription` | 분석 회차별 위험 점수와 생성 일시(KST)를 확인할 수 있습니다. | risk.dashboard |
| `risk.dashboard.trendEmpty` | 분석 이력이 없습니다. | risk.dashboard |
| `risk.dashboard.trendFailed` | 분석 이력을 불러오지 못했습니다. 분석 새로고침으로 다시 시도해 주세요. | risk.dashboard |
| `risk.dashboard.trendLatest` | 최신 위험 점수 | risk.dashboard |
| `risk.dashboard.trendNoPrevious` | 비교 점수 없음 | risk.dashboard |
| `risk.dashboard.trendPoint` | {date} 분석 {score} | risk.dashboard |
| `risk.dashboard.trendRecentCount` | 최근 {count}회 | risk.dashboard |
| `risk.dashboard.trendRound` | {count}회차 | risk.dashboard |
| `risk.dashboard.trendScoreUnit` | / 100점 | risk.dashboard |
| `risk.dashboard.trendSelected` | {date} 분석 · 승인 계획 {version} | risk.dashboard |
| `risk.dashboard.trendTimeUnknown` | 생성 일시 미제공 | risk.dashboard |
| `risk.dashboard.trendTitle` | 프로젝트 위험 점수 추이 | risk.dashboard |
| `risk.dashboard.trendVersionUnknown` | 회차 미제공 | risk.dashboard |
| `risk.dashboard.unassigned` | 담당자 없음 | risk.dashboard |
| `risk.overload.availableValue` | {days}일 | risk.overload |
| `risk.overload.colAvailable` | 가용 공수(MD) | risk.overload |
| `risk.overload.colCount` | 편중 인원 | risk.overload |
| `risk.overload.colDepartment` | 부서 | risk.overload |
| `risk.overload.colEffort` | 할당 공수 | risk.overload |
| `risk.overload.colName` | 담당자 | risk.overload |
| `risk.overload.colRate` | 할당률 | risk.overload |
| `risk.overload.countValue` | {count}명 | risk.overload |
| `risk.overload.description` | 담당 업무의 할당 공수를 가용 공수(MD, 평일·투입률 100%)로 나눈 값이 임계값 {threshold}%를 넘은 사람입니다. | risk.overload |
| `risk.overload.descriptionDepartments` | 임계값 {threshold}%를 넘은 인원 수를 부서별로 봅니다. 경영진에게는 개인 단위 업무량을 보여 주지 않습니다. | risk.overload |
| `risk.overload.effortValue` | {effort} MD | risk.overload |
| `risk.overload.emptyDepartments` | 임계값을 넘은 인원이 있는 부서가 없습니다. | risk.overload |
| `risk.overload.emptyPm` | 임계값을 넘은 담당자가 없습니다. | risk.overload |
| `risk.overload.emptySelf` | 본인의 할당 공수는 임계값 이내입니다. | risk.overload |
| `risk.overload.forbidden` | 인력 편중은 PM, 본인 담당 개발자·QA, 소속 범위의 경영진만 볼 수 있습니다. | risk.overload |
| `risk.overload.loadFailed` | 인력 편중을 불러오지 못했습니다. | risk.overload |
| `risk.overload.loading` | 인력 편중을 불러오는 중입니다 | risk.overload |
| `risk.overload.network` | 서버에 연결하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | risk.overload |
| `risk.overload.notFound` | 프로젝트를 찾을 수 없습니다. | risk.overload |
| `risk.overload.notRunYet` | 아직 계산된 결과가 없습니다. 하루 한 번 자동으로 계산됩니다. | risk.overload |
| `risk.overload.overBy` | 임계값보다 {over}%p 많음 | risk.overload |
| `risk.overload.pageDescription` | 매일 규칙으로 계산한 일정 지연·인력 편중과 대응 제안을 봅니다. AI 제안은 PM이 승인해야 반영됩니다. | risk.overload |
| `risk.overload.pageTitle` | AI 리스크 | risk.overload |
| `risk.overload.rateValue` | {rate}% | risk.overload |
| `risk.overload.retry` | 다시 시도 | risk.overload |
| `risk.overload.runDate` | 기준일 {date} · 매일 계산 | risk.overload |
| `risk.overload.selfOnly` | 개발자·QA는 본인 결과만 봅니다. | risk.overload |
| `risk.overload.serverError` | 서버 오류로 불러오지 못했습니다. 잠시 후 다시 시도해 주세요. | risk.overload |
| `risk.overload.timeout` | 응답이 늦어 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요. | risk.overload |
| `risk.overload.title` | 인력 편중 | risk.overload |
| `risk.overload.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | risk.overload |
| `risk.reference.causeTitle` | 예상 완료 지연 원인 구분 | risk.reference |
| `risk.reference.code` | 코드 | risk.reference |
| `risk.reference.condition` | 판단 기준 | risk.reference |
| `risk.reference.D01Formula` | 계획 시작일부터 종료일까지의 영업일 수(양끝 포함) | risk.reference |
| `risk.reference.D01Meaning` | 업무의 전체 계획 기간입니다. | risk.reference |
| `risk.reference.D01Name` | 총 계획 영업일 | risk.reference |
| `risk.reference.D01Unit` | 영업일 | risk.reference |
| `risk.reference.D02Formula` | 계획 시작일부터 기준일과 계획 종료일 중 이른 날까지의 영업일 수 | risk.reference |
| `risk.reference.D02Meaning` | 계획 기간 중 이미 지난 영업일입니다. 시작 전이면 0입니다. | risk.reference |
| `risk.reference.D02Name` | 경과 영업일 | risk.reference |
| `risk.reference.D02Unit` | 영업일 | risk.reference |
| `risk.reference.D03Formula` | 기준일 다음 날과 계획 시작일 중 늦은 날부터 종료일까지의 영업일 수 | risk.reference |
| `risk.reference.D03Meaning` | 계획상 앞으로 남은 영업일입니다. | risk.reference |
| `risk.reference.D03Name` | 잔여 계획 영업일 | risk.reference |
| `risk.reference.D03Unit` | 영업일 | risk.reference |
| `risk.reference.D04Formula` | D02 ÷ D01 × 100 (D01이 0이면 0) | risk.reference |
| `risk.reference.D04Meaning` | 기간 경과율을 계획 진척률로 사용합니다. | risk.reference |
| `risk.reference.D04Name` | 계획 진척률 | risk.reference |
| `risk.reference.D04Unit` | % | risk.reference |
| `risk.reference.D05Formula` | 실제 진척률 − D04 | risk.reference |
| `risk.reference.D05Meaning` | 음수이면 계획보다 진척이 느립니다. | risk.reference |
| `risk.reference.D05Name` | 진척률 차이 | risk.reference |
| `risk.reference.D05Unit` | %p | risk.reference |
| `risk.reference.D06Formula` | 예상 공수 × 실제 진척률 ÷ 100 | risk.reference |
| `risk.reference.D06Meaning` | 진척률로 환산한 완료 공수이며 실제 투입 공수가 아닙니다. | risk.reference |
| `risk.reference.D06Name` | 완료 환산 공수 | risk.reference |
| `risk.reference.D06Unit` | MD | risk.reference |
| `risk.reference.D07Formula` | 예상 공수 × (100 − 실제 진척률) ÷ 100 | risk.reference |
| `risk.reference.D07Meaning` | 업무 완료까지 필요한 것으로 추정되는 공수입니다. | risk.reference |
| `risk.reference.D07Name` | 잔여 예상 공수 | risk.reference |
| `risk.reference.D07Unit` | MD | risk.reference |
| `risk.reference.D08Formula` | 잔여 계획 영업일 중 같은 프로젝트의 선배정 미완료 업무와 겹치지 않는 일수 × 1MD (미배정은 0) | risk.reference |
| `risk.reference.D08Meaning` | 다른 프로젝트 업무는 제외하며 담당자 수를 곱하지 않습니다. | risk.reference |
| `risk.reference.D08Name` | 잔여 가용 공수 | risk.reference |
| `risk.reference.D08Unit` | MD | risk.reference |
| `risk.reference.D09Formula` | D07 − D08 | risk.reference |
| `risk.reference.D09Meaning` | 양수이면 부족하고 음수이면 여유가 있습니다. | risk.reference |
| `risk.reference.D09Name` | 공수 부족량 | risk.reference |
| `risk.reference.D09Unit` | MD | risk.reference |
| `risk.reference.D10Formula` | D07 ÷ D08 × 100 (분모 0이면 미산정, 두 값 모두 0이면 0) | risk.reference |
| `risk.reference.D10Meaning` | 100% 초과이면 잔여 가용 공수보다 필요 공수가 많습니다. | risk.reference |
| `risk.reference.D10Name` | 잔여 공수 부하율 | risk.reference |
| `risk.reference.D10Unit` | % | risk.reference |
| `risk.reference.D11Formula` | 계획 종료일 다음 날부터 기준일까지의 영업일 수 | risk.reference |
| `risk.reference.D11Meaning` | 마감 전 또는 당일이면 0입니다. | risk.reference |
| `risk.reference.D11Name` | 마감 경과 영업일 | risk.reference |
| `risk.reference.D11Unit` | 영업일 | risk.reference |
| `risk.reference.delay0Rule` | 완료 상태 또는 실제 진척률 100% 이상 | risk.reference |
| `risk.reference.delay0Status` | 완료 (분석 대상 제외) | risk.reference |
| `risk.reference.delay1Rule` | D11이 0 초과 | risk.reference |
| `risk.reference.delay1Status` | 지연 발생 | risk.reference |
| `risk.reference.delay2Rule` | 잔여 필요 공수가 있으나 가용 공수가 0인 경우(zeroCapacity), 또는 D09가 0 초과 | risk.reference |
| `risk.reference.delay2Status` | 지연 위험 | risk.reference |
| `risk.reference.delay3Rule` | D05가 0 미만 | risk.reference |
| `risk.reference.delay3Status` | 진행 부진 | risk.reference |
| `risk.reference.delay4Rule` | 앞의 지연 및 진행 부진 조건에 모두 해당하지 않는 경우 | risk.reference |
| `risk.reference.delay4Status` | 정상 | risk.reference |
| `risk.reference.delayIntro` | 업무 단위로 계획 대비 진척률, 남은 필요 공수와 가용 공수, 마감 경과 여부를 분석합니다. 다음 판정 순서에서 처음 충족하는 조건을 적용합니다. | risk.reference |
| `risk.reference.delayNote` | 지연 발생은 마감 경과에 따른 판정이며, 지연 위험은 마감 전에도 나타날 수 있는 공수 부족의 판정입니다. 진행 부진은 계획 진척률보다 실제 진척률이 낮으나 앞의 지연 조건에 해당하지 않는 경우입니다. | risk.reference |
| `risk.reference.delayTitle` | 일정 지연 감지 | risk.reference |
| `risk.reference.formula` | 산정식 | risk.reference |
| `risk.reference.I01Formula` | D07을 1MD/영업일로 환산하여 올림 (0 이하이면 0) | risk.reference |
| `risk.reference.I01Meaning` | 가상 지원을 반영하지 않은 공식 분석의 예상 작업일입니다. | risk.reference |
| `risk.reference.I01Name` | 잔여 예상 작업일 | risk.reference |
| `risk.reference.I01Unit` | 영업일 | risk.reference |
| `risk.reference.I02Formula` | I10부터 I01번째 영업일 (I01이 0이면 기준일) | risk.reference |
| `risk.reference.I02Meaning` | 현재 입력에 따른 예상일이며 실제 완료일이 아닙니다. | risk.reference |
| `risk.reference.I02Name` | 업무 예상 완료일 | risk.reference |
| `risk.reference.I02Unit` | 날짜 | risk.reference |
| `risk.reference.I03Formula` | 계획 종료일 다음 날부터 I02까지의 영업일 수 | risk.reference |
| `risk.reference.I03Meaning` | 업무의 전체 예상 완료 지연이며 선행 영향이 포함될 수 있습니다. | risk.reference |
| `risk.reference.I03Name` | 업무 예상 완료 지연 | risk.reference |
| `risk.reference.I03Unit` | 영업일 | risk.reference |
| `risk.reference.I04Formula` | 선행 업무 계획 종료일 다음 날부터 후행 업무 계획 시작일 전날까지의 영업일 수 | risk.reference |
| `risk.reference.I04Meaning` | 직접 연결별로 산출하는 계획상 간격입니다. | risk.reference |
| `risk.reference.I04Name` | 선후행 계획 여유일 | risk.reference |
| `risk.reference.I04Unit` | 영업일 | risk.reference |
| `risk.reference.I05Formula` | 연결별 max(0, 선행 I03 − I04); 업무 값은 직접 선행 연결의 최댓값 | risk.reference |
| `risk.reference.I05Meaning` | 선행 지연의 추정 유입입니다. 여러 선행 업무의 합계가 아닙니다. | risk.reference |
| `risk.reference.I05Name` | 선행 지연 유입 | risk.reference |
| `risk.reference.I05Unit` | 영업일 | risk.reference |
| `risk.reference.I06Formula` | 명시적 선후행 관계로 도달 가능한 업무 중 예상 시작일 또는 완료일이 계획보다 늦은 업무 수 | risk.reference |
| `risk.reference.I06Meaning` | 후행 업무의 전체 예상 지연 여부를 세며 단독 인과효과가 아닙니다. | risk.reference |
| `risk.reference.I06Name` | 영향 후행 업무 수 | risk.reference |
| `risk.reference.I06Unit` | 건 | risk.reference |
| `risk.reference.I07Formula` | 자기 또는 도달 가능한 후행 업무와 연결되고 I11이 목표일을 초과한 마일스톤 수 | risk.reference |
| `risk.reference.I07Meaning` | 예상 목표일을 넘긴 연결 마일스톤 수입니다. | risk.reference |
| `risk.reference.I07Name` | 영향 마일스톤 수 | risk.reference |
| `risk.reference.I07Unit` | 건 | risk.reference |
| `risk.reference.I08Formula` | 프로젝트 계획 종료일 다음 날부터 I13까지의 영업일 수 | risk.reference |
| `risk.reference.I08Meaning` | 프로젝트 전체의 예상 지연입니다. | risk.reference |
| `risk.reference.I08Name` | 프로젝트 예상 지연 | risk.reference |
| `risk.reference.I08Unit` | 영업일 | risk.reference |
| `risk.reference.I09Formula` | 1MD/영업일 (1MD = 8시간) | risk.reference |
| `risk.reference.I09Meaning` | 공식 분석의 가정이며 개인 실제 근무 시간을 뜻하지 않습니다. | risk.reference |
| `risk.reference.I09Name` | 일일 기준 공수 | risk.reference |
| `risk.reference.I09Unit` | MD/영업일 | risk.reference |
| `risk.reference.I10Formula` | 기준일 다음 날, 계획 시작일, 선행 및 같은 담당자의 직전 업무 예상 완료 다음 날 중 최댓값 이후 첫 영업일 | risk.reference |
| `risk.reference.I10Meaning` | 선행 및 담당자 업무 순서를 고려한 계산상 시작일입니다. | risk.reference |
| `risk.reference.I10Name` | 업무 예상 시작일 | risk.reference |
| `risk.reference.I10Unit` | 날짜 | risk.reference |
| `risk.reference.I11Formula` | 연결 업무의 I02 중 가장 늦은 날짜 (연결 결과 없으면 미산정) | risk.reference |
| `risk.reference.I11Meaning` | 마일스톤의 예상 완료일입니다. | risk.reference |
| `risk.reference.I11Name` | 마일스톤 예상 완료일 | risk.reference |
| `risk.reference.I11Unit` | 날짜 | risk.reference |
| `risk.reference.I12Formula` | 프로젝트 계획 종료일 다음 날부터 해당 업무와 도달 가능한 후행 업무의 가장 늦은 I02까지의 영업일 수 | risk.reference |
| `risk.reference.I12Meaning` | 해당 경로의 종료일 초과이며 업무 단독 기여량은 아닙니다. | risk.reference |
| `risk.reference.I12Name` | 경로의 프로젝트 종료 지연 | risk.reference |
| `risk.reference.I12Unit` | 영업일 | risk.reference |
| `risk.reference.I13Formula` | 모든 분석 업무의 I02 중 가장 늦은 날짜 (업무가 없으면 계획 종료일) | risk.reference |
| `risk.reference.I13Meaning` | 프로젝트의 현재 예상 완료일입니다. | risk.reference |
| `risk.reference.I13Name` | 프로젝트 예상 종료일 | risk.reference |
| `risk.reference.I13Unit` | 날짜 | risk.reference |
| `risk.reference.I14Formula` | max(0, I03 − 업무 단위 I05) | risk.reference |
| `risk.reference.I14Meaning` | 선행 유입 추정치를 제외한 추가 지연이며 엄밀한 독립 인과효과는 아닙니다. | risk.reference |
| `risk.reference.I14Name` | 자체 추가 예상 지연 | risk.reference |
| `risk.reference.I14Unit` | 영업일 | risk.reference |
| `risk.reference.impact0Rule` | I12가 0 초과 | risk.reference |
| `risk.reference.impact0Status` | 프로젝트 종료일 영향 | risk.reference |
| `risk.reference.impact1Rule` | I12 = 0, I07이 0 초과 | risk.reference |
| `risk.reference.impact1Status` | 마일스톤 영향 | risk.reference |
| `risk.reference.impact2Rule` | I12 = 0, I07 = 0, I06이 0 초과 | risk.reference |
| `risk.reference.impact2Status` | 후행 업무 영향 | risk.reference |
| `risk.reference.impact3Rule` | I12 = 0, I07 = 0, I06 = 0 | risk.reference |
| `risk.reference.impact3Status` | 영향 없음 | risk.reference |
| `risk.reference.impact4Rule` | I14가 0 초과 | risk.reference |
| `risk.reference.impact4Status` | 자체 추가 예상 지연 | risk.reference |
| `risk.reference.impact5Rule` | I14 = 0, I03이 0 초과 | risk.reference |
| `risk.reference.impact5Status` | 선행 업무 영향 추정 | risk.reference |
| `risk.reference.impact6Rule` | I03 = 0 | risk.reference |
| `risk.reference.impact6Status` | 완료일 지연 없음 | risk.reference |
| `risk.reference.impactIntro` | 선후행 관계와 같은 담당자의 업무 실행 순서를 고려하여 예상 시작일과 예상 완료일을 계산합니다. 일정 영향 범위 판정은 아래 순서에서 처음 충족하는 조건을 적용합니다. | risk.reference |
| `risk.reference.impactNote` | I06과 I07은 명시적인 선후행 관계로 연결된 업무의 전체 예상 일정 정보를 이용합니다. I12는 연결 경로의 종료일 초과 정도이며, 해당 업무가 프로젝트 지연을 단독으로 유발했다는 의미는 아닙니다. | risk.reference |
| `risk.reference.impactTitle` | 일정 영향도 분석 | risk.reference |
| `risk.reference.judgment` | 판정 | risk.reference |
| `risk.reference.meaning` | 의미 | risk.reference |
| `risk.reference.name` | 지표명 | risk.reference |
| `risk.reference.order` | 순서 | risk.reference |
| `risk.reference.overload0Rule` | 저장된 W03이 0 초과 | risk.reference |
| `risk.reference.overload0Status` | 과부하 위험 | risk.reference |
| `risk.reference.overload1Rule` | 저장된 W03이 0 이하 | risk.reference |
| `risk.reference.overload1Status` | 정상 | risk.reference |
| `risk.reference.overloadIntro` | 담당자 단위로 모든 활성 프로젝트의 미완료 업무에 필요한 공수를 합산하여 분석 기간의 가용 공수와 비교합니다. 업무 하나의 공수 부족(D09)과 담당자의 합산 과부하(W03)는 서로 다른 지표입니다. | risk.reference |
| `risk.reference.overloadNote` | W04는 부하 정도를 나타내는 비율이며 최종 상태 판정은 W03으로 합니다. W07은 분석 기간에 해당하는 담당자별 업무 공수이고, 여러 명이 배정된 업무의 공수는 균등하게 분할해 계산합니다. | risk.reference |
| `risk.reference.overloadTitle` | 업무 과부하 감지 | risk.reference |
| `risk.reference.unit` | 단위 | risk.reference |
| `risk.reference.W01Formula` | 담당자의 모든 활성 프로젝트 미완료 업무별 W07 합계 | risk.reference |
| `risk.reference.W01Meaning` | 개별 업무가 아니라 담당자의 전체 배정 업무에 필요한 공수입니다. | risk.reference |
| `risk.reference.W01Name` | 분석 기간 필요 공수 | risk.reference |
| `risk.reference.W01Unit` | MD | risk.reference |
| `risk.reference.W02Formula` | 분석 기간 중 기준일 이후 영업일 수 × 1MD | risk.reference |
| `risk.reference.W02Meaning` | 분석 기간 내 담당자에게 가용한 공수입니다. | risk.reference |
| `risk.reference.W02Name` | 분석 기간 가용 공수 | risk.reference |
| `risk.reference.W02Unit` | MD | risk.reference |
| `risk.reference.W03Formula` | 반올림 전 W01 − W02, 결과 소수 둘째 자리 반올림 | risk.reference |
| `risk.reference.W03Meaning` | 저장된 W03이 양수이면 과부하 위험입니다. | risk.reference |
| `risk.reference.W03Name` | 분석 기간 초과 공수 | risk.reference |
| `risk.reference.W03Unit` | MD | risk.reference |
| `risk.reference.W04Formula` | 반올림 전 W01 ÷ W02 × 100 (W02가 0이면 미산정) | risk.reference |
| `risk.reference.W04Meaning` | 100%를 초과하면 가용 공수보다 필요 공수가 많습니다. 판정은 W03 기준입니다. | risk.reference |
| `risk.reference.W04Name` | 업무 부하율 | risk.reference |
| `risk.reference.W04Unit` | % | risk.reference |
| `risk.reference.W05Formula` | 기준일 다음 날과 업무 시작일 중 늦은 날부터 종료일까지의 영업일 수 | risk.reference |
| `risk.reference.W05Meaning` | 업무에 남은 계획 기간입니다. | risk.reference |
| `risk.reference.W05Name` | 업무별 잔여 영업일 | risk.reference |
| `risk.reference.W05Unit` | 영업일 | risk.reference |
| `risk.reference.W06Formula` | W05에 포함되면서 실제 분석 기간에도 포함되는 영업일 수 | risk.reference |
| `risk.reference.W06Meaning` | 분석 기간에 반영하는 업무의 일수입니다. | risk.reference |
| `risk.reference.W06Name` | 업무별 분석 기간 겹침 일수 | risk.reference |
| `risk.reference.W06Unit` | 영업일 | risk.reference |
| `risk.reference.W07Formula` | 담당자 수로 균등 분할한 잔여 예상 공수 × W06 ÷ W05; W05가 0이면 기준일 다음 첫 영업일 포함 시 잔여 공수 전량 | risk.reference |
| `risk.reference.W07Meaning` | 개별 업무가 담당자의 W01에 기여하는 공수입니다. 합산 전 소수 넷째 자리 기준입니다. | risk.reference |
| `risk.reference.W07Name` | 담당자별 업무 기여 공수 | risk.reference |
| `risk.reference.W07Unit` | MD | risk.reference |
| `screen.admin.adminAudit.aiYocheong` | AI 요청 | screen.admin.adminAudit |
| `screen.admin.adminAudit.boanJeopsokRogeu` | 보안 · 접속 로그 | screen.admin.adminAudit |
| `screen.admin.adminAudit.bonHwamyeoneunGasangRogeuipnidaSiljeUnye` | 본 화면은 가상 로그입니다. 실제 운영 로그로 오인되지 않도록 표시하며, 수정·삭제 버튼을 제공하지 않습니다. | screen.admin.adminAudit |
| `screen.admin.adminAudit.chong` | 총 | screen.admin.adminAudit |
| `screen.admin.adminAudit.gasangRogeuSiljeUnyeongRogeuAnim` | 가상 로그 · 실제 운영 로그 아님 | screen.admin.adminAudit |
| `screen.admin.adminAudit.geon` | 건 | screen.admin.adminAudit |
| `screen.admin.adminAudit.giganSayongjaYuhyeongPilteoreulByeongyeo` | 기간·사용자·유형 필터를 변경해 다시 확인해 주세요. | screen.admin.adminAudit |
| `screen.admin.adminAudit.gwonhanSeoljeongByeongyeong` | 권한·설정 변경 | screen.admin.adminAudit |
| `screen.admin.adminAudit.ilkgiJeonyong` | 읽기 전용 | screen.admin.adminAudit |
| `screen.admin.adminAudit.ilsi` | 일시 | screen.admin.adminAudit |
| `screen.admin.adminAudit.ipAddress` | IP 주소 | screen.admin.adminAudit |
| `screen.admin.adminAudit.jeonche` | 전체 | screen.admin.adminAudit |
| `screen.admin.adminAudit.jogeoneMatneunRogeugaEopsseupnida` | 조건에 맞는 로그가 없습니다 | screen.admin.adminAudit |
| `screen.admin.adminAudit.jongryoil` | 종료일 | screen.admin.adminAudit |
| `screen.admin.adminAudit.noSummary` | 세부 정보 없음 | screen.admin.adminAudit |
| `screen.admin.adminAudit.rogeuinSilpae` | 로그인 실패 | screen.admin.adminAudit |
| `screen.admin.adminAudit.sangse` | 상세 | screen.admin.adminAudit |
| `screen.admin.adminAudit.sayongja` | 사용자 | screen.admin.adminAudit |
| `screen.admin.adminAudit.search` | 조회 | screen.admin.adminAudit |
| `screen.admin.adminAudit.seunginGirok` | 승인 기록 | screen.admin.adminAudit |
| `screen.admin.adminAudit.sijakil` | 시작일 | screen.admin.adminAudit |
| `screen.admin.adminAudit.unknownUser` | 알 수 없는 사용자 | screen.admin.adminAudit |
| `screen.admin.adminAudit.yuhyeong` | 유형 | screen.admin.adminAudit |
| `screen.admin.adminRiskSettings.aiRiseukeuSeoljeong` | AI · 리스크 설정 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.ajikByeongyeongIryeokiEopsseupnidaWieseo` | 아직 변경 이력이 없습니다. 위에서 설정을 저장해 보세요. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongmok` | 병목 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongmokPyeonjungImgyegaps` | 병목 · 편중 임계값 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongyeongHu` | 변경 후 · | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongyeongIryeok` | 변경 이력 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongyeongJeon` | 변경 전 · | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongyeongSayu` | 변경 사유 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.byeongyeongSayureulIpryeokhaeJuseyoByeon` | 변경 사유를 입력해 주세요. 변경 이력에 함께 기록됩니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.choegeunByeongyeong` | 최근 변경 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.chogwa` | % 초과 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.chogwaSiRiseukeuGeungeowaDaeeungJeaneBan` | 초과 시 리스크 근거와 대응 제안에 반영됩니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.currentOperationalValues` | 다음 리스크 계산부터 적용되는 운영 기준입니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.demoSeoljeongModelSeontaekSayongryangGwa` | 데모 설정 · 모델 선택·사용량 관리 제외 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.deunggeupGijun` | 등급 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.deunggeupGijuneun0100SairoIpryeokhaeJuse` | 등급 기준은 0~100 사이로 입력해 주세요. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.eopseum` | 없음 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.gajungchiHapgye` | 가중치 합계 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.gajungchiHapgyegaP1IpnidaNeGaeGajungchiu` | 가중치 합계가 {p1}%입니다. 네 개 가중치의 합이 100%가 되어야 합니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.geon` | 건 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.geonChogwa` | 건 초과 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.huhaengJakeopMailseutonYeonghyangBeomwi` | 후행 작업·마일스톤 영향 범위 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.hyeonjaeJeokyongSeoljeong` | 현재 적용 설정 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.iljeongJiyeon` | 일정 지연 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.inactiveGraceDays` | 보관 전 유예 기간(일) | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.inactiveProjectDays` | 프로젝트 비활동 기준(일) | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.inryeokPyeonjung` | 인력 편중 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.jeojangSiDaeumGyesanbuteoJeokyongdoemyeo` | 저장 시 다음 계산부터 적용되며, 현재 프로젝트 점수는 즉시 바뀌지 않습니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.jeom` | 점 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.jeomIsang` | 점 이상 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.jeomJeongsang` | 점 · 정상 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.jeomJuui` | 점 · 주의 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.juuiGijun` | 주의 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.juuiGijunJeomsuneunWiheomGijunJeomsuboda` | 주의 기준 점수는 위험 기준 점수보다 낮아야 합니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.juuiSijakJeomsu` | 주의 시작 점수 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.m0100jeomGuganeulNanupnida` | 0~100점 구간을 나눕니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.m100jeomWiheom` | ~ 100점 · 위험 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.magamGyeonggwaYesangJongryoilChogwa` | 마감 경과·예상 종료일 초과 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.neYeongyeokuiHapi100GaDoeeoyaJeojanghalS` | 네 영역의 합이 100%가 되어야 저장할 수 있습니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.operationalSettingsLoadFailed` | 설정을 불러오지 못했습니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.operationalSettingsSaveFailed` | 설정을 저장하지 못했습니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.pageupHyogwa` | 파급 효과 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.pyeonjungGijun` | 편중 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.riseukeuGajungchi` | 리스크 가중치 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.seoljeongByeongyeongeunSayuwaHamkkeGirok` | 설정 변경은 사유와 함께 기록됩니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.seoljeongeulJeojanghaessseupnidaDaeumRis` | 설정을 저장했습니다. 다음 리스크 계산부터 적용됩니다. 기존에 산정된 점수는 소급 변경되지 않습니다. | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.seonhaengJiyeonWipHandoChogwa` | 선행 지연·WIP 한도 초과 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.teukjeongDamdangjaEopmuJipjungdo` | 특정 담당자 업무 집중도 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.teukjeongDamdangjaPyeonjungGijun` | 특정 담당자 편중 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.wiheomGijun` | 위험 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.wiheomSijakJeomsu` | 위험 시작 점수 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.wipByeongmokGijun` | WIP 병목 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.wipJinhaengEopmuByeongmokGijun` | WIP(진행 업무) 병목 기준 | screen.admin.adminRiskSettings |
| `screen.admin.adminRiskSettings.ye11wolHoegoeseoIljeongJiyeonGajungchiSa` | 예: 11월 회고에서 일정 지연 가중치 상향 합의 | screen.admin.adminRiskSettings |
| `screen.admin.demoSettingsPage.aiBunseokEnjinLlmApi` | AI 분석 엔진·LLM API | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.aiRiseukeuJeanSeungin` | AI 리스크 제안 승인 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.bihwalseong` | 비활성 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.boninDamdang` | 본인 담당 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.boninEopmu` | 본인 업무 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.bulga` | 불가 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.dangyeJeonhwanGeiteu` | 단계 전환(게이트) | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.demoDeiteo` | 데모 데이터 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.demoGyejeongJeonhwan` | 데모 계정 전환 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.demoJeonyongSeoljeong` | 데모 전용 설정 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.eopmuBaejeongSujeongSakje` | 업무 배정·수정·삭제 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.eopmuYeongyeok` | 업무 영역 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.gaebalja` | 개발자 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.ganeung` | 가능 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.geiteuSeunginjaJijeong` | 게이트 승인자 지정 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.geomjeungJonggyeol` | 검증·종결 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.geomsu` | 검수 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.gwonhanHwakineulWihanGyejeongJeonhwanDog` | 권한 확인을 위한 계정 전환 도구입니다. 실제 서버 인증·권한 제어가 아니며, 화면 접근 제어는 UI 시뮬레이션입니다. 실제 인증 연동 시 5회 실패 잠금과 30분 무활동 만료를 서버에서 적용해야 합니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.gyejeongeulJeonhwanhamyeonSiseutemYeokha` | 계정을 전환하면 시스템 역할과 프로젝트 역할에 따라 메뉴와 버튼이 달라집니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.gyeolhamGeomjeungJonggyeol` | 결함 검증·종결 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.gyeongyeongjineunSosokBeomwiPeurojekteum` | 경영진은 소속 범위 프로젝트만 읽기 전용으로 조회하며, 개인 업무일지·개인 지연 이력·개인 순위는 표시하지 않습니다. 경영진 업무량은 부서 단위로만 집계합니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.hanSaramiPeurojekteumadaDareunYeokhaleul` | 한 사람이 프로젝트마다 다른 역할을 가질 수 있습니다. 시스템 관리자도 프로젝트 역할이 없으면 프로젝트 데이터에 자동 접근할 수 없습니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.hawijakeopChuga` | 하위작업 추가 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.hyeoneopDamdangja` | 현업 담당자 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.hyeonjae` | 현재 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.ilbanIsyuJonggyeol` | 일반 이슈 종결 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.jechul` | 제출 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.jeonche` | 전체 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.jochi` | 조치 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.johoe` | 조회 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.kanbanSangtaeByeongyeong` | 칸반 상태 변경 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.membeoSeoljeong` | 멤버·설정 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.miyeongyeolHangmok` | 미연결 항목 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.p1GyejeongeuroJeonhwanhaessseupnidaSaide` | {p1} 계정으로 전환했습니다. 사이드바와 화면의 권한이 함께 바뀝니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.pailSeobeoEoprodeuDaunrodeu` | 파일 서버 업로드·다운로드 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.peurojekteuEopmuIljiIsyuHoeuirokDeungDem` | 프로젝트·업무·일지·이슈·회의록 등 데모 변경 사항은 브라우저에 저장되어 새로고침 후에도 유지됩니다. 초기화하면 처음 가상 데이터로 돌아갑니다. | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.peurojekteuYeokhalbyeolGwonhanYoyak` | 프로젝트 역할별 권한 요약 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.rogeuindoem` | 로그인됨 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.sanchulmulSeunginBanryeo` | 산출물 승인·반려 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.seunginBanryeo` | 승인·반려 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.siljeSeobeoInjeungSesyeonGwanri` | 실제 서버 인증·세션 관리 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.wbsPyeonjipIljeongByeongyeong` | WBS 편집·일정 변경 | screen.admin.demoSettingsPage |
| `screen.admin.demoSettingsPage.yeyakSilhaengSilsiganAlrimBalsong` | 예약 실행·실시간 알림 발송 | screen.admin.demoSettingsPage |
| `screen.auth.authContext.useauthneunAuthproviderAneseomanSayongha` | useAuth는 AuthProvider 안에서만 사용할 수 있습니다. | screen.auth.authContext |
| `screen.auth.password.yeongmunSusjaTeuksumunjareulGak1jaIsangP` | 영문·숫자·특수문자를 각 1자 이상 포함한 8~64자 (공백·한글 불가) | screen.auth.password |
| `screen.demo.message.aidiTtoneunBimilbeonhogaOlbareujiAnhseup` | 아이디 또는 비밀번호가 올바르지 않습니다. 남은 시도 {p1}회 | screen.demo.message |
| `screen.demo.message.alrimeulBulreoojiMoshaessseupnidaJamsiHu` | 알림을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요. | screen.demo.message |
| `screen.demo.message.bihwalseonghwadoenGyejeongipnidaHwalseon` | 비활성화된 계정입니다. 활성 계정으로만 PM을 위임할 수 있습니다. | screen.demo.message |
| `screen.demo.message.bihwalseonghwadoenGyejeongipnidaSiseutem` | 비활성화된 계정입니다. 시스템 관리자에게 문의해 주세요. | screen.demo.message |
| `screen.demo.message.bimilbeonhoreulP1HoeYeonsokJalmosIpryeok` | 비밀번호를 {p1}회 연속 잘못 입력하여 계정이 잠겼습니다. | screen.demo.message |
| `screen.demo.message.dangyeWanryo` | {stage} 완료 | screen.demo.message |
| `screen.demo.message.demostoreprovidergaPilyohapnida` | DemoStoreProvider가 필요합니다. | screen.demo.message |
| `screen.demo.message.geiteuSeunginjagaJijeongdoejiAnhaDangyeJ` | 게이트 승인 역할이 지정되지 않아 단계 전환을 진행할 수 없습니다. 멤버·설정에서 승인 역할을 먼저 지정해 주세요. | screen.demo.message |
| `screen.demo.message.geiteuSeunginjagaJijeongdoejiAnhassseupn` | 게이트 승인 역할이 지정되지 않았습니다 | screen.demo.message |
| `screen.demo.message.gongdongDamdangEopmuroBaejeongdoeeossseu` | 공동 담당 업무로 배정되었습니다 | screen.demo.message |
| `screen.demo.message.gongdongDamdangP1Myeong` |  공동 담당 {p1}명. | screen.demo.message |
| `screen.demo.message.hyeonjaeBimilbeonhogaIlchihajiAnhseupnid` | 현재 비밀번호가 일치하지 않습니다. | screen.demo.message |
| `screen.demo.message.hyeonjaeBimilbeonhoreulIpryeokhaeJuseyo` | 현재 비밀번호를 입력해 주세요. | screen.demo.message |
| `screen.demo.message.imiIPeurojekteuuiPmipnidaDareunMembeoreu` | 이미 이 프로젝트의 PM입니다. 다른 멤버를 선택해 주세요. | screen.demo.message |
| `screen.demo.message.injeungSeobeogaYeongyeoldoejiAnhaBimilbe` | 인증 서버가 연결되지 않아 비밀번호는 변경되지 않았습니다. 실제 인증 연동 후 사용할 수 있습니다. | screen.demo.message |
| `screen.demo.message.ipryeokhanGyejeongeulChateulSuEopsseupni` | 입력한 계정을 찾을 수 없습니다. 계정을 다시 확인해 주세요. | screen.demo.message |
| `screen.demo.message.modeunDangyegaWanryodoeeoPeurojekteureul` | 모든 단계가 완료되어 프로젝트를 완료 처리했습니다. | screen.demo.message |
| `screen.demo.message.p1DangyeroJeonhwanhaessseupnida` | {p1} 단계로 전환했습니다. | screen.demo.message |
| `screen.demo.message.p1HoeuiAeksyeonaitemeseoSaengseongdoeeos` | {p1} 회의 액션아이템에서 생성되었습니다. | screen.demo.message |
| `screen.demo.message.p1P2EopmuuiDamdangjaroBaejeongdoeeossseu` | {p1}{p2} 업무의 담당자로 배정되었습니다.{p3} | screen.demo.message |
| `screen.demo.message.p1P2P3GeomsugaYocheongdoeeossseupnidaGeo` | {p1} · {p2} {p3} 검수가 요청되었습니다. 검수 의견을 입력해 승인 또는 반려해 주세요. | screen.demo.message |
| `screen.demo.message.p1P2P3IJechuldoeeossjimanSeunginjagaEops` | {p1} · {p2} {p3} 이 제출되었지만 승인 역할이 없어 검수를 진행할 수 없습니다. 승인 역할 미지정은 자동 승인으로 처리되지 않습니다. | screen.demo.message |
| `screen.demo.message.p1PeurojekteuuiPmeuroJijeongdoeeossseupn` | {p1} 프로젝트의 PM으로 지정되었습니다. PM 권한이 함께 부여되었습니다. | screen.demo.message |
| `screen.demo.message.p1PeurojekteuuiPmiP2NimeuroByeongyeongdo` | {p1} 프로젝트의 PM이 {p2} 님으로 변경되어 PM 권한이 종료되었습니다. | screen.demo.message |
| `screen.demo.message.peurojekteugaSaengseongdoeeossseupnida5d` | 프로젝트가 생성되었습니다. 업무를 확인하고 담당자를 지정해 주세요. | screen.demo.message |
| `screen.demo.message.peurojekteuPmeuroWiimdoeeossseupnida` | 프로젝트 PM으로 위임되었습니다 | screen.demo.message |
| `screen.demo.message.peurojekteuPmYeokhaliIgwandoeeossseupnid` | 프로젝트 PM 역할이 이관되었습니다 | screen.demo.message |
| `screen.demo.message.peurojekteureulChateulSuEopsseupnida` | 프로젝트를 찾을 수 없습니다. | screen.demo.message |
| `screen.demo.message.peurojekteuSaengseongSiJadongeuroMandeul` | 프로젝트 생성 시 자동으로 만들어진 기본 개요입니다. 개요는 프로젝트 설정에서 수정할 수 있습니다. | screen.demo.message |
| `screen.demo.message.pilsuSanchulmuliSeungindoejiAnhaJeonhwan` | 필수 산출물이 승인되지 않아 전환할 수 없습니다: {p1} | screen.demo.message |
| `screen.demo.message.pmeulByeongyeonghalGwonhaniEopsseupnidaH` | PM을 변경할 권한이 없습니다. 현재 PM 또는 시스템 관리자만 위임할 수 있습니다. | screen.demo.message |
| `screen.demo.message.pmiP1NimeseoP2NimeuroByeongyeongdoeeosss` | PM이 {p1} 님에서 {p2} 님으로 변경되었습니다. | screen.demo.message |
| `screen.demo.message.saeBimilbeonhoreulIpryeokhaeJuseyo` | 새 비밀번호를 입력해 주세요. | screen.demo.message |
| `screen.demo.message.sanchulmulSeunginYocheongiDochakhaessseu` | 산출물 승인 요청이 도착했습니다 | screen.demo.message |
| `screen.demo.message.wiimDaesangSayongjareulChateulSuEopsseup` | 위임 대상 사용자를 찾을 수 없습니다. | screen.demo.message |
| `screen.gate.gateApproverPanel.dangye` | 단계 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.hyeonjaeDangye` | 현재 단계 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.members` | 승인할 멤버 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.mijijeong` | 미지정 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.noMembers` | 이 역할을 맡은 멤버가 없습니다 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.role` | 승인 역할 | screen.gate.gateApproverPanel |
| `screen.gate.gateApproverPanel.seunginSangtae` | 승인 상태 | screen.gate.gateApproverPanel |
| `screen.gate.text.banryeoP1Geon` | 반려 {p1}건 | screen.gate.text |
| `screen.gate.text.geomsuDaegiP1Geon` | 검수 대기 {p1}건 | screen.gate.text |
| `screen.gate.text.jeonhwanGaneung` | 전환 가능 | screen.gate.text |
| `screen.gate.text.jinhaengJung` | 진행 중 | screen.gate.text |
| `screen.gate.text.seunginjaMijijeong` | 승인 역할 미지정 | screen.gate.text |
| `screen.gate.text.seunginWanryo` | 승인 완료 | screen.gate.text |
| `screen.issue.text.gyeolhamGeomjeungeunQamanSuhaenghalSuIss` | 결함 검증은 QA만 수행할 수 있습니다. | screen.issue.text |
| `screen.issue.text.gyeolhamJonggyeoleunQamanSuhaenghalSuIss` | 결함 종결은 QA만 수행할 수 있습니다. | screen.issue.text |
| `screen.issue.text.ilbanIsyuYocheongJonggyeoleunPmmanSuhaen` | 일반 이슈·요청 종결은 PM만 수행할 수 있습니다. | screen.issue.text |
| `screen.issue.text.imiJonggyeoldoenIsyuipnida` | 이미 종결된 이슈입니다. | screen.issue.text |
| `screen.issue.text.noWorkflow` | 이 이슈의 상태를 바꿀 권한이 없습니다. | screen.issue.text |
| `screen.knowledge.aiDraft.chajuGyehoekEopmugaBieoIssseupnidaWbsIlj` | 차주 계획 업무가 비어 있습니다. WBS 일정을 확인해 주세요. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.dangyeSuhaengSeolmyeong` | 이 단계에서 할 일을 정리하고 필요한 작업으로 나눕니다. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.deiteoGujowaJeopgeunGwonhanJeongchaekJeo` | 데이터 구조와 접근 권한 정책 정의 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.deiteoGwonhanModelSeolgye` | 데이터·권한 모델 설계 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.deungNonuiSahangeulJeongrihaessseupnida` | 등 논의 사항을 정리했습니다. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.gineungBigineungYogusahangJeongriMitHapu` | 기능·비기능 요구사항 정리 및 합의 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.gwanryeonMunseoEopseum` | 관련 문서 없음 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.gwanryeonMunseoEopseumBonmun` | 현재 조회 가능한 지식 문서에서 근거를 찾지 못했습니다. 다른 용어로 질문하거나 문서를 먼저 등록해 주세요. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.gyeoljeongSahangeulMemoeseoChatjiMoshaes` | 결정 사항을 메모에서 찾지 못했습니다. 직접 입력해 주세요. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.haeksimGineungGaebal` | 핵심 기능 개발 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.hwamyeonUxSeolgye` | 화면·UX 설계 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.hyeoneopGeomsuwaSeunginJiwon` | 현업 검수와 승인 지원 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.hyeonhwangBunseokMitYogusahangSujip` | 현황 분석 및 요구사항 수집 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.igwanOpeunRolbaekGyehoekJeongri` | 이관·오픈·롤백 계획 정리 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.ihaegwangyejaInteobyuwaHyeonhaengPeurose` | 이해관계자 인터뷰와 현행 프로세스 분석 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.ihaengGyehoekSurip` | 이행 계획 수립 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.ipryeokdoenMemogaEopsseupnidaHoeuiNaeyon` | 입력된 메모가 없습니다. 회의 내용을 작성하면 초안을 만들 수 있습니다. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.jiyeonEopmu` | 지연 업무 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.jiyeonEopmuP1GeonuiIljeongJaejojeongYeob` | 지연 업무 {p1}건의 일정 재조정 여부를 검토해 주세요. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.johoeGaneunghanMunseoP1GeoneulGeungeoroJ` | 조회 가능한 문서 {p1}건을 근거로 정리했습니다. {p2} | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.juyoSayongjaSinarioGijunHwamyeonSeolgye` | 주요 사용자 시나리오 기준 화면 설계 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.mihaegyeolIsyu` | 미해결 이슈 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.oebuSiseutemYeongyeMitDeiteoIgwanPeuroge` | 외부 시스템 연계 및 데이터 이관 프로그램 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.p1Geon` | {p1}건 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.p1P2GiganDonganP3GeonuiEopmureulWanryoha` | {p1}~{p2} 기간 동안 {p3}건의 업무를 완료했고, 전체 진척률은 {p4}%입니다. 미해결 이슈 {p5}건과 지연 업무 {p6}건을 확인했습니다. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.p1Suhaeng` | {p1} 수행 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.p1Wanryo` | {p1} 완료 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.sayongjaGeomsuJiwon` | 사용자 검수 지원 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.simgakdoNopeunIsyuuiJochiDamdangjawaGiha` | 심각도 높은 이슈의 조치 담당자와 기한을 확정해 주세요. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.sinarioGibanTonghapTeseuteuwaGyeolhamJoc` | 시나리오 기반 통합 테스트와 결함 조치 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.teseuteuDangyeJincheok` | 테스트 단계 진척 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.teukiYocheongSahangiEopsseupnida` | 특이 요청 사항이 없습니다. | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.tonghapTeseuteuSuhaeng` | 통합 테스트 수행 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.unyeongIgwangwaOpeunHuMoniteoring` | 운영 이관과 오픈 후 모니터링 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.unyeongIgwanMitAnjeonghwa` | 운영 이관 및 안정화 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.yeongyeBaechiGaebal` | 연계·배치 개발 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.yogusahangJeonguiseoJakseong` | 요구사항 정의서 작성 | screen.knowledge.aiDraft |
| `screen.knowledge.aiDraft.yogusahangUseonsunwiGijunGineungGuhyeon` | 요구사항 우선순위 기준 기능 구현 | screen.knowledge.aiDraft |
| `screen.knowledge.knowledgeDocs.beojeon` | 버전 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.beojeonIryeok` | 버전 이력 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.bonmun` | 본문 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.bonmuneulIpryeokhaeJuseyo` | 본문을 입력해 주세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.buseo` | 부서 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.buseoGonggae` | 부서 공개 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.buseoreulSeontaekhaeJuseyo` | 부서를 선택해 주세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.cheosJisikMunseoreulJakseonghaeJojikJisi` | 첫 지식 문서를 작성해 조직 지식을 축적해 보세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.choecho` | · 최초 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.choegeunSujeong` | · 최근 수정 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.eseoJeojangdoenMunseoroWonbonRingkeugaYu` | 에서 저장된 문서로 원본 링크가 유지됩니다. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.geomsaekeonaPilteoreulByeongyeonghaeJuse` | 검색어나 필터를 변경해 주세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.geomsaekGyeolgwagaEopsseupnida` | 검색 결과가 없습니다 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.gonggaeBeomwi` | 공개 범위 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.gwonhanBoanPeurojekteu` | 권한, 보안, 프로젝트 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.hoeuirok` | 회의록 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.hoeuirokeseoJeojang` | 회의록에서 저장 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.isyu` | 이슈 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.isyueseoJeojang` | 이슈에서 저장 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jakseong` | 작성 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jemok` | 제목 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jemokBonmunTaegeuGeomsaek` | 제목·본문·태그 검색 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jemokeulIpryeokhaeJuseyo` | 제목을 입력해 주세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jeoncheBuseo` | 전체 부서 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jeoncheGonggaeBeomwi` | 전체 공개 범위 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jeonsaGonggae` | 전사 공개 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jisikMunseo` | 지식 문서 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jisikMunseoJakseong` | 지식 문서 작성 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.jisikMunseoSujeong` | 지식 문서 수정 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.johoeGaneunghanJisikMunseogaEopsseupnida` | 조회 가능한 지식 문서가 없습니다 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.membeoJeonyong` | 멤버 전용 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.naeyongSujeong` | 내용 수정 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.peurojekteu` | 프로젝트 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.peurojekteueseoEoteunJisikeulMunseoroNam` | 프로젝트에서 얻은 지식을 문서로 남겨 보세요. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.seontaek` | 선택 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.sujeongil` | 수정일 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.sujeongMemo` | 수정 메모 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.sujeongSiSaeBeojeoniSaengseongdoegoIjeon` | 수정 시 새 버전이 생성되고 이전 버전 이력이 유지됩니다. | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.taegeu` | 태그 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.taegeuSwimpyoGubun` | 태그 (쉼표 구분) | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.wonbonYeolgi` | 원본 열기 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.yeBoantimUigyeonBanyeong` | 예: 보안팀 의견 반영 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.knowledgeDocs.yeongyeolEopseum` | 연결 없음 | screen.knowledge.knowledgeDocs |
| `screen.knowledge.page.demoDocNotice` | 회의록·이슈에서 저장한 데모 지식 문서입니다. 지식 허브는 노트 화면에서 봅니다. | screen.knowledge.page |
| `screen.knowledge.page.goNotes` | 노트의 지식 허브로 가기 | screen.knowledge.page |
| `screen.mywork.approvalTab.geomsuhagi` | 검수하기 | screen.mywork.approvalTab |
| `screen.mywork.approvalTab.naegeJijeongdoenSeunginYocheongiEopsseup` | 나에게 온 승인 요청이 없습니다 | screen.mywork.approvalTab |
| `screen.mywork.approvalTab.peurojekteuPmiGeiteuSeunginjaroJijeongha` | 게이트 승인 역할을 맡은 프로젝트에 산출물이 제출되면 이곳에 표시됩니다. 본인이 제출한 산출물은 나오지 않습니다. | screen.mywork.approvalTab |
| `screen.project.inactivity.approachingArchive` | 프로젝트가 비활동 상태입니다. 계속 사용할 경우 사용 유지 처리를 해 주세요. | screen.project.inactivity |
| `screen.project.inactivity.archived` | 보관된 프로젝트입니다. 복원 전까지 읽기 전용입니다. | screen.project.inactivity |
| `screen.project.inactivity.keepActive` | 사용 유지 | screen.project.inactivity |
| `screen.project.inactivity.restore` | 프로젝트 복원 | screen.project.inactivity |
| `screen.project.inactivity.updateFailed` | 프로젝트 상태를 변경하지 못했습니다. | screen.project.inactivity |
| `screen.project.missingReason.ACTION_ITEM_UNREGISTERED` | 업무로 만들지 않은 액션아이템 | 누락 의심 사유 |
| `screen.project.missingReason.MISSING_ASSIGNEE_OR_DUE` | 담당 또는 기한 없음 | 누락 의심 사유 |
| `screen.project.missingReason.OVERDUE` | 마감 경과 | 누락 의심 사유 |
| `screen.project.missingReason.STALE_IN_PROGRESS` | 3영업일 무기록 | 누락 의심 사유 |
| `screen.project.missingTarget.ACTION_ITEM` | 액션아이템 | 누락 의심 대상 |
| `screen.project.missingTarget.TASK` | 업무 | 누락 의심 대상 |
| `screen.project.phaseGate.approve` | 승인 | screen.project.phaseGate |
| `screen.project.phaseGate.approved` | 승인 결과를 기록했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.commentLabel` | {phase} 승인 의견 | screen.project.phaseGate |
| `screen.project.phaseGate.commentPlaceholder` | 승인 의견 또는 반려 사유 | screen.project.phaseGate |
| `screen.project.phaseGate.complete` | 완료 | screen.project.phaseGate |
| `screen.project.phaseGate.completed` | 단계를 완료했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.description` | 단계 이동은 승인 없이 진행하고, 게이트 판정은 선택적으로 기록합니다. | screen.project.phaseGate |
| `screen.project.phaseGate.eventCompleted` | 단계 완료 | screen.project.phaseGate |
| `screen.project.phaseGate.eventPassed` | 게이트 승인 | screen.project.phaseGate |
| `screen.project.phaseGate.eventRejected` | 게이트 반려 | screen.project.phaseGate |
| `screen.project.phaseGate.eventStarted` | 단계 시작 | screen.project.phaseGate |
| `screen.project.phaseGate.gatePassed` | 승인 | screen.project.phaseGate |
| `screen.project.phaseGate.gatePending` | 판정 대기 | screen.project.phaseGate |
| `screen.project.phaseGate.gateRejected` | 반려 | screen.project.phaseGate |
| `screen.project.phaseGate.history` | 판정 이력 | screen.project.phaseGate |
| `screen.project.phaseGate.historyFailed` | 이력을 불러오지 못했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.loadFailed` | 단계 정보를 불러오지 못했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.noHistory` | 기록된 이력이 없습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.noPhases` | 등록된 단계가 없습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.reject` | 반려 | screen.project.phaseGate |
| `screen.project.phaseGate.rejected` | 반려 결과를 기록했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.requestFailed` | 요청을 처리하지 못했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.requestFailedHint` | 요청을 처리하지 못했습니다. 권한과 입력값을 확인해 주세요. | screen.project.phaseGate |
| `screen.project.phaseGate.start` | 시작 | screen.project.phaseGate |
| `screen.project.phaseGate.started` | 단계를 시작했습니다. | screen.project.phaseGate |
| `screen.project.phaseGate.statusCompleted` | 완료 | screen.project.phaseGate |
| `screen.project.phaseGate.statusInProgress` | 진행 중 | screen.project.phaseGate |
| `screen.project.phaseGate.statusNotStarted` | 시작 전 | screen.project.phaseGate |
| `screen.project.phaseGate.title` | 프로젝트 단계 및 승인 | screen.project.phaseGate |
| `screen.project.projectCode.prtYeondoIlryeonbeonhoHyeongsikeuroSiseu` | PRT-연도-일련번호 형식으로 시스템이 자동 발급합니다. | screen.project.projectCode |
| `screen.project.projectDetailBoard.alSuEopseum` | 알 수 없음 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombu` | 첨부 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombudoenPailiEopsseupnida` | 첨부된 파일이 없습니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombuP1Gae` | 첨부 {p1}개 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombuPail` | 첨부 파일 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombuPaileunBeuraujeoMemoriemanPyosido` | 첨부 파일은 브라우저 메모리에만 표시되는 로컬 데모입니다. 서버 업로드나 파일 저장은 이루어지지 않습니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.cheombuPaileunP1GaekkajiSeontaekhalSuIsseupnida` | 첨부 파일은 {p1}개까지 선택할 수 있습니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gae` | 개 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesigeul` | 게시글 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesigeuleulSakjehalkkayo` | 게시글을 삭제할까요? | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesigeuliEopsseupnida` | 게시글이 없습니다 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesigeulJakseong` | 게시글 작성 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesigeulSujeong` | 게시글 수정 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gesipan` | 게시판 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gongji` | 공지 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gongjineunPmiSangdanGojeonghalSuIssseupn` | 공지는 PM이 상단 고정할 수 있습니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.gongjiwaJaryoreulGongyuhapnidaPmiGongjir` | 공지와 자료를 공유합니다. PM이 공지를 상단 고정하면 프로젝트 개요의 고정 공지에 반영됩니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.jaryoGongyu` | 자료 공유 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.jemok` | 제목 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.jemokeulIpryeokhaeJuseyo` | 제목을 입력해 주세요. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.naeyong` | 내용 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.naeyongeulIpryeokhaeJuseyo` | 내용을 입력해 주세요. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.pailSeontaekRokeolDemoSiljeEoprodeuEopse` | 파일 선택 (로컬 데모 · 실제 업로드 없음) | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.peurojekteuGongjinaJaryoGongyuGeuleulJak` | 프로젝트 공지나 자료 공유 글을 작성해 보세요. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.rokeolDemo` | 로컬 데모 | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.sakjehanGesigeuleunBokguhalSuEopsseupnid` | 삭제한 게시글은 복구할 수 없습니다. | screen.project.projectDetailBoard |
| `screen.project.projectDetailBoard.sangdanGojeong` | 상단 고정 | screen.project.projectDetailBoard |
| `screen.project.projectDetailDeliverables.beojeonIryeokChoesinBeojeonIryeokYuji` | 버전 이력 (최신 버전 이력 유지) | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.byeongyeongSahanginaGeomsuYocheongSahang` | 변경 사항이나 검수 요청 사항 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.chadan` | 차단 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.daeumDangyeJeonhwanChadanPilsuSanchulmul` | 다음 단계 전환 차단 · 필수 산출물 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.dangye` | 단계 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.dangyebyeolPilsuSanchulmuliModuSeungindo` | 단계별 필수 산출물이 모두 승인되어야 다음 단계로 전환할 수 있습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.dangyeJeonhwaneunPeurojekteuPmmanSuhaeng` | 단계 전환은 프로젝트 PM만 수행할 수 있습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geiteuGyeolgwaGirok` | 게이트 결과 기록 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geiteuSeunginja` | 게이트 승인 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsu` | 검수 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsuGyeolgwawaSayureulIpryeokhaseyo` | 검수 결과와 사유를 입력하세요 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsuja` | 검수자 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsuja2` | 검수자: | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsuUigyeon` | 검수 의견 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geomsuUigyeoneunPilsuipnida` | 검수 의견은 필수입니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.geonMiseungin` | 건 미승인 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.girokiEopsseupnida` | 기록이 없습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.gyehoek` | · 계획 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.gyehoekDaebi` | (계획 대비 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.hyeonjae` | 현재 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.hyeonjaeBeojeon` | 현재 버전 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.hyeonjaeDangye` | 현재 단계 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.ijeonBeojeonIryeokeunYujidoepnidaRokeolD` | 이전 버전 이력은 유지됩니다. 로컬 데모 파일명만 기록됩니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.ilJiyeon` | 일 지연) | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.jechuldoenBeojeoniEopsseupnida` | 제출된 버전이 없습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.jechulMemo` | 제출 메모 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.jechulSiJadongeuroDaeumBeojeoniBuyeodoep` | → 제출 시 자동으로 다음 버전이 부여됩니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.p1DangyeSanchulmuliEopsseupnida` | {p1} 단계 산출물이 없습니다 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.p1Geomsu` | {p1} 검수 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.p1SaeBeojeonJechul` | {p1} · 새 버전 제출 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.pailEoprodeuneunRokeolDemoipnidaSeobeoeJ` | 파일 업로드는 로컬 데모입니다. 서버에 저장되지 않으며, 실제 서비스 연결 전에는 업로드 완료로 표시하지 않습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.paileulSeontaekhamyeonPailmyeongiGirokdo` | 파일을 선택하면 파일명이 기록됩니다 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.pailSeontaekRokeolDemo` | 파일 선택 (로컬 데모) | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.pilsu` | 필수 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.rokeolDemo` | 로컬 데모 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.rokeolDemoPailmyeongeulIpryeokhageonaPai` | 로컬 데모 파일명을 입력하거나 파일을 선택해 주세요. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.saeBeojeoneulJechulhaessseupnidaIjeonBeo` | 새 버전을 제출했습니다. 이전 버전 이력은 그대로 유지됩니다. 로컬 데모이므로 실제 파일은 업로드되지 않았습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.saeBeojeonJechul` | 새 버전 제출 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.sanchulmuleulBanryeohaessseupnidaSayugaG` | 산출물을 반려했습니다. 사유가 기록됩니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.sanchulmuleulSeunginhaessseupnida` | 산출물을 승인했습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.sanchulmulGeomsu` | 산출물·검수 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.sanchulmulMokrokiJeonguidoemyeonGeomsuHe` | 산출물 목록이 정의되면 검수 흐름을 관리할 수 있습니다. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.seontaek` | 선택 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.seungin` | 승인 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.seunginTtoneunBanryeowaHamkkeGeomsuUigye` | 승인 또는 반려와 함께 검수 의견을 필수로 입력해 주세요. | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailDeliverables.silje` | · 실제 | screen.project.projectDetailDeliverables |
| `screen.project.projectDetailGantt.barLabel` | {name} · 계획 {start} ~ {end} · 진척 {progress}% | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.collapseStage` | {stage} 접기 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.daysLateLong` | 종료일 {days}일 지남 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.done` | 완료 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.emptyBody` | WBS에서 업무를 등록하고 기간을 정하면 여기에 일정 막대가 보입니다. 프로젝트 기간·마일스톤·오늘은 미리 볼 수 있습니다. | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.emptyTitle` | 아직 등록된 업무가 없습니다 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.expandStage` | {stage} 펼치기 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.footnote` | 업무 이름이나 막대를 누르면 업무 상세가 열립니다. 막대 길이는 WBS 일정, 진한 부분은 진척률입니다. 일정을 바꾸려면 WBS에서 수정하세요. | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.goWbs` | WBS로 가기 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.late` | 지연 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legend` | 범례 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendDependency` | 선행 관계 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendDone` | 완료 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendLate` | 지연(종료일 지남) | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendMilestone` | 마일스톤 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendProgress` | 진행(진한 부분이 진척) | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.legendToday` | 오늘 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.month` | {month}월 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.nameColumn` | 단계 · 업무 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.noSchedule` | 일정 없음 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.progressColumn` | 진척 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.readOnly` | 조회 전용 · 일정 수정은 WBS에서 합니다 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.scrollToday` | 오늘로 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.today` | 오늘 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.toolbar` | 간트 보기 설정 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.unassigned` | 담당자 미지정 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.viewMode` | 보기 단위 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.weekRange` | {start}~{end} | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.year` | {year}년 | screen.project.projectDetailGantt |
| `screen.project.projectDetailGantt.yearMonth` | {year}년 {month}월 | screen.project.projectDetailGantt |
| `screen.project.projectDetailIssues.balsaengHwangyeong` | 발생 환경 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.botong` | 보통 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.cheoriSangtae` | 처리 상태 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.chimyeong` | 치명 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.daeumSangtaeroJinhaenghalSuIssseupnidaJo` | 다음 상태로 진행할 수 있습니다. 종결 시 지식 허브 저장을 권장합니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.damdangja` | 담당자 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.dangye` | 단계 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.deungrok` | 등록 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.deungrok2` | 등록 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.deungrokdoenIsyugaEopsseupnida` | 등록된 이슈가 없습니다 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.deungrokja` | 등록자 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.geon` | 건 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gihanGyeonggwa` | 기한 경과 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gwanryeonJakeop` | 관련 작업 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gwonhanGyuchikGyeolhamGeomjeungJonggyeol` | 권한 규칙: 결함 검증·종결은 QA, 일반 이슈·요청 종결은 PM만 가능합니다. 종결 후 재오픈하면 횟수가 기록됩니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gyeolham` | 결함 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gyeolhameunJaehyeonJeolchareulPilsuroIpr` | 결함은 재현 절차를 필수로 입력해야 합니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.gyeolhamIlbanIsyuYocheongeulDeungrokhamy` | 결함·일반 이슈·요청을 등록하면 처리 흐름을 관리할 수 있습니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.hoe` | 회 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.hwangyeong` | 환경 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.ilbanIsyu` | 일반 이슈 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.imiJisikHeobeueJeojangdoenIsyuipnida` | 이미 지식 허브에 저장된 이슈입니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.isyugaDeungrokdoeeossseupnidaSangseHwamy` | 이슈가 등록되었습니다. 상세 화면에서 확인 → 조치 → 검증 → 종결 순서로 진행할 수 있습니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.isyuGyeolhamDeungrok` | 이슈·결함 등록 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.isyureulJaeopeunhaessseupnidaJaeopeunHoe` | 이슈를 재오픈했습니다. 재오픈 횟수가 증가합니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.isyuSangse` | 이슈 상세 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jaehyeonJeolcha` | 재현 절차 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jaeopeun` | 재오픈 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jaeopeunBalsaeng` | 재오픈 발생 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jaeopeunGwonhaniEopsseupnidaGyeolhameunQ` | 재오픈 권한이 없습니다. 결함은 QA·PM, 일반 이슈는 PM만 재오픈할 수 있습니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jaeopeunP1Hoe` | · 재오픈 {p1}회 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jemok` | 제목 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jemokeulIpryeokhaeJuseyo` | 제목을 입력해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jemokGeomsaek` | 제목 검색 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jeoncheSangtae` | 전체 상태 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jeoncheSimgakdo` | 전체 심각도 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jeoncheYuhyeong` | 전체 유형 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jochiGihan` | 조치 기한 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jochiGihaneulSeontaekhaeJuseyo` | 조치 기한을 선택해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jogeoneMatneunIsyugaEopsseupnida` | 조건에 맞는 이슈가 없습니다 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jonggyeol` | 종결 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jonggyeoldoenIsyureulJisikHeobeueJeojang` | 종결된 이슈를 지식 허브에 저장했습니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.jonggyeolP1` | · 종결 {p1} | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.kbMunseoBogi` | KB 문서 보기 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.m1MembeoJeonyongPeurojekteuJeopgeun2403O` | 1. 멤버 전용 프로젝트 접근 2. 403 오류 확인 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.miipryeok` | 미입력 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.mijijeong` | 미지정 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.mijonggyeolGyeolham` | 미종결 결함 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.mijonggyeolIsyu` | 미종결 이슈 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.nateum` | 낮음 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.nopeum` | 높음 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.p1RoByeongyeong` | {p1}로 변경 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.p1Sangse` | {p1} 상세 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.p1SangtaeroByeongyeonghaessseupnida` | {p1} 상태로 변경했습니다. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.pilteoreulChogihwahageonaDareunGeomsaeke` | 필터를 초기화하거나 다른 검색어를 입력해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.sangtae` | 상태 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.simgakdo` | 심각도 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.simgakdoreulSeontaekhaeJuseyo` | 심각도를 선택해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yeChrome131Windows11Sanaemang` | 예: Chrome 131 / Windows 11 / 사내망 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yeMembeoJeonyongPeurojekteuJeopgeunSi403` | 예: 멤버 전용 프로젝트 접근 시 403 오류 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yeongyeolEopseum` | 연결 없음 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yocheong` | 요청 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yuhyeong` | 유형 | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yuhyeongeulSeontaekhaeJuseyo` | 유형을 선택해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailIssues.yuhyeongSimgakdoJemokJochiGihaneunPilsui` | 유형·심각도·제목·조치 기한은 필수입니다. 결함은 재현 절차를 반드시 입력해 주세요. | screen.project.projectDetailIssues |
| `screen.project.projectDetailKanban.damdangjaJeonche` | 담당자 전체 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.dangyeDamdangjaPilteoreulByeongyeonghage` | 단계·담당자 필터를 변경하거나 WBS에서 업무를 추가해 주세요. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.dangyeJeonche` | 단계 전체 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.gaeKadeuKadeureulDeuraegeuhamyeonWbswaSa` | 개 카드 · 카드를 드래그하면 WBS와 상태가 함께 변경됩니다 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.gyeolham` | 결함 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.handoEopseum` | 한도 없음 (∞) | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.iKeolreomeuroKadeureulIdonghaseyo` | 이 컬럼으로 카드를 이동하세요 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.jinhaengJunginEopmureulMeonjeoWanryoroId` | . 진행 중인 업무를 먼저 완료로 이동해 병목을 해소하세요. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.keolreombyeolDongsiJinhaengEopmuSureulJe` | 컬럼별 동시 진행 업무 수를 제한합니다. 한도를 넘으면 경고가 표시됩니다. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.magamilgwaOneulGijunNameunIlsu` | 마감일과 오늘 기준 남은 일수 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.manByeongyeonghalSuIssseupnidaHyeonjaeGy` | )만 변경할 수 있습니다. 현재 계정은 조회만 가능합니다. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.p1P2GeonHandoP3Geon` | {p1} {p2}건 / 한도 {p3}건 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.pilteoJogeoneHaedanghaneunEopmugaEopsseu` | 필터 조건에 해당하는 업무가 없습니다 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wanryo` | 완료 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wanryoKeolreomeunWipHandoreulJeokyonghaj` | 완료 컬럼은 WIP 한도를 적용하지 않습니다. 상태를 완료로 변경하면 진척률이 100%로 갱신되고 변경 이력에 기록됩니다. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wipHando` | WIP 한도 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wipHandoChogwa` | WIP 한도 초과 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wipHandoneun1IsangieoyaHapnida` | WIP 한도는 1 이상이어야 합니다. | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wipHandoSeoljeong` | WIP 한도 설정 | screen.project.projectDetailKanban |
| `screen.project.projectDetailKanban.wipHandoSeoljeongeunPeurojekteuPm` | WIP 한도 설정은 프로젝트 PM( | screen.project.projectDetailKanban |
| `screen.project.projectDetailMissing.aiDraft` | AI 초안 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.boninHangmokman` | 본인 항목만 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.completionConditions` | 완료 조건 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.damdangjaMijijeong` | 담당자 미지정 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.deliverable` | 결과물 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.gihan` | 기한 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.gijunil` | 기준일 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.goal` | 목표 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.hoeuirokWonbon` | 회의록 원본 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.hyeonjaeGijuneuroHwakindoenNurakUisimEop` | 현재 기준으로 확인된 누락 의심 업무가 없습니다. | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.jincheokGirokEopseumEunJinhaengJungEopmu` | ‘진척 기록 없음’은 진행 중 업무 중 기본 3영업일 동안 진척률 변경이나 업무일지 기록이 없는 경우를 의미합니다. 공휴일은 반영하지 않는 데모 규칙입니다. | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.membeoneunBoninegeBaejeongdoenHangmokman` | 멤버는 본인에게 배정된 항목만 조회합니다. | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.nurakUisimEopmu` | 누락 의심 업무 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.nurakUisimHangmokiEopsseupnida` | 누락 의심 항목이 없습니다 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.pmeunPeurojekteuJeoncheHangmokeulJohoeha` | PM은 프로젝트 전체 항목을 조회합니다. | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.pmJeoncheJohoe` | PM 전체 조회 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.questions` | 확인 필요 사항 | screen.project.projectDetailMissing |
| `screen.project.projectDetailMissing.seontaekhanSayueHaedanghaneunHangmokiEop` | 선택한 사유에 해당하는 항목이 없습니다. | screen.project.projectDetailMissing |
| `screen.project.projectDetailOverview.actionItem` | 회의 액션아이템 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiEndDelay` | AI: {days}영업일 지연 예상 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLateRisk` | 지연 위험 {count}건 · AI | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineBase` | AI 분석 {date} | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineBehind` | 진행 부진 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineForbidden` | AI 리스크는 볼 수 있는 권한이 없어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineLabel` | AI 리스크 요약 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineLoading` | AI 리스크를 불러오는 중이에요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineNoOverload` | 과부하 없음 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineNotAnalyzed` | AI 리스크는 아직 분석 전이에요. 다음 자동 분석 뒤에 보여요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineNotScored` | 위험 점수 미산정 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineOpen` | AI 리스크 자세히 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineOpenScreen` | AI 리스크 화면 열기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineOverloaded` | 과부하 {count}명 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.aiLineScore` | 위험 {value}점 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.attentionTitle` | 확인이 필요한 업무 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.baseDate` | 기준일 {date} | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.calendarError` | 캘린더 일정을 불러오지 못해 마일스톤·마감만 보여요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.countValue` | {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.daysLate` | {days}일 지남 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.dept` | 주관 부서 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.dueOn` | {date} 마감 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.elapsedLabel` | 기간 경과 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.endOn` | {date} 종료 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesAxisThisWeek` | 이번 주 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesAxisWeek` | {weeks}주 전 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesOff` | 이슈 기능을 쓰지 않는 프로젝트입니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesOpen` | 미해결 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesOpenPage` | 이슈 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTitle` | 이슈 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTrend` | 최근 4주 등록 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTrendThisWeek` | 이번 주 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTrendUnsupported` | 등록일 정보가 없어 추이를 표시할 수 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTrendWeek` | {weeks}주 전 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.issuesTruncated` | 이슈가 많아 최근 일부만 셌습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.kindEvent` | 일정 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.kindMilestone` | 마일스톤 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.kindTask` | 마감 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.lateCount` | 지연 업무 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.lateCountSub` | 종료일이 지난 미완료 업무 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.lateEmpty` | 지연된 업무가 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.loading` | 불러오는 중… | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.members` | 참여 인원 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.membersOnly` | 멤버 전용 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.membersValue` | {count}명 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.milestoneLateText` | 지연 · 미완료 업무 남음 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.missingEmpty` | 누락이 의심되는 업무가 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.moreCount` | 외 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.moreCountAtLeast` | 외 {count}건 이상 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myDue` | {date} 마감 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myEmpty` | 이 프로젝트에서 맡은 업무가 없어요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myLate` | {days}일 지남 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myMore` | 외 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myNoDue` | 종료일 없음 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myOpenAll` | 내 업무에서 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myTitle` | 내 할 일 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.myToday` | 오늘 마감 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.noDue` | 종료일 없음 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.noPeriod` | 기간이 정해지지 않아 경과율을 계산하지 않습니다 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.noticeCollapse` | 고정 공지 접기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.noticeExpand` | 고정 공지 펼치기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.notStartedEmpty` | 시작일이 지났는데 시작하지 않은 업무가 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.notStartedSince` | 시작일 {days}일 지남 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.overdueEnd` | 종료일 {days}일 지남 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.period` | 기간 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.pinnedNotice` | 고정 공지 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.progress` | 전체 진척률 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.progressTip` | 최하위 업무의 진척률을 예상 작업량으로 가중 평균한 값입니다. 자동 계산되며 직접 수정할 수 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.progressTipLabel` | 전체 진척률 계산 기준 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.remaining` | D-{days} | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.retry` | 다시 시도 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stageCurrent` | 현재 단계 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stageOpen` | {stage} 단계 WBS 열기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stages` | 단계 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stageTip` | 단계 안 최하위 업무의 진척률을 예상 작업량으로 가중 평균합니다. 단계를 누르면 WBS에서 해당 단계를 펼쳐 보여 줍니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stageTipLabel` | 단계별 진척률 계산 기준 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.startDesc` | 업무를 등록하면 내 할 일과 확인이 필요한 업무가 이곳에 보여요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.startMemberHint` | PM이 업무를 등록하면 여기에 보여요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.startOn` | {date} 시작 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.startTitle` | 시작하기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.statusTitle` | 프로젝트 상태 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepDone` | 완료 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepEvents` | 일정 등록 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepEventsAction` | 등록 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepEventsDesc` | 착수 회의 같은 캘린더 일정을 넣어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMembers` | 멤버 확인 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMembersAction` | 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMembersDesc` | 담당자로 지정할 사람을 확인해요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMilestones` | 마일스톤 정하기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMilestonesAction` | 등록 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepMilestonesDesc` | 중요한 날짜를 먼저 정해 두세요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepTasks` | 업무 계획 만들기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepTasksAction` | 만들기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepTasksAi` | AI 초안 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.stepTasksDesc` | WBS에 업무를 직접 넣거나 AI 초안으로 만들어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.tabLate` | 지연 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.tabMissing` | 누락 의심 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.tabNotStarted` | 시작 안 됨 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.tabUnassigned` | 담당자 없음 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.unassigned` | 미지정 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.unassignedEmpty` | 담당자가 없는 업무가 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.untilEnd` | 종료까지 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingAllDay` | 종일 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingEmpty` | 앞으로 {days}일 동안 예정된 마일스톤·일정·마감이 없어요. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingMore` | 외 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingOpenCalendar` | 캘린더에서 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingOpenWbs` | 간트에서 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingRange` | 앞으로 {days}일 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingTitle` | 다가오는 일정 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.upcomingToday` | 오늘 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictAiDelayMain` | AI 분석에서 종료가 {days}영업일 지연될 것으로 예상돼요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictAiDelaySub` | AI {days}영업일 지연 예상 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictBehindMain` | 기간은 {elapsed}% 지났는데 진척률은 {progress}%예요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictBehindSub` | {gap}%p 뒤처져 있어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictCaution` | 주의 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictDone` | 완료 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictDoneText` | 프로젝트가 끝났어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictLateMain` | 종료일이 지난 업무가 {count}건 있어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictLateSub` | 지연 업무 {count}건 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictNoLate` | 지연된 업무가 없어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictNumbersSub` | 진척률 {progress}% · 기간 {elapsed}% 경과 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictOk` | 정상 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictOnTrackMain` | 일정대로 진행 중이에요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictOverdueMain` | 종료일이 {days}일 지났는데 아직 끝나지 않았어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictPreparing` | 준비 중 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictPreparingSub` | 업무 계획을 만들면 진행 상황을 판단해요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictPreparingText` | 아직 등록된 업무가 없어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictRisk` | 위험 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictTip` | 위험: 진척률이 기간 경과율보다 20%p 이상 뒤처지거나 종료일이 지남. 주의: 10%p 이상 뒤처지거나 지연 업무가 있거나 AI 분석에서 종료 지연이 예상됨. 준비 중: 등록된 업무가 없음. 그 밖은 정상. | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictTipLabel` | 판정 기준 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictUnknown` | 판단 보류 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.verdictUnknownText` | 기간이나 진척률이 정해지지 않아 판단하지 않았어요 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.viewAllLate` | WBS에서 전체 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.viewAllMissing` | 누락 의심 전체 보기 | screen.project.projectDetailOverview |
| `screen.project.projectDetailOverview.wbsOff` | WBS 기능을 쓰지 않는 프로젝트라 업무·마일스톤 정보가 없습니다. | screen.project.projectDetailOverview |
| `screen.project.projectDetailWbs.aiWbsChoan` | AI WBS 초안 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.chongYesangJakeopryang` | 총 예상 작업량 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.daegi` | 대기 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.damdangja` | 담당자 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.damdangjaMijijeongTtoneunSijakiliJinassn` | 담당자 미지정 또는 시작일이 지났는데 진척이 없는 업무 수 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.deungrokdoenEopmugaEopsseupnida` | 등록된 업무가 없습니다 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.eopmu` | 업무 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.eopmumyeong` | 업무명 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.eopseum` | 없음 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.geon` | 건 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.giganJincheokryulJadongGyesan` | · 기간·진척률 자동 계산 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.gwanri` | 관리 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.gyeolham` | 결함 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.hawijakeop` | 하위작업 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.hyeonjaeDangye` | 현재 단계 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jakeop` | 작업 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jakeopeulChugahamyeonDangyebyeolGyecheun` | 작업을 추가하면 단계별 계층 구조로 관리할 수 있습니다. | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jincheokryul` | 진척률 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jinhaeng` | 진행 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jiyeon` | 지연 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jongryoil` | 종료일 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.jongryoiliJinassneundeWanryodoejiAnheunE` | 종료일이 지났는데 완료되지 않은 업무 수 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.mailseuton` | 마일스톤 · | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.nurakUisim` | 누락 의심 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.oeP1` | 외 {p1} | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.p1P2SangwiEopmuuiGiganeunHawiJakeopeseoJ` | {p1} · {p2} 상위 업무의 기간은 하위 작업에서, 진척률은 예상 작업량 가중으로 자동 계산됩니다. 3단계(단계 > 작업 > 하위작업) 구조이며 완료 → 시작 의존관계만 지원합니다. | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.sangtae` | 상태 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.sangwiP1` | 상위 · {p1} | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.seonhaengjakeop` | 선행작업 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.seontaekhanDangye` | 선택한 단계 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.sijakil` | 시작일 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.wanryo` | 완료 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.wbsJadongGyesanAnnae` | WBS 자동 계산 안내 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.yeongyeol` | 연결 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.yesangJakeopryang` | 예상 작업량 | screen.project.projectDetailWbs |
| `screen.project.projectDetailWbs.yesangJakeopryangSeolmyeong` | 예상 작업량 설명 | screen.project.projectDetailWbs |
| `screen.project.serverProject.guseongwon` | 구성원 | screen.project.serverProject |
| `screen.risk.text.byeongmokGugan` | 병목 구간 | screen.risk.text |
| `screen.risk.text.daepyoP1P2IlGyeonggwa` | 대표: {p1} ({p2}일 경과) | screen.risk.text |
| `screen.risk.text.iljeongJiyeon` | 일정 지연 | screen.risk.text |
| `screen.risk.text.inryeokPyeonjung` | 인력 편중 | screen.risk.text |
| `screen.risk.text.jiyeonEopmuEopseum` | 지연 업무 없음 | screen.risk.text |
| `screen.risk.text.mijijeong` | 미지정 | screen.risk.text |
| `screen.risk.text.p1EgeMiwanryoEopmuP2GeonJipjung` | {p1}에게 미완료 업무 {p2}건 집중 | screen.risk.text |
| `screen.risk.text.p1EHusokJakeopJipjung` | {p1}에 후속 작업 집중 | screen.risk.text |
| `screen.risk.text.p1Gae` | {p1}개 | screen.risk.text |
| `screen.risk.text.p1GaeHuhaeng` | {p1}개 후행 | screen.risk.text |
| `screen.risk.text.p1Geon` | {p1}건 | screen.risk.text |
| `screen.risk.text.p1JiyeonSiYeonswaeYeonghyang` | {p1} 지연 시 연쇄 영향 | screen.risk.text |
| `screen.risk.text.pageupHyogwa` | 파급 효과 | screen.risk.text |
| `screen.risk.text.pageupJakeopEopseum` | 파급 작업 없음 | screen.risk.text |
| `screen.risk.text.uijonGwangyeEopseum` | 의존 관계 없음 | screen.risk.text |
| `screen.shared.assignee.eopseum` | 없음 | screen.shared.assignee |
| `screen.shared.business.damdangjaEopseum` | 담당자 없음 | screen.shared.business |
| `screen.shared.business.damdangjaGihanMijijeong` | 담당자·기한 미지정 | screen.shared.business |
| `screen.shared.business.damdangjaTtoneunGihaniJijeongdoejiAnheum` | 담당자 또는 기한이 지정되지 않음 | screen.shared.business |
| `screen.shared.business.gihanEopseum` | 기한 없음 | screen.shared.business |
| `screen.shared.business.hoeuiAeksyeonaitemiEopmuroDeungrokdoejiA` | 회의 액션아이템이 업무로 등록되지 않음 | screen.shared.business |
| `screen.shared.business.hoeuiAeksyeonaitemMideungrok` | 회의 액션아이템 미등록 | screen.shared.business |
| `screen.shared.business.jincheokGirokEopseum` | 진척 기록 없음 | screen.shared.business |
| `screen.shared.business.jinhaengJungijimanP1YeongeopilDonganJinc` | 진행 중이지만 {p1}영업일 동안 진척·일지 기록 없음 | screen.shared.business |
| `screen.shared.business.magamGyeonggwaMiwanryo` | 마감 경과 미완료 | screen.shared.business |
| `screen.shared.business.magamilP1GyeonggwaMiwanryo` | 마감일 {p1} 경과, 미완료 | screen.shared.business |
| `screen.shared.business.majimakGirokP1JincheokP2` | 마지막 기록 {p1} · 진척 {p2}% | screen.shared.business |
| `screen.shared.business.p1IlGyeonggwaJincheokP2` | {p1}일 경과 · 진척 {p2}% | screen.shared.business |
| `screen.shared.business.p1P2Hoeui` | {p1} · {p2} 회의 | screen.shared.business |
| `screen.shared.date.geum` | 금 | screen.shared.date |
| `screen.shared.date.hwa` | 화 | screen.shared.date |
| `screen.shared.date.il` | 일 | screen.shared.date |
| `screen.shared.date.magamilMijeong` | 마감일 미정 | screen.shared.date |
| `screen.shared.date.mok` | 목 | screen.shared.date |
| `screen.shared.date.p1IlJiyeon` | {p1}일 지연 | screen.shared.date |
| `screen.shared.date.p1NyeonP2Wol` | {p1}년 {p2}월 | screen.shared.date |
| `screen.shared.date.p1P2IlJiyeon` | {p1} · {p2}일 지연 | screen.shared.date |
| `screen.shared.date.p1Wanryo` | {p1} · 완료 | screen.shared.date |
| `screen.shared.date.su` | 수 | screen.shared.date |
| `screen.shared.date.to` | 토 | screen.shared.date |
| `screen.shared.date.wanryo` | 완료 | screen.shared.date |
| `screen.shared.date.wol` | 월 | screen.shared.date |
| `screen.task.assigneeMultiSelect.damdangjareulSeontaekhaseyoBoksuSeontaek` | 담당자를 선택하세요 (복수 선택 가능) | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.hanEopmureulYeoreoMyeongiHamkkeDamdangha` | 한 업무를 여러 명이 함께 담당합니다. 선택한 모든 담당자의 ‘내 업무’에 표시됩니다. | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.myeong` | 명 | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.myeongJeonche` | 명 / 전체 | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.noMatch` | 검색 결과가 없습니다. | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.p1DamdangjaHaeje` | {p1} 담당자 해제 | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.search` | 이름·부서·역할 검색 | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.seontaek` | 선택 | screen.task.assigneeMultiSelect |
| `screen.task.assigneeMultiSelect.seontaekhalSuIssneunMembeogaEopsseupnida` | 선택할 수 있는 멤버가 없습니다. | screen.task.assigneeMultiSelect |
| `screen.task.effort.m1inileun1myeongiHaruDonganSuhaenghaneun` | 1 MD는 1명이 하루 동안 수행하는 작업량입니다. 여러 명이 나누어 수행하면 달력상 소요기간은 달라질 수 있습니다. | screen.task.effort |
| `screen.task.effort.m1myeongGijunP1IlBunryang` | 1명 기준 {p1}일 분량 | screen.task.effort |
| `screen.task.effort.p1Inil` | {p1} MD | screen.task.effort |
| `screen.task.predecessorModal.daesangEopmu` | 대상 업무: | screen.task.predecessorModal |
| `screen.task.predecessorModal.seonhaengjakeopSeoljeong` | 선행작업 설정 | screen.task.predecessorModal |
| `screen.task.predecessorModal.seontaekhalSuIssneunSeonhaengjakeopiEops` | 선택할 수 있는 선행작업이 없습니다. | screen.task.predecessorModal |
| `screen.task.predecessorModal.wanryoSijakUijongwangyeroYeongyeoldoepni` | 완료 → 시작 의존관계로 연결됩니다. 자기 자신과 하위작업은 선택할 수 없어 순환 의존이 차단됩니다. | screen.task.predecessorModal |
| `screen.task.taskDetailPanel.ajikGirokdoenByeongyeongIryeokiEopsseupn` | 아직 기록된 변경 이력이 없습니다. 상태·일정·담당자를 변경하면 자동으로 기록됩니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.byeongyeongIryeok` | 변경 이력 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.byeongyeongIryeokJeonche` | 변경 이력 전체 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.changeulDateumyeonIpryeokhanKomenteuneun` | 창을 닫으면 입력한 코멘트는 저장되지 않습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.cheosKomenteureulNamgyeoBoseyo` | 첫 코멘트를 남겨 보세요. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.choegeun3geonmanPyosidoepnidaJeoncheIrye` | 최근 3건만 표시됩니다. 전체 이력은 위 버튼에서 날짜별로 확인할 수 있습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.damdangja` | 담당자 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.deoBogi` | 더 보기 ( | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.deungrokdoenSeolmyeongiEopsseupnida` | 등록된 설명이 없습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.deuraegeuhayeoChangNeobiJojeolDeobeulkeu` | 드래그하여 창 너비 조절 (더블클릭하면 기본 크기) | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.eopmuSangseChangNeobiJojeol` | 업무 상세 창 너비 조절 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.eopseum` | 없음 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gaein` | 개인 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gaeinHalIl` | 개인 할 일 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.geon` | 건 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gibonJeongbo` | 기본 정보 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.girokdoenIryeokiEopsseupnida` | 기록된 이력이 없습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gongdongDamdang` | 공동 담당 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gyehoek` | 계획 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.gyeolham` | 결함 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.hawijakeop` | 하위작업 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.iEopmureulSakjehalkkayo` | 이 업무를 삭제할까요? | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jakeop` | 작업 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jakseongJunginKomenteugaIssseupnida` | 작성 중인 코멘트가 있습니다 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jakseongJunginKomenteugaJeojangdoejiAnha` | 작성 중인 코멘트가 저장되지 않았습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jeoncheIryeokBogi` | 전체 이력 보기( | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jincheokryul` | 진척률 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jincheokryulJojeol` | 진척률 조절 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jiyeon` | 지연 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.jongryoil` | 종료일 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.komenteu` | 코멘트 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.komenteureulDeungrokhajiAnhgoDateuryeogo` | 코멘트를 등록하지 않고 닫으려고 합니다. 저장하지 않은 입력이 있을 때만 이 확인을 표시합니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.komenteureulIpryeokhaseyoIreumeuroMensye` | 코멘트를 입력하세요. @이름으로 멘션할 수 있습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.makdaereulKeulrikhageonaDeuraegeuhaseyo` | 막대를 클릭하거나 드래그하세요 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.mijijeong` | 미지정 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.myeong` | 명 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.p1ChoesinsunP2Geon` | {p1} · 최신순 {p2}건 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.sangtae` | 상태 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.seolmyeong` | 설명 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.seonhaengjakeop` | 선행작업 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.sijakil` | 시작일 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.siseutem` | 시스템 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.useonsunwi` | 우선순위 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.wanryoJogeon` | 완료 조건 | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.wanryoJogeoniDeungrokdoejiAnhassseupnida` | 완료 조건이 등록되지 않았습니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.yeoreoMyeongeulJijeonghaedoEopmuneunHana` | 여러 명을 지정해도 업무는 하나로 유지되며, 선택한 모든 담당자의 ‘내 업무’에 함께 표시됩니다. | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.yesangJakeopryangInil` | 예상 작업량 (MD) | screen.task.taskDetailPanel |
| `screen.task.taskDetailPanel.yesangJakeopryangSeolmyeong` | 예상 작업량 설명 | screen.task.taskDetailPanel |
| `screen.task.taskFormModal.botong` | 보통 | screen.task.taskFormModal |
| `screen.task.taskFormModal.damdangja` | 담당자 | screen.task.taskFormModal |
| `screen.task.taskFormModal.eopmuBeomwinaChamgoSahangeulJeokeoJuseyo` | 업무 범위나 참고 사항을 적어 주세요. (선택) | screen.task.taskFormModal |
| `screen.task.taskFormModal.eopmumyeong` | 업무명 | screen.task.taskFormModal |
| `screen.task.taskFormModal.eopmumyeongeulIpryeokhaeJuseyo` | 업무명을 입력해 주세요. | screen.task.taskFormModal |
| `screen.task.taskFormModal.hawijakeopChuga` | 하위작업 추가 | screen.task.taskFormModal |
| `screen.task.taskFormModal.iljeongGigangwaneunByeolgaeroGyesandoepn` | · 일정 기간과는 별개로 계산됩니다. | screen.task.taskFormModal |
| `screen.task.taskFormModal.jakeopChuga` | 작업 추가 | screen.task.taskFormModal |
| `screen.task.taskFormModal.jongryoil` | 종료일 | screen.task.taskFormModal |
| `screen.task.taskFormModal.jongryoiliSijakilbodaPpareupnida` | 종료일이 시작일보다 빠릅니다. | screen.task.taskFormModal |
| `screen.task.taskFormModal.nateum` | 낮음 | screen.task.taskFormModal |
| `screen.task.taskFormModal.nopeum` | 높음 | screen.task.taskFormModal |
| `screen.task.taskFormModal.p1DangyeP2EEopmureulChugahapnida` | {p1} 단계{p2}에 업무를 추가합니다. | screen.task.taskFormModal |
| `screen.task.taskFormModal.sangwiP1` | · 상위: {p1} | screen.task.taskFormModal |
| `screen.task.taskFormModal.seolmyeong` | 설명 | screen.task.taskFormModal |
| `screen.task.taskFormModal.sijakil` | 시작일 | screen.task.taskFormModal |
| `screen.task.taskFormModal.sijakilgwaJongryoileulIpryeokhaeJuseyo` | 시작일과 종료일을 입력해 주세요. | screen.task.taskFormModal |
| `screen.task.taskFormModal.useonsunwi` | 우선순위 | screen.task.taskFormModal |
| `screen.task.taskFormModal.yeoreoMyeongSeontaekGaneung` | (여러 명 선택 가능) | screen.task.taskFormModal |
| `screen.task.taskFormModal.yesangJakeopryangeun0bodaKeoyaHapnida` | 예상 작업량은 0보다 커야 합니다. | screen.task.taskFormModal |
| `screen.task.taskFormModal.yesangJakeopryangInil` | 예상 작업량 (MD) | screen.task.taskFormModal |
| `screen.task.taskFormModal.yesangJakeopryangSeolmyeong` | 예상 작업량 설명 | screen.task.taskFormModal |
| `screen.task.taskFormModal.yeTonghapgeomsaekApiSeongneungJeomgeom` | 예) 통합검색 API 성능 점검 | screen.task.taskFormModal |
| `screen.task.workPlanTabs.eopmuBogiJeonhwan` | 업무 보기 전환 | screen.task.workPlanTabs |
| `status.activityIssue.open` | 접수 | status.activityIssue |
| `status.activityIssue.progress` | 처리중 | status.activityIssue |
| `status.activityIssue.resolved` | 해결 | status.activityIssue |
| `status.auditType.ai` | AI 요청 | status.auditType |
| `status.auditType.approval` | 승인 | status.auditType |
| `status.auditType.download` | 다운로드 | status.auditType |
| `status.auditType.login_fail` | 로그인 실패 | status.auditType |
| `status.auditType.login_success` | 로그인 성공 | status.auditType |
| `status.auditType.permission` | 권한·설정 변경 | status.auditType |
| `status.deliverable.approved` | 승인 | status.deliverable |
| `status.deliverable.pending` | 미제출 | status.deliverable |
| `status.deliverable.rejected` | 반려 | status.deliverable |
| `status.deliverable.submitted` | 검수 대기 | status.deliverable |
| `status.health.done` | 완료 | 상태 · 리스크 수준 |
| `status.issue.closed` | 종결 | status.issue |
| `status.issue.confirmed` | 확인 | status.issue |
| `status.issue.fixing` | 조치 | status.issue |
| `status.issue.registered` | 등록 | status.issue |
| `status.issue.verifying` | 검증 | status.issue |
| `status.issueKind.defect` | 결함 | status.issueKind |
| `status.issueKind.issue` | 일반 이슈 | status.issueKind |
| `status.issueKind.request` | 요청 | status.issueKind |
| `status.issueSeverity.critical` | 치명 | status.issueSeverity |
| `status.issueSeverity.high` | 높음 | status.issueSeverity |
| `status.issueSeverity.low` | 낮음 | status.issueSeverity |
| `status.issueSeverity.medium` | 보통 | status.issueSeverity |
| `status.methodology.agile` | 애자일 | status.methodology |
| `status.methodology.none` | 단계 없음 | status.methodology |
| `status.methodology.waterfall` | 폭포수 | status.methodology |
| `status.priority.high` | 높음 | status.priority |
| `status.priority.low` | 낮음 | status.priority |
| `status.priority.normal` | 보통 | status.priority |
| `status.projectFocus.done` | 완료 | status.projectFocus |
| `status.projectFocus.ongoing` | 진행 중 | status.projectFocus |
| `status.projectFocus.risk` | 일정 위험 | status.projectFocus |
| `status.projectFocus.upcoming` | 다가오는 일정 | status.projectFocus |
| `status.projectRole.biz` | 현업 담당자 | status.projectRole |
| `status.projectRole.dev` | 개발자 | status.projectRole |
| `status.projectRole.pm` | PM | status.projectRole |
| `status.projectRole.qa` | QA | status.projectRole |
| `status.projectSort.endDate` | 종료일 임박 순 | status.projectSort |
| `status.projectSort.name` | 프로젝트명 순 | status.projectSort |
| `status.projectSort.progressAsc` | 진척률 낮은 순 | status.projectSort |
| `status.projectSort.progressDesc` | 진척률 높은 순 | status.projectSort |
| `status.projectSort.risk` | 일정 위험 순 | status.projectSort |
| `status.record.active` | 활성 | status.record |
| `status.record.inactive` | 비활성 | status.record |
| `status.stage.analysis` | 분석 | status.stage |
| `status.stage.deploy` | 이행 | status.stage |
| `status.stage.design` | 설계 | status.stage |
| `status.stage.dev` | 개발 | status.stage |
| `status.stage.test` | 테스트 | status.stage |
| `status.systemRole.admin` | 시스템 관리자 | status.systemRole |
| `status.systemRole.exec` | 경영진 | status.systemRole |
| `status.systemRole.user` | 일반 사용자 | status.systemRole |
| `status.taskFilter.done` | 완료 | status.taskFilter |
| `status.taskFilter.late` | 지연 | status.taskFilter |
| `status.taskFilter.open` | 진행 중 | status.taskFilter |
| `status.taskFilter.soon` | 마감 임박 | status.taskFilter |
| `status.taskFilter.today` | 오늘 | status.taskFilter |
| `status.taskFilterHint.done` | 완료 처리한 업무 | status.taskFilterHint |
| `status.taskFilterHint.late` | 마감일이 지난 미완료 업무 | status.taskFilterHint |
| `status.taskFilterHint.open` | 완료되지 않은 업무 | status.taskFilterHint |
| `status.taskFilterHint.soon` | 3일 이내 마감 예정 | status.taskFilterHint |
| `status.taskFilterHint.today` | 오늘 마감인 미완료 업무 | status.taskFilterHint |
| `status.visibility.company` | 전사 공개 | status.visibility |
| `status.visibility.department` | 부서 공개 | status.visibility |
| `status.visibility.members` | 멤버 전용 | status.visibility |
| `task.comment.cancel` | 취소 | task.comment |
| `task.comment.count` | {count} / {max}자 | task.comment |
| `task.comment.created` | 코멘트를 등록했습니다. | task.comment |
| `task.comment.delete` | 삭제 | task.comment |
| `task.comment.deleteConfirm` | 이 코멘트를 삭제할까요? 삭제하면 되돌릴 수 없습니다. | task.comment |
| `task.comment.deleteConfirmButton` | 삭제하기 | task.comment |
| `task.comment.deleted` | 코멘트를 삭제했습니다. | task.comment |
| `task.comment.deleting` | 삭제 중 | task.comment |
| `task.comment.edit` | 수정 | task.comment |
| `task.comment.edited` | 수정됨 | task.comment |
| `task.comment.editLabel` | 코멘트 수정 내용 | task.comment |
| `task.comment.empty` | 아직 코멘트가 없습니다. | task.comment |
| `task.comment.forbidden` | 코멘트를 쓰거나 고칠 권한이 없습니다. 내 코멘트만 수정·삭제할 수 있습니다. | task.comment |
| `task.comment.inputLabel` | 코멘트 내용 | task.comment |
| `task.comment.invalid` | 입력 내용을 확인해 주세요. | task.comment |
| `task.comment.invalidMention` | 멘션할 수 없는 사용자가 있습니다. 활성 프로젝트 멤버만 멘션할 수 있습니다. | task.comment |
| `task.comment.loadFailed` | 코멘트를 불러오지 못했습니다. | task.comment |
| `task.comment.loading` | 코멘트를 불러오는 중입니다 | task.comment |
| `task.comment.mentioned` | 멘션: {names} | task.comment |
| `task.comment.mentionList` | 멘션할 멤버 | task.comment |
| `task.comment.mentionNone` | 일치하는 멤버가 없습니다. | task.comment |
| `task.comment.more` | 코멘트 더 보기 | task.comment |
| `task.comment.network` | 네트워크 연결을 확인한 뒤 다시 시도해 주세요. | task.comment |
| `task.comment.noPermission` | 현재 역할로는 이 업무에 코멘트를 쓸 수 없습니다. | task.comment |
| `task.comment.notFound` | 코멘트를 찾을 수 없습니다. 이미 삭제되었을 수 있어 목록을 다시 불러왔습니다. | task.comment |
| `task.comment.placeholder` | 코멘트를 입력하세요. @를 입력하면 프로젝트 멤버를 멘션할 수 있어요. | task.comment |
| `task.comment.required` | 코멘트 내용을 입력해 주세요. | task.comment |
| `task.comment.retry` | 다시 시도 | task.comment |
| `task.comment.saveEdit` | 저장 | task.comment |
| `task.comment.saving` | 저장 중 | task.comment |
| `task.comment.serverError` | 서버 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | task.comment |
| `task.comment.submit` | 등록 | task.comment |
| `task.comment.submitting` | 등록 중 | task.comment |
| `task.comment.timeout` | 응답이 늦어지고 있습니다. 잠시 후 다시 시도해 주세요. | task.comment |
| `task.comment.tooLong` | 코멘트는 {max}자 이하로 입력해 주세요. | task.comment |
| `task.comment.tooManyMentions` | 멘션은 한 번에 {max}명까지 할 수 있습니다. | task.comment |
| `task.comment.updated` | 코멘트를 수정했습니다. | task.comment |
| `task.server.activityAssigned` | 담당자 배정 | task.server |
| `task.server.activityBoardColumnChanged` | 컬럼 이동 | task.server |
| `task.server.activityCreated` | 등록 | task.server |
| `task.server.activityDateChanged` | 기간 변경 | task.server |
| `task.server.activityDeleted` | 삭제 | task.server |
| `task.server.activityDetailsChanged` | 내용 변경 | task.server |
| `task.server.activityMoved` | 위치 이동 | task.server |
| `task.server.activityOther` | 변경 | task.server |
| `task.server.activityProgressChanged` | 진척률 변경 | task.server |
| `task.server.activityStatusChanged` | 상태 변경 | task.server |
| `task.server.activityUnassigned` | 담당자 해제 | task.server |
| `task.server.activityWorklogRecorded` | 업무일지 기록 | task.server |
| `task.server.assignee` | 담당자 | task.server |
| `task.server.attributes` | 업무 속성 | task.server |
| `task.server.close` | 닫기 | task.server |
| `task.server.completionCriteria` | 완료 조건 (선택) | task.server |
| `task.server.concurrent` | 다른 사용자가 먼저 수정했습니다. 최신 내용을 다시 불러왔으니 확인한 뒤 다시 시도해 주세요. | task.server |
| `task.server.createdBy` | 등록 | task.server |
| `task.server.criteriaTooLong` | 완료 조건은 2000자 이하로 입력해 주세요. | task.server |
| `task.server.derived` | 하위작업 기간으로 산출 | task.server |
| `task.server.description` | 설명 | task.server |
| `task.server.effort` | 예상 공수 | task.server |
| `task.server.fieldBoardColumnId` | 보드 컬럼 | task.server |
| `task.server.fieldCompletionCriteria` | 완료 조건 | task.server |
| `task.server.fieldDueDate` | 마감일 | task.server |
| `task.server.fieldEndDate` | 종료일 | task.server |
| `task.server.fieldEstimatedHours` | 예상 소요 시간 | task.server |
| `task.server.fieldLogDate` | 기록 날짜 | task.server |
| `task.server.fieldName` | 작업명 | task.server |
| `task.server.fieldSortOrder` | 정렬 순서 | task.server |
| `task.server.fieldStartDate` | 시작일 | task.server |
| `task.server.fieldWorklogTaskId` | 업무일지 기록 번호 | task.server |
| `task.server.forbidden` | 이 업무를 수정할 권한이 없습니다. 업무를 새로 불러왔습니다. | task.server |
| `task.server.histories` | 변경 이력 | task.server |
| `task.server.historiesEmpty` | 변경 이력이 없습니다. | task.server |
| `task.server.historiesFailed` | 변경 이력을 불러오지 못했습니다. | task.server |
| `task.server.loadFailed` | 업무를 불러오지 못했습니다. | task.server |
| `task.server.loading` | 업무를 불러오는 중입니다 | task.server |
| `task.server.more` | 더 보기 | task.server |
| `task.server.none` | 없음 | task.server |
| `task.server.notFound` | 업무를 찾을 수 없습니다. 삭제되었을 수 있습니다. | task.server |
| `task.server.parent` | 상위 작업 | task.server |
| `task.server.period` | 기간 | task.server |
| `task.server.priority` | 우선순위 | task.server |
| `task.server.priorityHigh` | 높음 | task.server |
| `task.server.priorityLow` | 낮음 | task.server |
| `task.server.priorityMedium` | 보통 | task.server |
| `task.server.progress` | 진척률 | task.server |
| `task.server.readOnly` | 현재 역할로는 업무 속성을 조회만 할 수 있습니다. | task.server |
| `task.server.retry` | 다시 시도 | task.server |
| `task.server.save` | 저장 | task.server |
| `task.server.saved` | 업무 속성을 저장했습니다. | task.server |
| `task.server.saving` | 저장 중 | task.server |
| `task.server.source` | 출처 | task.server |
| `task.server.sourceAi` | AI 초안 | task.server |
| `task.server.sourceManual` | 직접 등록 | task.server |
| `task.server.status` | 상태 | task.server |
| `task.server.statusNote` | 상태는 칸반 보드에서 카드를 옮겨 바꿉니다. | task.server |
| `task.server.system` | 시스템 | task.server |
| `task.server.tabComments` | 코멘트 | task.server |
| `task.server.tabHistories` | 수행 이력 | task.server |
| `task.server.tabsLabel` | 코멘트와 수행 이력 | task.server |
| `task.server.taskType` | 유형 | task.server |
| `task.server.title` | 업무 상세 | task.server |
| `task.server.typeDefect` | 결함 | task.server |
| `task.server.typeTask` | 작업 | task.server |
| `wbs.dependency.cancel` | 취소 | wbs.dependency |
| `wbs.dependency.close` | 닫기 | wbs.dependency |
| `wbs.dependency.current` | 연결된 선행 작업 | wbs.dependency |
| `wbs.dependency.delayDays` | {days}일 지연 | wbs.dependency |
| `wbs.dependency.description` | 선행 작업이 끝나야 이 작업을 시작할 수 있습니다(완료→시작). | wbs.dependency |
| `wbs.dependency.endDate` | 종료일 {date} | wbs.dependency |
| `wbs.dependency.forbidden` | 선행 작업을 바꿀 권한이 없습니다. 권한이 바뀌었을 수 있어 WBS를 새로 불러왔습니다. | wbs.dependency |
| `wbs.dependency.impact` | 후행 영향 | wbs.dependency |
| `wbs.dependency.impactSummary` | 늦어진 선행 작업 {count}건이 이 작업에 영향을 줍니다(최대 {days}일 지연). | wbs.dependency |
| `wbs.dependency.impactTitle` | 선행 작업이 늦어 이 작업의 시작이 밀릴 수 있습니다. | wbs.dependency |
| `wbs.dependency.invalid` | 선행 작업을 확인해 주세요. | wbs.dependency |
| `wbs.dependency.limitReached` | 선행 작업은 최대 {max}개까지 고를 수 있습니다. | wbs.dependency |
| `wbs.dependency.loadFailed` | 선행 작업을 불러오지 못했습니다. | wbs.dependency |
| `wbs.dependency.loading` | 선행 작업을 불러오는 중입니다 | wbs.dependency |
| `wbs.dependency.noCandidates` | 고를 수 있는 작업이 없습니다. | wbs.dependency |
| `wbs.dependency.none` | 연결된 선행 작업이 없습니다. | wbs.dependency |
| `wbs.dependency.note` | 작업 행의 관리 메뉴(⋯) → '선행 작업'에서 완료→시작 관계를 보고 바꿀 수 있습니다. 늦어진 선행 작업이 있으면 후행 영향을 표시합니다. | wbs.dependency |
| `wbs.dependency.notFound` | 작업을 찾을 수 없습니다. 다른 사용자가 삭제했을 수 있어 WBS를 새로 불러왔습니다. | wbs.dependency |
| `wbs.dependency.open` | 선행 작업 | wbs.dependency |
| `wbs.dependency.pick` | 선행 작업 선택 | wbs.dependency |
| `wbs.dependency.pickHint` | 같은 프로젝트의 작업·하위작업에서 고르세요. 자기 작업과 상위·하위 작업은 고를 수 없고, 최대 {max}개까지 연결할 수 있습니다. | wbs.dependency |
| `wbs.dependency.readOnly` | 선행 작업은 PM이나 이 작업의 담당자만 바꿀 수 있습니다. | wbs.dependency |
| `wbs.dependency.retry` | 다시 시도 | wbs.dependency |
| `wbs.dependency.saved` | '{name}'의 선행 작업을 저장했습니다. | wbs.dependency |
| `wbs.dependency.selected` | {count}개 선택 | wbs.dependency |
| `wbs.dependency.submit` | 저장 | wbs.dependency |
| `wbs.dependency.submitting` | 저장 중 | wbs.dependency |
| `wbs.dependency.title` | '{name}' 선행 작업 | wbs.dependency |
| `wbs.draft.aiBadge` | AI 초안 | wbs.draft |
| `wbs.draft.aiFailed` | AI 초안을 만들지 못했습니다. 잠시 후 다시 시도해 주세요. | wbs.draft |
| `wbs.draft.aiTimeout` | AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요. | wbs.draft |
| `wbs.draft.aiUnavailable` | AI 기능을 지금 사용할 수 없습니다(서버 준비 중이거나 일시 장애). 잠시 후 다시 시도해 주세요. | wbs.draft |
| `wbs.draft.alreadyApplied` | 이미 반영한 초안입니다. WBS 화면에서 결과를 확인해 주세요. | wbs.draft |
| `wbs.draft.applied` | 작업 {tasks}건·마일스톤 {milestones}건을 WBS에 반영했습니다. | wbs.draft |
| `wbs.draft.apply` | 선택 항목 반영 | wbs.draft |
| `wbs.draft.applying` | 반영 중 | wbs.draft |
| `wbs.draft.assumptions` | 가정 | wbs.draft |
| `wbs.draft.atRisk` | 위험 있음 | wbs.draft |
| `wbs.draft.companyNotFound` | 첨부한 회사 문서 중 삭제된 문서가 있습니다. 화면을 새로 열어 다시 골라 주세요. | wbs.draft |
| `wbs.draft.constraints` | 제약조건 (선택, 한 줄에 하나) | wbs.draft |
| `wbs.draft.constraintsInvalid` | 제약조건은 최대 20개, 각 200자 이하로 입력해 주세요. | wbs.draft |
| `wbs.draft.description` | 프로젝트 목적이나 요구사항을 입력하면 AI가 WBS 초안을 만듭니다. 초안은 WBS에 바로 들어가지 않고, PM이 고른 항목만 반영됩니다. | wbs.draft |
| `wbs.draft.expired` | 초안이 만료되었거나 사용할 수 없습니다. 초안을 다시 만들어 주세요. | wbs.draft |
| `wbs.draft.expiresAt` | {time}까지 반영할 수 있습니다. | wbs.draft |
| `wbs.draft.feasibility` | 실현 가능성 | wbs.draft |
| `wbs.draft.feasible` | 실현 가능 | wbs.draft |
| `wbs.draft.generate` | 초안 만들기 | wbs.draft |
| `wbs.draft.generatedOnce` | 이 화면에서는 초안을 한 번만 만들 수 있습니다. 다시 만들려면 화면을 새로 열어 주세요. | wbs.draft |
| `wbs.draft.generating` | AI가 초안을 만드는 중입니다 | wbs.draft |
| `wbs.draft.governanceExternal` | 이 기능은 외부 모델로 보낼 수 있습니다. 소스 본문은 빼고 언어와 줄 수만 전송합니다. | wbs.draft |
| `wbs.draft.governanceInternal` | 사내 모델로 전송합니다. 비밀값·이메일·전화번호는 보내기 전에 가리고, 소스 본문은 외부 모델로 보내지 않습니다. | wbs.draft |
| `wbs.draft.goWbs` | WBS로 이동 | wbs.draft |
| `wbs.draft.hubNotFound` | 첨부한 지식 허브 문서 중 공개가 해제됐거나 볼 수 없는 문서가 있습니다. 화면을 새로 열어 다시 골라 주세요. | wbs.draft |
| `wbs.draft.infeasible` | 실현 어려움 | wbs.draft |
| `wbs.draft.inputRequired` | 프로젝트 목적이나 요구사항 중 하나 이상 입력해 주세요. | wbs.draft |
| `wbs.draft.instruction` | 추가 지시 (선택) | wbs.draft |
| `wbs.draft.instructionTooLong` | 추가 지시는 1000자 이하로 입력해 주세요. | wbs.draft |
| `wbs.draft.insufficientInfo` | 정보 부족 | wbs.draft |
| `wbs.draft.milestoneDateRequired` | 선택한 마일스톤 '{name}'의 목표일을 입력해 주세요. | wbs.draft |
| `wbs.draft.milestonesSection` | 마일스톤 ({count}) | wbs.draft |
| `wbs.draft.noteNotFound` | 첨부한 노트 중 볼 수 없거나 삭제된 노트가 있습니다. 화면을 새로 열어 노트를 다시 골라 주세요. | wbs.draft |
| `wbs.draft.notes` | 근거 자료 (선택, 합쳐서 최대 5개) | wbs.draft |
| `wbs.draft.notesEmpty` | 첨부할 수 있는 노트나 지식 허브 문서가 없습니다. | wbs.draft |
| `wbs.draft.notesHint` | 고른 노트와 지식 허브 문서(공개 문서·회사 문서)의 본문을 초안의 근거 자료로 씁니다. 내가 볼 수 있는 자료만 나옵니다. | wbs.draft |
| `wbs.draft.notesLimit` | 노트와 지식 허브 문서·회사 문서는 합쳐서 최대 5개까지 첨부할 수 있습니다. | wbs.draft |
| `wbs.draft.nothingSelected` | 반영할 항목을 하나 이상 선택해 주세요. | wbs.draft |
| `wbs.draft.pmOnly` | AI 초안 생성과 반영은 프로젝트 PM만 할 수 있습니다. | wbs.draft |
| `wbs.draft.purpose` | 프로젝트 목적 | wbs.draft |
| `wbs.draft.purposeTooLong` | 프로젝트 목적은 2000자 이하로 입력해 주세요. | wbs.draft |
| `wbs.draft.questions` | 확인할 질문 | wbs.draft |
| `wbs.draft.reason` | 근거 | wbs.draft |
| `wbs.draft.requirements` | 요구사항 (선택) | wbs.draft |
| `wbs.draft.requirementsTooLong` | 요구사항은 20000자 이하로 입력해 주세요. | wbs.draft |
| `wbs.draft.reviewNote` | AI가 만든 결과입니다. 반드시 검토한 뒤 반영할 항목만 고르세요. | wbs.draft |
| `wbs.draft.selectAll` | 전체 선택 | wbs.draft |
| `wbs.draft.selectNone` | 전체 해제 | wbs.draft |
| `wbs.draft.sourceBlocked` | 소스코드 본문은 외부 모델로 보낼 수 없습니다. 코드 블록을 빼고 다시 시도해 주세요. | wbs.draft |
| `wbs.draft.sourceCompany` | 지식 허브 | wbs.draft |
| `wbs.draft.sourceHub` | 지식 허브 | wbs.draft |
| `wbs.draft.sourceLoadFailed` | {source} 목록을 불러오지 못했습니다. | wbs.draft |
| `wbs.draft.sourceLoading` | 근거 자료 목록을 불러오는 중입니다. | wbs.draft |
| `wbs.draft.sourcePersonal` | 개인 노트 | wbs.draft |
| `wbs.draft.sourcePicked` | {count}/{max}개 선택 | wbs.draft |
| `wbs.draft.sourceProject` | 프로젝트 노트 | wbs.draft |
| `wbs.draft.sourceSearch` | 근거 자료 제목 검색 | wbs.draft |
| `wbs.draft.sourceSearchEmpty` | 검색어와 맞는 자료가 없습니다. | wbs.draft |
| `wbs.draft.sourceSearchPlaceholder` | 제목으로 찾기 | wbs.draft |
| `wbs.draft.subtaskCount` | 하위작업 {count}개 | wbs.draft |
| `wbs.draft.suggestions` | 제안 | wbs.draft |
| `wbs.draft.targetDate` | 목표일 | wbs.draft |
| `wbs.draft.taskDateOrder` | 선택한 작업 '{name}'의 시작일이 종료일보다 늦습니다. | wbs.draft |
| `wbs.draft.taskDateRequired` | 선택한 작업 '{name}'의 시작일·종료일을 입력해 주세요. | wbs.draft |
| `wbs.draft.taskNameRequired` | 선택한 작업의 이름을 입력해 주세요. | wbs.draft |
| `wbs.draft.tasksSection` | 작업 ({count}) | wbs.draft |
| `wbs.draft.title` | AI WBS 초안 | wbs.draft |
| `wbs.draft.warnings` | 주의 | wbs.draft |
| `wbs.draft.waterfallOnly` | AI WBS 초안은 단계가 있는 폭포수 프로젝트에서만 쓸 수 있습니다. | wbs.draft |
| `wbs.form.assignee` | 담당자 (선택) | wbs.form |
| `wbs.form.assigneeOrderHint` | 먼저 고른 사람이 대표 담당자입니다. 칸반·내 업무에는 대표 담당자가 먼저 보입니다. | wbs.form |
| `wbs.form.assigneePlaceholder` | 담당자 검색·선택 (여러 명 가능) | wbs.form |
| `wbs.form.assigneePmOnly` | 담당자 배정은 PM만 할 수 있습니다. | wbs.form |
| `wbs.form.assigneeSelfOnly` | 담당자는 비우거나 본인만 지정할 수 있습니다. | wbs.form |
| `wbs.form.cancel` | 취소 | wbs.form |
| `wbs.form.completionCriteria` | 완료 조건 (선택) | wbs.form |
| `wbs.form.completionCriteriaTooLong` | 완료 조건은 2000자 이하로 입력해 주세요. | wbs.form |
| `wbs.form.createSubtaskTitle` | '{name}' 하위작업 추가 | wbs.form |
| `wbs.form.createTitle` | 작업 추가 | wbs.form |
| `wbs.form.dateOrder` | 시작일은 종료일보다 늦을 수 없습니다. | wbs.form |
| `wbs.form.dateRequired` | 시작일과 종료일을 입력해 주세요. | wbs.form |
| `wbs.form.derivedNote` | 하위작업이 있는 작업의 기간은 하위작업 기간으로 정해져 직접 바꿀 수 없습니다. | wbs.form |
| `wbs.form.description` | 설명 (선택) | wbs.form |
| `wbs.form.descriptionTooLong` | 설명은 2000자 이하로 입력해 주세요. | wbs.form |
| `wbs.form.editTitle` | 작업 수정 | wbs.form |
| `wbs.form.endDate` | 종료일 | wbs.form |
| `wbs.form.hours` | 예상 소요 시간 (h, 선택) | wbs.form |
| `wbs.form.hoursHint` | 1MD = 8시간. MD는 서버가 시간 / 8을 소수 첫째 자리까지 올려 계산합니다. | wbs.form |
| `wbs.form.hoursInvalid` | 예상 소요 시간은 0보다 크고 799,999.2 이하인 숫자로, 소수 30자리까지 입력해 주세요. | wbs.form |
| `wbs.form.hoursLegacy` | 기존 예상 공수 {md} MD (시간 정보 없음). 비워 두면 그대로 유지됩니다. | wbs.form |
| `wbs.form.hoursPreview` | ≈ {md} MD | wbs.form |
| `wbs.form.hoursPreviewFailed` | MD 미리보기 실패(저장은 가능) | wbs.form |
| `wbs.form.hoursPreviewLoading` | MD 계산 중… | wbs.form |
| `wbs.form.name` | 작업명 | wbs.form |
| `wbs.form.nameRequired` | 작업명을 입력해 주세요. | wbs.form |
| `wbs.form.nameTooLong` | 작업명은 200자 이하로 입력해 주세요. | wbs.form |
| `wbs.form.phase` | 단계 | wbs.form |
| `wbs.form.phaseInherited` | 하위작업은 상위 작업의 단계를 따릅니다. | wbs.form |
| `wbs.form.priority` | 우선순위 | wbs.form |
| `wbs.form.progressDoneNote` | 완료 상태의 작업은 진척률이 100이어야 합니다. | wbs.form |
| `wbs.form.progressInvalid` | 진척률은 0~100 사이의 정수로 입력해 주세요. | wbs.form |
| `wbs.form.progressLabel` | 진척률 (0~100%) | wbs.form |
| `wbs.form.progressTitle` | '{name}' 진척률 | wbs.form |
| `wbs.form.startDate` | 시작일 | wbs.form |
| `wbs.form.submit` | 저장 | wbs.form |
| `wbs.form.submitting` | 저장 중 | wbs.form |
| `wbs.form.taskType` | 유형 | wbs.form |
| `wbs.milestone.add` | 마일스톤 추가 | wbs.milestone |
| `wbs.milestone.aiSource` | AI 초안 | wbs.milestone |
| `wbs.milestone.cancel` | 취소 | wbs.milestone |
| `wbs.milestone.columnActions` | 관리 | wbs.milestone |
| `wbs.milestone.columnDday` | D-day | wbs.milestone |
| `wbs.milestone.columnName` | 마일스톤 | wbs.milestone |
| `wbs.milestone.columnTargetDate` | 목표일 | wbs.milestone |
| `wbs.milestone.columnTasks` | 연결 작업 | wbs.milestone |
| `wbs.milestone.concurrent` | 다른 사용자가 먼저 수정했습니다. 최신 마일스톤을 다시 불러왔으니 확인한 뒤 다시 시도해 주세요. | wbs.milestone |
| `wbs.milestone.confirmDelete` | '{name}' 마일스톤을 삭제할까요? 연결 정보만 지워지고 작업은 남습니다. 되돌릴 수 없습니다. | wbs.milestone |
| `wbs.milestone.created` | '{name}' 마일스톤을 등록했습니다. | wbs.milestone |
| `wbs.milestone.createTitle` | 마일스톤 추가 | wbs.milestone |
| `wbs.milestone.dateRequired` | 목표일을 입력해 주세요. | wbs.milestone |
| `wbs.milestone.dDayLeft` | D-{days} | wbs.milestone |
| `wbs.milestone.dDayPassed` | D+{days} | wbs.milestone |
| `wbs.milestone.dDayToday` | D-day | wbs.milestone |
| `wbs.milestone.dDayUnknown` | - | wbs.milestone |
| `wbs.milestone.delayed` | 지연 | wbs.milestone |
| `wbs.milestone.delayedTitle` | 연결 작업이 끝나지 않았는데 목표일이 도래했습니다. | wbs.milestone |
| `wbs.milestone.delete` | 삭제 | wbs.milestone |
| `wbs.milestone.deleted` | '{name}' 마일스톤을 삭제했습니다. | wbs.milestone |
| `wbs.milestone.edit` | 수정 | wbs.milestone |
| `wbs.milestone.editTasks` | 연결 작업 | wbs.milestone |
| `wbs.milestone.editTitle` | 마일스톤 수정 | wbs.milestone |
| `wbs.milestone.empty` | 등록된 마일스톤이 없습니다. | wbs.milestone |
| `wbs.milestone.emptyHintPm` | 단계 종료일·오픈일처럼 기준이 되는 날짜를 마일스톤으로 추가하세요. | wbs.milestone |
| `wbs.milestone.emptyHintViewer` | PM이 마일스톤을 등록하면 여기에 표시됩니다. | wbs.milestone |
| `wbs.milestone.invalid` | 입력값을 확인해 주세요. | wbs.milestone |
| `wbs.milestone.limitExceeded` | 프로젝트 마일스톤은 최대 200개까지 등록할 수 있습니다. | wbs.milestone |
| `wbs.milestone.loadFailed` | 마일스톤을 불러오지 못했습니다. | wbs.milestone |
| `wbs.milestone.loading` | 마일스톤을 불러오는 중입니다 | wbs.milestone |
| `wbs.milestone.name` | 마일스톤명 | wbs.milestone |
| `wbs.milestone.nameRequired` | 마일스톤명을 입력해 주세요. | wbs.milestone |
| `wbs.milestone.nameTooLong` | 마일스톤명은 200자 이하로 입력해 주세요. | wbs.milestone |
| `wbs.milestone.noTasks` | 연결 작업 없음 | wbs.milestone |
| `wbs.milestone.notFound` | 마일스톤을 찾을 수 없습니다. 다른 사용자가 삭제했을 수 있어 목록을 새로 불러왔습니다. | wbs.milestone |
| `wbs.milestone.noWbsTasks` | 연결할 WBS 작업이 없습니다. 먼저 WBS에 작업을 추가하세요. | wbs.milestone |
| `wbs.milestone.pmOnly` | 마일스톤은 프로젝트 PM만 바꿀 수 있습니다. 권한이 바뀌었을 수 있어 마일스톤을 새로 불러왔습니다. | wbs.milestone |
| `wbs.milestone.retry` | 다시 시도 | wbs.milestone |
| `wbs.milestone.submit` | 저장 | wbs.milestone |
| `wbs.milestone.submitting` | 저장 중 | wbs.milestone |
| `wbs.milestone.summaryCount` | {count}개 | wbs.milestone |
| `wbs.milestone.summaryDelayed` | 지연 {count}건 | wbs.milestone |
| `wbs.milestone.summaryNext` | 다음: {name} {date} ({dday}) | wbs.milestone |
| `wbs.milestone.summaryNoNext` | 남은 마일스톤 없음 | wbs.milestone |
| `wbs.milestone.targetDate` | 목표일 | wbs.milestone |
| `wbs.milestone.tasks` | 연결 작업 (선택) | wbs.milestone |
| `wbs.milestone.tasksHint` | WBS 작업·하위작업 중에서 고르세요. 최대 {max}개까지 연결할 수 있습니다. | wbs.milestone |
| `wbs.milestone.tasksLimitReached` | 연결 작업은 최대 {max}개까지 고를 수 있습니다. | wbs.milestone |
| `wbs.milestone.tasksSaved` | '{name}' 마일스톤의 연결 작업을 저장했습니다. | wbs.milestone |
| `wbs.milestone.tasksSelected` | {count}개 선택 | wbs.milestone |
| `wbs.milestone.tasksTitle` | '{name}' 연결 작업 | wbs.milestone |
| `wbs.milestone.taskSummary` | 미완료 {incomplete} / 연결 {linked} | wbs.milestone |
| `wbs.milestone.title` | 마일스톤 | wbs.milestone |
| `wbs.milestone.unavailable` | 이 프로젝트에서는 마일스톤을 사용할 수 없습니다. | wbs.milestone |
| `wbs.milestone.updated` | '{name}' 마일스톤을 수정했습니다. | wbs.milestone |
| `wbs.milestone.viewerNote` | 마일스톤은 PM만 추가·수정·삭제할 수 있습니다. | wbs.milestone |
| `wbs.server.addSubtask` | 하위작업 추가 | wbs.server |
| `wbs.server.addTask` | 작업 추가 | wbs.server |
| `wbs.server.aiDraftLink` | AI WBS 초안 | wbs.server |
| `wbs.server.aiSource` | AI 초안 | wbs.server |
| `wbs.server.assigneeMore` | 외 {count}명 | wbs.server |
| `wbs.server.changeStatus` | 상태 변경 | wbs.server |
| `wbs.server.collapseAll` | 모두 접기 | wbs.server |
| `wbs.server.collapsePhase` | {name} 접기 | wbs.server |
| `wbs.server.columnActions` | 관리 | wbs.server |
| `wbs.server.columnAssignee` | 담당자 | wbs.server |
| `wbs.server.columnEffort` | 예상 공수 | wbs.server |
| `wbs.server.columnName` | 작업명 | wbs.server |
| `wbs.server.columnPeriod` | 기간 | wbs.server |
| `wbs.server.columnStatus` | 상태 | wbs.server |
| `wbs.server.concurrent` | 다른 사용자가 먼저 수정했습니다. 최신 WBS를 다시 불러왔으니 확인한 뒤 다시 시도해 주세요. | wbs.server |
| `wbs.server.confirmDelete` | '{name}'을(를) 삭제할까요? 되돌릴 수 없습니다. | wbs.server |
| `wbs.server.created` | '{name}'을(를) 등록했습니다. | wbs.server |
| `wbs.server.delete` | 삭제 | wbs.server |
| `wbs.server.deleted` | '{name}'을(를) 삭제했습니다. | wbs.server |
| `wbs.server.derivedProgress` | 하위작업 공수 가중 평균 | wbs.server |
| `wbs.server.derivedSchedule` | 하위작업 기간으로 산출 | wbs.server |
| `wbs.server.derivedStatus` | 하위 작업 상태 기준 자동 계산 | wbs.server |
| `wbs.server.dragCrossPhase` | 다른 단계로의 최상위 순서 이동은 지원하지 않습니다. 작업 수정에서 단계를 바꾸거나 다른 작업 아래로 옮겨 주세요. | wbs.server |
| `wbs.server.dragDescendant` | 상위 작업을 자신의 하위작업 아래로 옮길 수 없습니다. | wbs.server |
| `wbs.server.dragForbidden` | 작업 순서·계층 이동은 프로젝트 PM만 할 수 있습니다. | wbs.server |
| `wbs.server.dragHandle` | 드래그하여 이동 | wbs.server |
| `wbs.server.dragHint` | 작업 행을 끌어 같은 단계 내 순서를 바꾸거나 다른 작업 아래 하위작업으로 옮길 수 있습니다. | wbs.server |
| `wbs.server.dragMaxDepth` | 하위작업은 2단계(작업 > 하위작업)까지만 만들 수 있습니다. | wbs.server |
| `wbs.server.dragSamePosition` | 이미 같은 위치에 있습니다. | wbs.server |
| `wbs.server.edit` | 수정 | wbs.server |
| `wbs.server.editProgress` | 진척률 수정 | wbs.server |
| `wbs.server.empty` | 등록된 작업이 없습니다. | wbs.server |
| `wbs.server.emptyHintPm` | 단계별로 작업을 추가하거나 AI 초안으로 시작하세요. | wbs.server |
| `wbs.server.emptyHintViewer` | PM이 작업을 등록하면 여기에 표시됩니다. | wbs.server |
| `wbs.server.expandAll` | 모두 펼치기 | wbs.server |
| `wbs.server.expandPhase` | {name} 펼치기 | wbs.server |
| `wbs.server.forbidden` | 이 작업을 할 권한이 없습니다. 권한이 바뀌었을 수 있어 WBS를 새로 불러왔습니다. | wbs.server |
| `wbs.server.hoursOnly` | {hours}h | wbs.server |
| `wbs.server.hoursWithMd` | {hours}h ({md} MD) | wbs.server |
| `wbs.server.inUse` | 하위작업·선후행 관계·마일스톤 연결이 있는 작업은 삭제할 수 없습니다. 연결을 먼저 정리해 주세요. | wbs.server |
| `wbs.server.invalid` | 입력값을 확인해 주세요. | wbs.server |
| `wbs.server.limitExceeded` | 프로젝트 WBS 항목은 최대 2,000개까지 등록할 수 있습니다. | wbs.server |
| `wbs.server.loadFailed` | WBS를 불러오지 못했습니다. | wbs.server |
| `wbs.server.loading` | WBS를 불러오는 중입니다 | wbs.server |
| `wbs.server.memberNote` | 본인이 담당한 작업만 수정하고 그 아래 하위작업을 추가할 수 있습니다. | wbs.server |
| `wbs.server.moreActions` | 작업 관리 | wbs.server |
| `wbs.server.moved` | 순서를 바꿨습니다. | wbs.server |
| `wbs.server.moveDown` | 아래로 | wbs.server |
| `wbs.server.moveUp` | 위로 | wbs.server |
| `wbs.server.network` | 서버에 연결하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요. | wbs.server |
| `wbs.server.noEffort` | 공수 미입력 | wbs.server |
| `wbs.server.noPhase` | 단계 미지정 | wbs.server |
| `wbs.server.notFound` | 대상 작업이나 단계를 찾을 수 없습니다. WBS를 새로 불러왔습니다. | wbs.server |
| `wbs.server.openDetail` | 업무 상세 | wbs.server |
| `wbs.server.personDays` | {value} MD | wbs.server |
| `wbs.server.phaseDerivedSchedule` | 소속 작업 기간으로 자동 산출 | wbs.server |
| `wbs.server.phaseEffort` | 예상 공수 {effort} | wbs.server |
| `wbs.server.phasePeriod` | 기간 {period} | wbs.server |
| `wbs.server.phaseTaskCount` | 작업 {count}건 | wbs.server |
| `wbs.server.progress` | 진척률 | wbs.server |
| `wbs.server.progressSaved` | 진척률을 {value}%로 저장했습니다. | wbs.server |
| `wbs.server.progressSavedDone` | '{name}'의 진척률을 100%로 저장하고 상태를 완료로 바꿨습니다. | wbs.server |
| `wbs.server.progressSavedStatusFailed` | 진척률은 100%로 저장했지만 상태는 완료로 바꾸지 못했습니다. {reason} | wbs.server |
| `wbs.server.reparent` | 상위 작업 변경 | wbs.server |
| `wbs.server.reparentDescription` | {name}의 위치를 변경합니다. 다른 단계의 상위 작업 아래로 옮기면 해당 단계로 함께 이동합니다. | wbs.server |
| `wbs.server.reparentRoot` | 최상위 작업으로 올리기 | wbs.server |
| `wbs.server.reparentTarget` | 이동할 상위 작업 | wbs.server |
| `wbs.server.retry` | 다시 시도 | wbs.server |
| `wbs.server.serverError` | 서버 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | wbs.server |
| `wbs.server.statusChanged` | '{name}'의 상태를 '{status}'(으)로 바꿨습니다. | wbs.server |
| `wbs.server.statusKanbanOff` | 칸반 기능이 꺼진 프로젝트라 WBS에서 상태를 바꿀 수 없습니다. | wbs.server |
| `wbs.server.statusNoColumn` | 칸반에 그 상태의 컬럼이 없어 상태를 바꿀 수 없습니다. | wbs.server |
| `wbs.server.timeout` | 응답이 늦어 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요. | wbs.server |
| `wbs.server.unassigned` | 미배정 | wbs.server |
| `wbs.server.unavailable` | 이 프로젝트에서는 WBS를 사용할 수 없습니다. 기능 구성에서 WBS를 끈 프로젝트이거나 볼 수 없는 프로젝트입니다. | wbs.server |
| `wbs.server.unknown` | 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요. | wbs.server |
| `wbs.server.updated` | '{name}'을(를) 수정했습니다. | wbs.server |
| `wbs.server.viewerNote` | 현재 역할로는 WBS를 조회만 할 수 있습니다. | wbs.server |

## BE에 이미 시드됨 (V9 공통 코드 라벨)

FE가 공통 코드와 같은 값을 표시할 때 이 키를 그대로 씁니다. 등록할 필요가 없습니다.

| 라벨 키 | 한국어 기본 문구 | 구분 |
| --- | --- | --- |
| `code.PROJECT_STATUS.CANCELLED` | 취소 | 상태 · 프로젝트 |
| `code.PROJECT_STATUS.COMPLETED` | 완료 | 상태 · 프로젝트 |
| `code.PROJECT_STATUS.IN_PROGRESS` | 진행 중 | 상태 · 프로젝트 |
| `code.PROJECT_STATUS.ON_HOLD` | 보류 | 상태 · 프로젝트 |
| `code.PROJECT_STATUS.PLANNED` | 계획 | 상태 · 프로젝트 |
| `code.REQUEST_RESULT.FAILURE` | 실패 | 상태 · 요청 결과 |
| `code.REQUEST_RESULT.SUCCESS` | 성공 | 상태 · 요청 결과 |
| `code.RISK_LEVEL.CAUTION` | 주의 | 상태 · 리스크 수준 |
| `code.RISK_LEVEL.DANGER` | 위험 | 상태 · 리스크 수준 |
| `code.RISK_LEVEL.NORMAL` | 정상 | 상태 · 리스크 수준 |
| `code.TASK_STATUS.DONE` | 완료 | 상태 · 업무 |
| `code.TASK_STATUS.IN_PROGRESS` | 진행 | 상태 · 업무 |
| `code.TASK_STATUS.REVIEW` | 검토 | 상태 · 업무 |
| `code.TASK_STATUS.TODO` | 대기 | 상태 · 업무 |
| `codeGroup.PROJECT_STATUS` | 프로젝트 상태 | 공통 코드 그룹 |
| `codeGroup.REQUEST_RESULT` | 요청 처리 결과 | 공통 코드 그룹 |
| `codeGroup.RISK_LEVEL` | 위험 수준 | 공통 코드 그룹 |
| `codeGroup.TASK_STATUS` | 업무 진행 상태 | 공통 코드 그룹 |
