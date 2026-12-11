import type { AssigneeOption } from "@/features/task/components/AssigneeMultiSelect";

/** 이름·부서·역할에 검색어가 들어 있는지. 대소문자와 앞뒤 공백은 무시한다 */
export const matchesAssignee = function (member: AssigneeOption, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [member.name, member.dept, member.roleLabel].some((field) => field?.toLowerCase().includes(needle));
};
