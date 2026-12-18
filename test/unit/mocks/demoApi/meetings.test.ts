import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  convertActionItem,
  createMeeting,
  deleteMeeting,
  fetchMeeting,
  fetchMeetings,
  generateMeetingDraft,
  saveMeetingKnowledge,
  updateMeeting,
  type MeetingInput,
} from "@/features/meeting/api/meetingApi";
import { fetchAiGovernance } from "@/features/wbs/api/aiGovernanceApi";
import { fetchWbsTree } from "@/features/wbs/api/wbsApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 회의록 API — 08 명세(목록·상세·작성·수정·삭제·AI 정리)와 14-3 제안(액션아이템 → 업무, 지식 허브 저장).
 * 시드 p1 회의록: mt1(11/05, ma1은 업무 전환됨, ma2·ma3 열림), mt3(10/31), mt2(10/29). 작성자 정보가 없는 시드는 PM(u1)이 작성자.
 * 사용자: u1 PM, u2·u5 개발, u3 QA, u4 현업, u9 멤버 아님(일반), u11 경영진, u13 시스템 관리자.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;

const P1 = 1;
const user = (id: string) => toDemoNumber("user", id);
const meetingNo = (id: string) => toDemoNumber("meeting", id);
const itemNo = (id: string) => toDemoNumber("actionItem", id);
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (overrides: Partial<MeetingInput> = {}): MeetingInput => ({
  title: "스프린트 점검",
  heldAt: "2026-11-09T01:00:00.000Z",
  content: "검색 API 성능을 점검했다.",
  attendees: [{ userId: user("u2") }, { externalName: "협력사 김부장" }],
  decisions: ["캐시를 먼저 적용"],
  actionItems: [{ content: "캐시 적용", assigneeUserId: user("u2"), dueDate: "2026-11-13" }],
  ...overrides,
});

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("08 회의록 조회", () => {
  it("회의 일시 내림차순, 검색은 제목·본문·결정사항·액션아이템 부분 일치(대소문자 무시)", async () => {
    const page = must(await fetchMeetings({ projectId: P1 }));
    expect(page.items.map((m) => m.id)).toEqual([meetingNo("mt1"), meetingNo("mt3"), meetingNo("mt2")]);
    const search = must(await fetchMeetings({ projectId: P1, keyword: "와이어프레임" }));
    expect(search.items.map((m) => m.id)).toEqual([meetingNo("mt1")]);
    expect(must(await fetchMeetings({ projectId: P1, keyword: "없는말" })).items).toEqual([]);
  });

  it("커서로 다음 쪽을 주고, 다른 검색어의 커서는 400", async () => {
    const first = must(await fetchMeetings({ projectId: P1, size: 2 }));
    expect(first.hasNext).toBe(true);
    const second = must(await fetchMeetings({ projectId: P1, size: 2, cursor: first.nextCursor }));
    expect(second.items.map((m) => m.id)).toEqual([meetingNo("mt2")]);
    expect(second.hasNext).toBe(false);
    expect(statusOf(await fetchMeetings({ projectId: P1, size: 2, keyword: "회의", cursor: first.nextCursor }))).toBe(400);
  });

  it("상세는 액션아이템 ID·전환 상태·업무 ID를 주고, 작성자 정보가 없는 시드는 PM이 작성자", async () => {
    const detail = must(await fetchMeeting({ projectId: P1, meetingId: meetingNo("mt1") }));
    expect(detail.authorUserId).toBe(user("u1"));
    expect(detail.actionItems.map((a) => [a.id, a.status])).toEqual([
      [itemNo("ma1"), "converted"],
      [itemNo("ma2"), "open"],
      [itemNo("ma3"), "open"],
    ]);
    expect(detail.actionItems[0].taskId).toBe(toDemoNumber("task", "t125"));
    expect(detail.heldAt).toBe("2026-12-14T00:00:00.000Z");
  });

  it("시스템 관리자·없는 회의록·회의록 기능이 꺼진 프로젝트는 404", async () => {
    expect(statusOf(await fetchMeeting({ projectId: P1, meetingId: 999 }))).toBe(404);
    as("u13");
    expect(statusOf(await fetchMeetings({ projectId: P1 }))).toBe(404);
    as("u1");
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, features: ["wbs", "kanban"] } : p)) };
    expect(statusOf(await fetchMeetings({ projectId: P1 }))).toBe(404);
  });
});

