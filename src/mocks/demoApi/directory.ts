import { issueTemporaryPassword } from "@/mocks/demoApi/auth";
import { users as mockUsers } from "@/mocks/users";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import {
  ascendingPage,
  DEMO_IP,
  descendingPage,
  everyOrNull,
  fail,
  isRecord,
  nextId,
  ok,
  parsePositiveInt,
  storedData,
  type DemoContext,
  type DemoHandler,
  type DemoResult,
} from "@/mocks/demoApi/http";

/**
 * 데모 사용자(02-1)·부서(02-2)·계정 신청(02 FR-ADM-10)·PM 재지정(02 PUT /admin/projects/pm)·외부 계정(SCRUM-183) API.
 * 테이블은 ERD 02 관리(users·departments·account_requests·audit_logs)와 03 프로젝트(project_members·project_phases)를 따른다.
 * 서로 데이터를 나눠 쓰므로(사용자 부서명·부서 인원·승인으로 만든 사용자·새 PM 조건) 저장소 하나에 둔다.
 * 오류 본문은 공통 규약 6절대로 message·status만 준다(code 없음).
 */
export const DEMO_DIRECTORY_STORAGE_KEY = "coreviaai-demo-api-directory-v2";

type Role = "SYSTEM_ADMIN" | "EXECUTIVE" | "USER";
type Status = "ACTIVE" | "INACTIVE";
type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";
/** 서버 AdditionalRole(ck_user_additional_roles_role) */
type AdditionalRole = "KNOWLEDGE_HUB_ADMIN";
/** 서버 UserAccountType. 외부 협력사는 만료일과 허용 프로젝트를 가진다 */
type AccountType = "INTERNAL" | "EXTERNAL";

/** users 행(02-1 AdminUserResponse에서 departmentName을 뺀 값) */
interface StoredUser {
  id: number;
  loginId: string;
  name: string;
  systemRole: Role;
  status: Status;
  departmentId: number | null;
  jobTitle: string | null;
  lastLoginAt: string | null;
  /** user_additional_roles 행(FR-ADM-13, BE V36). 역할 이름 오름차순 */
  additionalRoles: AdditionalRole[];
  accountType: AccountType;
  /** 외부 협력사 만료일(YYYY-MM-DD, 서울 날짜). 사내면 null */
  externalExpiresOn: string | null;
  /** external_account_projects 행의 프로젝트 id. 오름차순, 사내면 빈 목록 */
  externalProjectIds: number[];
  createdAt: string;
  updatedAt: string;
}

