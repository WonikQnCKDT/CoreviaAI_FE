import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWbsTask, deleteWbsTask, fetchWbsTree, moveWbsTask, updateTaskProgress, updateWbsTask, type WbsItem, type WbsTaskFields } from "@/features/wbs/api/wbsApi";
import { fetchTaskPredecessors, replaceTaskPredecessors } from "@/features/wbs/api/dependencyApi";
import { createMilestone, deleteMilestone, fetchMilestones, replaceMilestoneTasks } from "@/features/wbs/api/milestoneApi";
import { createBoardColumn, deleteBoardColumn, fetchBoard, fetchTaskDetail, fetchTaskHistories, moveBoardCard } from "@/features/board/api/boardApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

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

const P1 = 1;
const P3 = 3;
const PHASE_ANALYSIS = 11;
const PHASE_DEV = 13;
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
  estimatedEffort: null,
  ...overrides,
});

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
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("04 WBS 조회·범위", () => {
  it("단계별 트리를 주고 하위작업 기간·진척률은 하위작업으로 산출한다", async () => {
    const tree = must(await fetchWbsTree({ projectId: P1 }));
    const parent = find(tree, task("t101"));
    expect(parent).toMatchObject({ phaseId: PHASE_ANALYSIS, scheduleDerived: true, startDate: "2026-08-10", endDate: "2026-09-04" });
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
      await createWbsTask({ projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
    );
    const created = find(change.tasks, change.taskId);
    expect(created?.assignee?.id).toBe(user("u5"));
    expect(created?.assignees.map((a) => a.id)).toEqual([user("u5"), user("u2")]);
    expect(created?.phaseId).toBe(PHASE_DEV);
  });

  it("멤버가 아닌 담당자, 잘못된 날짜(2월 31일), 종료일 < 시작일, 빈 이름은 400", async () => {
    const base = { projectId: P1, parentTaskId: null, phaseId: PHASE_DEV };
    expect(statusOf(await createWbsTask({ ...base, fields: fields({ assigneeUserId: user("u13"), assigneeUserIds: [user("u13")] }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ ...base, fields: fields({ startDate: "2026-02-31" }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ ...base, fields: fields({ startDate: "2026-11-13", endDate: "2026-11-12" }) }))).toBe(400);
    expect(statusOf(await createWbsTask({ ...base, fields: fields({ name: "   " }) }))).toBe(400);
  });

  it("개발자는 최상위 작업을 못 만들고, 본인 담당 작업 아래에만 본인을 담당자로 하위작업을 만든다", async () => {
    as("u2");
    expect(statusOf(await createWbsTask({ projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields() }))).toBe(403);
    const mine = must(await createWbsTask({ projectId: P1, parentTaskId: task("t121"), phaseId: null, fields: fields({ assigneeUserId: user("u2"), assigneeUserIds: [user("u2")] }) }));
    expect(find(mine.tasks, mine.taskId)?.parentTaskId).toBe(task("t121"));
    expect(statusOf(await createWbsTask({ projectId: P1, parentTaskId: task("t111"), phaseId: null, fields: fields() }))).toBe(403);
  });

  it("하위작업 아래에는 만들 수 없다(2단계)", async () => {
    expect(statusOf(await createWbsTask({ projectId: P1, parentTaskId: task("t1211"), phaseId: null, fields: fields() }))).toBe(400);
  });

  it("담당자 여러 명 중 한 명이면 그 작업을 수정할 수 있고, version이 다르면 409", async () => {
    const created = must(
      await createWbsTask({ projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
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
    const created = must(await createWbsTask({ projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields() }));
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
});

describe("04 선후행 관계", () => {
  it("선행 작업을 연결하고, 순환이 생기면 400", async () => {
    const linked = must(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1213"), predecessorTaskIds: [task("t1212")] }));
    expect(linked.predecessors.map((p) => p.id)).toEqual([task("t1212")]);
    expect(statusOf(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1212"), predecessorTaskIds: [task("t1213")] }))).toBe(400);
    expect(statusOf(await replaceTaskPredecessors({ projectId: P1, taskId: task("t1212"), predecessorTaskIds: [task("t1212")] }))).toBe(400);
    expect(must(await fetchTaskPredecessors({ projectId: P1, taskId: task("t1213") })).predecessors).toHaveLength(1);
  });
});

describe("04 마일스톤", () => {
  it("PM이 등록·작업 연결·삭제하고, 다른 역할은 403, 프로젝트 기간 밖 목표일은 400", async () => {
    const created = must(await createMilestone({ projectId: P1, name: "검색 오픈", targetDate: "2026-11-30", taskIds: [task("t121")] }));
    expect(created).toMatchObject({ name: "검색 오픈", linkedTaskCount: 1, incompleteTaskCount: 1 });
    const relinked = must(await replaceMilestoneTasks({ projectId: P1, milestoneId: created.id, taskIds: [task("t1211")], version: created.version }));
    expect(relinked).toMatchObject({ linkedTaskCount: 1, incompleteTaskCount: 0 });
    expect(statusOf(await createMilestone({ projectId: P1, name: "기간 밖", targetDate: "2027-05-01", taskIds: [] }))).toBe(400);
    as("u2");
    expect(statusOf(await createMilestone({ projectId: P1, name: "권한 없음", targetDate: "2026-11-30", taskIds: [] }))).toBe(403);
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
      await createWbsTask({ projectId: P1, parentTaskId: null, phaseId: PHASE_DEV, fields: fields({ assigneeUserId: user("u5"), assigneeUserIds: [user("u5"), user("u2")] }) }),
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
