import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { askAssistant, type AssistantCard } from "@/features/assistant/api/assistantApi";
import { createDemoApi } from "@/mocks/demoApi";
import { scheduleRange } from "@/mocks/demoApi/assistant";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { memoryDemoFileStorage } from "@/shared/demo/demoFileStorage";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 AI 도우미 — POST /ai/assistant(SCRUM-203). 데모 날짜 기준은 TODAY(2026-11-08, 일요일).
 * p1 멤버: u1 PM, u2·u5·u8 개발, u3 QA, u4 현업. p1 시드 파일 1(통합검색_요구사항_초안.txt)·2(업무_분담표.csv).
 */
let state: DemoState;
let disconnect: () => void;
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (result.ok !== true) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const ask = async (question: string, noteId: number | null = null) => must(await askAssistant(question, noteId));
const types = (cards: AssistantCard[]) => cards.map((card) => card.type);
const post = (body: unknown) => apiRequest({ method: "POST", path: "/ai/assistant", body });
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.failure as { status?: number } | undefined)?.status;

beforeEach(() => {
  resetDemoIds();
  state = { ...createInitialState(), currentUserId: "u1" };
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: null, name: null }) }, memoryDemoFileStorage()));
});
afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("데모 AI 도우미 — 입력 검증", () => {
  it("질문이 비었거나 500자를 넘으면 400, 노트 ID가 양의 정수가 아니면 400", async () => {
    expect(statusOf(await post({ question: "   ", currentNoteId: null }))).toBe(400);
    expect(statusOf(await post({ question: 3 }))).toBe(400);
    expect(statusOf(await post(null))).toBe(400);
    expect(statusOf(await post({ question: "가".repeat(501), currentNoteId: null }))).toBe(400);
    expect(statusOf(await post({ question: "요약해 줘", currentNoteId: 0 }))).toBe(400);
    expect(statusOf(await post({ question: "요약해 줘", currentNoteId: "x" }))).toBe(400);
    expect((await post({ question: "가".repeat(500), currentNoteId: null })).ok).toBe(true);
  });

  it("POST가 아니면 404", async () => {
    expect(statusOf(await apiRequest({ path: "/ai/assistant" }))).toBe(404);
  });
});

