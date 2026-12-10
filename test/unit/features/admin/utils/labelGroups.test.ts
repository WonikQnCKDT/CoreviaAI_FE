import { describe, expect, it } from "vitest";
import { clampPage, groupLabels, labelGroupOf, pageButtons, pageCountOf, pageItems } from "@/features/admin/utils/labelGroups";

describe("다국어 라벨 화면별 묶음 (SCRUM-169)", () => {
  it("라벨 키 앞부분으로 화면을 정하고, 더 길게 맞는 앞부분을 먼저 쓴다", () => {
    expect(labelGroupOf("menu.nav.myWork")).toBe("menuBar");
    expect(labelGroupOf("menu.nav.notes")).toBe("menuBar");
    expect(labelGroupOf("layout.topbar.search")).toBe("menuBar");
    expect(labelGroupOf("screen.project.title")).toBe("project");
    expect(labelGroupOf("screen.task.title")).toBe("work");
    expect(labelGroupOf("note.template.save")).toBe("note");
    expect(labelGroupOf("button.save")).toBe("common");
  });

  it("점 단위로만 맞추고, 맞는 묶음이 없으면 기타에 둔다", () => {
    expect(labelGroupOf("menus.extra")).toBe("other");
    expect(labelGroupOf("screen.unknown.title")).toBe("other");
    expect(labelGroupOf("custom")).toBe("other");
    expect(labelGroupOf("")).toBe("other");
    // 앞부분과 같은 키 하나도 그 묶음이다
    expect(labelGroupOf("menu")).toBe("menuBar");
  });

  it("라벨이 있는 묶음만 정해진 순서로(기타는 끝) 돌려주고, 묶음 안은 키 순서다", () => {
    const groups = groupLabels([{ labelKey: "custom.b" }, { labelKey: "menu.nav.projects" }, { labelKey: "button.save" }, { labelKey: "menu.nav.myWork" }]);
    expect(groups.map(({ id }) => id)).toEqual(["menuBar", "common", "other"]);
    expect(groups[0].labels.map(({ labelKey }) => labelKey)).toEqual(["menu.nav.myWork", "menu.nav.projects"]);
    expect(groupLabels([])).toEqual([]);
  });

  it("20개씩 쪽을 나누고 첫 쪽·마지막 쪽 경계와 범위 밖 쪽을 맞춘다", () => {
    const items = Array.from({ length: 41 }, (_, index) => index);
    expect(pageCountOf(0)).toBe(1);
    expect(pageCountOf(20)).toBe(1);
    expect(pageCountOf(21)).toBe(2);
    expect(pageCountOf(41)).toBe(3);
    expect(pageItems(items, 1)).toEqual(items.slice(0, 20));
    expect(pageItems(items, 2)).toEqual(items.slice(20, 40));
    expect(pageItems(items, 3)).toEqual([40]);
    expect(clampPage(0, 41)).toBe(1);
    expect(clampPage(-3, 41)).toBe(1);
    expect(clampPage(9, 41)).toBe(3);
    expect(clampPage(Number.NaN, 41)).toBe(1);
    expect(pageItems([], 1)).toEqual([]);
  });

  it("쪽이 많으면 처음·끝과 지금 쪽 앞뒤만 번호로 보이고 사이는 줄인다", () => {
    expect(pageButtons(1, 1)).toEqual([1]);
    expect(pageButtons(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pageButtons(1, 10)).toEqual([1, 2, "gap", 10]);
    expect(pageButtons(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageButtons(10, 10)).toEqual([1, "gap", 9, 10]);
    expect(pageButtons(3, 10)).toEqual([1, 2, 3, 4, "gap", 10]);
  });
});
