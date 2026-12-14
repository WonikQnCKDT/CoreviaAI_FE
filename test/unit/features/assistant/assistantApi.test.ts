import { describe, expect, it } from "vitest";
import { toAssistantReply } from "@/features/assistant/api/assistantApi";
import { savedNoteOf } from "@/features/assistant/utils/savedNote";

/** AI 도우미 응답 변환(SCRUM-203). 서버가 steps·cards를 아직 안 보내도, 일부가 어긋나도 화면이 깨지지 않아야 한다 */
const base = { mode: "KB_ANSWER", found: true, answer: "답", aiGenerated: true, sources: [] };

describe("toAssistantReply", () => {
  it("지금 서버 응답(sources만)은 근거 문서를 지식 허브 카드로 바꾼다", () => {
    const reply = toAssistantReply({ ...base, sources: [{ registrationId: 3, versionNo: 2, title: "보안 지침" }] });
    expect(reply).toEqual({ mode: "KB_ANSWER", found: true, answer: "답", aiGenerated: true, steps: [], cards: [{ type: "kb", registrationId: 3, versionNo: 2, title: "보안 지침", snippet: null }] });
  });

  it("cards에 같은 지식 허브 문서가 있으면 sources로 한 번 더 넣지 않는다", () => {
    const reply = toAssistantReply({ ...base, sources: [{ registrationId: 3, versionNo: 2, title: "보안 지침" }], cards: [{ type: "kb", registrationId: 3, versionNo: 2, title: "보안 지침", snippet: "외부 반출 금지" }] });
    expect(reply?.cards).toEqual([{ type: "kb", registrationId: 3, versionNo: 2, title: "보안 지침", snippet: "외부 반출 금지" }]);
  });

  it("종류별 카드를 확인해 바꾸고, 모르는 종류·필수 값이 빠진 카드는 그 카드만 뺀다", () => {
    const reply = toAssistantReply({
      ...base,
      cards: [
        { type: "file", projectId: 1, fileId: 2, name: "최종보고서.pdf", projectName: "포털", createdAt: "2026-11-05T01:30:00Z" },
        { type: "note", noteId: 5, title: "회의 메모", snippet: null, updatedAt: "not-a-date" },
        { type: "company", companyNoteId: 7, title: "출장 기준" },
        { type: "event", source: "MEETING", title: "점검 회의", startAt: "2026-11-05T00:00:00Z", endAt: "2026-11-05T00:00:00Z", allDay: false, projectId: null },
        { type: "action", target: "업무" },
        { type: "file", projectId: 0, fileId: 2, name: "x" },
        { type: "note", noteId: 6, title: "   " },
        { type: "event", title: "시각 없음", startAt: "어제", endAt: "2026-11-05T00:00:00Z" },
        null,
        "file",
      ],
      steps: [{ label: "파일 검색", status: "done" }, { label: "캘린더 조회", status: "running" }, { label: "" }, 3],
    });
    expect(reply?.cards.map((card) => card.type)).toEqual(["file", "note", "company", "event"]);
    expect(reply?.cards[1]).toEqual({ type: "note", noteId: 5, title: "회의 메모", snippet: null, updatedAt: null });
    expect(reply?.steps).toEqual([
      { label: "파일 검색", done: true },
      { label: "캘린더 조회", done: false },
    ]);
  });

  it("카드는 최대 12개, 단계는 최대 6개, 긴 제목은 200자로 자른다", () => {
    const cards = Array.from({ length: 15 }, (_, index) => ({ type: "note", noteId: index + 1, title: "가".repeat(250) }));
    const steps = Array.from({ length: 8 }, (_, index) => ({ label: `단계 ${index}` }));
    const reply = toAssistantReply({ ...base, cards, steps });
    expect(reply?.cards).toHaveLength(12);
    expect(reply?.steps).toHaveLength(6);
    expect(reply?.cards[0].type === "note" && reply.cards[0].title.length).toBe(200);
  });

  it("mode나 answer가 어긋난 응답은 null(화면은 실패로 보인다)", () => {
    expect(toAssistantReply(null)).toBeNull();
    expect(toAssistantReply([])).toBeNull();
    expect(toAssistantReply({ ...base, mode: "OTHER" })).toBeNull();
    expect(toAssistantReply({ ...base, answer: 3 })).toBeNull();
  });

  it("sources·cards·steps가 없거나 null이어도 빈 목록으로 받는다", () => {
    expect(toAssistantReply({ mode: "NO_EVIDENCE", found: false, answer: "", aiGenerated: false, sources: null })).toEqual({ mode: "NO_EVIDENCE", found: false, answer: "", aiGenerated: false, steps: [], cards: [] });
  });
});

describe("savedNoteOf", () => {
  it("질문·답·근거 자료를 Markdown으로 남기고 제목은 200자 이하", () => {
    const reply = toAssistantReply({ ...base, answer: "3건이에요.", cards: [{ type: "file", projectId: 1, fileId: 2, name: "보고서.pdf" }, { type: "company", companyNoteId: 7, title: "출장 기준" }] });
    if (!reply) throw new Error("변환 실패");
    const saved = savedNoteOf("이번 주\n일정", reply);
    expect(saved.title).toBe("AI 답변 · 이번 주 일정");
    expect(saved.content).toBe(["## 질문", "이번 주\n일정", "", "## 답변", "3건이에요.", "", "## 근거 자료", "- 보고서.pdf (파일)", "- 출장 기준 (전사 문서)"].join("\n"));
    expect(savedNoteOf("가".repeat(300), reply).title).toHaveLength(200);
  });

  it("근거 자료가 없으면 그 절을 넣지 않는다", () => {
    const reply = toAssistantReply({ ...base, answer: "답" });
    if (!reply) throw new Error("변환 실패");
    expect(savedNoteOf("질문", reply).content).toBe("## 질문\n질문\n\n## 답변\n답");
  });
});
