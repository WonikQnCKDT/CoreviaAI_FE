import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import type { MeetingDetail } from "@/features/meeting/api/meetingApi";
import { MEETING_FORM_TEXT, MEETING_TASK_TEXT, MEETING_TEXT } from "@/features/meeting/i18n/ko";
import {
  canConvertActionItem,
  canCreateMeeting,
  canEditMeeting,
  canSaveKnowledge,
  convertFormFrom,
  interpretAiDraftFailure,
  interpretMeetingExtraFailure,
  knowledgeDocLink,
  mergeDraftIntoForm,
  validateConvertForm,
  emptyMeetingForm,
  formFromMeeting,
  interpretMeetingFailure,
  isProtectedMeeting,
  meetingCreateFingerprint,
  validateMeetingForm,
} from "@/features/meeting/utils/meetingRules";
import { viewerOf } from "@test/support/actionPermissions";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });

const meeting = (overrides: Partial<MeetingDetail> = {}): MeetingDetail => ({
  id: 1, title: "주간 회의", heldAt: "2026-12-01T01:00:00.000Z", authorUserId: 11, authorName: "이개발",
  content: "", version: 0, attendees: [], decisions: [], actionItems: [], knowledgeDocumentId: null, ...overrides,
});

describe("권한 표시", () => {
  it("작성은 멤버, 수정·삭제는 작성자 또는 PM", () => {
    expect(canCreateMeeting(viewerOf(5, ["biz"]))).toBe(true);
    expect(canCreateMeeting(viewerOf(5, []))).toBe(false);
    expect(canEditMeeting(viewerOf(11, ["dev"]), meeting())).toBe(true);
    expect(canEditMeeting(viewerOf(5, ["pm"]), meeting())).toBe(true);
    expect(canEditMeeting(viewerOf(12, ["qa"]), meeting())).toBe(false);
    // 작성자라도 멤버가 아니게 됐으면 못 고친다
    expect(canEditMeeting(viewerOf(11, []), meeting())).toBe(false);
  });

  it("회의록 편집이 없음이면 작성자·PM도 쓰지 못하고, 전체여도 남의 회의록은 PM만 고친다", () => {
    const none = viewerOf(11, ["dev"], { "dev:meetingEdit": "none" });
    expect(canCreateMeeting(none)).toBe(false);
    expect(canEditMeeting(none, meeting())).toBe(false);
    expect(canEditMeeting(viewerOf(5, ["pm"], { "pm:meetingEdit": "none" }), meeting())).toBe(false);
    expect(canEditMeeting(viewerOf(12, ["qa"], { "qa:meetingEdit": "all" }), meeting())).toBe(false);
  });

  it("AI 결정사항·AI/전환/제외 액션아이템이 있으면 보호", () => {
    const open = { id: 1, content: "a", assigneeUserId: null, assigneeName: "", dueDate: null, status: "open" as const, source: "manual" as const, taskId: null };
    expect(isProtectedMeeting(meeting({ actionItems: [open] }))).toBe(false);
    expect(isProtectedMeeting(meeting({ decisions: [{ content: "d", source: "ai" }] }))).toBe(true);
    expect(isProtectedMeeting(meeting({ actionItems: [{ ...open, status: "converted", taskId: 3 }] }))).toBe(true);
    expect(isProtectedMeeting(meeting({ actionItems: [{ ...open, source: "ai" }] }))).toBe(true);
  });
});