describe("08 회의록 작성·수정·삭제", () => {
  it("멤버가 작성하고(외부 참석자 포함), 같은 requestId 재전송은 같은 회의록, 다른 내용은 409", async () => {
    as("u2");
    const created = must(await createMeeting({ projectId: P1, requestId: uuid(1), input: input() }));
    expect(created).toMatchObject({ title: "스프린트 점검", authorUserId: user("u2"), heldAt: "2026-11-09T01:00:00.000Z", version: 0 });
    expect(created.attendees.map((a) => [a.name, a.external])).toEqual([["박지훈", false], ["협력사 김부장", true]]);
    const again = must(await createMeeting({ projectId: P1, requestId: uuid(1), input: input() }));
    expect(again.id).toBe(created.id);
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(1), input: input({ title: "다른 제목" }) }))).toBe(409);
  });

  it("멤버가 아니면(전사 공개 열람자·경영진) 403, 참석자 중복·빈 결정사항·잘못된 requestId는 400", async () => {
    as("u9");
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(2), input: input() }))).toBe(403);
    as("u11");
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(2), input: input() }))).toBe(403);
    as("u2");
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(3), input: input({ attendees: [{ userId: user("u3") }, { userId: user("u3") }] }) }))).toBe(400);
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(4), input: input({ decisions: [" "] }) }))).toBe(400);
    expect(statusOf(await createMeeting({ projectId: P1, requestId: "not-a-uuid", input: input() }))).toBe(400);
  });

  it("작성자·PM만 수정하고, version이 다르면 409, 업무 전환된 액션아이템이 있으면 409", async () => {
    as("u2");
    const created = must(await createMeeting({ projectId: P1, requestId: uuid(5), input: input() }));
    const updated = must(await updateMeeting({ projectId: P1, meetingId: created.id, version: 0, input: input({ title: "수정됨" }) }));
    expect(updated).toMatchObject({ title: "수정됨", version: 1 });
    expect(statusOf(await updateMeeting({ projectId: P1, meetingId: created.id, version: 0, input: input() }))).toBe(409);
    as("u3");
    expect(statusOf(await updateMeeting({ projectId: P1, meetingId: created.id, version: 1, input: input() }))).toBe(403);
    as("u1");
    expect(must(await updateMeeting({ projectId: P1, meetingId: created.id, version: 1, input: input({ title: "PM 수정" }) })).version).toBe(2);
    expect(statusOf(await updateMeeting({ projectId: P1, meetingId: meetingNo("mt1"), version: 0, input: input() }))).toBe(409);
    expect(statusOf(await deleteMeeting({ projectId: P1, meetingId: meetingNo("mt1") }))).toBe(409);
  });

  it("삭제 후 같은 requestId 재전송은 409, 지운 회의록은 404", async () => {
    as("u2");
    const created = must(await createMeeting({ projectId: P1, requestId: uuid(6), input: input() }));
    must(await deleteMeeting({ projectId: P1, meetingId: created.id }));
    expect(statusOf(await fetchMeeting({ projectId: P1, meetingId: created.id }))).toBe(404);
    expect(statusOf(await createMeeting({ projectId: P1, requestId: uuid(6), input: input() }))).toBe(409);
  });
});

