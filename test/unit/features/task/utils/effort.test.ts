import { describe, expect, it } from "vitest";
import { effortUnitText } from "@/features/task/utils/effort";

describe("effortUnitText: 예상 공수 단위 표기(MD)", () => {
  it.each([
    [18, "18 MD"],
    [2.5, "2.5 MD"],
    [3.0, "3 MD"],
    [0, "0 MD"],
  ])("%s → %s", (value, text) => {
    expect(effortUnitText(value)).toBe(text);
  });

  it("값이 없거나 숫자가 아니면 0 MD로 보인다", () => {
    expect(effortUnitText(null)).toBe("0 MD");
    expect(effortUnitText(undefined)).toBe("0 MD");
    expect(effortUnitText(Number.NaN)).toBe("0 MD");
  });
});