describe("폼 검증·변환", () => {
  const base = { ...emptyMeetingForm("2026-12-01"), title: "주간 회의" };

  it("한국 시각을 UTC로, 빈 결정사항 줄은 빼고, 멤버가 아닌 ID는 보내지 않는다", () => {
    const result = validateMeetingForm(
      { ...base, memberIds: [11, 99, 11], externals: " 고객사 김부장 \n\n", decisions: ["범위 확정", " "], actions: [{ content: " 견적 ", assigneeUserId: 99, dueDate: "2026-12-05" }] },
      [5, 11],
    );
    expect(result).toEqual({
      ok: true,
      input: {
        title: "주간 회의",
        heldAt: "2026-12-01T01:00:00.000Z",
        content: "",
        attendees: [{ userId: 11 }, { externalName: "고객사 김부장" }],
        decisions: ["범위 확정"],
        actionItems: [{ content: "견적", assigneeUserId: null, dueDate: "2026-12-05" }],
      },
    });
  });

  it.each([
    [{ title: " " }, MEETING_FORM_TEXT.titleRequired],
    [{ title: "가".repeat(201) }, MEETING_FORM_TEXT.titleTooLong],
    [{ time: "" }, MEETING_FORM_TEXT.dateRequired],
    [{ content: "x".repeat(50001) }, MEETING_FORM_TEXT.contentTooLong],
    [{ externals: "가".repeat(51) }, MEETING_FORM_TEXT.externalTooLong],
    [{ externals: "김부장\n김부장" }, MEETING_FORM_TEXT.duplicateAttendee],
    [{ decisions: ["d".repeat(1001)] }, MEETING_FORM_TEXT.decisionTooLong],
    [{ actions: [{ content: " ", assigneeUserId: null, dueDate: "" }] }, MEETING_FORM_TEXT.actionRequired],
    [{ actions: [{ content: "a".repeat(1001), assigneeUserId: null, dueDate: "" }] }, MEETING_FORM_TEXT.actionTooLong],
    [{ decisions: Array(101).fill("d") }, MEETING_FORM_TEXT.tooMany],
  ])("거부 %#", (patch, message) => {
    expect(validateMeetingForm({ ...base, ...patch }, [])).toEqual({ ok: false, message });
  });

  it("경계값 통과: 제목 200자, 본문 50,000자, 외부 참석자 50자, 항목 100개", () => {
    expect(validateMeetingForm({ ...base, title: "가".repeat(200), content: "x".repeat(50000), externals: "가".repeat(50), decisions: Array(100).fill("d") }, []).ok).toBe(true);
  });

  it("상세 → 폼 → 요청이 같은 값으로 돌아온다", () => {
    const detail = meeting({
      content: "본문",
      attendees: [{ userId: 11, name: "이개발", external: false }, { userId: null, name: "김부장", external: true }],
      decisions: [{ content: "결정", source: "manual" }],
      actionItems: [{ id: 7, content: "할 일", assigneeUserId: 11, assigneeName: "이개발", dueDate: "2026-12-05", status: "open", source: "manual", taskId: null }],
    });
    const result = validateMeetingForm(formFromMeeting(detail), [11]);
    expect(result).toMatchObject({
      ok: true,
      input: { heldAt: detail.heldAt, attendees: [{ userId: 11 }, { externalName: "김부장" }], decisions: ["결정"], actionItems: [{ content: "할 일", assigneeUserId: 11, dueDate: "2026-12-05" }] },
    });
  });

  it("같은 입력 비교", () => {
    const a = validateMeetingForm(base, []);
    const b = validateMeetingForm({ ...base }, []);
    const c = validateMeetingForm({ ...base, title: "다른 제목" }, []);
    if (a.ok !== true || b.ok !== true || c.ok !== true) throw new Error("통과해야 한다");
    expect(meetingCreateFingerprint(a.input)).toBe(meetingCreateFingerprint(b.input));
    expect(meetingCreateFingerprint(a.input)).not.toBe(meetingCreateFingerprint(c.input));
  });
});

describe("실패 해석", () => {
  it("목록 404는 사용할 수 없음", () => {
    expect(interpretMeetingFailure("load", http(404)).message).toBe(MEETING_TEXT.unavailable);
  });
  it("등록 409는 새 키·다시 받기, 삭제 409는 보호, 수정 409는 동시 수정", () => {
    expect(interpretMeetingFailure("create", http(409))).toEqual({ message: MEETING_TEXT.createConflict, reload: true, resetRequest: true });
    expect(interpretMeetingFailure("delete", http(409))).toEqual({ message: MEETING_TEXT.protected, reload: true, resetRequest: false });
    expect(interpretMeetingFailure("update", http(409))).toEqual({ message: MEETING_TEXT.concurrent, reload: true, resetRequest: false });
  });
  it("400 서버 메시지, 403·404 다시 받기, 네트워크는 키 유지", () => {
    expect(interpretMeetingFailure("update", http(400, "회의 참석자 또는 액션아이템 담당자를 확인해 주세요")).message).toContain("참석자");
    expect(interpretMeetingFailure("update", http(403))).toEqual({ message: MEETING_TEXT.forbidden, reload: true, resetRequest: false });
    expect(interpretMeetingFailure("delete", http(404)).reload).toBe(true);
    expect(interpretMeetingFailure("create", { kind: "timeout" })).toEqual({ message: MEETING_TEXT.timeout, reload: false, resetRequest: false });
  });
});

