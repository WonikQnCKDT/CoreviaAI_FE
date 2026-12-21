import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyWbsDraft,
  createWbsTask,
  deleteWbsTask,
  fetchWbsTree,
  generateWbsDraft,
  moveWbsTask,
  updateTaskProgress,
  updateWbsTask,
  previewEffort,
  type ApplyDraftBody,
  type DraftTask,
  type WbsDraft,
  type WbsItem,
  type WbsTaskFields,
} from "@/features/wbs/api/wbsApi";
import { fetchTaskPredecessors, replaceTaskPredecessors } from "@/features/wbs/api/dependencyApi";
import { createMilestone, deleteMilestone, fetchMilestones, replaceMilestoneTasks } from "@/features/wbs/api/milestoneApi";
import { createBoardColumn, deleteBoardColumn, fetchBoard, fetchTaskDetail, fetchTaskHistories, moveBoardCard } from "@/features/board/api/boardApi";
import { fetchProjectPhases } from "@/features/project/api/projectApi";
import { createNote } from "@/features/note/api/noteApi";
import { createProjectNote } from "@/features/note/api/projectNoteApi";
import { listCompanyNotes, searchHub } from "@/features/knowledge/api/knowledgeHubApi";
import { createDemoApi } from "@/mocks/demoApi";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";
import { toStageKeys } from "@/utils/stages";

const TEST_REQUEST_ID = "5c1e1f0a-0000-4000-8000-000000000001";

/**
 * 데모 WBS·칸반·업무 상세 API — 04·05 명세 규칙(담당자 여러 명은 2026-11-30 결정).
 * 화면이 쓰는 API 함수를 그대로 불러 응답이 화면 변환과 맞는지도 확인한다.
 * 시드 p1(사내 업무포털 고도화): PM u1, 개발 u2·u5·u8, QA u3, 현업 u4. p3은 멤버 공개(u5는 멤버 아님).
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;
let now: Date;

const P1 = 1;
const P3 = 3;
const PHASE_ANALYSIS = 101;
const PHASE_DEV = 103;
const user = (id: string) => toDemoNumber("user", id);
const task = (id: string) => toDemoNumber("task", id);
/** 데모 API는 데모 저장소의 로그인 사용자(currentUserId)로 권한을 판정한다 */
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const flatten = (items: WbsItem[]): WbsItem[] => items.flatMap((i) => [i, ...flatten(i.subtasks)]);
const find = (items: WbsItem[], id: number) => flatten(items).find((i) => i.id === id);
const fields = (overrides: Partial<WbsTaskFields> = {}): WbsTaskFields => ({
  name: "신규 작업",
  description: "",
  assigneeUserId: null,
  assigneeUserIds: [],
  startDate: "2026-11-09",
  endDate: "2026-11-13",
  estimatedHours: null,
  hoursChanged: false,
  ...overrides,
});

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  now = new Date("2026-11-08T03:00:00Z");
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => now, actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("04 WBS 조회·범위", () => {
  it("단계별 트리를 주고 하위작업 기간·진척률은 하위작업으로 산출한다", async () => {
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const parent = find(tree, task("t101"));
    expect(parent).toMatchObject({ phaseId: PHASE_ANALYSIS, scheduleDerived: true, startDate: "2026-09-18", endDate: "2026-10-13" });
    expect(parent?.subtasks.map((s) => s.id)).toEqual([task("t1011"), task("t1012")]);
    expect(parent?.assignees).toEqual([{ id: user("u4"), name: "정민재" }]);
  });

  it("멤버 공개 프로젝트는 멤버가 아니면 404, 없는 프로젝트도 404", async () => {
    as("u5");
    expect(statusOf(await fetchWbsTree({ projectId: P3 }))).toBe(404);
    expect(statusOf(await fetchWbsTree({ projectId: 999 }))).toBe(404);
    as("u2");
    expect(statusOf(await fetchWbsTree({ projectId: P3 }))).toBeNull();
  });
});

