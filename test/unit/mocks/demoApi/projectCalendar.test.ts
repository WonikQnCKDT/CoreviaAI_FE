import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createProjectCalendarEvent, fetchProjectCalendar, type ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { createDemoApi } from "@/mocks/demoApi";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 프로젝트 캘린더 API(FR-PRJ-06, BE ProjectCalendarService와 같은 규칙·오류 코드).
 * p1: PM u1, 개발 u2, 현업 u4. u11 경영진(읽기 전용이지만 BE처럼 볼 수 있으면 등록 가능), 시스템 관리자는 못 본다.
 */
const P1 = 1;
const FROM = "2026-11-29T15:00:00.000Z";
const TO = "2027-01-10T15:00:00.000Z";
let state: DemoState;
let disconnect: () => void;

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const patchP1 = (patch: Partial<Project>) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch } : p)) };
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.code ?? result.failure.message] : null);
const valueOf = <T,>(result: ApiResult<T>): T => {
  if (result.ok === false) throw new Error(JSON.stringify(result.failure));
  return result.data;
};
const list = () => fetchProjectCalendar({ projectId: P1, from: FROM, to: TO });
const add = (input: Partial<{ title: string; startAt: string; endAt: string; allDay: boolean }> = {}) =>
  createProjectCalendarEvent({ projectId: P1, input: { title: "중간보고", startAt: "2026-12-09T15:00:00.000Z", endAt: "2026-12-10T15:00:00.000Z", allDay: true, ...input } });
const events = (items: ProjectCalendarItem[]) => items.filter((i) => i.source === "event");

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  const saved = new Map<string, string>();
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      now: () => new Date("2026-12-10T03:00:00Z"),
      actor: () => ({ userId: 1, name: "김서연" }),
    }),
  );
  as("u1");
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("조회", () => {
  it("범위와 겹치는 업무를 한국 날짜 종일 항목으로 주고, 시작 시각 순으로 정렬한다", async () => {
    const items = valueOf(await list());
    const tasks = items.filter((i) => i.source === "task");
    expect(tasks.length).toBeGreaterThan(0);
    tasks.forEach((t) => {
      expect(t.allDay).toBe(true);
      expect(t.startAt.endsWith("T15:00:00.000Z")).toBe(true);
      expect(Date.parse(t.startAt) < Date.parse(TO) && Date.parse(t.endAt) > Date.parse(FROM)).toBe(true);
    });
    const starts = items.map((i) => Date.parse(i.startAt));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    // 업무 번호는 데모 업무 번호와 같다(업무 상세창을 연다)
    const seeded = state.tasks.find((t) => t.projectId === "p1" && t.startDate <= "2026-12-31" && t.endDate >= "2026-12-01" && !t.personal);
    if (!seeded) throw new Error("12월에 걸친 p1 시드 업무 없음");
    expect(tasks.some((t) => t.id === toDemoNumber("task", seeded.id))).toBe(true);
  });

  it("시작이 끝과 같거나 늦으면, 366일을 넘으면 INVALID_QUERY_RANGE. 366일은 통과", async () => {
    const range = (from: string, to: string) => fetchProjectCalendar({ projectId: P1, from, to });
    expect(failureOf(await range(TO, FROM))).toEqual([400, "INVALID_QUERY_RANGE"]);
    expect(failureOf(await range(FROM, FROM))).toEqual([400, "INVALID_QUERY_RANGE"]);
    expect(failureOf(await range("2026-01-01T00:00:00.000Z", "2027-01-02T00:00:01.000Z"))).toEqual([400, "INVALID_QUERY_RANGE"]);
    expect((await range("2026-01-01T00:00:00.000Z", "2027-01-02T00:00:00.000Z")).ok).toBe(true);
    expect(failureOf(await apiRequest({ path: "/projects/1/calendar" }))?.[0]).toBe(400);
    // 시각대가 없는 값은 BE Instant가 못 읽는다
    expect(failureOf(await range("2026-12-01", "2026-12-31"))?.[0]).toBe(400);
    expect(failureOf(await range("2026-12-01T00:00:00", TO))?.[0]).toBe(400);
  });
});

describe("등록", () => {
  it("제목 앞뒤 공백을 지워 저장하고 목록에 EVENT로 보인다", async () => {
    const created = valueOf(await add({ title: "  중간보고  " }));
    expect(created).toMatchObject({ source: "event", title: "중간보고", allDay: true });
    expect(events(valueOf(await list())).map((e) => e.id)).toEqual([created.id]);
  });

  it("빈 제목·201자·제어 문자는 400, 200자는 통과", async () => {
    expect(failureOf(await add({ title: "   " }))?.[0]).toBe(400);
    expect(failureOf(await add({ title: "가".repeat(201) }))?.[0]).toBe(400);
    expect(failureOf(await add({ title: "줄\n바꿈" }))?.[0]).toBe(400);
    expect((await add({ title: "가".repeat(200) })).ok).toBe(true);
  });

  it("종료가 시작과 같거나 앞이면 INVALID_SCHEDULE_PERIOD", async () => {
    expect(failureOf(await add({ endAt: "2026-12-09T15:00:00.000Z" }))).toEqual([400, "INVALID_SCHEDULE_PERIOD"]);
    expect(failureOf(await add({ endAt: "2026-12-08T15:00:00.000Z" }))).toEqual([400, "INVALID_SCHEDULE_PERIOD"]);
  });

  it("보관된 프로젝트는 409 PROJECT_ARCHIVED_READ_ONLY(조회는 된다)", async () => {
    patchP1({ archivedAt: "2026-12-01T00:00:00Z" });
    expect(failureOf(await add())).toEqual([409, "PROJECT_ARCHIVED_READ_ONLY"]);
    expect((await list()).ok).toBe(true);
  });

  it("BE와 같이 프로젝트를 볼 수 있으면 멤버가 아니어도(경영진) 등록할 수 있다", async () => {
    as("u11");
    expect((await add()).ok).toBe(true);
  });
});

describe("접근과 기능 구성", () => {
  it("볼 수 없는 사용자(시스템 관리자)는 404 PROJECT_NOT_FOUND", async () => {
    const admin = state.users.find((u) => u.systemRole === "admin");
    if (!admin) throw new Error("시드 관리자 없음");
    as(admin.id);
    expect(failureOf(await list())).toEqual([404, "PROJECT_NOT_FOUND"]);
    expect(failureOf(await add())).toEqual([404, "PROJECT_NOT_FOUND"]);
  });

  it("기능을 끄면 404 FEATURE_DISABLED, 다시 켜면 기존 일정이 그대로 보인다", async () => {
    const created = valueOf(await add());
    patchP1({ features: ["wbs", "kanban"] });
    expect(failureOf(await list())).toEqual([404, "FEATURE_DISABLED"]);
    expect(failureOf(await add())).toEqual([404, "FEATURE_DISABLED"]);
    patchP1({ features: ["wbs", "kanban", "calendar"] });
    expect(events(valueOf(await list())).map((e) => e.id)).toEqual([created.id]);
  });
});
