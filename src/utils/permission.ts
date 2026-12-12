import type { Project, RoleKey, User } from "@/types";

/** 시스템 역할 문구는 다국어 라벨 카탈로그에 있다. 기존 import 경로를 유지하려고 다시 내보낸다. */
export { SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";

export function isSystemAdmin(user: User | undefined | null): boolean {
  return Boolean(user && user.systemRole === "admin");
}

export function isExecutive(user: User | undefined | null): boolean {
  return Boolean(user && user.systemRole === "exec");
}

export function isActive(user: User | undefined | null): boolean {
  return Boolean(user && user.active);
}

export function projectRole(project: Project | undefined | null, userId: string | undefined): RoleKey | null {
  if (!project || !userId) return null;
  return project.members.find((m) => m.userId === userId)?.role ?? null;
}

/** 맡은 역할 중 하나라도 해당하는지. 역할이 여러 개면 허용 권한은 합집합이다(FR-PRJ-04) */
export function hasProjectRole(project: Project, userId: string, roles: readonly RoleKey[]): boolean {
  const member = project.members.find((m) => m.userId === userId);
  return member !== undefined && [member.role, ...(member.roles ?? [])].some((role) => roles.includes(role));
}

export function isProjectMember(project: Project | undefined | null, userId: string | undefined): boolean {
  return projectRole(project, userId) !== null;
}

export function isProjectPm(project: Project | undefined | null, userId: string | undefined): boolean {
  return projectRole(project, userId) === "pm";
}

/** 경영진의 소속 범위: 본인 부서와 모든 하위 부서(scopeDepts). 주관 부서가 이 안에 있으면 범위 안 프로젝트다 */
/** 프로젝트의 주관 부서 전체. 예전 데모 데이터처럼 목록이 없으면 대표 주관 부서 하나 */
export function projectDepts(project: Pick<Project, "dept" | "depts">): string[] {
  return project.depts && project.depts.length > 0 ? project.depts : project.dept ? [project.dept] : [];
}

/** 경영진의 소속 범위(본인 부서·하위 부서)에 주관 부서가 하나라도 들어가는지 */
export function isInExecutiveScope(project: Project, user: User): boolean {
  if (!isExecutive(user)) return false;
  const scope = [user.dept, ...(user.scopeDepts ?? [])];
  return projectDepts(project).some((dept) => scope.includes(dept));
}

/**
 * 프로젝트 조회 범위(03. 프로젝트 API 공통 사항, 요구사항 3.1·3.2).
 * - 시스템 관리자는 프로젝트 데이터를 볼 수 없다(서버 404).
 * - 서버 프로젝트는 서버가 볼 수 있는 것만 내려 주므로 그대로 본다.
 * - 멤버는 항상, 경영진은 소속 범위(본인 부서·하위 부서) 프로젝트를 멤버 전용까지 읽기 전용으로, 그 밖은 전사 공개만.
 * - 일반 사용자: 전사 공개는 전원, 부서 공개는 주관 부서(여러 개면 그중 하나) 소속자(하위 부서 제외), 멤버 전용은 멤버만.
 */
export function canViewProject(project: Project | undefined | null, user: User | undefined | null): boolean {
  if (!project || !user || !user.active || isSystemAdmin(user)) return false;
  if (project.serverId !== undefined) return true;
  if (isProjectMember(project, user.id)) return true;
  if (isInExecutiveScope(project, user)) return true;
  if (project.visibility === "company") return true;
  if (project.visibility === "department") return !isExecutive(user) && projectDepts(project).includes(user.dept);
  return false;
}

/**
 * 게시글·이슈를 쓰고 바꿀 수 있는지. 공개 범위로 보기만 하는 비멤버와 경영진은 읽기 전용이다(요구사항 3.2).
 * 글 작성자라도 프로젝트에서 빠지면 바꿀 수 없다.
 */
export function canContributeToProject(project: Project | undefined | null, user: User | undefined | null): boolean {
  if (!project || !user || !user.active || isExecutive(user) || isSystemAdmin(user)) return false;
  return isProjectMember(project, user.id);
}

/** 경영진은 읽기 전용이므로 어떤 편집 권한도 갖지 않습니다. */
export function canEditProject(project: Project | undefined | null, user: User | undefined | null): boolean {
  if (!project || !user || isExecutive(user)) return false;
  return isProjectPm(project, user.id);
}

export function canManageMembers(project: Project | undefined | null, user: User | undefined | null): boolean {
  return canEditProject(project, user);
}

/** AI 리스크 대응 제안 승인은 PM만 가능합니다. */
export function canApproveRisk(project: Project | undefined | null, user: User | undefined | null): boolean {
  return canEditProject(project, user) && !isExecutive(user);
}

/** 게이트 승인 역할을 맡은 멤버인지. PM은 다른 역할을 함께 맡아도 승인할 수 없다 */
export function isGateApprover(project: Project | undefined | null, userId: string | undefined): boolean {
  if (!project?.gateApproverRole || !userId || project.pmId === userId) return false;
  return hasProjectRole(project, userId, [project.gateApproverRole]) && !hasProjectRole(project, userId, ["pm"]);
}

/**
 * 산출물 승인·반려는 게이트 승인 역할을 맡은 멤버만 가능하고, 본인이 제출한 것은 승인할 수 없습니다.
 * 승인 역할이 지정되지 않으면 누구도 승인할 수 없습니다(자동 승인 없음).
 */
export function canReviewDeliverable(
  project: Project | undefined | null,
  user: User | undefined | null,
  submitterId: string | null,
): boolean {
  if (!user || !user.active || isExecutive(user)) return false;
  return isGateApprover(project, user.id) && submitterId !== user.id;
}

/** 단계 전환(게이트 실행)은 PM만 가능합니다. */
export function canTransitionStage(project: Project | undefined | null, user: User | undefined | null): boolean {
  return canEditProject(project, user);
}

/**
 * 전체 현황(2026-12-03 변경): 시스템 관리자를 뺀 활성 사용자 모두.
 * 보이는 프로젝트는 볼 수 있는 프로젝트 중 본인 관련 프로젝트(isRelatedProject)다.
 */
/** 프로젝트 화면의 요약(배너·요약 칩·업무 편중)을 볼 수 있는지. 시스템 관리자는 프로젝트 데이터를 볼 수 없다 */
export function canViewPortfolio(user: User | undefined | null): boolean {
  return isActive(user) && !isSystemAdmin(user);
}

/** 첫 화면(로그인 후·왼쪽 위 로고). 전체 현황 메뉴를 없애 모두 내 업무로 간다(2026-12-09) */
export function landingPathFor(): "/" {
  return "/";
}

/**
 * 프로젝트 화면 '내 프로젝트' 범위에 들 본인 관련 프로젝트(2026-12-07 결정, 2026-12-12 목록·현황 통합). 볼 수 있는 프로젝트(canViewProject) 중
 * - 멤버(PM 포함)인 프로젝트
 * - 데모 프로젝트: 주관 부서 중 하나가 본인 부서, 경영진은 본인 부서·하위 부서(isInExecutiveScope)
 * - 서버 프로젝트: 로그인 응답에 부서가 없어 FE는 본인 부서를 모른다. 서버는 부서 공개·멤버 전용 프로젝트를
 *   멤버나 본인 부서(경영진은 하위 부서 포함)에게만 내려 주므로, 전사 공개가 아니면 본인 관련으로 본다.
 *   전사 공개 서버 프로젝트는 PM이 아니면 여기서 false이고, 멤버 여부는 멤버 API로 따로 확인한다.
 */
export function isRelatedProject(project: Project | undefined | null, user: User | undefined | null): boolean {
  if (!project || !user || !canViewProject(project, user)) return false;
  if (isProjectMember(project, user.id)) return true;
  if (project.serverId !== undefined) return project.visibility !== "company";
  return projectDepts(project).includes(user.dept) || isInExecutiveScope(project, user);
}

/** 경영진에게는 개인 단위 업무량·일지·순위를 노출하지 않습니다. */
export function canViewIndividualWorkload(user: User | undefined | null): boolean {
  return !isExecutive(user);
}

/** 개인 TODO·일정은 본인만 조회합니다. */
export function canViewPersonalWork(targetUserId: string, viewer: User | undefined | null): boolean {
  return Boolean(viewer && viewer.id === targetUserId);
}

/** 업무일지는 본인만 조회하고, PM은 연결된 업무 항목에 한해서만 확인합니다. */
export function canViewJournal(
  journalUserId: string,
  viewer: User | undefined | null,
  isLinkedTaskOfViewersProject: boolean,
): boolean {
  if (!viewer) return false;
  if (journalUserId === viewer.id) return true;
  return isLinkedTaskOfViewersProject;
}

/**
 * 프로젝트 생성(FR-PRJ-01, 권한 매트릭스 3.3 PRJ-01): 별도 생성 권한 없이 활성 일반 사용자 전원이 만들 수 있다.
 * 경영진은 조회만, 시스템 관리자는 프로젝트 데이터에 접근하지 않는다. 최종 판단은 서버가 한다(403 PROJECT_CREATION_FORBIDDEN).
 */
export function canCreateProject(user: User | undefined | null): boolean {
  return Boolean(user && user.active && user.systemRole === "user");
}

export function canUseSystemAdmin(user: User | undefined | null): boolean {
  return isSystemAdmin(user);
}

/** 프로젝트에서 수행 가능한 역할 목록(액터 지정 결과)을 반환합니다. */
export function availableRoles(project: Project): RoleKey[] {
  return project.actors;
}