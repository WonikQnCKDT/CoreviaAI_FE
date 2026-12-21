import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchProjectDetail } from "@/features/project/api/projectApi";
import { fetchWbsTree } from "@/features/wbs/api/wbsApi";
import { fetchProjectNotes } from "@/features/note/api/projectNoteApi";
import { fetchDelayDetections } from "@/features/risk/api/riskApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState, Visibility } from "@/types";

/**
 * 데모 프로젝트 API 공개 범위(03 공통 사항). 상세·WBS·프로젝트 노트(회의록 탭)·리스크가 같은 규칙으로 404(존재 비노출)를 준다.
 * 경영진 u11(DX본부 → 하위 DX기획팀·DX개발팀·DX품질팀), 시스템 관리자 u13.
 * p1 = DX기획팀(멤버: u1·u4·u2·u5·u8·u3), p2 = 품질경영팀 부서 공개(멤버: u9·u7·u8·u5·u6), p3 = 설비기술팀 멤버 전용.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const setVisibility = (projectId: string, visibility: Visibility) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === projectId ? { ...p, visibility } : p)) };
};
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
/** 네 API가 모두 같은 결과(null = 성공, 404)인지 */
const allStatus = async (projectId: number) => {
  const results = await Promise.all([fetchProjectDetail({ projectId }), fetchWbsTree({ projectId }), fetchProjectNotes(projectId), fetchDelayDetections({ projectId })]);
  return [...new Set(results.map(statusOf))];
};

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
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-01T03:00:00Z"), actor: () => ({ userId: null, name: null }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("데모 프로젝트 공개 범위", () => {
  it("시스템 관리자는 전사 공개 프로젝트도 404", async () => {
    as("u13");
    expect(await allStatus(1)).toEqual([404]);
  });

  it("경영진은 하위 부서(DX기획팀) 프로젝트를 멤버 전용이어도 보고, 범위 밖 멤버 전용(설비기술팀)은 404", async () => {
    setVisibility("p1", "members");
    as("u11");
    expect(await allStatus(1)).toEqual([null]);
    expect(await allStatus(3)).toEqual([404]);
  });

  it("경영진은 범위 밖 부서 공개(품질경영팀)는 404, 전사 공개로 바꾸면 본다", async () => {
    as("u11");
    expect(await allStatus(2)).toEqual([404]);
    setVisibility("p2", "company");
    expect(await allStatus(2)).toEqual([null]);
  });

  it("부서 공개는 주관 부서 소속 비멤버(문서경)는 보고 다른 부서(권나영)는 404", async () => {
    as("u14");
    expect(await allStatus(2)).toEqual([null]);
    as("u12");
    expect(await allStatus(2)).toEqual([404]);
  });

  it("주관 부서가 여러 개면 부서 공개는 두 번째 부서 소속자도 보고, 경영진은 그중 하나가 관할 부서면 본다", async () => {
    // p2(품질경영팀 부서 공개)에 경영지원팀을 주관 부서로 더한다
    state = { ...state, projects: state.projects.map((p) => (p.id === "p2" ? { ...p, depts: ["품질경영팀", "경영지원팀"] } : p)) };
    as("u12");
    expect(await allStatus(2)).toEqual([null]);
    as("u2");
    expect(await allStatus(2)).toEqual([404]);
    // p3(설비기술팀 멤버 전용)에 DX개발팀을 더하면 DX본부 경영진 범위에 들어온다
    as("u11");
    expect(await allStatus(3)).toEqual([404]);
    state = { ...state, projects: state.projects.map((p) => (p.id === "p3" ? { ...p, depts: ["설비기술팀", "DX개발팀"] } : p)) };
    expect(await allStatus(3)).toEqual([null]);
  });

  it("멤버 전용은 멤버만", async () => {
    as("u3");
    expect(await allStatus(3)).toEqual([null]);
    as("u5");
    expect(await allStatus(3)).toEqual([404]);
  });
});
