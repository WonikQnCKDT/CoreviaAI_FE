import { isTaskFilter } from "@/features/mywork/utils/filters";
import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { TODO_TEXT } from "@/features/mywork/i18n/ko";
import { interpretTodoFailure, isAiRisk, isFirstTodo, matchesFilter, newRequestId, orderTodos, todoCreateFingerprint, todoStats, validateTodoInput } from "@/features/mywork/utils/todoRules";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });

const todo = (overrides: Partial<TodoItem> = {}): TodoItem => ({
  id: 1, source: "personal", key: "personal-1", title: "t", dueDate: null, done: false,
  projectId: null, taskStatus: null, urgency: 4, overdue: false, ...overrides,
});

describe("validateTodoInput", () => {
  it("200자는 통과, 201자·공백만·제어 문자는 거부", () => {
    expect(validateTodoInput({ title: "가".repeat(200), dueDate: "" })).toMatchObject({ ok: true });
    expect(validateTodoInput({ title: "가".repeat(201), dueDate: "" })).toEqual({ ok: false, message: TODO_TEXT.titleTooLong });
    expect(validateTodoInput({ title: "   ", dueDate: "" })).toEqual({ ok: false, message: TODO_TEXT.titleRequired });
    expect(validateTodoInput({ title: "a\tb", dueDate: "" })).toEqual({ ok: false, message: TODO_TEXT.titleControl });
    expect(validateTodoInput({ title: "a\nb", dueDate: "" })).toEqual({ ok: false, message: TODO_TEXT.titleControl });
  });

  it("제목은 다듬고, 마감일은 날짜 형식일 때만(비우면 null)", () => {
    expect(validateTodoInput({ title: " 보고 ", dueDate: "2026-12-01" })).toEqual({ ok: true, input: { title: "보고", dueDate: "2026-12-01" } });
    expect(validateTodoInput({ title: "보고", dueDate: "" })).toEqual({ ok: true, input: { title: "보고", dueDate: null } });
  });
});

