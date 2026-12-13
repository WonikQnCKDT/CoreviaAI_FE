import { describe, expect, it } from "vitest";
import { TASK_COLORS, taskColorIndex, taskColorOf } from "@/features/task/utils/taskColor";

describe("taskColorIndex (업무별 고정 색)", () => {
  it("같은 업무 번호는 언제나 같은 색이고, 번호가 색 수만큼 돌면 다시 같은 색이다", () => {
    expect(taskColorIndex(101)).toBe(taskColorIndex(101));
    expect(taskColorIndex(0)).toBe(0);
    expect(taskColorIndex(TASK_COLORS.length - 1)).toBe(TASK_COLORS.length - 1);
    expect(taskColorIndex(TASK_COLORS.length)).toBe(0);
  });

  it("이웃한 번호는 서로 다른 색이다", () => {
    expect(taskColorIndex(5)).not.toBe(taskColorIndex(6));
  });

  it("음수·소수 번호도 범위 안의 색을 돌려준다", () => {
    expect(taskColorIndex(-1)).toBe(TASK_COLORS.length - 1);
    expect(taskColorIndex(2.7)).toBe(2);
  });

  it("데모 업무 ID(문자열)도 항상 같은 색, 빈 문자열은 첫 색", () => {
    expect(taskColorIndex("t12")).toBe(taskColorIndex("t12"));
    expect(taskColorIndex("t12")).toBeGreaterThanOrEqual(0);
    expect(taskColorIndex("t12")).toBeLessThan(TASK_COLORS.length);
    expect(taskColorIndex("")).toBe(0);
  });

  it("지연·완료 표시와 헷갈리는 빨강·초록 계열은 쓰지 않는다", () => {
    const classes = TASK_COLORS.flatMap((color) => Object.values(color)).join(" ");
    expect(classes).not.toMatch(/rose|red|emerald|green/);
    expect(taskColorOf(3)).toBe(TASK_COLORS[3]);
  });
});