describe("04 WBS 등록·수정·삭제 권한과 검증", () => {
  it("PM은 최상위 작업을 담당자 여러 명으로 등록하고, 대표 담당자는 첫 사람이다", async () => {
    const change = must(
      await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
    );
    const created = find(change.tasks, change.taskId);
    expect(created?.assignee?.id).toBe(user("u5"));
    expect(created?.assignees.map((a) => a.id)).toEqual([user("u5"), user("u2")]);
    expect(created?.phaseId).toBe(PHASE_DEV);
  });

  it("멤버가 아닌 담당자, 잘못된 날짜(2월 31일), 종료일 < 시작일, 빈 이름은 400", async () => {
    const base = { projectId: P1, parentTaskId: null, phaseId: PHASE_DEV };
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, ...base, fields: fields({ assigneeUserId: user("u13"), assigneeUserIds: [user("u13")] }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, ...base, fields: fields({ startDate: "2026-02-31" }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, ...base, fields: fields({ startDate: "2026-11-13", endDate: "2026-11-12" }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, ...base, fields: fields({ name: "   " }) }))).toBe(400);
  });

  it("개발자는 최상위 작업을 못 만들고, 본인 담당 작업 아래에만 본인을 담당자로 하위작업을 만든다", async () => {
    as("u2");
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields() }))).toBe(403);
    const mine = must(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: task("t121"), phaseId: null, fields: fields({ assigneeUserId: user("u2"), assigneeUserIds: [user("u2")] }) }));
    expect(find(mine.tasks, mine.taskId)?.parentTaskId).toBe(task("t121"));
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: task("t111"), phaseId: null, fields: fields() }))).toBe(403);
  });

  it("현업 담당자와 개발자를 함께 맡으면 개발자 권한이 남는다: 본인 작업 수정·진척·하위작업·카드 이동", async () => {
    state = {
      ...state,
      projects: state.projects.map((p) => (p.id === "p1" ? { ...p, members: p.members.map((m) => (m.userId === "u2" ? { ...m, role: "biz" as const, roles: ["biz" as const, "dev" as const] } : m)) } : p)),
    };
    as("u2");
    const leaf = find(must(await fetchWbsTree({ projectId: P1 })), task("t1213"))!;
    const progress = must(await fetchBoard({ projectId: P1 })).find((c) => c.statusCategory === "progress")!;
    expect(statusOf(await moveBoardCard({ projectId: P1, taskId: leaf.id, columnId: progress.id, version: leaf.version }))).toBeNull();
    const moved = find(must(await fetchWbsTree({ projectId: P1 })), leaf.id)!;
    expect(statusOf(await updateTaskProgress({ projectId: P1, taskId: leaf.id, progress: 40, version: moved.version }))).toBeNull();
    const sub = fields({ assigneeUserId: user("u2"), assigneeUserIds: [user("u2")] });
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: task("t121"), phaseId: null, fields: sub }))).toBeNull();
    // 담당이 아닌 작업과 PM 전용 작업은 그대로 막는다
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: task("t111"), phaseId: null, fields: sub }))).toBe(403);
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields() }))).toBe(403);
  });

  it("하위작업 아래에는 만들 수 없다(2단계)", async () => {
    expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: task("t1211"), phaseId: null, fields: fields() }))).toBe(400);
  });

  it("담당자 여러 명 중 한 명이면 그 작업을 수정할 수 있고, version이 다르면 409", async () => {
    const created = must(
      await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
    );
    const item = find(created.tasks, created.taskId)!;
    as("u2");
    const updated = must(
      await updateWbsTask({ projectId: P1, taskId: item.id, phaseId: PHASE_DEV, version: item.version, fields: fields({ name: "이름 변경", assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
    );
    expect(find(updated.tasks, item.id)?.name).toBe("이름 변경");
    const sameAssignees = { assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] };
    expect(statusOf(await updateWbsTask({ projectId: P1, taskId: item.id, phaseId: PHASE_DEV, version: item.version, fields: fields(sameAssignees) }))).toBe(409);
    // 개발자는 담당자를 바꿀 수 없다(PM만)
    expect(statusOf(await updateWbsTask({ projectId: P1, taskId: item.id, phaseId: PHASE_DEV, version: item.version + 1, fields: fields() }))).toBe(403);
    as("u8");
    const latest = find(updated.tasks, item.id)!;
    expect(statusOf(await updateWbsTask({ projectId: P1, taskId: item.id, phaseId: PHASE_DEV, version: latest.version, fields: fields() }))).toBe(403);
  });

  it("삭제는 PM만, 하위작업·선후행 연결이 있으면 409", async () => {
    const created = must(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields() }));
    as("u2");
    expect(statusOf(await deleteWbsTask({ projectId: P1, taskId: created.taskId }))).toBe(403);
    as("u1");
    expect(statusOf(await deleteWbsTask({ projectId: P1, taskId: task("t121") }))).toBe(409);
    must(await replaceTaskPredecessors({ projectId: P1, taskId: created.taskId, predecessorTaskIds: [task("t1212")] }));
    expect(statusOf(await deleteWbsTask({ projectId: P1, taskId: created.taskId }))).toBe(409);
    must(await replaceTaskPredecessors({ projectId: P1, taskId: created.taskId, predecessorTaskIds: [] }));
    const removed = must(await deleteWbsTask({ projectId: P1, taskId: created.taskId }));
    expect(find(removed.tasks, created.taskId)).toBeUndefined();
  });

  it("순서 이동: 같은 단계 안 첫 자리로 옮기고, 범위 밖 index는 400", async () => {
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const second = find(tree, task("t102"))!;
    const moved = must(await moveWbsTask({ projectId: P1, taskId: second.id, parentTaskId: null, index: 0, version: second.version }));
    const analysis = moved.tasks.filter((t) => t.phaseId === PHASE_ANALYSIS).map((t) => t.id);
    expect(analysis[0]).toBe(task("t102"));
    const again = find(moved.tasks, task("t102"))!;
    expect(statusOf(await moveWbsTask({ projectId: P1, taskId: again.id, parentTaskId: null, index: 99, version: again.version }))).toBe(400);
  });
});

