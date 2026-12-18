import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchBoardPosts } from "@/features/board/api/boardPostApi";
import { fetchIssues } from "@/features/issue/api/issueApi";
import { fetchMissingTasks } from "@/features/task/api/missingTaskApi";
import { createDemoApi } from "@/mocks/demoApi";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { collectMissing } from "@/utils/business";
import type { DemoState, Project } from "@/types";

/**
 * 데모 목록 API(이슈·누락 의심·게시글). 개요가 데모 모드에서도 api 모드와 같은 코드로 그리도록 서버 형식으로 답한다(SCRUM-155).
 * p1: PM u1, 개발 u2. 누락 의심 판정은 데모 누락 의심 화면과 같은 collectMissing을 쓴다.
 */
const P1 = 1;
let state: DemoState;
let disconnect: () => void;

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const patchP1 = (patch: Partial<Project>) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch } : p)) };
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.code] : null);
const valueOf = <T,>(result: ApiResult<T>): T => {
  if (result.ok === false) throw new Error(JSON.stringify(result.failure));
  return result.data;
};
const p1 = () => state.projects.find((p) => p.id === "p1") as Project;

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

describe("이슈 목록 GET /projects/{id}/issues", () => {
  it("데모 저장소의 이 프로젝트 이슈를 서버 상태 코드로 바꿔 최신 번호부터 준다", async () => {
    const mine = state.issues.filter((i) => i.projectId === "p1");
    expect(mine.length).toBeGreaterThan(0);
    const page = valueOf(await fetchIssues({ projectId: P1 }));
    expect(page.items).toHaveLength(Math.min(mine.length, 20));
    expect(page.items.every((i) => i.projectId === P1)).toBe(true);
    const ids = page.items.map((i) => i.id);
    expect([...ids].sort((a, b) => b - a)).toEqual(ids);
    const closed = mine.filter((i) => i.status === "closed").length;
    expect(page.items.filter((i) => i.status === "CLOSED")).toHaveLength(closed);
    expect(page.items.every((i) => ["REGISTERED", "CONFIRMED", "RESOLVING", "VERIFYING", "CLOSED"].includes(i.status))).toBe(true);
    expect(page.items.every((i) => i.createdAt !== "")).toBe(true);
  });

  it("상태로 거르고, 모르는 상태는 400", async () => {
    const page = valueOf(await fetchIssues({ projectId: P1, status: "CLOSED" }));
    expect(page.items.every((i) => i.status === "CLOSED")).toBe(true);
    expect(failureOf(await apiRequest({ path: "/projects/1/issues?status=DONE" }))).toEqual([400, null]);
  });

  it("이슈 기능이 꺼지면 404 FEATURE_DISABLED, 없는 프로젝트는 404 PROJECT_NOT_FOUND", async () => {
    patchP1({ features: ["wbs"] });
    expect(failureOf(await fetchIssues({ projectId: P1 }))).toEqual([404, "FEATURE_DISABLED"]);
    expect(failureOf(await fetchIssues({ projectId: 999 }))).toEqual([404, "PROJECT_NOT_FOUND"]);
  });
});

