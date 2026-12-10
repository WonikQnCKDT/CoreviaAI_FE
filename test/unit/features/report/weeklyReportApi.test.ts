import { describe, expect, it } from "vitest";
import { toWeeklyReportDraft } from "@/features/report/api/weeklyReportApi";

describe("toWeeklyReportDraft", () => {
  it("서버 집계와 빈 AI 초안을 화면 모델로 옮긴다", () => {
    const draft = toWeeklyReportDraft({
      startDate: "2026-12-01",
      endDate: "2026-12-07",
      progress: 40,
      phaseName: "개발",
      doneThisWeek: [{ id: 1, name: "완료", progress: 100, status: "DONE", endDate: "2026-12-03" }],
      inProgressThisWeek: [],
      nextWeek: [],
      milestones: [{ id: 2, name: "게이트", date: "2026-12-10" }],
      issues: [{ id: 3, title: "지연", severity: "MAJOR", status: "REGISTERED" }],
      delayCount: 1,
      bottleneckCount: 0,
      overloadCount: 2,
      worklogCount: 4,
      draftText: null,
      requests: ["지연 1건의 일정을 조정해 주세요."],
    });

    expect(draft?.doneThisWeek[0]?.name).toBe("완료");
    expect(draft?.draftText).toBeNull();
    expect(draft?.delayCount).toBe(1);
    expect(draft?.requests).toEqual(["지연 1건의 일정을 조정해 주세요."]);
  });

  it("기간이 없으면 초안으로 받지 않는다", () => {
    expect(toWeeklyReportDraft({ progress: 1 })).toBeNull();
  });
});