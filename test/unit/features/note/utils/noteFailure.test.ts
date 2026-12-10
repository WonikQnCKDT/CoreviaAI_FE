import { describe, expect, it } from "vitest";
import { toLink, toNoteSummary } from "@/features/note/api/noteApi";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { noteFailureMessage } from "@/features/note/utils/noteFailure";

describe("노트 API 실패 문구", () => {
  it("4xx는 서버가 보낸 업무 오류 문구를, 문구가 없으면 일반 문구를 쓴다", () => {
    expect(noteFailureMessage({ kind: "http", status: 409, code: "NOTE_FOLDER_NOT_EMPTY", message: "먼저 옮기세요" })).toBe("먼저 옮기세요");
    expect(noteFailureMessage({ kind: "http", status: 400, code: null, message: "  " })).toBe(NOTE_TEXT.errorUnknown);
    expect(noteFailureMessage({ kind: "http", status: 404, code: null, message: null })).toBe(NOTE_TEXT.errorUnknown);
  });

  it("5xx·연결 실패·시간 초과는 내부 내용을 보이지 않는 문구를, 취소는 알리지 않는다", () => {
    expect(noteFailureMessage({ kind: "http", status: 500, code: null, message: "NullPointerException at ..." })).toBe(NOTE_TEXT.errorServer);
    expect(noteFailureMessage({ kind: "network" })).toBe(NOTE_TEXT.errorNetwork);
    expect(noteFailureMessage({ kind: "timeout" })).toBe(NOTE_TEXT.errorTimeout);
    expect(noteFailureMessage({ kind: "aborted" })).toBeNull();
  });
});

describe("노트 API 변환", () => {
  it("연결: 모르는 종류·0 이하 ID는 버린다", () => {
    expect(toLink({ id: 1, targetType: "PERSONAL_EVENT", targetId: 9, createdAt: "" })).toEqual({ kind: "schedule", id: "9", linkId: "1" });
    expect(toLink({ id: 2, targetType: "KNOWLEDGE", targetId: 8, createdAt: "2026-12-10T00:00:00Z", sourceTitle: "원본 문서", sourceVersionId: 33, sourceVersionNo: 3 })).toEqual({ kind: "knowledge", id: "8", linkId: "2", createdAt: "2026-12-10T00:00:00Z", sourceTitle: "원본 문서", sourceVersionId: "33", sourceVersionNo: 3 });
    expect(toLink({ id: 1, targetType: "MEETING" as never, targetId: 9, createdAt: "" })).toBeNull();
    expect(toLink({ id: 0, targetType: "TASK", targetId: 9, createdAt: "" })).toBeNull();
    expect(toLink({ id: 1, targetType: "TASK", targetId: -1, createdAt: "" })).toBeNull();
  });

  it("목록 노트: 태그·순서가 없으면(서버 응답) 빈 값으로 채운다", () => {
    expect(toNoteSummary({ id: 3, folderId: 0, title: null as never, updatedAt: "2026-12-01T00:00:00Z" })).toMatchObject({ id: "3", folderId: null, title: "", tags: [], order: 0, markdown: "" });
  });
});