describe("누락 의심 GET /projects/{id}/missing-tasks", () => {
  it("PM은 프로젝트 전체를 데모 누락 의심 화면과 같은 판정으로 받는다(사유·대상 종류를 서버 enum으로)", async () => {
    const expected = collectMissing(p1(), state.tasks, state.meetings, state.journals, state.users.find((u) => u.id === "u1")!, true);
    expect(expected.length).toBeGreaterThan(0);
    const page = valueOf(await fetchMissingTasks({ projectId: P1, size: 100 }));
    expect(page.items).toHaveLength(expected.length);
    const reason = { meeting: "ACTION_ITEM_UNREGISTERED", unassigned: "MISSING_ASSIGNEE_OR_DUE", overdue: "OVERDUE", stale: "STALE_IN_PROGRESS" } as const;
    expect(page.items.map((i) => i.reason)).toEqual(expected.map((item) => reason[item.type]));
    page.items.forEach((finding, index) => {
      const item = expected[index];
      if (item.type === "meeting") {
        expect(finding.targetType).toBe("ACTION_ITEM");
        expect(finding.meetingId).toBe(toDemoNumber("meeting", item.meetingId!));
      } else {
        expect(finding.targetType).toBe("TASK");
        expect(finding.targetId).toBe(toDemoNumber("task", item.taskId!));
        expect(finding.meetingId).toBeNull();
      }
    });
  });

  it("PM이 아닌 멤버는 본인 담당 항목만 받는다", async () => {
    as("u2");
    const page = valueOf(await fetchMissingTasks({ projectId: P1, size: 100 }));
    expect(page.items.every((i) => i.assigneeUserId === 2)).toBe(true);
    const all = collectMissing(p1(), state.tasks, state.meetings, state.journals, state.users.find((u) => u.id === "u2")!, false);
    expect(page.items).toHaveLength(all.length);
  });

  it("size만큼 자르고 다음 쪽 커서로 이어 받는다. 첫 항목과 마지막 항목이 빠지지 않는다", async () => {
    const all = valueOf(await fetchMissingTasks({ projectId: P1, size: 100 })).items;
    expect(all.length).toBeGreaterThan(1);
    const first = valueOf(await fetchMissingTasks({ projectId: P1, size: 1 }));
    expect(first.items.map((i) => i.id)).toEqual([all[0].id]);
    expect(first.hasNext).toBe(true);
    const rest = valueOf(await fetchMissingTasks({ projectId: P1, size: 100, cursor: first.nextCursor }));
    expect(rest.hasNext).toBe(false);
    expect([...first.items, ...rest.items].map((i) => i.id)).toEqual(all.map((i) => i.id));
  });

  it("멤버가 아니면(소속 경영진 u11 등) 403, 개인 업무는 프로젝트 누락 의심에 넣지 않는다", async () => {
    as("u11");
    expect(failureOf(await fetchMissingTasks({ projectId: P1 }))).toEqual([403, null]);
    as("u1");
    const before = valueOf(await fetchMissingTasks({ projectId: P1, size: 100 })).items.length;
    // 담당자·기한이 없는 개인 업무를 p1에 붙여도 누락 의심이 늘지 않는다
    const base = state.tasks.find((t) => t.projectId === "p1")!;
    state = { ...state, tasks: [...state.tasks, { ...base, id: "t-personal-x", personal: true, assigneeId: null, assigneeIds: [], endDate: "" }] };
    expect(valueOf(await fetchMissingTasks({ projectId: P1, size: 100 })).items).toHaveLength(before);
  });

  it("잘못된 size·cursor는 400", async () => {
    expect(failureOf(await apiRequest({ path: "/projects/1/missing-tasks?size=0" }))).toEqual([400, null]);
    expect(failureOf(await apiRequest({ path: "/projects/1/missing-tasks?cursor=abc" }))).toEqual([400, null]);
  });
});

describe("게시글 GET /projects/{id}/posts", () => {
  it("고정 글을 먼저, 그다음 최신 글 순으로 준다", async () => {
    const page = valueOf(await fetchBoardPosts({ projectId: P1 }));
    const seeded = state.boardPosts.filter((p) => p.projectId === "p1");
    expect(page.items).toHaveLength(Math.min(seeded.length, 20));
    const firstUnpinned = page.items.findIndex((p) => !p.pinned);
    expect(page.items.slice(firstUnpinned).every((p) => !p.pinned)).toBe(true);
    expect(page.items[0].title).toBe(seeded.find((p) => p.pinned)?.title);
  });

  it("고정 글이 없으면 첫 항목도 고정이 아니다", async () => {
    state = { ...state, boardPosts: state.boardPosts.map((p) => ({ ...p, pinned: false })) };
    const page = valueOf(await fetchBoardPosts({ projectId: P1 }));
    expect(page.items.some((p) => p.pinned)).toBe(false);
  });

  it("게시판 기능이 꺼지면 404 FEATURE_DISABLED", async () => {
    patchP1({ features: ["wbs"] });
    expect(failureOf(await fetchBoardPosts({ projectId: P1 }))).toEqual([404, "FEATURE_DISABLED"]);
  });
});