describe("예상 소요 시간(SCRUM-89, BE PR 206)", () => {
  const base = { requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV };
  const post = (body: Record<string, unknown>) =>
    apiRequest({ method: "POST", path: `/projects/${P1}/wbs/tasks`, body: { name: "x", description: null, assigneeUserId: null, startDate: "2026-11-09", endDate: "2026-11-13", parentTaskId: null, phaseId: PHASE_DEV, ...body } });

  it("등록: 시간으로 받고 MD는 시간 / 8 올림으로 계산한다. 업무 상세도 같은 값", async () => {
    const change = must(await createWbsTask({ ...base, fields: fields({ estimatedHours: 5.111554 }) }));
    expect(find(change.tasks, change.taskId)).toMatchObject({ estimatedHours: 5.111554, estimatedEffort: 0.7 });
    expect(must(await fetchTaskDetail({ projectId: P1, taskId: change.taskId }))).toMatchObject({ estimatedHours: 5.111554, estimatedEffort: 0.7 });
    const none = must(await createWbsTask({ ...base, fields: fields() }));
    expect(find(none.tasks, none.taskId)).toMatchObject({ estimatedHours: null, estimatedEffort: null });
  });

  it("등록: 0·음수·최댓값 초과·숫자가 아닌 값, 예전 MD 필드(estimatedEffort)는 400. 최댓값은 통과", async () => {
    for (const estimatedHours of [0, -1, 799999.3, "16"]) expect(statusOf(await post({ estimatedHours }))).toBe(400);
    expect(statusOf(await post({ estimatedEffort: 2 }))).toBe(400);
    const max = must(await createWbsTask({ ...base, fields: fields({ estimatedHours: 799999.2 }) }));
    expect(find(max.tasks, max.taskId)).toMatchObject({ estimatedHours: 799999.2, estimatedEffort: 99999.9 });
  });

  it("캘린더 등록도 같은 규칙(시간 저장, 예전 MD 필드 400)", async () => {
    const path = `/projects/${P1}/calendar/tasks`;
    const body = { name: "캘린더 업무", startDate: "2026-11-09", endDate: "2026-11-13" };
    const okResult = await apiRequest<{ taskId: number; tasks: { id: number; estimatedHours: number; estimatedEffort: number }[] }>({ method: "POST", path, body: { ...body, estimatedHours: 12 } });
    expect(okResult.ok).toBe(true);
    expect(statusOf(await apiRequest({ method: "POST", path, body: { ...body, estimatedEffort: 1.5 } }))).toBe(400);
  });

  it("수정: 시간을 안 보내면 유지, clearEstimatedHours면 삭제, 둘 다 보내면 400, 이력에 남는다", async () => {
    const created = must(await createWbsTask({ ...base, fields: fields({ estimatedHours: 16 }) }));
    let item = find(created.tasks, created.taskId)!;
    const update = (over: Partial<WbsTaskFields>) => updateWbsTask({ projectId: P1, taskId: item.id, phaseId: PHASE_DEV, version: item.version, fields: fields(over) });

    const kept = must(await update({ name: "이름만 변경" }));
    item = find(kept.tasks, item.id)!;
    expect(item).toMatchObject({ estimatedHours: 16, estimatedEffort: 2 });

    const both = await apiRequest({ method: "PATCH", path: `/projects/${P1}/wbs/tasks/${item.id}`, body: { name: "x", startDate: "2026-11-09", endDate: "2026-11-13", phaseId: PHASE_DEV, version: item.version, estimatedHours: 8, clearEstimatedHours: true } });
    expect(statusOf(both)).toBe(400);

    const changed = must(await update({ name: "이름만 변경", estimatedHours: 12, hoursChanged: true }));
    item = find(changed.tasks, item.id)!;
    expect(item).toMatchObject({ estimatedHours: 12, estimatedEffort: 1.5 });

    const cleared = must(await update({ name: "이름만 변경", estimatedHours: null, hoursChanged: true }));
    item = find(cleared.tasks, item.id)!;
    expect(item).toMatchObject({ estimatedHours: null, estimatedEffort: null });

    const histories = must(await fetchTaskHistories({ projectId: P1, taskId: item.id }));
    expect(JSON.stringify(histories.items)).toContain("예상 소요 시간");
  });

  it("예전 MD만 있는 업무는 시간이 비어 있고, 시간을 안 보내고 고치면 MD를 그대로 둔다", async () => {
    const legacy = find(must(await fetchWbsTree({ projectId: P1 })), task("t121"))!;
    expect(legacy.estimatedHours).toBeNull();
    const before = legacy.estimatedEffort;
    const after = must(await updateWbsTask({ projectId: P1, taskId: legacy.id, phaseId: legacy.phaseId, version: legacy.version, fields: fields({ name: "이름 변경", startDate: legacy.startDate, endDate: legacy.endDate, assigneeUserId: legacy.assignee?.id ?? null, assigneeUserIds: legacy.assignees.map((a) => a.id) }) }));
    expect(find(after.tasks, legacy.id)).toMatchObject({ estimatedEffort: before, estimatedHours: null });
  });

  it("미리보기: 시간 → MD, 잘못된 값은 400", async () => {
    expect(must(await previewEffort({ hours: 40.892432 }))).toEqual({ estimatedHours: 40.892432, estimatedEffort: 5.2 });
    expect(must(await previewEffort({ hours: 0.8001 }))).toEqual({ estimatedHours: 0.8001, estimatedEffort: 0.2 });
    expect(statusOf(await previewEffort({ hours: 0 }))).toBe(400);
    expect(statusOf(await previewEffort({ hours: 799999.3 }))).toBe(400);
  });
});