describe("등록 멱등 키", () => {
  it("UUID v4 형식", () => {
    expect(newRequestId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("등록 지문은 제목 앞뒤 공백을 무시하고, 제목·마감일이 다르면 달라진다", () => {
    const base = todoCreateFingerprint({ title: "보고", dueDate: null });
    expect(todoCreateFingerprint({ title: " 보고 ", dueDate: null })).toBe(base);
    expect(todoCreateFingerprint({ title: "보고", dueDate: "2026-12-01" })).not.toBe(base);
    expect(todoCreateFingerprint({ title: "보", dueDate: null })).not.toBe(base);
  });
});

describe("필터·집계 (서버 urgency·overdue 기준)", () => {
  const items = [
    todo({ key: "a", urgency: 0 }),
    todo({ key: "b", urgency: 1 }),
    todo({ key: "c", urgency: 2, overdue: true }),
    todo({ key: "d", urgency: 4, source: "task" }),
  ];
  const done = [todo({ key: "e", done: true })];

  it("오늘·임박·지연·완료·진행 중(전체 필터는 없앰)", () => {
    const pick = (f: Parameters<typeof matchesFilter>[1]) => [...items, ...done].filter((i) => matchesFilter(i, f)).map((i) => i.key);
    expect(pick("today")).toEqual(["a"]);
    expect(pick("soon")).toEqual(["b"]);
    expect(pick("late")).toEqual(["c"]);
    expect(pick("done")).toEqual(["e"]);
    expect(pick("open")).toEqual(["a", "b", "c", "d"]);
    expect(isTaskFilter("all")).toBe(false);
  });

  it("KPI 수", () => {
    expect(todoStats(items, done)).toEqual({ today: 1, soon: 1, late: 1, risk: 0, delayOccurred: 0, delayRisk: 0, open: 4, done: 1 });
  });

  it("AI 위험은 지연 발생·지연 위험 판정만, 완료·진척 부족·정상·분석 전은 빼고 센다", () => {
    const judged = (key: string, delayJudgment: NonNullable<TodoItem["risk"]>["delayJudgment"] | null, extra: Partial<TodoItem> = {}) =>
      todo({ key, source: "task", risk: delayJudgment === null ? null : { snapshotId: 1, baseDate: "2026-12-16", delayJudgment }, ...extra });
    const active = [judged("o", "delayOccurred"), judged("r1", "delayRisk"), judged("r2", "delayRisk"), judged("p", "progressBehind"), judged("n", "normal"), judged("x", null)];
    const closed = [judged("d", "delayRisk", { done: true })];
    expect([...active, ...closed].filter((i) => matchesFilter(i, "risk")).map((i) => i.key)).toEqual(["o", "r1", "r2"]);
    expect(active.filter(isAiRisk)).toHaveLength(3);
    expect(todoStats(active, closed)).toMatchObject({ risk: 3, delayOccurred: 1, delayRisk: 2 });
    expect(isTaskFilter("risk")).toBe(true);
  });
});

describe("실패 해석", () => {
  it("네트워크·시간 초과는 키를 남겨 같은 입력 재전송이 중복되지 않게 한다", () => {
    expect(interpretTodoFailure("create", { kind: "timeout" })).toEqual({ message: TODO_TEXT.timeout, reload: false, resetRequest: false });
    expect(interpretTodoFailure("create", { kind: "network" }).resetRequest).toBe(false);
  });

  it("등록 409는 새 키로 다시 등록하게 하고 목록을 다시 받는다", () => {
    expect(interpretTodoFailure("create", http(409))).toEqual({ message: TODO_TEXT.createConflict, reload: true, resetRequest: true });
  });

  it("400은 서버 메시지, 404는 다시 받기, 수정·삭제 409는 동시 처리 안내", () => {
    expect(interpretTodoFailure("update", http(400, "할 일 마감일은 0001-01-01부터 9999-12-31까지 입력해 주세요")).message).toContain("마감일");
    expect(interpretTodoFailure("delete", http(404))).toEqual({ message: TODO_TEXT.notFound, reload: true, resetRequest: false });
    expect(interpretTodoFailure("update", http(409))).toEqual({ message: TODO_TEXT.concurrent, reload: true, resetRequest: false });
    expect(interpretTodoFailure("load", http(503)).message).toBe(TODO_TEXT.serverError);
  });
});

describe("먼저 할 순서 (지연 → 오늘 → AI 위험 → 임박 → 마감일 → 마감일 없음 → 완료)", () => {
  it("서버 순서와 상관없이 묶음 순서로, 지연은 오래된 마감부터", () => {
    const items = [
      todo({ key: "done", done: true, dueDate: "2026-11-01", overdue: true }),
      todo({ key: "none", dueDate: null }),
      todo({ key: "later", dueDate: "2026-12-30", urgency: 3 }),
      todo({ key: "soon", dueDate: "2026-12-14", urgency: 1 }),
      todo({ key: "today", dueDate: "2026-12-12", urgency: 0 }),
      todo({ key: "late-new", dueDate: "2026-12-10", overdue: true }),
      todo({ key: "late-old", dueDate: "2026-12-01", overdue: true }),
      todo({ key: "risk", source: "task", dueDate: "2026-12-31", urgency: 3, risk: { snapshotId: 1, baseDate: "2026-12-16", delayJudgment: "delayRisk" } }),
    ];
    expect(orderTodos(items).map((i) => i.key)).toEqual(["late-old", "late-new", "today", "risk", "soon", "later", "none", "done"]);
    // 원래 배열은 바꾸지 않는다
    expect(items[0].key).toBe("done");
  });

  it("같은 묶음·같은 마감일이면 제목, 그다음 키 순. 빈 목록은 빈 목록", () => {
    const items = [todo({ key: "b", title: "가", urgency: 0 }), todo({ key: "a", title: "가", urgency: 0 }), todo({ key: "c", title: "나", urgency: 0 })];
    expect(orderTodos(items).map((i) => i.key)).toEqual(["a", "b", "c"]);
    expect(orderTodos([])).toEqual([]);
  });

  it("먼저 할 일은 지연·오늘 마감·AI 위험(지연 발생·지연 위험)인 미완료만", () => {
    const judged = (delayJudgment: NonNullable<TodoItem["risk"]>["delayJudgment"], extra: Partial<TodoItem> = {}) =>
      todo({ source: "task", urgency: 3, risk: { snapshotId: 1, baseDate: "2026-12-16", delayJudgment }, ...extra });
    expect(isFirstTodo(todo({ overdue: true }))).toBe(true);
    expect(isFirstTodo(todo({ urgency: 0 }))).toBe(true);
    expect(isFirstTodo(todo({ urgency: 1 }))).toBe(false);
    expect(isFirstTodo(todo({ urgency: 0, done: true }))).toBe(false);
    expect(isFirstTodo(judged("delayOccurred"))).toBe(true);
    expect(isFirstTodo(judged("delayRisk"))).toBe(true);
    expect(isFirstTodo(judged("progressBehind"))).toBe(false);
    expect(isFirstTodo(judged("delayRisk", { done: true }))).toBe(false);
  });
});
