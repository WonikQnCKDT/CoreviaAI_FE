import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchActionPermissions, updateActionPermissions, type ActionPermission, type ActionPermissionChange } from "@/features/project/api/actionPermissionApi";
import { fetchProjectDetail } from "@/features/project/api/projectApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { createInitialState } from "@/stores/DemoStore";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/** 데모 행위 권한 API (FR-PRJ-15). p1: PM u1, 개발 u2. u11 경영진, u13 시스템 관리자. 기본값·규칙은 BE와 같다. */

const STORAGE_KEY = "coreviaai-demo-api-project-v1";
const P1 = 1;

let saved: Map<string, string>;
let state: DemoState;
let disconnect: () => void;

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const patchP1 = (patch: Partial<Project>) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch } : p)) };
};
const must = function <T>(result: ApiResult<T>): T {
  if (result.ok === false) throw new Error(`요청 실패: ${JSON.stringify(result.failure)}`);
  return result.data;
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? { status: result.failure.status, message: result.failure.message } : null);
const read = async () => must(await fetchActionPermissions({ projectId: P1 }));
const scopeOf = (rows: ActionPermission[], actor: ActionPermission["actor"], action: ActionPermission["action"]) =>
  rows.find((row) => row.actor === actor && row.action === action)?.scope;
const update = (...changes: ActionPermissionChange[]) => updateActionPermissions({ projectId: P1, changes });

beforeEach(() => {
  resetDemoIds();
  saved = new Map();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      now: () => new Date("2026-12-03T03:00:00Z"),
      actor: () => ({ userId: 1, name: "김서연" }),
    }),
  );
});

afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("조회", () => {
  it("6액터 × 17작업의 기본값을 준다", async () => {
    const rows = await read();
    expect(rows).toHaveLength(102);
    expect(scopeOf(rows, "pm", "wbsEdit")).toBe("all");
    expect(scopeOf(rows, "pm", "deliverableReview")).toBe("none");
    expect(scopeOf(rows, "dev", "memberManage")).toBe("none");
    expect((["biz", "dev", "qa"] as const).map((actor) => scopeOf(rows, actor, "issueWorkflow"))).toEqual(["none", "own", "all"]);
    expect((["biz", "dev", "qa"] as const).map((actor) => scopeOf(rows, actor, "deliverableReview"))).toEqual(["all", "none", "all"]);
    expect(rows.filter(({ actor }) => actor === "deptStaff").every(({ scope }) => scope === "none")).toBe(true);
  });

  it("PM이 아닌 멤버·경영진도 볼 수 있고, 시스템 관리자는 404", async () => {
    as("u2");
    expect(await read()).toHaveLength(102);
    as("u11");
    expect(await read()).toHaveLength(102);
    as("u13");
    expect(failureOf(await fetchActionPermissions({ projectId: P1 }))?.status).toBe(404);
  });

  it("저장값이 깨졌거나 이 값이 없던 예전 데이터면 기본값으로 보여 준다", async () => {
    const meta = { versions: {}, departmentIds: {}, updatedAt: {}, memberHistories: [], settingHistories: [], seq: 0 };
    saved.set(STORAGE_KEY, JSON.stringify(meta));
    expect(scopeOf(await read(), "dev", "wbsEdit")).toBe("own");
    saved.set(STORAGE_KEY, JSON.stringify({ ...meta, actionScopes: { p1: { "DEVELOPER:WBS_EDIT": "TEAM" } } }));
    expect(scopeOf(await read(), "dev", "wbsEdit")).toBe("own");
    saved.set(STORAGE_KEY, JSON.stringify({ ...meta, actionScopes: [] }));
    expect(must(await update({ actor: "dev", action: "wbsEdit", scope: "all" }))).toHaveLength(102);
  });
});

describe("변경", () => {
  it("여러 칸을 한 번에 저장하고 다시 읽어도 남으며 프로젝트 version이 1 오른다", async () => {
    const rows = must(await update({ actor: "dev", action: "wbsEdit", scope: "all" }, { actor: "qa", action: "boardPost", scope: "none" }));
    expect(scopeOf(rows, "dev", "wbsEdit")).toBe("all");
    expect(scopeOf(await read(), "qa", "boardPost")).toBe("none");
    expect(must(await fetchProjectDetail({ projectId: P1 })).version).toBe(1);
    // 같은 값을 다시 보내면 바뀌는 것이 없다
    must(await update({ actor: "dev", action: "wbsEdit", scope: "all" }));
    expect(must(await fetchProjectDetail({ projectId: P1 })).version).toBe(1);
  });

  it("PM이 아니면 403", async () => {
    as("u2");
    expect(failureOf(await update({ actor: "dev", action: "wbsEdit", scope: "all" }))?.status).toBe(403);
  });

  it.each<[string, ActionPermissionChange, string]>([
    ["PM 필수 권한 낮추기", { actor: "pm", action: "wbsEdit", scope: "own" }, DEMO_TEXT.pmRequiredPermissionLocked],
    ["PM 전용 작업을 다른 역할에 주기", { actor: "dev", action: "memberManage", scope: "own" }, DEMO_TEXT.pmOnlyPermission],
    ["PM에게 산출물 승인 주기", { actor: "pm", action: "deliverableReview", scope: "all" }, DEMO_TEXT.pmCannotReviewDeliverable],
    ["지정하지 않은 액터", { actor: "deptStaff", action: "wbsEdit", scope: "own" }, DEMO_TEXT.actorNotAvailable],
  ])("%s는 400이고 같은 요청의 다른 칸도 바꾸지 않는다", async (_name, change, message) => {
    expect(failureOf(await update({ actor: "dev", action: "wbsEdit", scope: "all" }, change))).toEqual({ status: 400, message });
    expect(scopeOf(await read(), "dev", "wbsEdit")).toBe("own");
  });

  it("꺼진 기능의 권한은 400", async () => {
    patchP1({ features: ["wbs"] });
    expect(failureOf(await update({ actor: "dev", action: "issueEdit", scope: "all" }))).toEqual({ status: 400, message: DEMO_TEXT.actionFeatureDisabled });
  });

  it("같은 칸을 두 번 보내면 400", async () => {
    const change = { actor: "dev", action: "wbsEdit", scope: "all" } as const;
    expect(failureOf(await update(change, change))).toEqual({ status: 400, message: DEMO_TEXT.duplicateActionPermission });
  });

  it.each<[string, unknown]>([
    ["빈 목록", { changes: [] }],
    ["목록 없음", {}],
    ["null 항목", { changes: [null] }],
    ["모르는 행위", { changes: [{ actor: "QA", action: "DELETE_ALL", scope: "ALL" }] }],
    ["모르는 범위", { changes: [{ actor: "QA", action: "WBS_EDIT", scope: "TEAM" }] }],
  ])("%s 요청은 400", async (_name, body) => {
    expect(failureOf(await apiRequest({ method: "PATCH", path: "/projects/1/action-permissions", body }))?.status).toBe(400);
  });
});
