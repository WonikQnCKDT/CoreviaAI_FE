import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assignedTasksOf,
  changeProjectMemberRole,
  completeProject,
  fetchAllProjectMembers,
  fetchCreationOptions,
  fetchMemberHistories,
  fetchProjectDetail,
  fetchProjectPhases,
  fetchProjectSettingHistories,
  fetchRiskOverloads,
  inviteProjectMembers,
  removeProjectMember,
  reopenProject,
  updateProjectSettings,
} from "@/features/project/api/projectApi";
import { fetchActionPermissions, updateActionPermissions } from "@/features/project/api/actionPermissionApi";
import { fetchDepartments, searchUsers } from "@/features/project/api/directoryApi";
import { defaultActionPermissions } from "@/features/project/utils/actionPermissionDefaults";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 프로젝트 설정·멤버 API — 03 명세(상세·설정·멤버·이력·인력 편중), 일반 사용자 디렉터리. 게이트 승인 역할은 QA.
 * 시드 p1: PM u1, 현업 u4, 개발 u2·u5·u8, QA u3. p1 기간 2026-09-11 ~ 2027-02-23, 업무 있음. u9는 p1 멤버 아님, u11 경영진, u13 시스템 관리자.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;

const P1 = 1;
const user = (id: string) => toDemoNumber("user", id);
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const p1 = () => state.projects.find((p) => p.id === "p1")!;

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
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-17T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("03 상세·생성 선택지·디렉터리", () => {
  it("상세는 명세 형식(PM 목록·액터·기능·주관 부서·version)으로 주고, 시스템 관리자는 404", async () => {
    const detail = must(await fetchProjectDetail({ projectId: P1 }));
    expect(detail).toMatchObject({ id: P1, methodology: "waterfall", visibility: "company", version: 0 });
    expect(detail.pms.map((p) => p.id)).toEqual([user("u1")]);
    expect(detail.actors).toEqual(["pm", "biz", "dev", "qa"]);
    expect(detail.departments.length).toBeGreaterThan(0);
    expect(detail.features).not.toContain("git");
    as("u13");
    expect(statusOf(await fetchProjectDetail({ projectId: P1 }))).toBe(404);
  });

  it("생성 선택지는 GIT·애자일·제조 부서를 고를 수 없고, 산출물은 단계가 필요하다", async () => {
    const options = must(await fetchCreationOptions());
    expect(options.features.find((f) => f.value === "git")?.enabled).toBe(false);
    expect(options.features.find((f) => f.value === "deliverable")?.requiresPhases).toBe(true);
    expect(options.methodologies.find((m) => m.value === "agile")?.enabled).toBe(false);
  });

  it("부서 목록은 활성 부서만, 사용자 검색은 활성 일반 사용자(본인·경영진·관리자 제외) 이름 부분 일치", async () => {
    const departments = must(await fetchDepartments());
    expect(departments.some((d) => d.name === "구 운영지원팀")).toBe(false);
    const found = must(await searchUsers({ keyword: "김서" }));
    expect(found).toEqual([]);
    const others = must(await searchUsers({ keyword: "정민" }));
    expect(others.map((u) => u.name)).toEqual(["정민재"]);
    expect(must(await searchUsers({ keyword: "장민" }))).toEqual([]);
  });
});

