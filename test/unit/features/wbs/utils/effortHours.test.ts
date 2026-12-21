import { describe, expect, it } from "vitest";
import { effortLabel, formatHours, hoursToMd, parseHoursInput, plainDecimal } from "@/features/wbs/utils/effortHours";

/** 예상 소요 시간 규칙(SCRUM-89, BE PR 206 EffortHours): 1MD = 8h, MD = 시간 / 8 소수 첫째 자리 올림 */
describe("parseHoursInput", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["0.0000001", "0.0000001"],
    [" 16 ", "16"],
    ["799999.2", "799999.2"],
    [`1.${"1".repeat(30)}`, `1.${"1".repeat(30)}`],
  ])("%j 는 받는다 → %j", (raw, value) => {
    expect(parseHoursInput(raw)).toEqual({ ok: true, value });
  });

  it.each([
    "0",
    "0.000",
    "-1",
    "799999.2000000000000000000000000001",
    "799999.3",
    "1000000",
    `1.${"1".repeat(31)}`,
    "1e3",
    "1,000",
    ".5",
    "5.",
    "abc",
  ])("%j 는 거부한다", (raw) => {
    expect(parseHoursInput(raw)).toEqual({ ok: false });
  });
});

describe("hoursToMd (올림)", () => {
  it.each([
    ["0.8", 0.1],
    ["0.8001", 0.2],
    ["0.0000001", 0.1],
    ["5.111554", 0.7],
    ["8", 1],
    ["8.0000001", 1.1],
    ["40.892432", 5.2],
    ["799999.2", 99999.9],
  ])("%s h → %s MD", (hours, md) => {
    expect(hoursToMd(hours)).toBe(md);
  });

  it("0·형식 오류는 null", () => {
    expect(hoursToMd("0")).toBeNull();
    expect(hoursToMd("abc")).toBeNull();
  });
});

describe("plainDecimal", () => {
  it.each([
    [16, "16"],
    [0.5, "0.5"],
    [1e-7, "0.0000001"],
    [1.5e-7, "0.00000015"],
    [1e21, "1000000000000000000000"],
  ])("%s → %s", (value, text) => {
    expect(plainDecimal(value)).toBe(text);
  });

  it("음수·NaN·무한대는 null", () => {
    expect(plainDecimal(-1)).toBeNull();
    expect(plainDecimal(Number.NaN)).toBeNull();
    expect(plainDecimal(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("effortLabel", () => {
  it("시간과 MD가 있으면 함께, 예전 MD만 있으면 MD만(시간을 지어내지 않음)", () => {
    expect(effortLabel(2, 16)).toBe("16h (2 MD)");
    expect(effortLabel(1.5, null)).toBe("1.5 MD");
  });

  it("시간만 있으면 시간만, 둘 다 없으면 null", () => {
    expect(effortLabel(null, 12.5)).toBe("12.5h");
    expect(effortLabel(null, null)).toBeNull();
  });

  it("큰 시간은 천 단위 구분", () => {
    expect(formatHours(799999.2)).toBe("799,999.2");
  });
});
