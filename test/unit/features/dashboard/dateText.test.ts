import { describe, expect, it } from "vitest";
import { dayParts, monthDay, monthDayWeekday } from "@/features/dashboard/utils/dateText";

describe("dateText", () => {
  it("날짜만 있는 값을 달력 날짜 그대로 쓴다", () => {
    expect(monthDayWeekday("2026-12-03")).toBe("12. 03. (목)");
    expect(monthDay("2026-12-05")).toBe("12월 5일");
    expect(dayParts("2026-11-30")).toEqual({ day: "30", weekday: "월" });
  });
  it("연말·연초 경계도 하루가 밀리지 않는다", () => {
    expect(monthDay("2026-12-31")).toBe("12월 31일");
    expect(dayParts("2027-01-01")).toEqual({ day: "1", weekday: "금" });
  });
  it("형식이 틀리면 자리표시", () => {
    expect(monthDayWeekday("")).toBe("-");
    expect(monthDay("2026/12/05")).toBe("-");
    expect(dayParts("x")).toEqual({ day: "-", weekday: "" });
  });
});
