import type { Issue, Project, RoleKey, Task, User } from "@/types";
import { isAssignedTo } from "@/utils/assignee";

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

/** WBS 편집(업무 추가·삭제·일정/계층 변경)은 PM만 수행합니다. */
export function canEditWbs(project: Project | undefined | null, user: User | undefined | null): boolean {
  return canEditProject(project, user);
}

/** 개발자·QA는 본인 담당 업무만 수정하고 진척을 입력할 수 있습니다. */
export function canEditTask(
  project: Project | undefined | null,
  task: Task | undefined | null,
  user: User | undefined | null,
): boolean {
  if (!project || !task || !user || isExecutive(user)) return false;
  const role = projectRole(project, user.id);
  if (role === "pm") return true;
  if (hasProjectRole(project, user.id, ["dev", "qa"])) return isAssignedTo(task, user.id);
  return false;
}

/** 하위작업 추가: PM은 전체, 개발자·QA는 본인 담당 업무에만 가능합니다. */
export function canAddSubtask(
  project: Project | undefined | null,
  parentTask: Task | undefined | null,
  user: User | undefined | null,
): boolean {
  if (!project || !user || isExecutive(user)) return false;
  const role = projectRole(project, user.id);
  if (role === "pm") return true;
  if (hasProjectRole(project, user.id, ["dev", "qa"])) return isAssignedTo(parentTask, user.id);
  return false;
}

/** 칸반 상태 변경: PM 전체, 개발자·QA 본인 담당 업무만 가능합니다. */
export function canChangeTaskStatus(
  project: Project | undefined | null,
  task: Task | undefined | null,
  user: User | undefined | null,
): boolean {
  return canEditTask(project, task, user);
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

/** 결함 검증·종결은 QA, 일반 이슈·요청 종결은 PM만 가능합니다. */
export function canAdvanceIssue(
  project: Project | undefined | null,
  issue: Issue | undefined | null,
  user: User | undefined | null,
): boolean {
  if (!project || !issue || !user || isExecutive(user)) return false;
  const role = projectRole(project, user.id);
  if (role === "pm") return true;
  const isQa = hasProjectRole(project, user.id, ["qa"]);
  if (issue.kind === "defect") {
    if (issue.status === "verifying" || issue.status === "fixing") return isQa;
    if (issue.status === "confirmed") return isQa || issue.assigneeId === user.id;
    return issue.assigneeId === user.id;
  }
  if (issue.status === "closed") return false;
  if (isQa) return true;
  return issue.assigneeId === user.id;
}

export function canReopenIssue(
  project: Project | undefined | null,
  issue: Issue | undefined | null,
  user: User | undefined | null,
): boolean {
  if (!project || !issue || !user || isExecutive(user)) return false;
  if (projectRole(project, user.id) === "pm") return true;
  if (hasProjectRole(project, user.id, ["qa"]) && issue.kind === "defect") return true;
  return issue.reporterId === user.id;
}

/** 포트폴리오: PM이 하나 이상 있거나 경영진인 경우 조회합니다. */
/** 포트폴리오 대시보드(DSH-02): 경영진과 PM만. 일반 사용자·시스템 관리자는 접근할 수 없다 */
export function canViewPortfolio(projects: Project[], user: User | undefined | null): boolean {
  if (!user || !user.active || isSystemAdmin(user)) return false;
  if (isExecutive(user)) return true;
  return projects.some((project) => projectRole(project, user.id) === "pm");
}

/** 포트폴리오에 보일 프로젝트: 경영진은 소속 범위 전체(멤버 전용 포함), PM은 본인이 PM인 프로젝트만 */
export function isPortfolioProject(project: Project, user: User): boolean {
  if (!canViewProject(project, user)) return false;
  if (isExecutive(user)) return project.serverId !== undefined || isInExecutiveScope(project, user);
  return projectRole(project, user.id) === "pm";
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