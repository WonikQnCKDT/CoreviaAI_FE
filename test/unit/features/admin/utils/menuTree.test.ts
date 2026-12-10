import { describe, expect, it } from "vitest";
import { orderMenusAsTree } from "@/features/admin/utils/menuTree";

const node = (id: number, parentId: number | null, sortOrder: number) => ({ id, parentId, sortOrder });
const shape = (menus: ReturnType<typeof node>[]) => orderMenusAsTree(menus).map(({ menu, depth }) => [menu.id, depth]);

describe("메뉴 관리 표 줄 순서 (SCRUM-192)", () => {
  it("빈 목록이면 빈 목록이다", () => {
    expect(orderMenusAsTree([])).toEqual([]);
  });

  it("하위 메뉴는 상위 바로 아래에 sortOrder·id 순으로 들여 쓴다(BE처럼 평평한 순서로 와도)", () => {
    // V36: 시스템 관리(5) 아래 7, 8 / 프로젝트 관리(6, 정렬 13) 아래 14, 15. 프로젝트 관리가 시스템 관리 하위보다 앞에 와도 된다
    const menus = [node(1, null, 1), node(5, null, 5), node(6, null, 13), node(8, 5, 7), node(7, 5, 6), node(15, 6, 15), node(14, 6, 14)];
    expect(shape(menus)).toEqual([[1, 0], [5, 0], [7, 1], [8, 1], [6, 0], [14, 1], [15, 1]]);
  });

  it("정렬 값이 같으면 id가 작은 쪽이 먼저다", () => {
    expect(shape([node(3, null, 1), node(2, null, 1)])).toEqual([[2, 0], [3, 0]]);
  });

  it("상위가 목록에 없는 메뉴는 버리지 않고 최상위로 보인다", () => {
    expect(shape([node(7, 99, 6), node(1, null, 1)])).toEqual([[1, 0], [7, 0]]);
  });

  it("자기 자신이나 서로를 상위로 가리켜도(데이터 오류) 메뉴마다 한 번씩만 보인다", () => {
    expect(shape([node(1, 1, 1)])).toEqual([[1, 0]]);
    const rows = shape([node(1, 2, 1), node(2, 1, 2), node(3, null, 3)]);
    expect(rows.map(([id]) => id).sort()).toEqual([1, 2, 3]);
    expect(rows[0]).toEqual([3, 0]);
  });

  it("두 단계 이상이어도 깊이를 하나씩 늘린다", () => {
    expect(shape([node(1, null, 1), node(2, 1, 2), node(3, 2, 3)])).toEqual([[1, 0], [2, 1], [3, 2]]);
  });
});