describe("04 진척률", () => {
  it("하위작업이 있는 작업은 400, 100% 미만인 완료 작업도 400, 담당자는 0~100으로 바꾼다", async () => {
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const parent = find(tree, task("t121"))!;
    expect(statusOf(await updateTaskProgress({ projectId: P1, taskId: parent.id, progress: 50, version: parent.version }))).toBe(400);
    as("u2");
    const leaf = find(tree, task("t1212"))!;
    expect(must(await updateTaskProgress({ projectId: P1, taskId: leaf.id, progress: 70, version: leaf.version })).progress).toBe(70);
    const done = find(tree, task("t1211"))!;
    expect(statusOf(await updateTaskProgress({ projectId: P1, taskId: done.id, progress: 80, version: done.version }))).toBe(400);
  });

  it("단계·상위 작업 진척률은 서버처럼 리프 작업의 예상 공수 가중 평균이다(공수가 없으면 1 MD)", async () => {
    // 분석 단계를 두 작업으로 바꾼다: 상위 작업(공수 10)의 하위작업 2 MD 100% · 공수 없는 하위작업 0%, 단독 작업 1 MD 0%
    const base = state.tasks.find((t) => t.id === "t101")!;
    const others = state.tasks.filter((t) => t.projectId !== "p1" || t.stage !== "analysis");
    const parent = { ...base, id: "x1", parentId: null, level: 2 as const, estimate: 10, progress: 0, status: "progress" as const };
    const sub1 = { ...base, id: "x11", parentId: "x1", level: 3 as const, estimate: 2, progress: 100, status: "done" as const };
    const sub2 = { ...base, id: "x12", parentId: "x1", level: 3 as const, estimate: 0, progress: 0, status: "todo" as const };
    const solo = { ...base, id: "x2", parentId: null, level: 2 as const, estimate: 1, progress: 0, status: "todo" as const, order: 2 };
    state = { ...state, tasks: [...others, parent, sub1, sub2, solo] };

    const phases = must(await fetchProjectPhases({ projectId: P1 }));
    // 리프: 2 MD 100% · 1 MD 0% · 1 MD 0% → 200 / 4 = 50% (상위 작업 공수 10은 쓰지 않는다)
    expect(phases.find((p) => p.id === PHASE_ANALYSIS)?.progress).toBe(50);
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    // 상위 작업: 2 MD 100% · 1 MD 0% → 67%
    expect(find(tree, task("x1"))?.progress).toBe(67);

    // 진척률을 바꾸면 단계 진척률도 같은 규칙으로 바뀐다: (200 + 100 + 0) / 4 = 75%
    const leaf = find(tree, task("x12"))!;
    must(await updateTaskProgress({ projectId: P1, taskId: leaf.id, progress: 100, version: leaf.version }));
    expect(must(await fetchProjectPhases({ projectId: P1 })).find((p) => p.id === PHASE_ANALYSIS)?.progress).toBe(75);
  });
});

