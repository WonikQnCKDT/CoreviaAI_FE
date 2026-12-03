import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteProjectFile, fetchProjectFiles, uploadProjectFile } from "@/features/file/api/projectFileApi";
import { updateActionPermissions, type ActionPermissionChange } from "@/features/project/api/actionPermissionApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 API의 행위 권한 게이트(NFR-05, BE PR #82·#85와 같은 순서·오류 코드).
 * p1: PM u1, 개발 u2·u5, QA u3, 현업 u4. u9 비멤버, u11 경영진.
 */
const P1 = 1;
let state: DemoState;
let disconnect: () => void;

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const patchP1 = (patch: (project: Project) => Partial<Project>) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch(p) } : p)) };
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.code ?? result.failure.message] : null);
const FORBIDDEN = [403, "PROJECT_ACTION_FORBIDDEN"];
const DISABLED = [404, "FEATURE_DISABLED"];

/** PM이 권한 표를 바꾼 뒤 다시 원래 사용자로 */
const grant = async (...changes: ActionPermissionChange[]) => {
  const me = state.currentUserId;
  as("u1");
  expect((await updateActionPermissions({ projectId: P1, changes })).ok).toBe(true);
  as(me);
};

const taskOf = (predicate: (assignees: string[]) => boolean) => {
  const found = state.tasks.find(
    (t) => t.projectId === "p1" && !t.personal && !state.tasks.some((c) => c.parentId === t.id) && predicate(t.assigneeIds ?? (t.assigneeId ? [t.assigneeId] : [])),
  );
  if (!found) throw new Error("시드 업무 없음");
  return toDemoNumber("task", found.id);
};
const call = (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body: unknown = {}) => apiRequest({ method, path: `/projects/1${path}`, body });

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  const saved = new Map<string, string>();
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      now: () => new Date("2026-12-04T03:00:00Z"),
      actor: () => ({ userId: 1, name: "김서연" }),
    }),
  );
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("막히는 순서와 오류 코드", () => {
  /** 내용이 틀린 본문이어도 권한이 먼저 걸린다 */
  const writes = (): [string, Promise<ApiResult<unknown>>][] => {
    const task = taskOf((ids) => ids.includes("u2"));
    return [
      ["작업 등록", call("POST", "/wbs/tasks")],
      ["작업 수정", call("PATCH", `/wbs/tasks/${task}`)],
      ["작업 삭제", call("DELETE", `/wbs/tasks/${task}`)],
      ["작업 이동", call("PUT", `/wbs/tasks/${task}/position`, { index: 0, version: 0, parentTaskId: null })],
      ["선행 작업", call("PUT", `/wbs/tasks/${task}/predecessors`)],
      ["진척률", call("PATCH", `/tasks/${task}/progress`)],
      ["업무 속성", call("PATCH", `/tasks/${task}`)],
      ["카드 이동", call("PUT", `/board/cards/${task}/column`)],
      ["컬럼 추가", call("POST", "/board/columns")],
      ["마일스톤 등록", call("POST", "/wbs/milestones")],
    ];
  };

  it.each([["비멤버", "u9"], ["경영진", "u11"]])("%s는 모든 변경이 PROJECT_ACTION_FORBIDDEN", async (_, userId) => {
    as(userId);
    for (const [name, result] of writes()) expect(failureOf(await result), name).toEqual(FORBIDDEN);
    // 파일은 멤버 여부를 먼저 본다(BE ProjectFileService.requireAccess)
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: new File(["내용"], "a.txt") }))?.[0]).toBe(403);
  });

  it("경영진은 프로젝트 PM 역할을 맡고 있어도 막힌다", async () => {
    patchP1((p) => ({ members: [...p.members, { userId: "u11", role: "pm" }] }));
    as("u11");
    expect(failureOf(await call("POST", "/wbs/tasks"))).toEqual(FORBIDDEN);
  });

  it("권한이 없음인 역할(현업 담당자)은 담당이어도 막히고, 꺼진 기능은 권한보다 먼저 404", async () => {
    as("u4");
    expect(failureOf(await call("POST", "/wbs/tasks"))).toEqual(FORBIDDEN);
    patchP1(() => ({ features: ["kanban"] }));
    const task = taskOf((ids) => ids.includes("u2"));
    expect(failureOf(await call("PATCH", `/tasks/${task}`))).toEqual(DISABLED);
    as("u1");
    expect(failureOf(await call("PATCH", `/tasks/${task}`))).toEqual(DISABLED);
  });
});

