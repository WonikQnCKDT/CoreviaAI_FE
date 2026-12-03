import { sortActors } from "@/features/project/utils/memberRules";
import type { Project, RoleKey } from "@/types";

/**
 * 멤버가 맡은 역할 전체(서버 순서, 첫 번째가 대표 역할). 멤버가 아니면 빈 배열.
 * 복수 역할 전에 저장한 데모 데이터는 roles가 없어 대표 역할 하나로 본다. 대표 PM(pmId)은 항상 PM이다.
 */
export const demoMemberRoles = function (project: Project, userId: string): RoleKey[] {
  const isMainPm = project.pmId === userId;
  const member = project.members.find((m) => m.userId === userId);
  if (!member) return isMainPm ? ["pm"] : [];
  const roles = sortActors(member.roles && member.roles.length > 0 ? member.roles : [member.role]);
  return isMainPm && !roles.includes("pm") ? ["pm"] : roles;
};

/** 본인 담당 업무를 고칠 수 있는 역할(개발자·QA)을 하나라도 맡았는지. 역할이 여러 개면 허용 권한은 합집합이다(FR-PRJ-04) */
export const hasDemoOwnTaskRole = (project: Project, userId: string) => demoMemberRoles(project, userId).some((role) => role === "dev" || role === "qa");