describe("데모 AI 도우미 — 답", () => {
  it("파일 질문은 내가 멤버인 프로젝트의 파일을 이름으로 찾아 파일 카드로 준다", async () => {
    const reply = await ask("요구사항 파일 찾아줘");
    expect(reply.mode).toBe("KB_ANSWER");
    expect(reply.aiGenerated).toBe(false);
    expect(reply.cards).toEqual([{ type: "file", projectId: 1, fileId: 1, name: "통합검색_요구사항_초안.txt", projectName: expect.any(String), createdAt: "2026-11-05T01:30:00Z" }]);
    expect(reply.steps[0].label).toMatch(/프로젝트 파일 \d+개 검색/);
  });

  it("확장자로도 찾고, 맞는 파일이 없으면 NO_EVIDENCE", async () => {
    expect((await ask("csv 파일 보여줘")).cards.map((card) => card.type === "file" && card.name)).toEqual(["업무_분담표.csv"]);
    const none = await ask("최종보고서 파일 찾아줘");
    expect(none.mode).toBe("NO_EVIDENCE");
    expect(none.cards).toEqual([]);
  });

  it("프로젝트 멤버가 아니면 그 프로젝트 파일은 답에 나오지 않는다(파일 API 권한 판정을 따른다)", async () => {
    state = { ...state, currentUserId: "u6" };
    const reply = await ask("요구사항 파일 찾아줘");
    expect(reply.cards.some((card) => card.type === "file" && card.projectId === 1)).toBe(false);
  });

  it("이번 주 일정은 내 캘린더(월~일, KST)에서 찾아 일정 카드로 준다", async () => {
    const reply = await ask("이번 주 일정 어떻게 돼?");
    expect(reply.answer).toMatch(/^이번 주 일정은 \d+건이에요\.$/);
    expect(types(reply.cards).every((type) => type === "event")).toBe(true);
    expect(reply.cards.length).toBeGreaterThan(0);
    expect(reply.cards.length).toBeLessThanOrEqual(8);
  });

  it("일정이 없는 기간이면 NO_EVIDENCE와 안내 문장", async () => {
    state = { ...state, schedules: [], tasks: [], meetings: [], projects: state.projects.map((project) => ({ ...project, milestones: [] })) };
    const reply = await ask("내일 일정 알려줘");
    expect(reply).toMatchObject({ mode: "NO_EVIDENCE", answer: "내일에는 등록된 일정이 없어요.", cards: [] });
  });

  it("노트 질문은 내 노트 본문에서 찾아 노트 카드로 준다", async () => {
    const reply = await ask("주간회의 노트 찾아줘");
    expect(reply.mode).toBe("KB_ANSWER");
    expect(types(reply.cards)).toContain("note");
    expect(reply.cards.every((card) => card.type === "note" && card.noteId > 0)).toBe(true);
  });

  it("그 밖의 질문은 전사 문서·지식 허브·내 노트에서 근거 줄을 골라 답한다", async () => {
    const reply = await ask("출장 경비 정산 기준 알려줘");
    expect(reply.mode).toBe("KB_ANSWER");
    expect(reply.answer.split("\n")[0]).toBe("찾은 자료에서 관련 내용을 골랐어요.");
    expect(reply.cards[0]).toMatchObject({ type: "company", title: "출장·경비 정산 기준" });
    // 카드 한 줄은 제목을 되풀이하지 않고 본문 줄을 보인다
    expect(reply.cards[0].type === "company" && reply.cards[0].snippet).not.toBe("출장·경비 정산 기준");
    expect(reply.steps.map((step) => step.label)).toEqual([expect.stringMatching(/^전사 문서/), expect.stringMatching(/^지식 허브 문서/), expect.stringMatching(/^내 노트/)]);
  });

  it("근거가 없으면 지어내지 않고 NO_EVIDENCE", async () => {
    const reply = await ask("냉장고 청소 당번");
    expect(reply).toMatchObject({ mode: "NO_EVIDENCE", found: false, cards: [] });
  });

  it("열린 노트가 있고 요약을 부탁하면 그 노트를 요약한다. 열린 노트가 없으면 요약하지 않고 자료를 찾는다", async () => {
    const notes = await apiRequest<{ items: { id: number; title: string }[] }>({ path: "/me/notes?size=100" });
    const note = must(notes).items.find((item) => item.id === toDemoNumber("note", "nt-project-2"));
    if (!note) throw new Error("데모 노트가 없다");
    const reply = await ask("이 노트 요약해 줘", note.id);
    expect(reply.mode).toBe("SUMMARY");
    expect(reply.answer.split("\n")[0]).toBe(`「${note.title}」의 핵심 내용이에요.`);
    expect(reply.cards).toEqual([expect.objectContaining({ type: "note", noteId: note.id })]);
    expect((await ask("이 노트 요약해 줘")).mode).not.toBe("SUMMARY");
  });

  it("읽을 수 없는 노트를 요약하라고 하면 NO_EVIDENCE", async () => {
    const reply = await ask("요약해 줘", 999_999);
    expect(reply).toMatchObject({ mode: "NO_EVIDENCE", answer: "지금 열린 노트를 읽지 못했어요. 노트를 다시 연 뒤 물어봐 주세요." });
  });
});

describe("scheduleRange", () => {
  const iso = (range: { from: Date; to: Date }) => [range.from.toISOString(), range.to.toISOString()];

  it("이번 주는 월요일 0시(KST)부터 7일. 일요일이면 그 주 월요일부터", () => {
    expect(iso(scheduleRange("이번 주 일정", "2026-11-08"))).toEqual(["2026-11-01T15:00:00.000Z", "2026-11-08T15:00:00.000Z"]);
    expect(iso(scheduleRange("일정", "2026-11-09"))).toEqual(["2026-11-08T15:00:00.000Z", "2026-11-15T15:00:00.000Z"]);
  });

  it("다음 주·오늘·내일, 연말을 넘는 날짜", () => {
    expect(scheduleRange("다음 주 일정", "2026-11-08").label).toBe("다음 주");
    expect(iso(scheduleRange("다음주 일정", "2026-11-08"))).toEqual(["2026-11-08T15:00:00.000Z", "2026-11-15T15:00:00.000Z"]);
    expect(iso(scheduleRange("오늘 일정", "2026-12-31"))).toEqual(["2026-12-30T15:00:00.000Z", "2026-12-31T15:00:00.000Z"]);
    expect(iso(scheduleRange("내일 일정", "2026-12-31"))).toEqual(["2026-12-31T15:00:00.000Z", "2027-01-01T15:00:00.000Z"]);
  });
});
