/**
 * 메뉴 관리 표의 줄 순서(SCRUM-192). BE는 sortOrder·id 순의 평평한 목록을 주므로,
 * 상위 메뉴 바로 아래에 그 하위 메뉴가 오도록 다시 늘어놓는다.
 * 상위가 목록에 없는 메뉴(상위를 지웠거나 응답이 일부만 온 경우)는 버리지 않고 최상위로 보인다.
 * 상위 관계가 돌고 돌아도(데이터 오류) 각 메뉴는 한 번만 나온다.
 */
export interface MenuTreeNode {
  id: number;
  parentId: number | null;
  sortOrder: number;
}

export interface MenuTreeRow<T> {
  menu: T;
  /** 0 = 최상위, 1 = 하위 메뉴 */
  depth: number;
}

const byOrder = (a: MenuTreeNode, b: MenuTreeNode) => a.sortOrder - b.sortOrder || a.id - b.id;

export const orderMenusAsTree = function <T extends MenuTreeNode>(menus: readonly T[]): MenuTreeRow<T>[] {
  const ids = new Set(menus.map((menu) => menu.id));
  const children = new Map<number, T[]>();
  const roots: T[] = [];
  for (const menu of menus) {
    if (menu.parentId !== null && menu.parentId !== menu.id && ids.has(menu.parentId)) {
      const list = children.get(menu.parentId) ?? [];
      list.push(menu);
      children.set(menu.parentId, list);
    } else {
      roots.push(menu);
    }
  }

  const rows: MenuTreeRow<T>[] = [];
  const placed = new Set<number>();
  const visit = (menu: T, depth: number) => {
    if (placed.has(menu.id)) return;
    placed.add(menu.id);
    rows.push({ menu, depth });
    for (const child of [...(children.get(menu.id) ?? [])].sort(byOrder)) visit(child, depth + 1);
  };
  for (const root of [...roots].sort(byOrder)) visit(root, 0);
  // 상위 관계가 순환해 최상위에서 닿지 못한 메뉴도 빠뜨리지 않는다
  for (const menu of [...menus].sort(byOrder)) visit(menu, 0);
  return rows;
};