describe("04 선후행 관계", () => {
  it("선행 작업을 연결하고, 순환이 생기면 400", async () => {
    const linked = must(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1213"), predecessorTaskIds: [task("t1212")] }));
    expect(linked.predecessors.map((p) => p.id)).toEqual([task("t1212")]);
    expect(statusOf(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1212"), predecessorTaskIds: [task("t1213")] }))).toBe(400);
    expect(statusOf(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1212"), predecessorTaskIds: [task("t1212")] }))).toBe(400);
    expect(must(await fetchTaskPredecessors({ projectId: P1, taskId: task("t1213") })).predecessors).toHaveLength(1);
  });

  it("WBS 트리에 선행 작업 번호를 실어 간트 연결선을 그린다(SCRUM-117). 모두 지우면 빈 배열", async () => {
    await replaceTaskPredecessors({ projectId: P1, taskId: task("t1213"), predecessorTaskIds: [task("t1212")] });
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    expect(find(tree, task("t1213"))?.predecessorTaskIds).toEqual([task("t1212")]);
    // 시드: t1212는 t1211 다음
    expect(find(tree, task("t1212"))?.predecessorTaskIds).toEqual([task("t1211")]);
    await replaceTaskPredecessors({ projectId: P1, taskId: task("t1213"), predecessorTaskIds: [] });
    expect(find(must(await fetchWbsTree({ projectId: P1 })), task("t1213"))?.predecessorTaskIds).toEqual([]);
  });
});

describe("04 마일스톤", () => {
  it("PM이 등록·작업 연결·삭제하고, 다른 역할은 403, 프로젝트 기간 밖 목표일은 400", async () => {
    const created = must(await createMilestone({ requestId: "test-request-id", projectId: P1, name: "검색 오픈", targetDate: "2026-11-30", taskIds: [task("t121")] }));
    expect(created).toMatchObject({ name: "검색 오픈", linkedTaskCount: 1, incompleteTaskCount: 1 });
    const relinked = must(await replaceMilestoneTasks({ projectId: P1, milestoneId: created.id, taskIds: [task("t1211")], version: created.version }));
    expect(relinked).toMatchObject({ linkedTaskCount: 1, incompleteTaskCount: 0 });
    expect(statusOf(await createMilestone({ requestId: "test-request-id", projectId: P1, name: "기간 밖", targetDate: "2027-05-01", taskIds: [] }))).toBe(400);
    as("u2");
    expect(statusOf(await createMilestone({ requestId: "test-request-id", projectId: P1, name: "권한 없음", targetDate: "2026-11-30", taskIds: [] }))).toBe(403);
    as("u1");
    must(await deleteMilestone({ projectId: P1, milestoneId: created.id }));
    expect(must(await fetchMilestones({ projectId: P1 })).some((m) => m.id === created.id)).toBe(false);
  });
});

describe("05 칸반 보드", () => {
  it("기본 컬럼 4개(할 일·진행 중·검토·완료)에 카드가 상태대로 들어간다", async () => {
    const columns = must(await fetchBoard({ projectId: P1 }));
    expect(columns.map((c) => c.statusCategory)).toEqual(["todo", "progress", "review", "done"]);
    const progress = columns.find((c) => c.statusCategory === "progress")!;
    expect(progress.cards.some((card) => card.id === task("t1212"))).toBe(true);
  });

  it("카드를 옮기면 상태가 바뀌고 WBS·업무 이력에 남는다. 담당자 여러 명 중 한 명도 옮길 수 있다", async () => {
    const created = must(
      await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
    );
    const item = find(created.tasks, created.taskId)!;
    const columns = must(await fetchBoard({ projectId: P1 }));
    const review = columns.find((c) => c.statusCategory === "review")!;
    as("u2");
    const moved = must(await moveBoardCard({ projectId: P1, taskId: item.id, columnId: review.id, version: item.version }));
    expect(moved.card.status).toBe("review");
    expect(moved.card.assignees.map((a) => a.id)).toEqual([user("u5"), user("u2")]);
    expect(find(must(await fetchWbsTree({ projectId: P1 })), item.id)?.status).toBe("review");
    const histories = must(await fetchTaskHistories({ projectId: P1, taskId: item.id }));
    expect(histories.items.map((h) => h.activity)).toContain("statusChanged");
    expect(must(await fetchTaskDetail({ projectId: P1, taskId: item.id })).assignees).toHaveLength(2);
  });

  it("담당이 아닌 개발자·현업 담당자는 403, 옛 version은 409, 없는 컬럼은 404", async () => {
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const leaf = find(tree, task("t1213"))!;
    const columns = must(await fetchBoard({ projectId: P1 }));
    const progress = columns.find((c) => c.statusCategory === "progress")!;
    as("u5");
    expect(statusOf(await moveBoardCard({ projectId: P1, taskId: leaf.id, columnId: progress.id, version: leaf.version }))).toBe(403);
    as("u4");
    expect(statusOf(await moveBoardCard({ projectId: P1, taskId: leaf.id, columnId: progress.id, version: leaf.version }))).toBe(403);
    as("u2");
    expect(statusOf(await moveBoardCard({ projectId: P1, taskId: leaf.id, columnId: progress.id, version: leaf.version + 5 }))).toBe(409);
    expect(statusOf(await moveBoardCard({ projectId: P1, taskId: leaf.id, columnId: 999_999, version: leaf.version }))).toBe(404);
  });

  it("컬럼 추가·삭제는 PM만, 카드가 있거나 그 상태의 마지막 컬럼이면 409", async () => {
    const columns = must(await createBoardColumn({ projectId: P1, name: "QA 대기", statusCategory: "review", wipLimit: null }));
    const added = columns.find((c) => c.name === "QA 대기")!;
    const originalReview = columns.find((c) => c.statusCategory === "review" && c.id !== added.id)!;
    const todo = columns.find((c) => c.statusCategory === "todo")!;
    as("u2");
    expect(statusOf(await deleteBoardColumn({ projectId: P1, columnId: added.id }))).toBe(403);
    as("u1");
    expect(statusOf(await deleteBoardColumn({ projectId: P1, columnId: todo.id }))).toBe(409);
    expect(originalReview.cardCount).toBeGreaterThan(0);
    expect(statusOf(await deleteBoardColumn({ projectId: P1, columnId: originalReview.id }))).toBe(409);
    const after = must(await deleteBoardColumn({ projectId: P1, columnId: added.id }));
    expect(after.some((c) => c.id === added.id)).toBe(false);
  });
});

describe("04 AI WBS 초안 (생성·반영, PM만)", () => {
  const generate = () => generateWbsDraft({ projectId: P1, input: { projectPurpose: "사내 포털 검색을 고도화한다", requirementsText: "", constraints: [], userInstruction: "", noteIds: [], knowledgeIds: [], companyNoteIds: [] } });

  /** 초안에서 분석 단계 작업 두 개와 첫 마일스톤만 고른 반영 본문 */
  const bodyFrom = (draft: WbsDraft, overrides: Partial<ApplyDraftBody> = {}): ApplyDraftBody => {
    const [first, second] = draft.tasks;
    const task = (t: DraftTask) => ({
      tempId: t.tempId, phaseId: t.phaseId, name: t.name, description: null, startDate: t.startDate, endDate: t.endDate,
      estimatedHours: t.estimatedHours, assigneeUserId: null, dependencies: [] as string[], subtasks: [],
    });
    return {
      draftToken: draft.draftToken,
      tasks: [task(first), { ...task(second), dependencies: [first.tempId] }],
      milestones: [{ tempId: "M-001", name: "분석 완료", targetDate: second.endDate, relatedTaskIds: [first.tempId, second.tempId] }],
      rejectedCount: draft.tasks.length - 2,
      ...overrides,
    };
  };

  it("PM은 단계별 초안(AI 초안 표시·1시간 토큰)을 받고, WBS는 바뀌지 않는다", async () => {
    const before = flatten(must(await fetchWbsTree({ projectId: P1 }))).length;
    const draft = must(await generate());
    expect(draft.tasks.length).toBeGreaterThan(5);
    expect(new Set(draft.tasks.map((t) => t.phaseId))).toEqual(new Set([101, 102, 103, 104, 105]));
    expect(draft.draftToken).toMatch(/^[0-9a-f]{32}$/);
    expect(draft.expiresAt).toBe("2026-11-08T04:00:00.000Z");
    expect(draft.warnings.join(" ")).toContain("데모 모드 결과");
    // 단계의 첫 작업은 앞 단계 마지막 작업에 이어진다
    expect(draft.tasks.find((t) => t.phaseId === 102)?.dependencies).toHaveLength(1);
    expect(flatten(must(await fetchWbsTree({ projectId: P1 }))).length).toBe(before);
  });

  it("첨부 노트는 요청자 권한으로 읽는다: 내 노트·공유받은 노트는 제목을 가정에 남기고, 없거나 남의 개인 노트면 404 NOTE_NOT_FOUND", async () => {
    const withNotes = (noteIds: number[]) =>
      generateWbsDraft({ projectId: P1, input: { projectPurpose: "사내 포털 검색을 고도화한다", requirementsText: "", constraints: [], userInstruction: "", noteIds, knowledgeIds: [], companyNoteIds: [] } });
    const mine = toDemoNumber("note", "nt-ai-1");
    as("u2");
    const privateNote = Number(must(await createNote({ folderId: null, title: "u2 개인 메모", requestId: TEST_REQUEST_ID })).id);
    const sharedNote = Number(must(await createProjectNote({ projectId: P1, folderId: null, title: "u2 공유 메모", requestId: "5c1e1f0a-0000-4000-8000-000000000002" })));
    as("u1");
    const draft = must(await withNotes([mine, sharedNote]));
    expect(draft.assumptions).toEqual(expect.arrayContaining([expect.stringContaining("'AI 리스크 지표 아이디어'"), expect.stringContaining("'u2 공유 메모'")]));
    // 첨부가 없으면 노트 가정도 없다
    expect(must(await generate()).assumptions.some((a) => a.includes("첨부 노트"))).toBe(false);
    for (const noteIds of [[privateNote], [mine, 999_999]]) {
      const result = await withNotes(noteIds);
      expect(result.ok === false ? result.failure : null).toMatchObject({ kind: "http", status: 404, code: "NOTE_NOT_FOUND" });
    }
  });

  it("지식 허브 공개 문서도 첨부한다: 제목을 가정에 남기고, 공개 중이 아니거나 없는 번호면 404 KNOWLEDGE_REGISTRATION_NOT_FOUND", async () => {
    const withSources = (noteIds: number[], knowledgeIds: number[], companyNoteIds: number[] = []) =>
      generateWbsDraft({ projectId: P1, input: { projectPurpose: "사내 포털 검색을 고도화한다", requirementsText: "", constraints: [], userInstruction: "", noteIds, knowledgeIds, companyNoteIds } });
    const entries = must(await searchHub(""));
    const entry = entries.find((item) => item.noteId === toDemoNumber("note", "nt-ai-1"));
    expect(entry).toBeTruthy();
    const registrationId = entry?.registrationId ?? 0;
    const draft = must(await withSources([], [registrationId]));
    expect(draft.assumptions).toEqual(expect.arrayContaining([expect.stringContaining(`'${entry?.title}'`)]));
    // 원본 노트를 노트로도 고르면 같은 문서는 한 번만 담는다
    const both = must(await withSources([toDemoNumber("note", "nt-ai-1")], [registrationId]));
    expect(both.assumptions.filter((a) => a.includes(`'${entry?.title}'`))).toHaveLength(1);
    const published = new Set(entries.map((item) => item.registrationId));
    const unpublished = Array.from({ length: 200 }, (_, i) => i + 1).find((id) => !published.has(id)) ?? 999_999;
    for (const knowledgeIds of [[unpublished], [registrationId, 999_999]]) {
      const result = await withSources([], knowledgeIds);
      expect(result.ok === false ? result.failure : null).toMatchObject({ kind: "http", status: 404, code: "KNOWLEDGE_REGISTRATION_NOT_FOUND" });
    }
    // 노트와 합쳐 6개면 400
    expect(statusOf(await withSources([1, 2, 3], [4, 5, 6]))).toBe(400);
    expect(statusOf(await withSources([1, 2], [3, 4], [5, 6]))).toBe(400);

    // 회사 문서(전사 공용): 제목을 가정에 남기고, 없는 id면 404 KNOWLEDGE_COMPANY_NOTE_NOT_FOUND
    const companies = must(await listCompanyNotes());
    const company = companies[0];
    const withCompany = must(await withSources([], [], [company.id]));
    expect(withCompany.assumptions).toEqual(expect.arrayContaining([expect.stringContaining(`'${company.title}'`)]));
    const missing = await withSources([], [], [999_999]);
    expect(missing.ok === false ? missing.failure : null).toMatchObject({ kind: "http", status: 404, code: "KNOWLEDGE_COMPANY_NOTE_NOT_FOUND" });
  });

  it("PM이 아니면 403, 목적·요구사항이 모두 비면 400, 폭포수가 아니면 404", async () => {
    as("u2");
    expect(statusOf(await generate())).toBe(403);
    as("u1");
    expect(statusOf(await generateWbsDraft({ projectId: P1, input: { projectPurpose: " ", requirementsText: "", constraints: [], userInstruction: "", noteIds: [], knowledgeIds: [], companyNoteIds: [] } }))).toBe(400);
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, method: "none" } : p)) };
    expect(statusOf(await generate())).toBe(404);
  });

  it("고른 항목만 AI 초안 출처로 반영하고(선후행·마일스톤 포함), 같은 토큰은 다시 쓸 수 없다", async () => {
    const draft = must(await generate());
    const body = bodyFrom(draft);
    const result = must(await applyWbsDraft({ projectId: P1, body }));
    expect(result).toEqual({ taskCount: 2, milestoneCount: 1 });
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const added = flatten(tree).filter((t) => t.source === "aiDraft");
    expect(added.map((t) => t.name)).toEqual([draft.tasks[0].name, draft.tasks[1].name]);
    expect(added.every((t) => t.status === "todo" && t.phaseId === PHASE_ANALYSIS)).toBe(true);
    const deps = must(await fetchTaskPredecessors({ projectId: P1, taskId: added[1].id }));
    expect(deps.predecessors.map((d) => d.id)).toEqual([added[0].id]);
    const milestone = must(await fetchMilestones({ projectId: P1 })).find((m) => m.name === "분석 완료");
    expect(milestone).toMatchObject({ source: "aiDraft", linkedTaskCount: 2 });
    expect(statusOf(await applyWbsDraft({ projectId: P1, body }))).toBe(409);
  });

  it("없는 토큰·다른 PM의 토큰·만료된 토큰은 404", async () => {
    const draft = must(await generate());
    expect(statusOf(await applyWbsDraft({ projectId: P1, body: bodyFrom(draft, { draftToken: "nope" }) }))).toBe(404);
    // p3도 u1이 PM이지만 토큰은 p1에서 받은 것
    expect(statusOf(await applyWbsDraft({ projectId: P3, body: bodyFrom(draft) }))).toBe(404);
    now = new Date("2026-11-08T04:00:01Z");
    expect(statusOf(await applyWbsDraft({ projectId: P1, body: bodyFrom(draft) }))).toBe(404);
  });

  it("검증 실패(중복 ID·없는 선행·순환·기간 밖·멤버 아닌 담당자)와 PM 아님(403)은 토큰을 쓰지 않는다", async () => {
    const draft = must(await generate());
    const base = bodyFrom(draft);
    const [a, b] = base.tasks;
    as("u2");
    expect(statusOf(await applyWbsDraft({ projectId: P1, body: base }))).toBe(403);
    as("u1");
    const failures: [ApplyDraftBody, number][] = [
      [{ ...base, tasks: [a, { ...b, tempId: a.tempId }] }, 400],
      [{ ...base, tasks: [{ ...a, dependencies: ["T-999"] }, b] }, 400],
      [{ ...base, tasks: [{ ...a, dependencies: [b.tempId] }, b] }, 400],
      [{ ...base, tasks: [{ ...a, endDate: "2027-12-31" }, b] }, 400],
      [{ ...base, tasks: [{ ...a, assigneeUserId: user("u9") }, b] }, 400],
      [{ ...base, tasks: [], milestones: [] }, 400],
    ];
    for (const [body, status] of failures) expect(statusOf(await applyWbsDraft({ projectId: P1, body }))).toBe(status);
    expect(must(await applyWbsDraft({ projectId: P1, body: base })).taskCount).toBe(2);
  });

  it("제안은 MD와 함께 시간(MD × 8)을 주고, 반영은 시간으로 받아 저장한다. 예전 MD 필드는 400", async () => {
    const draft = must(await generate());
    for (const t of draft.tasks) {
      if (t.estimatedPersonDays !== null) expect(t.estimatedHours).toBeCloseTo(t.estimatedPersonDays * 8, 6);
    }
    const base = bodyFrom(draft);
    const [a, b] = base.tasks;
    const legacy = { ...base, tasks: [{ ...a, estimatedPersonDays: 1 } as typeof a, b] };
    expect(statusOf(await applyWbsDraft({ projectId: P1, body: legacy }))).toBe(400);
    expect(statusOf(await applyWbsDraft({ projectId: P1, body: { ...base, tasks: [{ ...a, estimatedHours: 0 }, b] } }))).toBe(400);
    must(await applyWbsDraft({ projectId: P1, body: { ...base, tasks: [{ ...a, estimatedHours: 5.111554 }, b] } }));
    const applied = flatten(must(await fetchWbsTree({ projectId: P1 }))).find((t) => t.name === a.name && t.source === "aiDraft");
    expect(applied).toMatchObject({ estimatedHours: 5.111554, estimatedEffort: 0.7 });
  });

  it("하위작업은 기간을 비우면 상위 작업 기간을 쓰고, 상위 작업 기간은 하위작업으로 맞춘다", async () => {
    const draft = must(await generate());
    const base = bodyFrom(draft);
    const [a] = base.tasks;
    const body = {
      ...base,
      tasks: [{ ...a, subtasks: [{ tempId: "ST-001", name: "인터뷰 정리", description: null, startDate: null, endDate: null, estimatedHours: 8, assigneeUserId: null }] }],
      milestones: [],
    };
    const result = must(await applyWbsDraft({ projectId: P1, body }));
    expect(result.taskCount).toBe(2);
    const parent = flatten(must(await fetchWbsTree({ projectId: P1 }))).find((t) => t.name === a.name && t.source === "aiDraft");
    expect(parent?.subtasks.map((s) => s.name)).toEqual(["인터뷰 정리"]);
    expect(parent).toMatchObject({ startDate: a.startDate, endDate: a.endDate, scheduleDerived: true });
  });
});

describe("직접 정한 단계(SCRUM-188)", () => {
  const useStages = (patch: Partial<DemoState["projects"][number]>) => {
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch } : p)) };
  };

  it("단계 목록·업무 등록·AI 초안이 프로젝트가 정한 단계를 쓴다", async () => {
    const stages = toStageKeys(["기획", "test", "개발"]);
    useStages({ stages, stage: stages[1] });
    const phases = must(await fetchProjectPhases({ projectId: P1 }));
    expect(phases.map(({ name, status }) => [name, status])).toEqual([["기획", "completed"], ["test", "inProgress"], ["개발", "notStarted"]]);

    const created = must(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: phases[0].id, fields: fields() }));
    expect(state.tasks.find((t) => toDemoNumber("task", t.id) === created.taskId)?.stage).toBe("custom:기획");

    const draft = must(await generateWbsDraft({ projectId: P1, input: { projectPurpose: "교육", requirementsText: "", constraints: [], userInstruction: "", noteIds: [], knowledgeIds: [], companyNoteIds: [] } }));
    expect(new Set(draft.tasks.map((t) => t.phaseId))).toEqual(new Set(phases.map(({ id }) => id)));
    expect(draft.tasks[0].name).toBe("기획 수행");
  });

  it("20단계의 마지막 단계에도 업무를 넣고, 그다음 번호와 다른 프로젝트의 단계는 400", async () => {
    const stages = toStageKeys(Array.from({ length: 20 }, (_, i) => `단계 ${i + 1}`));
    useStages({ stages, stage: stages[0] });
    const last = must(await fetchProjectPhases({ projectId: P1 }))[19];
    const created = must(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: last.id, fields: fields() }));
    expect(find(created.tasks, created.taskId)?.phaseId).toBe(last.id);
    for (const phaseId of [last.id + 1, P3 * 100 + 1, 0]) {
      expect(statusOf(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId, fields: fields() }))).toBe(400);
    }
  });

  it("단계 없는 프로젝트는 빈 목록을 주고, 업무는 단계 없이 만들며 AI 초안은 404", async () => {
    useStages({ method: "none" });
    expect(must(await fetchProjectPhases({ projectId: P1 }))).toEqual([]);
    const created = must(await createWbsTask({ requestId: TEST_REQUEST_ID, projectId: P1, parentTaskId: null, phaseId: null, fields: fields() }));
    expect(find(created.tasks, created.taskId)?.phaseId).toBeNull();
    expect(statusOf(await generateWbsDraft({ projectId: P1, input: { projectPurpose: "교육", requirementsText: "", constraints: [], userInstruction: "", noteIds: [], knowledgeIds: [], companyNoteIds: [] } }))).toBe(404);
  });
});
