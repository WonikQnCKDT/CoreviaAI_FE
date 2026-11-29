import { describe, expect, it } from "vitest";
import { calendarPeriod } from "@/features/mywork/utils/scheduleRules";

const cursor = { year: 2026, month: 11 };

describe("calendarPeriod (보기 단위별 조회 범위)", () => {
  it("월 보기는 커서의 달 전체이고, 끝은 다음 달 1일(배타)이다", () => {
    expect(calendarPeriod("month", "2026-12-01", cursor)).toMatchObject({ firstDate: "2026-12-01", nextDate: "2027-01-01" });
  });

  it("주 보기는 기준 날짜가 속한 월요일부터 7일이다", () => {
    // 2026-12-01은 화요일
    expect(calendarPeriod("week", "2026-12-01", cursor)).toMatchObject({ firstDate: "2026-11-30", nextDate: "2026-12-07" });
  });

  it("일요일 기준 날짜는 앞선 월요일을 주 시작으로 본다", () => {
    // 2026-11-29는 일요일
    expect(calendarPeriod("week", "2026-11-29", cursor)).toMatchObject({ firstDate: "2026-11-23", nextDate: "2026-11-30" });
  });

  it("연말에 걸친 주도 다음 해 첫 일요일까지 한 주로 묶는다", () => {
    // 2026-12-30은 수요일
    expect(calendarPeriod("week", "2026-12-30", { year: 2026, month: 11 })).toMatchObject({ firstDate: "2026-12-28", nextDate: "2027-01-04" });
  });

  it("일 보기는 기준 날짜 하루다", () => {
    expect(calendarPeriod("day", "2026-12-01", cursor)).toMatchObject({ firstDate: "2026-12-01", nextDate: "2026-12-02" });
  });

  it("조회 경계는 한국 날짜 00:00(+09:00)을 UTC로 바꾼 값이다", () => {
    const week = calendarPeriod("week", "2026-12-01", cursor);
    expect(week.from).toBe("2026-11-29T15:00:00.000Z");
    expect(week.to).toBe("2026-12-06T15:00:00.000Z");
  });
});