describe("권한 표를 바꾸면 바로 따른다", () => {
  it("본인은 담당 업무만, 전체로 올리면 남의 업무도, 없음으로 낮추면 담당 업무도 막힌다", async () => {
    as("u2");
    const mine = taskOf((ids) => ids.includes("u2"));
    const others = taskOf((ids) => !ids.includes("u2"));
    // 권한을 통과하면 내용이 비어 400이 난다
    expect(failureOf(await call("PATCH", `/tasks/${mine}`))?.[0]).toBe(400);
    expect(failureOf(await call("PATCH", `/tasks/${others}`))).toEqual([403, DEMO_TEXT.assigneeOnly]);
    await grant({ actor: "dev", action: "taskEdit", scope: "all" });
    expect(failureOf(await call("PATCH", `/tasks/${others}`))?.[0]).toBe(400);
    await grant({ actor: "dev", action: "taskEdit", scope: "none" });
    expect(failureOf(await call("PATCH", `/tasks/${mine}`))).toEqual(FORBIDDEN);
    // 다른 행위는 그대로다
    expect(failureOf(await call("PUT", `/board/cards/${mine}/column`))?.[0]).toBe(400);
  });

  it("역할이 여러 개면 가장 넓은 권한을 쓴다", async () => {
    await grant({ actor: "qa", action: "kanbanMove", scope: "all" }, { actor: "dev", action: "kanbanMove", scope: "none" });
    as("u2");
    const others = taskOf((ids) => !ids.includes("u2"));
    expect(failureOf(await call("PUT", `/board/cards/${others}/column`))).toEqual(FORBIDDEN);
    patchP1((p) => ({ members: p.members.map((m) => (m.userId === "u2" ? { ...m, roles: ["dev", "qa"] } : m)) }));
    expect(failureOf(await call("PUT", `/board/cards/${others}/column`))?.[0]).toBe(400);
  });

  it("전체여도 최상위 작업 등록·이동·삭제·마일스톤·컬럼은 PM만", async () => {
    await grant(
      { actor: "dev", action: "wbsEdit", scope: "all" },
      { actor: "dev", action: "milestoneEdit", scope: "all" },
      { actor: "dev", action: "kanbanMove", scope: "all" },
    );
    as("u2");
    const task = taskOf((ids) => ids.includes("u2"));
    const pmOnly = [403, DEMO_TEXT.pmOnly];
    expect(failureOf(await call("DELETE", `/wbs/tasks/${task}`))).toEqual(pmOnly);
    expect(failureOf(await call("PUT", `/wbs/tasks/${task}/position`, { index: 0, version: 0, parentTaskId: null }))).toEqual(pmOnly);
    expect(failureOf(await call("POST", "/wbs/milestones"))).toEqual(pmOnly);
    expect(failureOf(await call("POST", "/board/columns"))).toEqual(pmOnly);
  });

  it("회의록·파일: 없음이면 쓰기만 막히고 조회는 된다. 비멤버의 회의록은 회의록 오류가 먼저다", async () => {
    await grant({ actor: "dev", action: "meetingEdit", scope: "none" }, { actor: "dev", action: "fileUpload", scope: "none" });
    as("u2");
    expect(failureOf(await call("POST", "/meetings"))).toEqual(FORBIDDEN);
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: new File(["내용"], "a.txt") }))).toEqual(FORBIDDEN);
    // 시드 파일 2는 u2가 올렸지만 업로드 권한이 없으면 지우지도 못한다
    expect(failureOf(await deleteProjectFile({ projectId: P1, fileId: 2 }))).toEqual(FORBIDDEN);
    expect((await fetchProjectFiles({ projectId: P1 })).ok).toBe(true);
    as("u9");
    expect(failureOf(await call("POST", "/meetings"))).toEqual([403, DEMO_TEXT.meetingWriteForbidden]);
  });

  it("업무일지로 진척률을 바꾸는 것도 업무 편집 권한이 필요하다", async () => {
    await grant({ actor: "dev", action: "taskEdit", scope: "none" });
    as("u2");
    const result = await apiRequest({
      method: "PUT",
      path: `/me/worklogs/2026-12-04/tasks/${taskOf((ids) => ids.includes("u2"))}`,
      body: { projectId: P1, content: "정리", progress: 50, spentMinutes: 30, completed: false, taskVersion: 0, version: 0 },
    });
    expect(failureOf(result)).toEqual(FORBIDDEN);
  });

  it("프로젝트를 만들 때 고른 권한도 따른다", async () => {
    patchP1(() => ({ initialActionScopes: { "DEVELOPER:KANBAN_MOVE": "NONE" } }));
    as("u2");
    expect(failureOf(await call("PUT", `/board/cards/${taskOf((ids) => ids.includes("u2"))}/column`))).toEqual(FORBIDDEN);
  });
});