describe("08 AI 회의록 정리", () => {
  it("요약·결정사항·액션아이템 초안을 주고(기한은 회의일 +7일, 담당자는 문장 속 멤버), 회의록은 바꾸지 않는다", async () => {
    const before = must(await fetchMeetings({ projectId: P1 })).items.length;
    const draft = must(
      await generateMeetingDraft({ projectId: P1, title: "점검", heldAt: "2026-11-09T01:00:00.000Z", meetingText: "검색 캐시 적용으로 합의했다.\n박지훈이 캐시 설정을 준비하기로 했다." }),
    );
    expect(draft.summary).not.toBe("");
    expect(draft.decisions).toContain("검색 캐시 적용으로 합의했다");
    expect(draft.actionItems[0]).toMatchObject({ assigneeUserId: user("u2"), dueDate: "2026-11-16" });
    expect(draft.warnings.join(" ")).toContain("데모 모드 결과");
    expect(must(await fetchMeetings({ projectId: P1 })).items.length).toBe(before);
  });

  it("멤버가 아니면 403, 내용이 비면 400", async () => {
    expect(statusOf(await generateMeetingDraft({ projectId: P1, title: "점검", heldAt: "2026-11-09T01:00:00.000Z", meetingText: "  " }))).toBe(400);
    as("u9");
    expect(statusOf(await generateMeetingDraft({ projectId: P1, title: "점검", heldAt: "2026-11-09T01:00:00.000Z", meetingText: "내용" }))).toBe(403);
  });

  it("AI 거버넌스는 WBS 초안·회의록 정리를 사내 모델로 답한다", async () => {
    const policies = must(await fetchAiGovernance());
    expect(policies.map((p) => [p.feature, p.scope])).toEqual([["WBS_DRAFT", "INTERNAL"], ["MEETING_SUMMARY", "INTERNAL"]]);
  });
});

describe("제안 API: 액션아이템 → 업무 (FR-DOC-03)", () => {
  const convert = (item: string, extra: Partial<Parameters<typeof convertActionItem>[0]> = {}) =>
    convertActionItem({ requestId: "test-request-id", projectId: P1, meetingId: meetingNo("mt1"), actionItemId: itemNo(item), version: 0, assigneeUserId: user("u1"), dueDate: "2026-11-12", estimatedEffort: 2, phaseId: 102, ...extra });

  it("PM이 승인하면 WBS 업무가 생기고 액션아이템이 업무 전환 상태가 된다", async () => {
    const result = must(await convert("ma2"));
    const item = result.meeting.actionItems.find((a) => a.id === itemNo("ma2"));
    expect(item).toMatchObject({ status: "converted", taskId: result.taskId });
    const task = must(await fetchWbsTree({ projectId: P1 })).find((t) => t.id === result.taskId);
    expect(task).toMatchObject({ name: "보안팀 검토 의견 반영해 권한 체계 설계서 확정", phaseId: 102, endDate: "2026-11-12", estimatedEffort: 2 });
    expect(result.meeting.version).toBe(1);
  });

  it("PM이 아니면 403, 이미 전환한 항목·낡은 version은 409, 기한이 없으면 400", async () => {
    as("u2");
    expect(statusOf(await convert("ma2"))).toBe(403);
    as("u1");
    expect(statusOf(await convert("ma1"))).toBe(409);
    expect(statusOf(await convert("ma2", { version: 5 }))).toBe(409);
    expect(statusOf(await convert("ma2", { dueDate: "" }))).toBe(400);
    expect(statusOf(await convert("ma2", { assigneeUserId: user("u9") }))).toBe(400);
  });

  it("담당자 가용 인일을 넘으면 업무는 만들고 경고를 함께 준다", async () => {
    const result = must(await convert("ma3", { assigneeUserId: user("u5"), estimatedEffort: 40, dueDate: "2026-11-13" }));
    expect(result.taskId).not.toBeNull();
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("최유진");
  });
});

describe("제안 API: 지식 허브 저장 (FR-KB-01)", () => {
  it("멤버가 저장하면 원본 회의록과 연결된 문서가 생기고, 다시 저장하면 같은 문서", async () => {
    as("u2");
    const first = must(await saveMeetingKnowledge({ projectId: P1, meetingId: meetingNo("mt2") }));
    expect(first.meeting.knowledgeDocumentId).toBe(first.documentId);
    const doc = state.knowledgeDocs.find((d) => d.sourceId === "mt2");
    expect(doc).toMatchObject({ sourceType: "meeting", projectId: "p1", authorId: "u2" });
    expect(doc?.body).toContain("[결정사항]");
    const again = must(await saveMeetingKnowledge({ projectId: P1, meetingId: meetingNo("mt2") }));
    expect(again.documentId).toBe(first.documentId);
    expect(state.knowledgeDocs.filter((d) => d.sourceId === "mt2")).toHaveLength(1);
  });

  it("멤버가 아니면(경영진 포함) 403", async () => {
    as("u11");
    expect(statusOf(await saveMeetingKnowledge({ projectId: P1, meetingId: meetingNo("mt2") }))).toBe(403);
  });
});
