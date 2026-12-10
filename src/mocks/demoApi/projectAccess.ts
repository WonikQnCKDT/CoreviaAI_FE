import { readDemoDirectory } from "@/mocks/demoApi/directory";
import type { DemoContext } from "@/mocks/demoApi/http";
import type { DemoState, Project } from "@/types";
import { projectDepts } from "@/utils/permission";

/**
 * 데모 프로젝트 API들의 공개 범위 판정(03. 프로젝트 API 공통 사항, 요구사항 3.1·3.2). 볼 수 없으면 404(존재 비노출).
 * - 시스템 관리자: 프로젝트 데이터 접근 불가
 * - 멤버: 항상
 * - 경영진: 주관 부서가 본인 부서 또는 모든 하위 부서에 속하면 멤버 전용까지 전부(읽기 전용), 그 밖은 전사 공개만
 * - 일반 사용자: 전사 공개는 전원, 부서 공개는 주관 부서 소속자(하위 부서 제외), 멤버 전용은 멤버만
 * 부서 계층은 시스템 관리 데모 API의 부서 데이터를 쓴다. 주관 부서는 여러 개일 수 있고(project.depts), 그중 하나라도 맞으면 된다.
 */

/** 부서 이름과 그 모든 하위 부서 이름 */
const departmentTree = function (context: DemoContext, rootName: string): Set<string> {
  const departments = readDemoDirectory(context).departments;
  const root = departments.find((d) => d.name === rootName);
  const names = new Set<string>([rootName]);
  if (!root) return names;
  const queue = [root.id];
  const seen = new Set<number>(queue);
  while (queue.length > 0) {
    const parentId = queue.shift() as number;
    departments
      .filter((d) => d.parentId === parentId && !seen.has(d.id))
      .forEach((d) => {
        seen.add(d.id);
        names.add(d.name);
        queue.push(d.id);
      });
  }
  return names;
};

const isMember = (project: Project, userId: string) => project.pmId === userId || project.members.some((m) => m.userId === userId);

export const canSeeDemoProject = function (context: DemoContext, state: DemoState, project: Project, userId: string): boolean {
  const user = state.users.find((u) => u.id === userId);
  if (!user || !user.active || user.systemRole === "admin") return false;
  if (isMember(project, userId)) return true;
  const depts = projectDepts(project);
  if (user.systemRole === "exec") {
    const scope = departmentTree(context, user.dept);
    if (depts.some((dept) => scope.has(dept))) return true;
  }
  if (project.visibility === "company") return true;
  if (project.visibility === "department") return user.systemRole !== "exec" && depts.includes(user.dept);
  return false;
};
