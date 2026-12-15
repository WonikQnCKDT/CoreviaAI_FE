import { describe, expect, it } from "vitest";
import { ganttRange, headerRows, isDay, lateDays, mondayOf, RANGE_PADDING_DAYS, stageSpans, visibleRows, weekLineOffsets } from "@/features/task/utils/ganttLayout";

describe("ganttRange", () => {
  it("가장 이른 날 - 여백을 월요일로 맞추고, 가장 늦은 날 + 여백까지", () => {
    const range = ganttRange(["2026-12-10", "2026-12-20"], "2026-12-12");
    // 12-10 - 7 = 12-03(목) → 그 주 월요일 11-30
    expect(range.start).toBe("2026-11-30");
    expect(range.end).toBe("2026-12-27");
    expect(range.totalDays).toBe(28);
  });

  it("날짜가 없거나 형식이 틀린 값은 무시하고, 오늘만 있어도 범위를 만든다", () => {
    const range = ganttRange([undefined, null, "", "2026/12/01"], "2026-12-12");
    expect(range.end).toBe(`2026-12-${12 + RANGE_PADDING_DAYS}`);
    expect(range.totalDays).toBeGreaterThan(RANGE_PADDING_DAYS * 2);
  });
});

describe("ganttRange 화면 채우기·단위 끝 맞춤", () => {
  it("주 보기는 화면을 채울 최소 일수만큼 늘려 다음 해까지 이어진다", () => {
    const range = ganttRange(["2026-08-10", "2026-12-18"], "2026-11-06", "week", 400);
    expect(range.totalDays).toBeGreaterThanOrEqual(400);
    expect(range.end > "2027-01-01").toBe(true);
  });

  it("월 보기는 빈 달로 화면을 채우지 않고, 마지막 날짜가 든 달 뒤로 한 달만 더 보인다(12월에 끝나면 다음 해 1월까지)", () => {
    const range = ganttRange(["2026-08-10", "2026-12-18"], "2026-11-06", "month", 400);
    expect(range.end).toBe("2027-01-31");
    expect(range.totalDays).toBeLessThan(400);
    expect(headerRows(range, "month").top.map((c) => c.year)).toEqual([2026, 2027]);
  });

  it("월 보기 경계: 여백을 더한 날이 다음 달로 넘어가면 그 달 뒤로 한 달 더(1월 28일 끝 → 3월 31일까지)", () => {
    expect(ganttRange(["2026-01-28"], "2026-01-05", "month").end).toBe("2026-03-31");
    // 여백을 더해도 같은 달이면 다음 달 말까지
    expect(ganttRange(["2026-01-10"], "2026-01-05", "month").end).toBe("2026-02-28");
  });

  it("월 보기 주 구분선은 범위 시작(월요일)에서 7일마다, 범위 끝은 넘지 않는다", () => {
    const range = ganttRange(["2026-12-10"], "2026-12-10", "month");
    const offsets = weekLineOffsets(range);
    expect(offsets[0]).toBe(7);
    expect(offsets.every((offset, i) => i === 0 || offset - offsets[i - 1] === 7)).toBe(true);
    expect(offsets[offsets.length - 1]).toBeLessThan(range.totalDays);
    expect(weekLineOffsets({ start: "2026-12-07", end: "2026-12-13", totalDays: 7 })).toEqual([]);
  });

  it("주 보기는 일요일에서 끝난다(최소 일수가 없어도)", () => {
    expect(ganttRange(["2026-12-10"], "2026-12-10", "week").end).toBe("2026-12-20");
    expect(ganttRange(["2026-12-10"], "2026-12-10", "day").end).toBe("2026-12-17");
  });

  it("날짜 범위가 이미 화면보다 길면 최소 일수는 영향이 없다", () => {
    const wide = ganttRange(["2026-01-01", "2026-12-31"], "2026-06-01", "day", 10);
    const plain = ganttRange(["2026-01-01", "2026-12-31"], "2026-06-01", "day");
    expect(wide).toEqual(plain);
  });
});

describe("mondayOf·isDay", () => {
  it("월요일은 그대로, 일요일은 6일 전 월요일", () => {
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });
  it("YYYY-MM-DD만 날짜로 본다", () => {
    expect(isDay("2026-12-01")).toBe(true);
    expect(isDay("2026-12-1")).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });
});

describe("headerRows", () => {
  const range = { start: "2026-12-28", end: "2027-01-10", totalDays: 14 };

  it("일 보기: 위는 달마다(연도 넘김 포함), 아래는 하루씩이고 주말을 표시한다", () => {
    const { top, bottom } = headerRows(range, "day");
    expect(top.map((c) => [c.year, c.month, c.days])).toEqual([
      [2026, 12, 4],
      [2027, 1, 10],
    ]);
    expect(bottom).toHaveLength(14);
    expect(bottom.find((c) => c.day === 2)?.weekend).toBe(true); // 2027-01-02(토)
    expect(bottom[0].weekend).toBe(false);
  });

  it("주 보기: 월~일 7일 칸, 마지막 칸은 남은 날만", () => {
    const { bottom } = headerRows({ ...range, totalDays: 10, end: "2027-01-06" }, "week");
    expect(bottom.map((c) => [c.day, c.endDay, c.days])).toEqual([
      [28, 3, 7],
      [4, 6, 3],
    ]);
  });

  it("월 보기: 위는 연도, 아래는 월", () => {
    const { top, bottom } = headerRows(range, "month");
    expect(top.map((c) => [c.kind, c.year])).toEqual([
      ["year", 2026],
      ["year", 2027],
    ]);
    expect(bottom.map((c) => [c.kind, c.month])).toEqual([
      ["month", 12],
      ["month", 1],
    ]);
  });
});

describe("lateDays", () => {
  it("지연 업무만, 종료일 다음 날부터 센다(종료일 당일은 0)", () => {
    expect(lateDays("2026-12-05", "2026-12-08", true)).toBe(3);
    expect(lateDays("2026-12-08", "2026-12-08", true)).toBe(0);
    expect(lateDays("2026-12-05", "2026-12-08", false)).toBe(0);
    expect(lateDays(undefined, "2026-12-08", true)).toBe(0);
  });
});

describe("stageSpans·visibleRows", () => {
  const rows = [
    { key: "s1", type: "stage" as const },
    { key: "a", type: "task" as const, stageKey: "s1", start: "2026-12-05", end: "2026-12-09" },
    { key: "b", type: "task" as const, stageKey: "s1", start: "2026-12-01", end: "2026-12-03" },
    { key: "c", type: "task" as const, stageKey: "s1" },
    { key: "s2", type: "stage" as const },
    { key: "d", type: "task" as const, stageKey: "s2" },
    { key: "e", type: "task" as const, start: "2026-12-01", end: "2026-12-02" },
  ];

  it("단계 기간은 정렬되지 않은 업무에서도 가장 이른 시작~가장 늦은 종료, 날짜 없는 단계는 없음", () => {
    const spans = stageSpans(rows);
    expect(spans.get("s1")).toEqual({ start: "2026-12-01", end: "2026-12-09" });
    expect(spans.has("s2")).toBe(false);
  });

  it("접은 단계의 업무만 빠지고, 단계 줄과 단계 없는 업무는 남는다", () => {
    expect(visibleRows(rows, new Set(["s1"])).map((r) => r.key)).toEqual(["s1", "s2", "d", "e"]);
    expect(visibleRows(rows, new Set())).toHaveLength(rows.length);
  });
});
