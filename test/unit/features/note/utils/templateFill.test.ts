import { describe, expect, it } from "vitest";
import { fillTemplate } from "@/features/note/utils/templateFill";

describe("fillTemplate (미리보기 자리표시자)", () => {
  it("날짜·제목과 업무일지 값을 서버와 같은 형식으로 채운다(경계값 0·100·1440)", () => {
    const row = "| {{linkedTask}} | {{progress}} | {{duration}} | {{completion}} |";
    expect(fillTemplate("# {{date}} {{title}}", { date: "2026-12-06", title: "업무일지" })).toBe("# 2026-12-06 업무일지");
    expect(fillTemplate(row, { date: "", title: "", linkedTask: " 인사 개편 · 로그인 API ", progress: 100, durationMinutes: 1440, completed: true })).toBe("| 인사 개편 · 로그인 API | 100% | 1440분 | 완료 |");
    expect(fillTemplate(row, { date: "", title: "", progress: 0, durationMinutes: 0, completed: false })).toBe("|  | 0% | 0분 | 진행 중 |");
  });

  it("값이 없거나 모르는 자리표시자는 원문({{...}}) 대신 빈칸으로 둔다", () => {
    const filled = fillTemplate("{{progress}}/{{duration}}/{{completion}}/{{unknown}}/{{date}}", { date: "2026-12-06", title: "", progress: null, durationMinutes: null });
    expect(filled).toBe("///" + "/2026-12-06");
    expect(filled).not.toContain("{{");
    expect(fillTemplate("", { date: "2026-12-06", title: "x" })).toBe("");
  });
});