describe("03 멤버 초대·역할 변경·제외", () => {
  it("PM이 일반 사용자를 지정한 액터로 초대하고 이력을 남긴다. 이미 멤버면 409, 경영진·지정하지 않은 액터는 400", async () => {
    const invited = must(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: ["qa"] }] }));
    expect(invited).toEqual([{ userId: user("u9"), name: "서지혜", actor: "qa", actors: ["qa"], assignedTaskCount: 0 }]);
    expect(statusOf(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: ["dev"] }] }))).toBe(409);
    expect(statusOf(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u11"), actors: ["dev"] }] }))).toBe(400);
    const histories = must(await fetchMemberHistories({ projectId: P1 }));
    expect(histories.items[0]).toMatchObject({ userId: user("u9"), changeType: "invited", afterActor: "qa" });
  });

  it("PM이 아니면 변경은 403", async () => {
    as("u2");
    expect(statusOf(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: ["qa"] }] }))).toBe(403);
    expect(statusOf(await changeProjectMemberRole({ projectId: P1, userId: user("u5"), actors: ["qa"] }))).toBe(403);
  });

  it("PM 추가·해제(위임): 상대를 PM으로 올린 뒤 나를 해제하면 대표 PM이 바뀌고, 마지막 PM 해제는 409", async () => {
    expect(statusOf(await changeProjectMemberRole({ projectId: P1, userId: user("u1"), actors: ["dev"] }))).toBe(409);
    expect(must(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: ["pm"] }))?.actor).toBe("pm");
    expect(must(await changeProjectMemberRole({ projectId: P1, userId: user("u1"), actors: ["biz"] }))?.actor).toBe("biz");
    expect(p1().pmId).toBe("u2");
    const members = must(await fetchAllProjectMembers({ projectId: P1 }));
    expect(members.filter((m) => m.actor === "pm").map((m) => m.userId)).toEqual([user("u2")]);
    const types = must(await fetchMemberHistories({ projectId: P1 })).items.map((h) => h.changeType);
    expect(types.slice(0, 2)).toEqual(["pmReleased", "pmAdded"]);
  });

  it("복수 역할: 대표 역할은 서버 순서로 정하고 다시 조회해도 남는다. 같은 묶음은 이력을 남기지 않는다", async () => {
    const changed = must(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: ["qa", "dev"] }));
    expect(changed).toMatchObject({ actor: "dev", actors: ["dev", "qa"] });
    const listed = must(await fetchAllProjectMembers({ projectId: P1 })).find((m) => m.userId === user("u2"));
    expect(listed).toMatchObject({ actor: "dev", actors: ["dev", "qa"] });
    const count = must(await fetchMemberHistories({ projectId: P1 })).items.length;
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: ["dev", "qa"] }));
    const histories = must(await fetchMemberHistories({ projectId: P1 })).items;
    expect(histories).toHaveLength(count);
    expect(histories[0]).toMatchObject({ changeType: "roleChanged", beforeActor: "dev", afterActor: "dev" });
  });

  it("마지막 PM도 PM을 유지하면 다른 역할을 함께 맡을 수 있고, PM을 빼면 409", async () => {
    expect(must(await changeProjectMemberRole({ projectId: P1, userId: user("u1"), actors: ["pm", "dev"] }))).toMatchObject({ actor: "pm", actors: ["pm", "dev"] });
    expect(p1().pmId).toBe("u1");
    expect(statusOf(await changeProjectMemberRole({ projectId: P1, userId: user("u1"), actors: ["dev"] }))).toBe(409);
  });

  it("역할이 비었거나 PM으로 초대하면 400이고 아무도 추가하지 않는다", async () => {
    const before = p1().members.length;
    expect(statusOf(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: [] }))).toBe(400);
    expect(statusOf(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: [] }] }))).toBe(400);
    expect(statusOf(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: ["dev", "pm"] }] }))).toBe(400);
    expect(p1().members).toHaveLength(before);
  });

  it("함께 맡은 역할도 쓰는 중이면 프로젝트 액터에서 뺄 수 없다(409)", async () => {
    // 승인 역할(QA)은 멤버가 없어도 뺄 수 없으므로 먼저 현업 담당자로 바꾼다
    must(await updateProjectSettings({ projectId: P1, input: { version: 0, gateApprover: { actor: "biz" } } }));
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u3"), actors: ["dev"] }));
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: ["dev", "qa"] }));
    const { version } = must(await fetchProjectDetail({ projectId: P1 }));
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version, actors: ["pm", "biz", "dev"] } }))).toBe(409);
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u2"), actors: ["dev"] }));
    must(await updateProjectSettings({ projectId: P1, input: { version, actors: ["pm", "biz", "dev"] } }));
    expect(p1().actors).toEqual(["pm", "biz", "dev"]);
  });

  it("게이트 승인 역할은 멤버가 없어도 프로젝트 액터에서 뺄 수 없다(409)", async () => {
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u3"), actors: ["dev"] }));
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, actors: ["pm", "biz", "dev"] } }))).toBe(409);
  });

  it("미완료 담당 업무가 있으면 제외를 409와 재배정할 업무 목록으로 거부하고, 없으면 제외한다", async () => {
    const blocked = await removeProjectMember({ projectId: P1, userId: user("u2") });
    expect(statusOf(blocked)).toBe(409);
    if (blocked.ok === false) expect(assignedTasksOf(blocked.failure).length).toBeGreaterThan(0);
    must(await inviteProjectMembers({ projectId: P1, members: [{ userId: user("u9"), actors: ["qa"] }] }));
    must(await removeProjectMember({ projectId: P1, userId: user("u9") }));
    expect(p1().members.some((m) => m.userId === "u9")).toBe(false);
    expect(statusOf(await removeProjectMember({ projectId: P1, userId: user("u9") }))).toBe(404);
  });
});

