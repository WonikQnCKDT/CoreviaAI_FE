import { describe, expect, it } from "vitest";
import { toWorklogSummary } from "@/features/mywork/api/worklogSummaryApi";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import { interpretSummaryFailure, isEmptySummary, toSummaryCards, validateSummaryRange } from "@/features/mywork/utils/worklogSummaryRules";
import { formatLabel } from "@/shared/i18n/store";

describe("toWorklogSummary (POST /api/me/worklogs/summary 응답 변환)", () => {
  it("근거 일지 ID를 sources의 날짜로 바꾸고(오름차순·중복 제거), 모르는 ID와 빈 문구는 버린다", () => {
    const summary = toWorklogSummary({
      aiDraftId: 7,
      completed: [{ text: "  A  ", sourceWorklogIds: [2, 1, 2, 99] }, { text: "   ", sourceWorklogIds: [1] }],
      inProgress: [{ text: "B" }],
      issues: "x",
      warnings: ["w", "", 3],
      sources: [{ worklogId: 1, date: "2026-11-28" }, { worklogId: 2, date: "2026-11-30" }, { worklogId: 3, date: "bad" }],
      missingDates: ["2026-11-26", "2026-11-25", "2026-11-25", "nope"],
      insufficientDates: null,
    });
    expect(summary).toEqual({
      aiDraftId: 7,
      completed: [{ text: "A", sourceDates: ["2026-11-28", "2026-11-30"] }],
      inProgress: [{ text: "B", sourceDates: [] }],
      issues: [],
      warnings: ["w"],
      missingDates: ["2026-11-25", "2026-11-26"],
      insufficientDates: [],
    });
  });

  it("빈 응답은 초안 없음·빈 요약이다", () => {
    const summary = toWorklogSummary({});
    expect(summary.aiDraftId).toBeNull();
    expect(isEmptySummary(summary)).toBe(true);
    expect(isEmptySummary({ ...summary, issues: [{ text: "x", sourceDates: [] }] })).toBe(false);
  });

  it("요약 카드 모델은 완료·진행·이슈 순서이고 항목을 모두 보인다", () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ text: `t${i}`, sourceDates: [] }));
    const cards = toSummaryCards({ aiDraftId: 1, completed: items, inProgress: [], issues: [], warnings: [], missingDates: [], insufficientDates: [] }, 3);
    expect(cards.journalCount).toBe(3);
    expect(cards.sections.map((s) => s.key)).toEqual(["done", "progress", "issue"]);
    expect(cards.sections[0].items).toHaveLength(8);
    expect(cards.sections[0].moreCount).toBe(0);
  });
});

describe("validateSummaryRange (양끝 포함 366일 이내, 시작 < 종료)", () => {
  it("하루 차이·366일은 되고, 같은 날·시작 > 종료·367일은 막는다", () => {
    expect(validateSummaryRange("2026-11-30", "2026-12-01")).toBeNull();
    // 시작일이 종료일과 같거나 늦으면 막는다
    expect(validateSummaryRange("2026-12-01", "2026-12-01")).toBe(JOURNAL_SUMMARY_TEXT.rangeOrder);
    expect(validateSummaryRange("2025-12-01", "2026-12-01")).toBeNull();
    expect(validateSummaryRange("2025-11-30", "2026-12-01")).toBe(formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: 366 }));
    expect(validateSummaryRange("2026-12-02", "2026-12-01")).toBe(JOURNAL_SUMMARY_TEXT.rangeOrder);
    // 윤년(2028-02-29)이 낀 366일
    expect(validateSummaryRange("2027-03-01", "2028-02-29")).toBeNull();
    expect(validateSummaryRange("2027-02-28", "2028-02-29")).not.toBeNull();
  });
});

describe("interpretSummaryFailure (공통 규약 6절 AI 오류)", () => {
  const http = (status: number, message: string | null = null) => ({ kind: "http" as const, status, code: null, message });
  it("status별 문구, 브라우저 시간 초과는 AI 시간 초과로 본다", () => {
    expect(interpretSummaryFailure(http(504))).toBe(JOURNAL_SUMMARY_TEXT.aiTimeout);
    expect(interpretSummaryFailure({ kind: "timeout" })).toBe(JOURNAL_SUMMARY_TEXT.aiTimeout);
    expect(interpretSummaryFailure(http(503))).toBe(JOURNAL_SUMMARY_TEXT.aiUnavailable);
    expect(interpretSummaryFailure(http(502))).toBe(JOURNAL_SUMMARY_TEXT.aiFailed);
    expect(interpretSummaryFailure(http(422))).toBe(JOURNAL_SUMMARY_TEXT.sourceBlocked);
    expect(interpretSummaryFailure(http(400, "기간은 시작일이 종료일보다 늦지 않고 366일 이내여야 합니다."))).toBe("기간은 시작일이 종료일보다 늦지 않고 366일 이내여야 합니다.");
    expect(interpretSummaryFailure(http(400))).toBe(formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: 366 }));
    expect(interpretSummaryFailure({ kind: "network" })).not.toBe("");
  });
});
