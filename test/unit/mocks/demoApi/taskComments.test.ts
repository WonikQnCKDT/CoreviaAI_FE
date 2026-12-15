import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { updateActionPermissions } from "@/features/project/api/actionPermissionApi";
import { createDemoApi } from "@/mocks/demoApi";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import type { DemoState } from "@/types";

/**
 * 데모 업무 코멘트·멘션 API(FR-TSK-06, BE TaskCommentController와 같은 규칙·오류 코드).
 * p1: PM u1, 개발 u2·u5, QA u3, 현업 u4. u9 비멤버.
 */
interface CommentDto {
  id: number;
  authorUserId: number;
  content: string;
  mentionUserIds: number[];
  createdAt: string;
  updatedAt: string;
}
interface Page<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

let state: DemoState;
let disconnect: () => void;
const NOW = "2026-12-04T03:00:00.000Z";

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const user = (id: string) => toDemoNumber("user", id);
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.code ?? result.failure.message] : null);
const valueOf = <T,>(result: ApiResult<T>): T => {
  if (result.ok === false) throw new Error(JSON.stringify(result.failure));
  return result.data;
};

/** u2가 담당인 p1 업무(하위 없음) */
const u2Task = () => {
  const found = state.tasks.find((t) => t.projectId === "p1" && !t.personal && !state.tasks.some((c) => c.parentId === t.id) && (t.assigneeIds ?? [t.assigneeId]).includes("u2"));
  if (!found) throw new Error("시드 업무 없음");
  return found;
};
const base = () => `/projects/1/tasks/${toDemoNumber("task", u2Task().id)}/comments`;
const post = (content: unknown, mentionUserIds: unknown = []) => apiRequest<CommentDto>({ method: "POST", path: base(), body: { content, mentionUserIds } });
const patch = (id: number, content: string, mentionUserIds: number[] = []) => apiRequest<CommentDto>({ method: "PATCH", path: `${base()}/${id}`, body: { content, mentionUserIds } });
const list = (query = "") => apiRequest<Page<CommentDto>>({ method: "GET", path: `${base()}${query}` });
const mentionsFor = (userId: string) => state.notifications.filter((n) => n.type === "mention" && n.userId === userId);

beforeEach(() => {
  resetDemoIds();
  state = { ...createInitialState(), comments: [] };
  const saved = new Map<string, string>();
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      now: () => new Date(NOW),
      actor: () => ({ userId: 2, name: "박지훈" }),
    }),
  );
  as("u2");
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("등록·조회", () => {
  it("앞뒤 공백을 지워 저장하고, 멘션 중복은 한 번만 남기며 시각은 주입된 시계를 쓴다", async () => {
    const created = valueOf(await post("  확인 부탁드립니다  ", [user("u1"), user("u1"), user("u3")]));
    expect(created).toMatchObject({ authorUserId: user("u2"), content: "확인 부탁드립니다", mentionUserIds: [user("u1"), user("u3")], createdAt: NOW, updatedAt: NOW });
    expect(valueOf(await list()).items.map((c) => c.id)).toEqual([created.id]);
  });

  it("멘션된 사람에게만 알림이 가고 본인 멘션은 알림이 없다", async () => {
    const inbox = async (userId: string) => {
      as(userId);
      const page = valueOf(await apiRequest<Page<{ notificationType: string }>>({ method: "GET", path: "/notifications?size=100" }));
      as("u2");
      return page.items.filter((n) => n.notificationType === "MENTIONED").length;
    };
    const before = { u1: await inbox("u1"), u2: await inbox("u2") };
    await post("@김서연 @박지훈", [user("u1"), user("u2")]);
    expect(mentionsFor("u1")).toHaveLength(1);
    expect(mentionsFor("u2")).toHaveLength(0);
    expect(await inbox("u1")).toBe(before.u1 + 1);
    expect(await inbox("u2")).toBe(before.u2);
  });

  it("id 오름차순 커서로 나눠 준다(첫 페이지·마지막 페이지)", async () => {
    const ids = [];
    for (const text of ["하나", "둘", "셋"]) ids.push(valueOf(await post(text)).id);
    const first = valueOf(await list("?size=2"));
    expect(first.items.map((c) => c.id)).toEqual(ids.slice(0, 2));
    expect(first.hasNext).toBe(true);
    const last = valueOf(await list(`?size=2&cursor=${first.nextCursor}`));
    expect(last.items.map((c) => c.id)).toEqual([ids[2]]);
    expect(last).toMatchObject({ hasNext: false, nextCursor: null });
    expect(failureOf(await list("?size=0"))?.[0]).toBe(400);
    expect(failureOf(await list("?size=101"))?.[0]).toBe(400);
  });
});

