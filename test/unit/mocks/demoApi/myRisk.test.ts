import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchMyRiskOverloads } from "@/features/mywork/api/myRiskApi";
import { fetchAllTodos } from "@/features/mywork/api/todoApi";
import { updateTaskProgress } from "@/features/wbs/api/wbsApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { installDemoTransport, type DemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 내 할 일의 AI 리스크 필드와 내 공수 전망(10. AI 리스크 API v2, SCRUM-89).
 * 데모 오늘은 2026-12-17(목), 기준일은 그 전날(수)이라 최신 공식 분석은 12-16(수) 회차다.
 */

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (result.ok !== true) throw new Error(JSON.stringify(result));
  return result.data;
};
const failureOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; message?: string }));

let state: DemoState;
let transport: DemoTransport;
let disconnect: () => void;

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
  transport = createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-17T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) });
  installDemoTransport(transport);
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("내 할 일의 AI 리스크 필드", () => {
  it("배정 업무는 진척률·version·말단 여부를, 개인 할 일·승인 요청은 null을 준다", async () => {
    const { items } = must(await fetchAllTodos({ done: false }));
    const tasks = items.filter((i) => i.source === "task");
    expect(tasks.length).toBeGreaterThan(0);
    for (const t of tasks) {
      expect(typeof t.taskProgress).toBe("number");
      expect(typeof t.taskVersion).toBe("number");
      expect(typeof t.leafTask).toBe("boolean");
      // 상위 업무는 판정이 없다
      if (!t.leafTask) expect(t.risk).toBeNull();
    }
    for (const other of items.filter((i) => i.source !== "task")) {
      expect(other).toMatchObject({ taskProgress: null, taskVersion: null, leafTask: false, risk: null });
    }
  });

  it("말단 업무는 최신 공식 분석의 판정과 snapshotId를 준다(프로젝트 번호에 묶인 ID)", async () => {
    const { items } = must(await fetchAllTodos({ done: false }));
    const judged = items.filter((i) => i.risk);
    expect(judged.length).toBeGreaterThan(0);
    for (const t of judged) {
      expect(t.leafTask).toBe(true);
      expect(Math.floor((t.risk?.snapshotId ?? 0) / 100)).toBe(t.projectId);
      // 기준일(12-16)이 영업일이라 그날이 마지막 공식 분석 회차
      expect(t.risk?.baseDate).toBe("2026-12-16");
    }
  });

  it("받은 version으로 진척률을 바꾸면 반영되고, 같은 version을 다시 보내면 409", async () => {
    const { items } = must(await fetchAllTodos({ done: false }));
    const target = items.find((i) => i.source === "task" && i.leafTask && i.projectId !== null);
    if (!target || target.projectId === null || typeof target.taskVersion !== "number") throw new Error("말단 배정 업무 없음");
    const next = target.taskProgress === 50 ? 60 : 50;
    expect(must(await updateTaskProgress({ projectId: target.projectId, taskId: target.id, progress: next, version: target.taskVersion })).progress).toBe(next);
    const again = must(await fetchAllTodos({ done: false })).items.find((i) => i.key === target.key);
    expect(again?.taskProgress).toBe(next);
    expect(failureOf(await updateTaskProgress({ projectId: target.projectId, taskId: target.id, progress: 10, version: target.taskVersion }))?.status).toBe(409);
  });
});

describe("GET /me/risk-overloads", () => {
  it("기간을 빼면 이번 주 월~일이고, 기준일 다음 영업일(오늘 목)부터 금요일까지 2일만 센다", async () => {
    const data = must(await fetchMyRiskOverloads());
    expect(data).toMatchObject({ startDate: "2026-12-14", endDate: "2026-12-20", workdays: 2 });
  });

  it("기준일까지 이미 지난 기간이면 남은 영업일이 없어 값은 null", async () => {
    const data = must(await fetchMyRiskOverloads({ startDate: "2026-12-14", endDate: "2026-12-16" }));
    expect(data).toMatchObject({ workdays: 0, status: "noRemainingWorkdays", requiredMd: null, loadPct: null, overloaded: null, tasks: [] });
  });

  it("다음 주를 고르면 내 업무 공수를 합쳐 READY로 주고, 합계는 업무별 공수의 합과 같다", async () => {
    const data = must(await fetchMyRiskOverloads({ startDate: "2026-12-18", endDate: "2026-12-24" }));
    expect(data.status).toBe("ready");
    expect(data.workdays).toBe(5);
    expect(data.baseDate).toBe("2026-12-16");
    expect(data.availableMd).toBe(5);
    const sum = Math.round(data.tasks.reduce((s, t) => s + t.requiredMd, 0) * 10) / 10;
    expect(data.requiredMd).toBeCloseTo(sum, 1);
    expect(data.loadPct).toBe(Math.round(((data.requiredMd ?? 0) / 5) * 100));
    expect(data.overloaded).toBe((data.loadPct ?? 0) > 100);
  });

  it("담당 업무가 없는 사용자는 NO_INPUT", async () => {
    const assigned = new Set(state.tasks.flatMap((t) => [...(t.assigneeIds ?? []), ...(t.assigneeId ? [t.assigneeId] : [])]));
    const idle = state.users.find((u) => !assigned.has(u.id));
    if (!idle) throw new Error("담당 업무 없는 사용자 없음");
    state = { ...state, currentUserId: idle.id };
    expect(must(await fetchMyRiskOverloads({ startDate: "2026-12-18", endDate: "2026-12-24" }))).toMatchObject({ status: "noInput", requiredMd: null, tasks: [] });
  });

  it("기간 경계: 90일은 되고 91일·순서 뒤집힘·한쪽만·없는 날짜는 400", async () => {
    expect((await fetchMyRiskOverloads({ startDate: "2026-12-18", endDate: "2027-03-17" })).ok).toBe(true);
    for (const query of ["startDate=2026-12-18&endDate=2027-03-18", "startDate=2026-12-24&endDate=2026-12-18", "startDate=2026-12-18", "startDate=2026-02-31&endDate=2026-03-01"]) {
      const result = await transport({ path: `/me/risk-overloads?${query}` });
      expect(failureOf(result), query).toMatchObject({ status: 400, message: DEMO_TEXT.myOverloadPeriodInvalid });
    }
  });

  it("업무 목록의 프로젝트·업무 ID는 데모 번호 체계를 쓴다", async () => {
    const data = must(await fetchMyRiskOverloads({ startDate: "2026-12-18", endDate: "2026-12-24" }));
    const taskIds = new Set(state.tasks.map((t) => toDemoNumber("task", t.id)));
    expect(data.tasks.every((t) => taskIds.has(t.taskId))).toBe(true);
  });
});
