import { describe, expect, it } from "vitest";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import { validateWorklogRange } from "@/features/mywork/utils/worklogRangeRules";
import { formatLabel } from "@/shared/i18n/store";

describe("validateWorklogRange (양끝 포함 366일 이내, 시작 < 종료)", () => {
  it("하루 차이·366일은 되고, 같은 날·시작 > 종료·367일은 막는다", () => {
    expect(validateWorklogRange("2026-11-30", "2026-12-01")).toBeNull();
    // 시작일이 종료일과 같거나 늦으면 막는다
    expect(validateWorklogRange("2026-12-01", "2026-12-01")).toBe(JOURNAL_SUMMARY_TEXT.rangeOrder);
    expect(validateWorklogRange("2025-12-01", "2026-12-01")).toBeNull();
    expect(validateWorklogRange("2025-11-30", "2026-12-01")).toBe(formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: 366 }));
    expect(validateWorklogRange("2026-12-02", "2026-12-01")).toBe(JOURNAL_SUMMARY_TEXT.rangeOrder);
    // 윤년(2028-02-29)이 낀 366일
    expect(validateWorklogRange("2027-03-01", "2028-02-29")).toBeNull();
    expect(validateWorklogRange("2027-02-28", "2028-02-29")).not.toBeNull();
  });
});