describe("검증", () => {
  it("빈 본문·4,001자는 INVALID_TASK_COMMENT, 4,000자(이모지는 한 글자)는 통과", async () => {
    expect(failureOf(await post("   "))).toEqual([400, "INVALID_TASK_COMMENT"]);
    expect(failureOf(await post("가".repeat(4001)))).toEqual([400, "INVALID_TASK_COMMENT"]);
    expect(failureOf(await post(123))).toEqual([400, "INVALID_TASK_COMMENT"]);
    expect((await post("😀".repeat(4000))).ok).toBe(true);
  });

  it("멘션은 활성 프로젝트 멤버만 20명까지. 아니면 INVALID_TASK_MENTION", async () => {
    const MENTION = [400, "INVALID_TASK_MENTION"];
    expect(failureOf(await post("비멤버", [user("u9")]))).toEqual(MENTION);
    expect(failureOf(await post("없는 사람", [99999]))).toEqual(MENTION);
    expect(failureOf(await post("0", [0]))).toEqual(MENTION);
    expect(failureOf(await post("음수", [-1]))).toEqual(MENTION);
    expect(failureOf(await post("21명", Array.from({ length: 21 }, (_, i) => i + 1)))).toEqual(MENTION);
    state = { ...state, users: state.users.map((u) => (u.id === "u3" ? { ...u, active: false } : u)) };
    expect(failureOf(await post("비활성", [user("u3")]))).toEqual(MENTION);
    expect(state.comments).toHaveLength(0);
  });
});

describe("수정·삭제", () => {
  it("새로 멘션된 사람에게만 알림이 가고 수정 시각이 바뀐다. 같은 값이면 그대로", async () => {
    const created = valueOf(await post("처음", [user("u1")]));
    const same = valueOf(await patch(created.id, "처음", [user("u1")]));
    expect(same.updatedAt).toBe(created.updatedAt);
    const changed = valueOf(await patch(created.id, "고침", [user("u1"), user("u3")]));
    expect(changed).toMatchObject({ content: "고침", mentionUserIds: [user("u1"), user("u3")] });
    expect(mentionsFor("u1")).toHaveLength(1);
    expect(mentionsFor("u3")).toHaveLength(1);
  });

  it("작성자가 아니면 TASK_COMMENT_FORBIDDEN, 없는 코멘트는 TASK_COMMENT_NOT_FOUND", async () => {
    const created = valueOf(await post("u2의 코멘트"));
    as("u1");
    expect(failureOf(await patch(created.id, "남의 것"))).toEqual([403, "TASK_COMMENT_FORBIDDEN"]);
    expect(failureOf(await apiRequest({ method: "DELETE", path: `${base()}/${created.id}` }))).toEqual([403, "TASK_COMMENT_FORBIDDEN"]);
    as("u2");
    expect(failureOf(await patch(999999, "없음"))).toEqual([404, "TASK_COMMENT_NOT_FOUND"]);
  });

  it("작성자가 지우면 목록에서 빠지고, 다시 지우면 404", async () => {
    const created = valueOf(await post("지울 것"));
    expect((await apiRequest({ method: "DELETE", path: `${base()}/${created.id}` })).ok).toBe(true);
    expect(valueOf(await list()).items).toHaveLength(0);
    expect(failureOf(await apiRequest({ method: "DELETE", path: `${base()}/${created.id}` }))).toEqual([404, "TASK_COMMENT_NOT_FOUND"]);
  });
});

describe("권한", () => {
  it("멤버가 아니면 쓸 수 없다", async () => {
    as("u9");
    const result = await post("비멤버");
    expect(result.ok).toBe(false);
    expect(failureOf(result)?.[0]).toBe(403);
    expect(state.comments).toHaveLength(0);
  });

  it("코멘트 작성이 본인 범위인 개발자는 담당 업무에만 쓰고, 없음이면 담당 업무에도 못 쓴다", async () => {
    const grant = async (scope: "own" | "none") => {
      as("u1");
      expect((await updateActionPermissions({ projectId: 1, changes: [{ actor: "dev", action: "commentWrite", scope }] })).ok).toBe(true);
    };
    const other = state.tasks.find((t) => t.projectId === "p1" && !t.personal && !(t.assigneeIds ?? [t.assigneeId]).includes("u2"));
    if (!other) throw new Error("시드 업무 없음");
    await grant("own");
    as("u2");
    expect((await post("담당 업무")).ok).toBe(true);
    const otherPath = `/projects/1/tasks/${toDemoNumber("task", other.id)}/comments`;
    expect(failureOf(await apiRequest({ method: "POST", path: otherPath, body: { content: "담당 아님", mentionUserIds: [] } }))).toEqual([403, "PROJECT_ACTION_FORBIDDEN"]);
    await grant("none");
    as("u2");
    expect(failureOf(await post("없음"))).toEqual([403, "PROJECT_ACTION_FORBIDDEN"]);
  });
});