describe("03 설정 변경 (FR-PRJ-14)", () => {
  it("생성 후에도 기능을 바꾸고 바뀐 구역마다 이력을 남긴다. 낡은 version은 409, 같은 목록은 그대로", async () => {
    const before = must(await fetchProjectDetail({ projectId: P1 }));
    const detail = must(await updateProjectSettings({
      projectId: P1,
      input: { version: 0, features: ["wbs", "kanban", "meeting"], basicInfo: { startDate: "2026-08-03", endDate: "2026-12-31", departmentIds: [4], visibility: "members" } },
    }));
    expect(detail).toMatchObject({ version: 1, visibility: "members", endDate: "2026-12-31", features: ["wbs", "kanban", "meeting"] });
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs"] } }))).toBe(409);
    expect(must(await updateProjectSettings({ projectId: P1, input: { version: 1, features: ["meeting", "wbs", "kanban"] } })).version).toBe(1);
    const histories = must(await fetchProjectSettingHistories({ projectId: P1 })).items;
    expect(histories.map((h) => h.changeType).sort()).toEqual(["basicInfo", "features"]);
    expect(histories.find((h) => h.changeType === "features")).toMatchObject({ before: { features: before.features }, after: { features: ["wbs", "kanban", "meeting"] } });
  });

  it("기능을 모두 껐다(빈 목록) 다시 켜도 업무·산출물·역할별 권한이 그대로 남는다", async () => {
    const { features } = must(await fetchProjectDetail({ projectId: P1 }));
    must(await updateActionPermissions({ projectId: P1, changes: [{ actor: "dev", action: "wbsEdit", scope: "all" }] }));
    const kept = { tasks: state.tasks, deliverables: state.deliverables, issues: state.issues, permissions: must(await fetchActionPermissions({ projectId: P1 })) };
    const off = must(await updateProjectSettings({ projectId: P1, input: { version: 1, features: [] } }));
    expect(off.features).toEqual([]);
    must(await updateProjectSettings({ projectId: P1, input: { version: off.version, features } }));
    expect({ tasks: state.tasks, deliverables: state.deliverables, issues: state.issues, permissions: must(await fetchActionPermissions({ projectId: P1 })) }).toEqual(kept);
  });

  it("고를 수 없는 기능(Git, 단계 없는 산출물)은 400, PM이 아니면 403이고 아무것도 바꾸지 않는다", async () => {
    const before = state.projects;
    const denied = await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs", "git"] } });
    expect(denied).toMatchObject({ ok: false, failure: { status: 400, code: "FEATURE_NOT_AVAILABLE" } });
    as("u2");
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs"] } }))).toBe(403);
    as("u1");
    expect(state.projects).toBe(before);

    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, method: "none", features: ["wbs"] } : p)) };
    expect(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs", "deliverable"] } })).toMatchObject({ ok: false, failure: { status: 400, code: "FEATURE_NOT_AVAILABLE" } });
    expect(p1().features).toEqual(["wbs"]);
  });

  it("산출물을 끄면서 승인 역할을 바꾸면 404로 함께 되돌리고, 켜면서 바꾸면 함께 저장한다", async () => {
    const denied = await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs"], gateApprover: { actor: "biz" } } });
    expect(denied).toMatchObject({ ok: false, failure: { status: 404, code: "FEATURE_DISABLED" } });
    expect(must(await fetchProjectDetail({ projectId: P1 }))).toMatchObject({ version: 0, features: expect.arrayContaining(["deliverable"]) });

    must(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs"] } }));
    must(await updateProjectSettings({ projectId: P1, input: { version: 1, features: ["wbs", "deliverable"], gateApprover: { actor: "biz" } } }));
    expect(p1()).toMatchObject({ features: ["wbs", "deliverable"], gateApproverRole: "biz" });
  });

  it("업무가 있으면 운영 방식 변경 409, 멤버가 있는 액터 해제 409, 시작일 > 종료일 400, GIT·PM 없는 액터 400", async () => {
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, methodology: "none" } }))).toBe(409);
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, actors: ["pm", "dev", "qa"] } }))).toBe(409);
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, basicInfo: { startDate: "2026-12-01", endDate: "2026-11-01", departmentIds: [], visibility: "company" } } }))).toBe(400);
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["git"] } }))).toBe(400);
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, actors: ["dev", "qa", "biz"] } }))).toBe(400);
  });

  it("게이트 승인 역할: 모든 단계에 적용하고 이력을 남긴다. 같은 값이면 이력이 없다", async () => {
    must(await updateProjectSettings({ projectId: P1, input: { version: 0, gateApprover: { actor: "qa" } } }));
    expect(must(await fetchProjectSettingHistories({ projectId: P1 })).items).toEqual([]);
    const { version } = must(await fetchProjectDetail({ projectId: P1 }));
    must(await updateProjectSettings({ projectId: P1, input: { version, gateApprover: { actor: "biz" } } }));
    expect(must(await fetchProjectPhases({ projectId: P1 })).map(({ gateApproverActor }) => gateApproverActor)).toEqual(["biz", "biz", "biz", "biz", "biz"]);
    expect(must(await fetchProjectSettingHistories({ projectId: P1 })).items).toMatchObject([{ changeType: "gateApprover", before: { gateApproverActor: "qa" }, after: { gateApproverActor: "biz" } }]);
  });

  it("PM과 산출물 승인 권한이 '전체'가 아닌 역할은 승인 역할이 될 수 없고(400), 권한을 열면 된다", async () => {
    const setApprover = (version: number, actor: "pm" | "dev") => updateProjectSettings({ projectId: P1, input: { version, gateApprover: { actor } } });
    expect(await setApprover(0, "pm")).toMatchObject({ ok: false, failure: { status: 400, code: "GATE_APPROVER_CANNOT_BE_PM" } });
    expect(await setApprover(0, "dev")).toMatchObject({ ok: false, failure: { status: 400, code: "ACTOR_NOT_AVAILABLE" } });
    must(await updateActionPermissions({ projectId: P1, changes: [{ actor: "dev", action: "deliverableReview", scope: "all" }] }));
    must(await setApprover(must(await fetchProjectDetail({ projectId: P1 })).version, "dev"));
    expect(p1().gateApproverRole).toBe("dev");
  });

  it("승인 역할의 산출물 승인 권한은 낮출 수 없다(400)", async () => {
    const lower = (actor: "qa" | "biz") => updateActionPermissions({ projectId: P1, changes: [{ actor, action: "deliverableReview", scope: "none" }] });
    expect(await lower("qa")).toMatchObject({ ok: false, failure: { status: 400, code: "GATE_APPROVER_REQUIRED" } });
    expect((await lower("biz")).ok).toBe(true);
  });

  it("PM이 아니면 403", async () => {
    as("u3");
    expect(statusOf(await updateProjectSettings({ projectId: P1, input: { version: 0, features: ["wbs"] } }))).toBe(403);
  });
});

