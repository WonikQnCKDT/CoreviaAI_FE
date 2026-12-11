import { describe, expect, it } from "vitest";
import { nextMilestone } from "@/features/wbs/utils/milestoneRules";

const m = (id: number, dDay: number | null, targetDate = "2026-12-20") => ({ id, dDay, targetDate });

describe("nextMilestone: 접힌 요약의 다음 마일스톤", () => {
  it("목록이 비면 없다", () => {
    expect(nextMilestone([])).toBeNull();
  });

  it("모두 지났거나 D-day를 모르면 없다", () => {
    expect(nextMilestone([m(1, -1), m(2, null), m(3, -30)])).toBeNull();
  });

  it("오늘(D-day 0)도 다음 마일스톤이다", () => {
    expect(nextMilestone([m(1, -1), m(2, 0), m(3, 5)])?.id).toBe(2);
  });

  it("목록 순서와 상관없이 가장 가까운 것을 고른다", () => {
    expect(nextMilestone([m(1, 10), m(2, 3), m(3, 7)])?.id).toBe(2);
  });

  it("남은 날이 같으면 목표일, 그다음 ID 순이다", () => {
    expect(nextMilestone([m(5, 3, "2026-12-14"), m(4, 3, "2026-12-14"), m(6, 3, "2026-12-13")])?.id).toBe(6);
    expect(nextMilestone([m(5, 3, "2026-12-14"), m(4, 3, "2026-12-14")])?.id).toBe(4);
  });

  it("정수가 아닌 D-day는 무시한다", () => {
    expect(nextMilestone([m(1, 1.5), m(2, 4)])?.id).toBe(2);
  });
});