/** departments 행(ERD: parent_id, name VARCHAR(50), status, version) */
interface StoredDepartment {
  id: number;
  parentId: number | null;
  name: string;
  status: Status;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** audit_logs 중 사용자 대상(target_type USER) 행. 02-1 이력 항목 모양 */
interface UserHistoryEntry {
  id: number;
  action: string;
  actorUserId: number;
  actorName: string;
  details: Record<string, unknown> | null;
  ipAddress: string;
  occurredAt: string;
}

/** account_requests 행(ERD, pending_login_id는 API에 없어 두지 않는다) */
interface StoredAccountRequest {
  id: number;
  loginId: string;
  name: string;
  departmentId: number | null;
  purpose: string;
  status: RequestStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  userId: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** PM 재지정에 필요한 프로젝트 정보(project_members의 PM, project_phases의 게이트 승인자) */
interface StoredProject {
  projectId: number;
  projectCode: string;
  pmUserIds: number[];
}

export interface DemoDirectoryData {
  users: StoredUser[];
  departments: StoredDepartment[];
  userHistories: { userId: number; entry: UserHistoryEntry }[];
  accountRequests: StoredAccountRequest[];
  projects: StoredProject[];
}

const SEED_AT = "2026-12-11T00:00:00Z";
const ROLE_OF: Record<string, Role> = { admin: "SYSTEM_ADMIN", exec: "EXECUTIVE", user: "USER" };
const ROLES: Role[] = ["SYSTEM_ADMIN", "EXECUTIVE", "USER"];
const STATUSES: Status[] = ["ACTIVE", "INACTIVE"];
const REQUEST_STATUSES: RequestStatus[] = ["PENDING", "APPROVED", "REJECTED"];
const ADDITIONAL_ROLES: AdditionalRole[] = ["KNOWLEDGE_HUB_ADMIN"];
/** 데모 시드에서 처음부터 지식 허브 관리자인 사용자(시스템 관리자와 겹치는 경우를 보이려고 백준호, 2026-12-02 결정) */
const SEED_HUB_ADMIN_LOGIN_IDS = ["junho.baek"];
const seedAdditionalRoles = (loginId: string): AdditionalRole[] => (SEED_HUB_ADMIN_LOGIN_IDS.includes(loginId) ? ["KNOWLEDGE_HUB_ADMIN"] : []);
const isAdditionalRoleList = (value: unknown): value is AdditionalRole[] =>
  Array.isArray(value) && value.every((role) => ADDITIONAL_ROLES.includes(role as AdditionalRole));
const ACCOUNT_TYPES: AccountType[] = ["INTERNAL", "EXTERNAL"];
/** 데모 시드의 외부 협력사(외부 계정 화면을 바로 볼 수 있게, 2026-12-21 결정). 허용 프로젝트는 p1·p2 */
const SEED_EXTERNAL_LOGIN_ID = "seokyung.moon";
const SEED_EXTERNAL_EXPIRES_ON = "2027-06-30";
const SEED_EXTERNAL_PROJECT_IDS = [1, 2];
type AccountAccess = Pick<StoredUser, "accountType" | "externalExpiresOn" | "externalProjectIds">;
const internalAccount = (): AccountAccess => ({ accountType: "INTERNAL", externalExpiresOn: null, externalProjectIds: [] });
const seedAccount = (loginId: string): AccountAccess =>
  loginId === SEED_EXTERNAL_LOGIN_ID
    ? { accountType: "EXTERNAL", externalExpiresOn: SEED_EXTERNAL_EXPIRES_ON, externalProjectIds: [...SEED_EXTERNAL_PROJECT_IDS] }
    : internalAccount();
/** 저장된 계정 유형 칸이 온전한지(없거나 깨졌으면 시드 기본값으로 채운다) */
const hasAccountFields = (user: Partial<StoredUser>) =>
  ACCOUNT_TYPES.includes(user.accountType as AccountType) &&
  (user.externalExpiresOn === null || typeof user.externalExpiresOn === "string") &&
  Array.isArray(user.externalProjectIds) &&
  user.externalProjectIds.every((id) => Number.isInteger(id));
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const isCalendarDate = (value: string) => DATE_PATTERN.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
/** BE와 같이 만료일은 서울 날짜 기준으로 오늘 이후여야 한다 */
const seoulToday = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
/** 02-1 loginId: 50자 이하, 영문·숫자·.·_·- */
const LOGIN_ID_PATTERN = /^[A-Za-z0-9._-]{1,50}$/;
const NAME_MAX = 50;
const JOB_TITLE_MAX = 50;
const DEPARTMENT_NAME_MAX = 50;
const PURPOSE_MAX = 500;
const REJECT_REASON_MAX = 500;
const KEYWORD_MAX = 50;
/** 02 PM 재지정 projectCode: 영문·숫자로 시작하는 영문·숫자·하이픈 2~20자 */
const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{1,19}$/;

const DEPARTMENTS: [number, number | null, string, Status][] = [
  [1, null, "CoreviaAI", "ACTIVE"],
  [2, 1, "DX본부", "ACTIVE"],
  [3, 2, "DX기획팀", "ACTIVE"],
  [4, 2, "DX개발팀", "ACTIVE"],
  [5, 2, "DX품질팀", "ACTIVE"],
  [6, 1, "경영지원팀", "ACTIVE"],
  [7, 1, "인사팀", "ACTIVE"],
  [8, 1, "품질경영팀", "ACTIVE"],
  [9, 1, "설비기술팀", "ACTIVE"],
  [10, 1, "시스템운영팀", "ACTIVE"],
  [11, 1, "구 운영지원팀", "INACTIVE"],
];

/** 시드: 데모 사용자 15명(id = 순번), 부서 11개(비활성 1), 계정 신청 4건, PM 재지정 대상 프로젝트 3개 */
export const demoDirectorySeed = (): DemoDirectoryData => {
  const departments = DEPARTMENTS.map(([id, parentId, name, status]) => ({ id, parentId, name, status, version: 0, createdAt: SEED_AT, updatedAt: SEED_AT }));
  const departmentIdOf = (name: string) => departments.find((dept) => dept.name === name)?.id ?? null;
  const users = mockUsers.map((user, index) => ({
    id: index + 1,
    loginId: user.email.split("@")[0],
    name: user.name,
    systemRole: ROLE_OF[user.systemRole] ?? "USER",
    status: (user.active ? "ACTIVE" : "INACTIVE") as Status,
    departmentId: departmentIdOf(user.dept),
    jobTitle: user.job || null,
    lastLoginAt: user.active ? new Date(Date.parse("2027-01-07T00:00:00Z") - index * 3_600_000).toISOString() : null,
    additionalRoles: seedAdditionalRoles(user.email.split("@")[0]),
    ...seedAccount(user.email.split("@")[0]),
    createdAt: SEED_AT,
    updatedAt: SEED_AT,
  }));
  const request = (id: number, loginId: string, name: string, departmentId: number | null, purpose: string, extra: Partial<StoredAccountRequest> = {}): StoredAccountRequest => ({
    id,
    loginId,
    name,
    departmentId,
    purpose,
    status: "PENDING",
    rejectReason: null,
    reviewedBy: null,
    reviewerName: null,
    reviewedAt: null,
    userId: null,
    version: 0,
    createdAt: `2026-11-2${id}T01:00:00Z`,
    updatedAt: `2026-11-2${id}T01:00:00Z`,
    ...extra,
  });
  const admin = users.find((user) => user.systemRole === "SYSTEM_ADMIN");
  const approvedUser = users[8];
  return {
    users,
    departments,
    userHistories: [],
    accountRequests: [
      request(1, approvedUser.loginId, approvedUser.name, approvedUser.departmentId, "프로젝트 기획 업무와 WBS 관리를 위해 신청합니다.", {
        status: "APPROVED",
        reviewedBy: admin?.id ?? null,
        reviewerName: admin?.name ?? null,
        reviewedAt: "2026-12-30T03:00:00Z",
        userId: approvedUser.id,
        version: 1,
      }),
      request(2, "test.account", "테스트", null, "테스트", {
        status: "REJECTED",
        rejectReason: "소속을 확인할 수 없습니다.",
        reviewedBy: admin?.id ?? null,
        reviewerName: admin?.name ?? null,
        reviewedAt: "2026-12-31T03:00:00Z",
        version: 1,
      }),
      request(3, "hyunwoo.lee", "이현우", 4, "DX개발팀 신규 입사로 프로젝트 업무 관리를 위해 신청합니다."),
      request(4, "sora.kim", "김소라", 8, "품질 문서 검토와 산출물 확인을 위해 신청합니다."),
    ],
    projects: [
      // 활성 PM(1)이 있어 재지정 불가
      { projectId: 101, projectCode: "PRT-2026-001", pmUserIds: [1] },
      // 비활성 PM(15)만 남아 재지정 가능.
      { projectId: 104, projectCode: "PRT-2026-004", pmUserIds: [15] },
      // PM이 없어 재지정 가능
      { projectId: 107, projectCode: "PRT-2026-007", pmUserIds: [] },
    ],
  };
};

const parse = (raw: unknown): DemoDirectoryData | null => {
  if (!isRecord(raw)) return null;
  const storedUsers = everyOrNull<StoredUser>(
    raw.users,
    (item) =>
      isRecord(item) &&
      Number.isInteger(item.id) &&
      typeof item.loginId === "string" &&
      ROLES.includes(item.systemRole as Role) &&
      (item.additionalRoles === undefined || isAdditionalRoleList(item.additionalRoles)),
  );
  // SCRUM-196 전에 저장된 사용자에는 추가 역할 칸이, SCRUM-183 전에는 계정 유형 칸이 없다. 다른 데모 데이터는 그대로 두고 시드 기본값만 채운다
  const users =
    storedUsers?.map((user) => ({
      ...user,
      additionalRoles: user.additionalRoles ?? seedAdditionalRoles(user.loginId),
      ...(hasAccountFields(user) ? {} : seedAccount(user.loginId)),
    })) ?? null;
  const departments = everyOrNull<StoredDepartment>(raw.departments, (item) => isRecord(item) && Number.isInteger(item.id) && typeof item.name === "string" && Number.isInteger(item.version));
  const userHistories = everyOrNull<DemoDirectoryData["userHistories"][number]>(raw.userHistories, (item) => isRecord(item) && Number.isInteger(item.userId) && isRecord(item.entry));
  const accountRequests = everyOrNull<StoredAccountRequest>(raw.accountRequests, (item) => isRecord(item) && Number.isInteger(item.id) && typeof item.status === "string");
  const projects = everyOrNull<StoredProject>(raw.projects, (item) => isRecord(item) && typeof item.projectCode === "string" && Array.isArray(item.pmUserIds));
  return users && departments && userHistories && accountRequests && projects ? { users, departments, userHistories, accountRequests, projects } : null;
};

/** 데모 임시 비밀번호. 실제 비밀값이 아니라 응답 모양을 보여 주기 위한 무작위 값 */
const temporaryPassword = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("")}!`;
};

const trimmed = (value: unknown) => (typeof value === "string" ? value.trim() : null);
/** 빈 문자열·공백만이면 null(02-1 jobTitle "빈 문자열은 null로 저장") */
const trimmedOrNull = (value: unknown) => {
  const text = trimmed(value);
  return text ? text : null;
};
const isOptionalId = (value: unknown) => value === null || value === undefined || (Number.isInteger(value) && (value as number) > 0);

/** 다른 데모 API(프로젝트 설정의 주관 부서, 일반 사용자용 부서 목록)가 같은 부서 데이터를 읽는다 */
export const readDemoDirectory = (context: DemoContext): DemoDirectoryData => storedData(context.storage, DEMO_DIRECTORY_STORAGE_KEY, parse, demoDirectorySeed).read();

export const createDirectoryHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, DEMO_DIRECTORY_STORAGE_KEY, parse, demoDirectorySeed);
  const save = (data: DemoDirectoryData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));
  const now = () => context.now().toISOString();

  /* ----- 응답 모양 ----- */
  const userDto = (data: DemoDirectoryData, user: StoredUser) => ({
    ...user,
    additionalRoles: [...user.additionalRoles],
    externalProjectIds: [...user.externalProjectIds],
    departmentName: data.departments.find((dept) => dept.id === user.departmentId)?.name ?? null,
  });
  /** 02-2 AdminDepartmentResponse(version은 응답에 없다). 인원은 직접 소속 활성 사용자만 */
  const departmentDto = (data: DemoDirectoryData, { version: _version, ...dept }: StoredDepartment) => ({
    ...dept,
    activeMemberCount: data.users.filter((user) => user.departmentId === dept.id && user.status === "ACTIVE").length,
  });
  const requestDto = (data: DemoDirectoryData, request: StoredAccountRequest) => ({
    ...request,
    departmentName: data.departments.find((dept) => dept.id === request.departmentId)?.name ?? null,
  });

  const addUserHistory = (data: DemoDirectoryData, userId: number, action: string, details: Record<string, unknown> | null, at: string) => {
    const { userId: actorUserId, name } = context.actor();
    data.userHistories.push({
      userId,
      entry: { id: nextId(data.userHistories.map((item) => item.entry.id)), action, actorUserId: actorUserId ?? 0, actorName: name ?? "", details, ipAddress: DEMO_IP, occurredAt: at },
    });
  };

  /**
   * 부서 확인(02-1): 없으면 404 DEPARTMENT_NOT_FOUND, 비활성이면 400 DEPARTMENT_INACTIVE.
   * 시스템 관리자가 아닌데 부서가 없으면 400 DEPARTMENT_REQUIRED.
   */
  const checkDepartment = (data: DemoDirectoryData, departmentId: number | null, role: Role, { checkActive = true } = {}): DemoResult | null => {
    if (departmentId === null) return role === "SYSTEM_ADMIN" ? null : fail(400, DEMO_TEXT.departmentRequired);
    const dept = data.departments.find((item) => item.id === departmentId);
    if (!dept) return fail(404, DEMO_TEXT.departmentNotFound);
    if (checkActive && dept.status !== "ACTIVE") return fail(400, DEMO_TEXT.departmentInactive);
    return null;
  };

  const otherActiveAdmins = (data: DemoDirectoryData, userId: number) =>
    data.users.filter((user) => user.id !== userId && user.systemRole === "SYSTEM_ADMIN" && user.status === "ACTIVE").length;
  const isSelf = (userId: number) => context.actor().userId === userId;

  /* ----- 외부 계정 (SCRUM-183) ----- */
  /** 허용 프로젝트 후보는 데모 저장소의 프로젝트(새로 만든 프로젝트 포함). 연결이 없으면 null */
  const projectOptions = () => {
    const bridge = demoStoreBridge();
    if (!bridge) return null;
    return bridge.read().projects.map((project) => ({ id: toDemoNumber("project", project.id), code: project.code, name: project.name }));
  };

  /**
   * 계정 유형·만료일·허용 프로젝트 확인(BE AdminUserService.validateAccountAccess와 같은 순서).
   * 사내: 만료일·프로젝트가 없어야 한다. 외부: 오늘(서울) 이후 만료일과 프로젝트 1개 이상, 시스템 역할은 일반 사용자만.
   * 형식이 틀리면 400 INVALID_REQUEST, 규칙 위반은 400 INVALID_EXTERNAL_ACCOUNT, 없는 프로젝트는 404.
   */
  const readAccountAccess = (
    body: Record<string, unknown>,
    systemRole: Role,
    { required }: { required: boolean },
  ): { access?: AccountAccess; error?: DemoResult } => {
    const rawType = body.accountType ?? (required ? undefined : "INTERNAL");
    const rawExpiry = body.externalExpiresOn ?? null;
    const rawProjects = body.externalProjectIds ?? null;
    if (
      !ACCOUNT_TYPES.includes(rawType as AccountType) ||
      (rawExpiry !== null && (typeof rawExpiry !== "string" || !isCalendarDate(rawExpiry))) ||
      (rawProjects !== null && (!Array.isArray(rawProjects) || !rawProjects.every((id) => Number.isInteger(id) && (id as number) > 0)))
    ) {
      return { error: fail(400, DEMO_TEXT.invalidRequest) };
    }
    const accountType = rawType as AccountType;
    const projectIds = [...new Set((rawProjects ?? []) as number[])].sort((a, b) => a - b);
    if (accountType === "INTERNAL") {
      return rawExpiry !== null || projectIds.length > 0
        ? { error: fail(400, DEMO_TEXT.invalidExternalAccount) }
        : { access: internalAccount() };
    }
    if (rawExpiry === null || (rawExpiry as string) < seoulToday(context.now()) || projectIds.length === 0) return { error: fail(400, DEMO_TEXT.invalidExternalAccount) };
    const options = projectOptions();
    if (!options) return { error: fail(503, DEMO_TEXT.demoStoreUnavailable) };
    if (projectIds.some((id) => !options.some((option) => option.id === id))) return { error: fail(404, DEMO_TEXT.projectNotFound) };
    if (systemRole !== "USER") return { error: fail(400, DEMO_TEXT.invalidExternalAccount) };
    return { access: { accountType, externalExpiresOn: rawExpiry as string, externalProjectIds: projectIds } };
  };

  /** PATCH /admin/users/{id}/external-account: 전체 교체. 같으면 이력 없이 현재 값, 바뀌면 USER_PROFILE_CHANGED에 바뀐 칸만 */
  const changeExternalAccount = (data: DemoDirectoryData, user: StoredUser, body: Record<string, unknown>): DemoResult => {
    const { access, error } = readAccountAccess(body, user.systemRole, { required: true });
    if (!access) return error as DemoResult;
    const before = { accountType: user.accountType, externalExpiresOn: user.externalExpiresOn, externalProjectIds: user.externalProjectIds };
    const changes = (["accountType", "externalExpiresOn", "externalProjectIds"] as const).filter((field) => JSON.stringify(before[field]) !== JSON.stringify(access[field]));
    if (changes.length === 0) return ok(userDto(data, user));
    const at = now();
    addUserHistory(data, user.id, "USER_PROFILE_CHANGED", Object.fromEntries(changes.map((field) => [field, { before: before[field], after: access[field] }])), at);
    Object.assign(user, access, { updatedAt: at });
    return save(data, ok(userDto(data, user)));
  };

  const projectOptionRoute = (method: string, path: string, query: URLSearchParams): DemoResult | null => {
    if (path !== "/admin/projects/options") return null;
    if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
    const options = projectOptions();
    if (!options) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    // BE: id 오름차순 커서 목록, 최대 100건
    const result = ascendingPage(options, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  /* ----- 사용자 (02-1) ----- */
  const listUsers = (query: URLSearchParams): DemoResult => {
    const data = store.read();
    const status = query.get("status");
    const role = query.get("systemRole");
    const departmentText = query.get("departmentId");
    const departmentId = departmentText === null ? null : parsePositiveInt(departmentText);
    const keyword = (query.get("keyword") ?? "").trim().toLowerCase();
    if (
      (status !== null && !STATUSES.includes(status as Status)) ||
      (role !== null && !ROLES.includes(role as Role)) ||
      (departmentText !== null && departmentId === null) ||
      keyword.length > KEYWORD_MAX
    ) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    const items = data.users
      .filter((user) => !status || user.status === status)
      .filter((user) => !role || user.systemRole === role)
      .filter((user) => departmentId === null || user.departmentId === departmentId)
      .filter((user) => !keyword || user.loginId.toLowerCase().includes(keyword) || user.name.toLowerCase().includes(keyword))
      .map((user) => userDto(data, user));
    const result = descendingPage(items, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  /** users 행을 만든다(사용자 추가·계정 신청 승인 공용). 실패하면 오류 결과 */
  const insertUser = (
    data: DemoDirectoryData,
    input: { loginId: string; name: string; systemRole: Role; departmentId: number | null; jobTitle: string | null },
    readAccess: () => { access?: AccountAccess; error?: DemoResult } = () => ({ access: internalAccount() }),
  ) => {
    if (data.users.some((user) => user.loginId.toLowerCase() === input.loginId.toLowerCase())) return { error: fail(409, DEMO_TEXT.duplicateLoginId) };
    const departmentError = checkDepartment(data, input.departmentId, input.systemRole);
    if (departmentError) return { error: departmentError };
    // BE와 같이 아이디 중복·부서 확인 다음에 계정 유형을 확인한다
    const { access, error } = readAccess();
    if (!access) return { error };
    const at = now();
    const user: StoredUser = { id: nextId(data.users.map((item) => item.id)), ...input, status: "ACTIVE", lastLoginAt: null, additionalRoles: [], ...access, createdAt: at, updatedAt: at };
    data.users.push(user);
    addUserHistory(data, user.id, "USER_CREATED", { ...input, ...access }, at);
    return { user };
  };

  const createUser = (body: Record<string, unknown>): DemoResult => {
    const loginId = trimmed(body.loginId);
    const name = trimmed(body.name);
    const role = body.systemRole as Role;
    const jobTitle = trimmedOrNull(body.jobTitle);
    if (!loginId || !LOGIN_ID_PATTERN.test(loginId) || !name || name.length > NAME_MAX || !ROLES.includes(role) || !isOptionalId(body.departmentId) || (jobTitle?.length ?? 0) > JOB_TITLE_MAX) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    const data = store.read();
    const { user, error } = insertUser(data, { loginId, name, systemRole: role, departmentId: (body.departmentId as number | null | undefined) ?? null, jobTitle }, () =>
      readAccountAccess(body, role, { required: false }),
    );
    // 02-1: 계정만 만든다(비밀번호 없음). 임시 비밀번호는 password-reset으로 따로 발급한다
    return user ? save(data, ok(userDto(data, user))) : (error as DemoResult);
  };

  const updateProfile = (data: DemoDirectoryData, user: StoredUser, body: Record<string, unknown>): DemoResult => {
    const name = trimmed(body.name);
    const jobTitle = trimmedOrNull(body.jobTitle);
    if (!name || name.length > NAME_MAX || !isOptionalId(body.departmentId) || (jobTitle?.length ?? 0) > JOB_TITLE_MAX) return fail(400, DEMO_TEXT.invalidRequest);
    const departmentId = (body.departmentId as number | null | undefined) ?? null;
    // 부서를 바꿀 때만 활성 여부를 본다(02-1)
    const departmentError = checkDepartment(data, departmentId, user.systemRole, { checkActive: departmentId !== user.departmentId });
    if (departmentError) return departmentError;
    const next = { name, departmentId, jobTitle };
    const changes = (["name", "departmentId", "jobTitle"] as const).filter((field) => user[field] !== next[field]);
    if (changes.length === 0) return ok(userDto(data, user));
    const at = now();
    addUserHistory(data, user.id, "USER_PROFILE_CHANGED", Object.fromEntries(changes.map((field) => [field, { before: user[field], after: next[field] }])), at);
    Object.assign(user, next, { updatedAt: at });
    return save(data, ok(userDto(data, user)));
  };

  const changeRole = (data: DemoDirectoryData, user: StoredUser, body: Record<string, unknown>): DemoResult => {
    const role = body.systemRole as Role;
    if (!ROLES.includes(role)) return fail(400, DEMO_TEXT.invalidRequest);
    if (isSelf(user.id)) return fail(400, DEMO_TEXT.cannotChangeOwnAccount);
    if (user.systemRole === role) return ok(userDto(data, user));
    if (role !== "SYSTEM_ADMIN" && user.departmentId === null) return fail(400, DEMO_TEXT.departmentRequired);
    if (user.systemRole === "SYSTEM_ADMIN" && user.status === "ACTIVE" && otherActiveAdmins(data, user.id) === 0) return fail(409, DEMO_TEXT.lastSystemAdmin);
    const at = now();
    addUserHistory(data, user.id, "USER_ROLE_CHANGED", { systemRole: { before: user.systemRole, after: role } }, at);
    Object.assign(user, { systemRole: role, updatedAt: at });
    return save(data, ok(userDto(data, user)));
  };

  const changeStatus = (data: DemoDirectoryData, user: StoredUser, body: Record<string, unknown>): DemoResult => {
    const status = body.status as Status;
    if (!STATUSES.includes(status)) return fail(400, DEMO_TEXT.invalidRequest);
    if (isSelf(user.id)) return fail(400, DEMO_TEXT.cannotChangeOwnAccount);
    if (user.status === status) return ok(userDto(data, user));
    if (status === "ACTIVE") {
      // 활성화할 때 소속 부서를 확인한다(02-1)
      const departmentError = checkDepartment(data, user.departmentId, user.systemRole);
      if (departmentError) return departmentError;
    }
    if (status === "INACTIVE" && user.systemRole === "SYSTEM_ADMIN" && otherActiveAdmins(data, user.id) === 0) return fail(409, DEMO_TEXT.lastSystemAdmin);
    const at = now();
    addUserHistory(data, user.id, status === "ACTIVE" ? "USER_ACTIVATED" : "USER_DEACTIVATED", null, at);
    Object.assign(user, { status, updatedAt: at });
    return save(data, ok(userDto(data, user)));
  };

  /**
   * 추가 역할 전체 교체(FR-ADM-13). 대상 제한 없음(비활성·경영진·시스템 관리자·본인도 가능), 빈 목록은 모두 해제.
   * 같은 집합이면 이력 없이 현재 값. 바뀌면 USER_ADDITIONAL_ROLES_CHANGED에 정렬한 전후 목록을 남긴다(BE와 같음, users.updated_at은 그대로).
   */
  const changeAdditionalRoles = (data: DemoDirectoryData, user: StoredUser, body: Record<string, unknown>): DemoResult => {
    if (!isAdditionalRoleList(body.roles)) return fail(400, DEMO_TEXT.invalidRequest);
    const next = [...new Set(body.roles)].sort();
    const current = [...user.additionalRoles].sort();
    if (next.length === current.length && next.every((role, index) => role === current[index])) return ok(userDto(data, user));
    addUserHistory(data, user.id, "USER_ADDITIONAL_ROLES_CHANGED", { additionalRoles: { before: current, after: next } }, now());
    user.additionalRoles = next;
    return save(data, ok(userDto(data, user)));
  };

  const userRoute = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult | null => {
    if (path === "/admin/users") {
      if (method === "GET") return listUsers(query);
      if (method === "POST") return body ? createUser(body) : fail(400, DEMO_TEXT.invalidRequest);
      return fail(404, DEMO_TEXT.notFound);
    }
    const match = /^\/admin\/users\/([^/]+)(?:\/(system-role|additional-roles|external-account|status|histories|password-reset))?$/.exec(path);
    if (!match) return null;
    const userId = parsePositiveInt(match[1]);
    if (userId === null) return fail(400, DEMO_TEXT.invalidRequest);
    const data = store.read();
    const user = data.users.find((item) => item.id === userId);
    if (!user) return fail(404, DEMO_TEXT.userNotFound);
    const action = match[2];
    if (!action && method === "GET") return ok(userDto(data, user));
    if (!action && method === "PATCH") return body ? updateProfile(data, user, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (action === "system-role" && method === "PATCH") return body ? changeRole(data, user, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (action === "additional-roles" && method === "PATCH") return body ? changeAdditionalRoles(data, user, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (action === "status" && method === "PATCH") return body ? changeStatus(data, user, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (action === "external-account" && method === "PATCH") return body ? changeExternalAccount(data, user, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (action === "histories" && method === "GET") {
      const result = descendingPage(
        data.userHistories.filter((item) => item.userId === userId).map((item) => item.entry),
        query,
      );
      return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
    }
    if (action === "password-reset" && method === "POST") {
      // 01 인증: 호출마다 새 임시 비밀번호. 감사 로그 PASSWORD_RESET(details 없음, 비밀번호는 기록하지 않음)
      addUserHistory(data, userId, "PASSWORD_RESET", null, now());
      // 데모 로그인이 이 임시 비밀번호를 받도록 인증 저장소에 기록한다(변경 강제·잠금 해제)
      const issued = temporaryPassword();
      if (!issueTemporaryPassword(context, userId, issued)) return fail(500, DEMO_TEXT.storageFailed);
      return save(data, ok({ temporaryPassword: issued }));
    }
    return fail(404, DEMO_TEXT.notFound);
  };

  /* ----- 부서 (02-2) ----- */
  const descendantsOf = (data: DemoDirectoryData, id: number): Set<number> => {
    const found = new Set<number>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      data.departments.forEach((dept) => {
        if (dept.parentId !== null && found.has(dept.parentId) && !found.has(dept.id)) {
          found.add(dept.id);
          grew = true;
        }
      });
    }
    return found;
  };

  /** 같은 상위 안(최상위끼리 포함)에서만 이름 중복 금지(ERD UNIQUE(parent_id, name)) */
  const nameTaken = (data: DemoDirectoryData, name: string, parentId: number | null, exceptId?: number) =>
    data.departments.some((dept) => dept.id !== exceptId && dept.parentId === parentId && dept.name === name);

  const readDepartmentInput = (body: Record<string, unknown> | null) => {
    const name = trimmed(body?.name);
    const parentId = body?.parentId ?? null;
    if (!name || name.length > DEPARTMENT_NAME_MAX || !isOptionalId(parentId)) return null;
    return { name, parentId: parentId as number | null };
  };

  const activeParent = (data: DemoDirectoryData, parentId: number | null) =>
    parentId === null || data.departments.some((dept) => dept.id === parentId && dept.status === "ACTIVE");

  const departmentRoute = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult | null => {
    if (path === "/admin/departments") {
      const data = store.read();
      if (method === "GET") {
        const status = query.get("status");
        if (status !== null && !STATUSES.includes(status as Status)) return fail(400, DEMO_TEXT.invalidRequest);
        const result = ascendingPage(
          data.departments.filter((dept) => !status || dept.status === status).map((dept) => departmentDto(data, dept)),
          query,
        );
        return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
      }
      if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
      const input = readDepartmentInput(body);
      if (!input) return fail(400, DEMO_TEXT.invalidRequest);
      if (!activeParent(data, input.parentId)) return fail(400, DEMO_TEXT.invalidDepartmentParent);
      if (nameTaken(data, input.name, input.parentId)) return fail(409, DEMO_TEXT.duplicateDepartmentName);
      const at = now();
      const dept: StoredDepartment = { id: nextId(data.departments.map((item) => item.id)), ...input, status: "ACTIVE", version: 0, createdAt: at, updatedAt: at };
      data.departments.push(dept);
      return save(data, ok(departmentDto(data, dept)));
    }
    const match = /^\/admin\/departments\/([^/]+)(\/status)?$/.exec(path);
    if (!match) return null;
    const departmentId = parsePositiveInt(match[1]);
    if (departmentId === null) return fail(400, DEMO_TEXT.invalidRequest);
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const data = store.read();
    const dept = data.departments.find((item) => item.id === departmentId);
    if (!dept) return fail(404, DEMO_TEXT.departmentNotFound);

    if (!match[2]) {
      const input = readDepartmentInput(body);
      if (!input) return fail(400, DEMO_TEXT.invalidRequest);
      if (input.parentId !== null && (descendantsOf(data, departmentId).has(input.parentId) || !activeParent(data, input.parentId))) {
        return fail(400, DEMO_TEXT.invalidDepartmentParent);
      }
      if (nameTaken(data, input.name, input.parentId, departmentId)) return fail(409, DEMO_TEXT.duplicateDepartmentName);
      if (dept.name === input.name && dept.parentId === input.parentId) return ok(departmentDto(data, dept));
      Object.assign(dept, input, { version: dept.version + 1, updatedAt: now() });
      return save(data, ok(departmentDto(data, dept)));
    }

    const status = body?.status as Status;
    if (!STATUSES.includes(status)) return fail(400, DEMO_TEXT.invalidRequest);
    if (dept.status === status) return ok(departmentDto(data, dept));
    if (status === "ACTIVE" && !activeParent(data, dept.parentId)) return fail(400, DEMO_TEXT.invalidDepartmentParent);
    if (
      status === "INACTIVE" &&
      (data.users.some((user) => user.departmentId === departmentId && user.status === "ACTIVE") ||
        data.departments.some((item) => item.parentId === departmentId && item.status === "ACTIVE"))
    ) {
      return fail(409, DEMO_TEXT.departmentInUse);
    }
    Object.assign(dept, { status, version: dept.version + 1, updatedAt: now() });
    return save(data, ok(departmentDto(data, dept)));
  };

  /* ----- 계정 신청 (02 FR-ADM-10) ----- */
  /** 신청·승인의 부서 확인: 없으면 404 DEPARTMENT_NOT_FOUND, 비활성이면 400 DEPARTMENT_INACTIVE */
  const checkRequestDepartment = (data: DemoDirectoryData, departmentId: number | null): DemoResult | null => {
    if (departmentId === null) return null;
    const dept = data.departments.find((item) => item.id === departmentId);
    if (!dept) return fail(404, DEMO_TEXT.departmentNotFound);
    return dept.status === "ACTIVE" ? null : fail(400, DEMO_TEXT.departmentInactive);
  };

  const reviewable = (data: DemoDirectoryData, requestId: number, body: Record<string, unknown> | null): { request?: StoredAccountRequest; error?: DemoResult } => {
    if (!body || !Number.isInteger(body.version) || (body.version as number) < 0) return { error: fail(400, DEMO_TEXT.invalidRequest) };
    const request = data.accountRequests.find((item) => item.id === requestId);
    if (!request) return { error: fail(404, DEMO_TEXT.accountRequestNotFound) };
    if (request.status !== "PENDING") return { error: fail(409, DEMO_TEXT.accountRequestReviewed) };
    if (body.version !== request.version) return { error: fail(409, DEMO_TEXT.concurrentModification) };
    return { request };
  };

  const markReviewed = (request: StoredAccountRequest, changes: Partial<StoredAccountRequest>) => {
    const { userId, name } = context.actor();
    const at = now();
    Object.assign(request, changes, { reviewedBy: userId, reviewerName: name, reviewedAt: at, version: request.version + 1, updatedAt: at });
  };

  const accountRoute = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult | null => {
    if (path === "/account-requests/departments" && method === "GET") {
      // 활성 부서만, 이름 오름차순(같으면 id 오름차순), 최대 1000건
      const items = store
        .read()
        .departments.filter((dept) => dept.status === "ACTIVE")
        .sort((a, b) => a.name.localeCompare(b.name, "ko") || a.id - b.id)
        .slice(0, 1000)
        .map(({ id, parentId, name }) => ({ id, parentId, name }));
      return ok(items);
    }
    if (path === "/account-requests" && method === "POST") {
      const loginId = trimmed(body?.loginId);
      const name = trimmed(body?.name);
      const purpose = trimmed(body?.purpose);
      if (!loginId || !LOGIN_ID_PATTERN.test(loginId) || !name || name.length > NAME_MAX || !purpose || purpose.length > PURPOSE_MAX || !isOptionalId(body?.departmentId)) {
        return fail(400, DEMO_TEXT.invalidRequest);
      }
      const data = store.read();
      const departmentId = (body?.departmentId as number | null | undefined) ?? null;
      const departmentError = checkRequestDepartment(data, departmentId);
      if (departmentError) return departmentError;
      if (data.users.some((user) => user.loginId.toLowerCase() === loginId.toLowerCase())) return fail(409, DEMO_TEXT.duplicateLoginId);
      if (data.accountRequests.some((item) => item.status === "PENDING" && item.loginId.toLowerCase() === loginId.toLowerCase())) {
        return fail(409, DEMO_TEXT.duplicateAccountRequest);
      }
      const at = now();
      const request: StoredAccountRequest = {
        id: nextId(data.accountRequests.map((item) => item.id)),
        loginId,
        name,
        departmentId,
        purpose,
        status: "PENDING",
        rejectReason: null,
        reviewedBy: null,
        reviewerName: null,
        reviewedAt: null,
        userId: null,
        version: 0,
        createdAt: at,
        updatedAt: at,
      };
      data.accountRequests.push(request);
      return save(data, ok({ id: request.id, loginId, status: request.status, createdAt: at }));
    }
    if (path === "/account-requests/status" && method === "GET") {
      const loginId = query.get("loginId")?.trim();
      const name = query.get("name")?.trim();
      if (!loginId || !name) return fail(400, DEMO_TEXT.invalidRequest);
      // 아이디·이름이 함께 같은 신청 중 id가 가장 큰 한 건
      const request = store
        .read()
        .accountRequests.filter((item) => item.loginId === loginId && item.name === name)
        .sort((a, b) => b.id - a.id)[0];
      if (!request) return fail(404, DEMO_TEXT.accountRequestNotFound);
      return ok({ status: request.status, rejectReason: request.rejectReason, createdAt: request.createdAt, reviewedAt: request.reviewedAt });
    }
    if (path === "/admin/account-requests" && method === "GET") {
      const status = query.get("status");
      if (status !== null && !REQUEST_STATUSES.includes(status as RequestStatus)) return fail(400, DEMO_TEXT.invalidRequest);
      const data = store.read();
      // 02 FR-ADM-10: id 오름차순 커서 목록
      const result = ascendingPage(
        data.accountRequests.filter((item) => !status || item.status === status).map((item) => requestDto(data, item)),
        query,
      );
      return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
    }
    const match = /^\/admin\/account-requests\/([^/]+)\/(approve|reject)$/.exec(path);
    if (!match) return null;
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const requestId = parsePositiveInt(match[1]);
    if (requestId === null) return fail(400, DEMO_TEXT.invalidRequest);
    const data = store.read();
    const { request, error } = reviewable(data, requestId, body);
    if (!request || !body) return error ?? fail(400, DEMO_TEXT.invalidRequest);

    if (match[2] === "reject") {
      const reason = trimmed(body.rejectReason);
      if (!reason || reason.length > REJECT_REASON_MAX) return fail(400, DEMO_TEXT.rejectReasonRequired);
      markReviewed(request, { status: "REJECTED", rejectReason: reason });
      return save(data, ok(requestDto(data, request)));
    }

    const role = body.systemRole as Role;
    const jobTitle = trimmedOrNull(body.jobTitle);
    if (!ROLES.includes(role) || !isOptionalId(body.departmentId) || (jobTitle?.length ?? 0) > JOB_TITLE_MAX) return fail(400, DEMO_TEXT.invalidRequest);
    // 본문에 부서가 있으면 그 값, 없으면 신청 때 고른 부서
    const departmentId = (body.departmentId as number | null | undefined) ?? request.departmentId;
    if (role !== "SYSTEM_ADMIN" && departmentId === null) return fail(400, DEMO_TEXT.departmentRequired);
    const departmentError = checkRequestDepartment(data, departmentId);
    if (departmentError) return departmentError;
    const { user, error: createError } = insertUser(data, { loginId: request.loginId, name: request.name, systemRole: role, departmentId, jobTitle });
    if (!user) return createError as DemoResult;
    markReviewed(request, { status: "APPROVED", userId: user.id, departmentId });
    return save(data, ok(requestDto(data, request)));
  };

  /* ----- PM 재지정 (02 PUT /admin/projects/pm) ----- */
  const projectRoute = (method: string, path: string, body: Record<string, unknown> | null): DemoResult | null => {
    if (path !== "/admin/projects/pm") return null;
    if (method !== "PUT") return fail(404, DEMO_TEXT.notFound);
    const code = trimmed(body?.projectCode)?.toUpperCase() ?? "";
    const newPmUserId = body?.newPmUserId;
    if (!PROJECT_CODE_PATTERN.test(code) || !Number.isInteger(newPmUserId) || (newPmUserId as number) <= 0) return fail(400, DEMO_TEXT.invalidRequest);
    const data = store.read();
    const project = data.projects.find((item) => item.projectCode === code);
    const isActive = (id: number) => data.users.some((user) => user.id === id && user.status === "ACTIVE");
    // 없는 코드와 활성 PM이 남은 경우를 같은 409로 응답한다(프로젝트 존재 비노출)
    if (!project || project.pmUserIds.some(isActive)) return fail(409, DEMO_TEXT.pmReassignNotAllowed);
    const newPm = data.users.find((user) => user.id === newPmUserId);
    if (!newPm || newPm.status !== "ACTIVE" || newPm.systemRole !== "USER") return fail(400, DEMO_TEXT.invalidProjectMember);
    // 새 PM만 남기고 비활성 PM은 멤버에서 뺀다
    project.pmUserIds = [newPm.id];
    return save(data, ok({ projectId: project.projectId, projectCode: project.projectCode, pms: [{ id: newPm.id, name: newPm.name }] }));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    const query = url.searchParams;
    return userRoute(method, path, query, body) ?? departmentRoute(method, path, query, body) ?? accountRoute(method, path, query, body) ?? projectOptionRoute(method, path, query) ?? projectRoute(method, path, body);
  };
};
