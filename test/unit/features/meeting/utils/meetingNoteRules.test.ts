import { describe, expect, it } from "vitest";
import { meetingNotesOf } from "@/features/meeting/utils/meetingNoteRules";

const note = (id: string, updatedAt: string, tags: string[]) => ({ id, folderId: null, title: id, updatedAt, authorName: "", tags });

describe("meetingNotesOf", () => {
  it("빈 목록은 빈 목록", () => {
    expect(meetingNotesOf([])).toEqual([]);
  });

  it("회의록 태그가 있는 노트만 남기고, 서버 순서와 무관하게 최근 수정순으로 정렬한다", () => {
    const result = meetingNotesOf([
      note("old", "2026-12-01T00:00:00Z", ["MEETING"]),
      note("worklog", "2026-12-20T00:00:00Z", ["WORKLOG"]),
      note("none", "2026-12-19T00:00:00Z", []),
      note("new", "2026-12-18T00:00:00Z", ["MEETING"]),
    ]);
    expect(result.map((item) => item.id)).toEqual(["new", "old"]);
  });
});
