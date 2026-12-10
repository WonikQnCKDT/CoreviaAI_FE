/**
 * 회사 문서를 부서 폴더로 묶는다. 지식 허브 API에는 폴더·부서 값이 없어(folderId는 항상 null),
 * 제목 앞의 "[부서명] "을 부서 표시로 쓴다. 데모와 API 모드가 같은 규칙을 쓴다.
 */
/** 부서명은 30자까지(괄호 안에 다른 괄호 없음), 뒤에 제목이 있어야 한다 */
const PREFIX = /^\[([^[\]]{1,30})\]\s*(\S.*)$/;

/** "[DX개발팀] 코드 리뷰 가이드" → { department: "DX개발팀", title: "코드 리뷰 가이드" }. 부서 표시가 없으면 null */
export const splitDepartment = function (title: string): { department: string; title: string } | null {
  const match = PREFIX.exec(title.trim());
  const department = match?.[1].trim();
  return match && department ? { department, title: match[2].trim() } : null;
};

export interface DepartmentFolder<T> {
  department: string;
  notes: { note: T; title: string }[];
}

/** 부서 표시가 없는 문서는 그대로(받은 순서), 있는 문서는 부서 이름 순 폴더로. 폴더 안은 받은 순서를 지킨다 */
export const groupByDepartment = function <T extends { title: string }>(notes: T[]): { common: T[]; folders: DepartmentFolder<T>[] } {
  const common: T[] = [];
  const folders = new Map<string, DepartmentFolder<T>>();
  for (const note of notes) {
    const split = splitDepartment(note.title);
    if (!split) {
      common.push(note);
      continue;
    }
    const folder = folders.get(split.department) ?? { department: split.department, notes: [] };
    folder.notes.push({ note, title: split.title });
    folders.set(split.department, folder);
  }
  return { common, folders: [...folders.values()].sort((a, b) => a.department.localeCompare(b.department, "ko")) };
};