describe("생성할 때 고른 역할별 권한", () => {
  const scopeOf = async (action: "wbsEdit" | "taskEdit") =>
    must(await fetchActionPermissions({ projectId: P1 })).find((item) => item.actor === "dev" && item.action === action)?.scope;

  it("저장한 적이 없으면 생성 때 값을 쓰고, 멤버·설정에서 바꿔도 나머지 칸은 그대로다", async () => {
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, initialActionScopes: { "DEVELOPER:WBS_EDIT": "ALL" } } : p)) };
    expect(await scopeOf("wbsEdit")).toBe("all");
    expect(await scopeOf("taskEdit")).toBe("own");
    must(await updateActionPermissions({ projectId: P1, changes: [{ actor: "dev", action: "taskEdit", scope: "none" }] }));
    expect(await scopeOf("wbsEdit")).toBe("all");
    expect(await scopeOf("taskEdit")).toBe("none");
  });

  it("생성 화면의 기본값은 만든 뒤 보이는 기본 권한과 같다", async () => {
    const shown = must(await fetchActionPermissions({ projectId: P1 }));
    const defaults = defaultActionPermissions();
    for (const item of shown) expect(defaults).toContainEqual(item);
    expect(new Set(shown.map(({ action }) => action))).toEqual(new Set(defaults.map(({ action }) => action)));
  });
});

describe("03 인력 편중 (FR-AIR-03, 120% 초과만)", () => {
  it("PM은 담당자 전원, 개발자는 본인만, 경영진은 부서 단위, 현업 담당자는 403", async () => {
    // u2에게 짧은 기간에 큰 공수를 몰아 편중을 만든다
    state = {
      ...state,
      tasks: state.tasks.map((t) => (t.id === "t1213" ? { ...t, estimate: 30, startDate: "2026-12-18", endDate: "2026-12-22", status: "todo" } : t)),
    };
    const pm = must(await fetchRiskOverloads({ projectId: P1 }));
    expect(pm.scope).toBe("assignees");
    expect(pm.assignees.some((a) => a.userId === user("u2") && a.allocationPercent > 120)).toBe(true);
    as("u5");
    expect(must(await fetchRiskOverloads({ projectId: P1 })).assignees.every((a) => a.userId === user("u5"))).toBe(true);
    as("u11");
    const exec = must(await fetchRiskOverloads({ projectId: P1 }));
    expect(exec.scope).toBe("departments");
    expect(exec.departments.reduce((sum, d) => sum + d.overloadedCount, 0)).toBeGreaterThan(0);
    as("u4");
    expect(statusOf(await fetchRiskOverloads({ projectId: P1 }))).toBe(403);
    // 현업 담당자가 QA도 맡으면 본인 편중을 볼 수 있다(권한은 합집합)
    as("u1");
    must(await changeProjectMemberRole({ projectId: P1, userId: user("u4"), actors: ["biz", "qa"] }));
    as("u4");
    expect(must(await fetchRiskOverloads({ projectId: P1 })).assignees.every((a) => a.userId === user("u4"))).toBe(true);
  });
});