describe("AI 회의록 정리 (FR-DOC-02)", () => {
  const draft = {
    summary: "요약",
    decisions: ["범위 확정", "일정 유지"],
    actionItems: [
      { content: "견적 요청", assigneeUserId: 11, dueDate: "2026-12-05" },
      { content: "외부 확인", assigneeUserId: 99, dueDate: null },
    ],
    warnings: [],
  };

  it("결정사항은 같은 문장을 빼고 뒤에 붙이고 빈 줄은 지우며, 액션아이템은 뒤에 붙인다(고를 수 없는 담당자는 비운다)", () => {
    const form = { ...emptyMeetingForm("2026-12-01"), decisions: ["범위 확정", ""], actions: [{ content: "기존", assigneeUserId: null, dueDate: "" }] };
    const merged = mergeDraftIntoForm(form, draft, [11]);
    expect(merged.decisions).toEqual(["범위 확정", "일정 유지"]);
    expect(merged.actions).toEqual([
      { content: "기존", assigneeUserId: null, dueDate: "" },
      { content: "견적 요청", assigneeUserId: 11, dueDate: "2026-12-05" },
      { content: "외부 확인", assigneeUserId: null, dueDate: "" },
    ]);
  });

  it("초안이 비어 있으면 결정사항 입력 줄 하나는 남긴다", () => {
    const merged = mergeDraftIntoForm(emptyMeetingForm("2026-12-01"), { summary: "", decisions: [], actionItems: [], warnings: [] }, []);
    expect(merged.decisions).toEqual([""]);
  });

  it("실패 문구: 502 생성 실패, 503 준비 안 됨, 504·timeout 시간 초과, 400 서버 메시지", () => {
    expect(interpretAiDraftFailure(http(502))).toBe(MEETING_FORM_TEXT.aiFailed);
    expect(interpretAiDraftFailure(http(503))).toBe(MEETING_FORM_TEXT.aiUnavailable);
    expect(interpretAiDraftFailure(http(504))).toBe(MEETING_FORM_TEXT.aiTimeout);
    expect(interpretAiDraftFailure({ kind: "timeout" })).toBe(MEETING_FORM_TEXT.aiTimeout);
    expect(interpretAiDraftFailure(http(400, "내용이 너무 깁니다"))).toBe("내용이 너무 깁니다");
    expect(interpretAiDraftFailure(http(403))).toBe(MEETING_TEXT.forbidden);
  });
});

describe("액션아이템 → 업무·지식 허브 저장", () => {
  it("업무 승인은 PM만, 지식 허브 저장은 멤버만", () => {
    expect(canConvertActionItem(viewerOf(5, ["pm"]))).toBe(true);
    expect(canConvertActionItem(viewerOf(5, ["dev"]))).toBe(false);
    expect(canSaveKnowledge(viewerOf(5, ["biz"]))).toBe(true);
    expect(canSaveKnowledge(viewerOf(5, []))).toBe(false);
  });

  it("기한은 필수, 예상 공수는 비우거나 0.1 이상(소수 첫째 자리로 반올림)", () => {
    const base = convertFormFrom({ assigneeUserId: 11, dueDate: "2026-12-05" }, 3);
    expect(validateConvertForm(base)).toEqual({ ok: true, value: { assigneeUserId: 11, dueDate: "2026-12-05", estimatedEffort: null, phaseId: 3 } });
    expect(validateConvertForm({ ...base, effort: "1.26" })).toMatchObject({ ok: true, value: { estimatedEffort: 1.3 } });
    expect(validateConvertForm({ ...base, dueDate: "" })).toEqual({ ok: false, message: MEETING_TASK_TEXT.dueRequired });
    expect(validateConvertForm({ ...base, effort: "0" })).toEqual({ ok: false, message: MEETING_TASK_TEXT.effortInvalid });
    expect(validateConvertForm({ ...base, effort: "abc" })).toEqual({ ok: false, message: MEETING_TASK_TEXT.effortInvalid });
    expect(convertFormFrom({ assigneeUserId: null, dueDate: null }, null)).toEqual({ assigneeUserId: null, dueDate: "", effort: "", phaseId: null });
  });

  it("409는 이미 전환했거나 낡은 version이라 다시 불러온다", () => {
    expect(interpretMeetingExtraFailure(http(409))).toEqual({ message: MEETING_TASK_TEXT.alreadyConverted, reload: true, resetRequest: false });
    expect(interpretMeetingExtraFailure(http(400, "기한을 지정해 주세요"))).toMatchObject({ message: "기한을 지정해 주세요", reload: false });
  });

  it("지식 문서 링크는 데모 모드에서만(지식 허브 API 없음)", () => {
    expect(knowledgeDocLink(null, "demo")).toBeNull();
    expect(knowledgeDocLink(3, "api")).toBeNull();
    expect(knowledgeDocLink(3, "demo")).toBe("/knowledge?doc=kd3");
  });
});