describe("프로젝트 완료·다시 진행 (SCRUM-133)", () => {
  const p1Tasks = () => state.tasks.filter((t) => t.projectId === "p1");
  const finishAll = () => {
    state = { ...state, tasks: state.tasks.map((t) => (t.projectId === "p1" ? { ...t, status: "done", progress: 100 } : t)) };
  };
  const code = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { code?: string | null }).code ?? null);

  it("완료되지 않은 말단 업무가 하나라도 있으면 409 PROJECT_HAS_ACTIVE_TASKS이고 상태·version을 바꾸지 않는다", async () => {
    expect(p1Tasks().some((t) => t.status !== "done")).toBe(true);
    const result = await completeProject({ projectId: P1, version: 0 });
    expect(statusOf(result)).toBe(409);
    expect(code(result)).toBe("PROJECT_HAS_ACTIVE_TASKS");
    expect(p1().status).not.toBe("done");
    expect(must(await fetchProjectDetail({ projectId: P1 }))).toMatchObject({ status: "inProgress", version: 0 });
  });

  it("말단 업무가 모두 완료면 COMPLETED로 바꾸고 version을 올린다. 다시 진행하면 IN_PROGRESS로 돌아온다", async () => {
    finishAll();
    const completed = must(await completeProject({ projectId: P1, version: 0 }));
    expect(completed).toMatchObject({ status: "completed", version: 1 });
    expect(p1().status).toBe("done");
    const reopened = must(await reopenProject({ projectId: P1, version: 1 }));
    expect(reopened).toMatchObject({ status: "inProgress", version: 2 });
    expect(p1().status).not.toBe("done");
  });

  it("이미 그 상태면 version이 달라도 현재 상태를 그대로 돌려준다(멱등)", async () => {
    finishAll();
    must(await completeProject({ projectId: P1, version: 0 }));
    expect(must(await completeProject({ projectId: P1, version: 0 }))).toMatchObject({ status: "completed", version: 1 });
    must(await reopenProject({ projectId: P1, version: 1 }));
    expect(must(await reopenProject({ projectId: P1, version: 0 }))).toMatchObject({ status: "inProgress", version: 2 });
  });

  it("version이 다르면 409 동시 수정, PM이 아니면 403", async () => {
    finishAll();
    expect(statusOf(await completeProject({ projectId: P1, version: 5 }))).toBe(409);
    as("u2");
    expect(statusOf(await completeProject({ projectId: P1, version: 0 }))).toBe(403);
    as("u11");
    expect(statusOf(await completeProject({ projectId: P1, version: 0 }))).toBe(403);
    expect(p1().status).not.toBe("done");
  });

  it("상위 업무는 하위 업무로 판단한다: 상위가 미완료여도 말단이 모두 완료면 완료할 수 있다", async () => {
    finishAll();
    const parentId = p1Tasks().find((t) => p1Tasks().some((c) => c.parentId === t.id))?.id;
    expect(parentId).toBeDefined();
    state = { ...state, tasks: state.tasks.map((t) => (t.id === parentId ? { ...t, status: "progress" } : t)) };
    expect(must(await completeProject({ projectId: P1, version: 0 }))).toMatchObject({ status: "completed" });
  });

  it("보관된 프로젝트는 완료·다시 진행 모두 409 PROJECT_ARCHIVED_READ_ONLY이고 상태를 바꾸지 않는다", async () => {
    finishAll();
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, archivedAt: "2026-12-01T00:00:00Z" } : p)) };
    for (const result of [await completeProject({ projectId: P1, version: 0 }), await reopenProject({ projectId: P1, version: 0 })]) {
      expect(statusOf(result)).toBe(409);
      expect(code(result)).toBe("PROJECT_ARCHIVED_READ_ONLY");
    }
    expect(p1().status).not.toBe("done");
  });
});
