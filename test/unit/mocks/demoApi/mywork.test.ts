import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTodo, deleteTodo, fetchAllTodos, updateTodo } from "@/features/mywork/api/todoApi";
import {
  createEvent,
  deleteEvent,
  fetchCalendarItems,
  fetchEvents,
  fetchWorklog,
  fetchWorklogs,
  fetchWorklogTasks,
  saveWorklog,
  saveWorklogTask,
  updateEvent,
} from "@/features/mywork/api/scheduleApi";
import { summarizeWorklogs } from "@/features/mywork/api/worklogSummaryApi";
import { fetchNotifications, fetchUnreadCount, markNotificationRead } from "@/features/notification/api/notificationApi";
import { fetchTaskDetail } from "@/features/board/api/boardApi";
import { approvalRequestsForUser } from "@/features/gate/utils/gate";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { installDemoTransport, type DemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

const TEST_REQUEST_ID = "5c1e1f0a-0000-4000-8000-000000000001";

/**
 * 데모 내 업무 API — 06·06-2·12 명세 규칙. 화면이 쓰는 API 함수 그대로 부른다(응답 모양이 화면 변환과 맞는지도 확인).
 * 데모 저장소는 메모리 연결 고리로 바꿔 끼운다(데모 업무·일정·알림이 같은 데이터인지 확인).
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let transport: DemoTransport;
let disconnect: () => void;

const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; kind: string }).status ?? (result.failure as { kind: string }).kind);
const messageOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { message?: string }).message);
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error("요청 실패");
  return result.data;
};
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const taskNo = (id: string) => toDemoNumber("task", id);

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
  transport = createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) });
  installDemoTransport(transport);
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("06 개인 TODO", () => {
  it("개인 할 일 + 배정 업무를 오늘→임박→지연→이후→마감 없음 순으로 주고, 완료된 배정 업무는 빠진다", async () => {
    const { items } = must(await fetchAllTodos({ done: false }));
    expect(items.length).toBeGreaterThan(0);
    const urgencies = items.map((i) => i.urgency);
    expect(urgencies).toEqual([...urgencies].sort((a, b) => a - b));
    expect(items.every((i) => !(i.source === "task" && i.taskStatus === "done"))).toBe(true);
    // 기준일(2026-11-08) 마감 개인 할 일은 오늘(0), 다음 날은 임박(1)
    expect(items.find((i) => i.title === "주간 리스크 리뷰 자료 정리")).toMatchObject({ source: "personal", urgency: 0, overdue: false });
    expect(items.find((i) => i.title === "PM 정기 회의 안건 준비")).toMatchObject({ urgency: 1 });
    const task = items.find((i) => i.source === "task");
    expect(task?.projectId).toBeGreaterThan(0);
  });

  it("등록은 requestId 멱등: 같은 입력 재전송은 같은 항목, 다른 입력은 409, 삭제 뒤 재전송은 409 TODO_DELETED", async () => {
    const input = { title: "  새 할 일  ", dueDate: "2026-11-20" };
    const first = must(await createTodo({ requestId: uuid(1), input }));
    expect(first).toMatchObject({ title: "새 할 일", dueDate: "2026-11-20", done: false });
    expect(must(await createTodo({ requestId: uuid(1), input })).id).toBe(first.id);
    expect(messageOf(await createTodo({ requestId: uuid(1), input: { title: "다른", dueDate: null } }))).toBe(DEMO_TEXT.todoRequestConflict);
    expect((await deleteTodo({ todoId: first.id })).ok).toBe(true);
    // 다시 지워도 204, 재등록은 409
    expect((await deleteTodo({ todoId: first.id })).ok).toBe(true);
    expect(messageOf(await createTodo({ requestId: uuid(1), input }))).toBe(DEMO_TEXT.todoDeleted);
    expect(state.tasks.some((t) => t.name === "새 할 일")).toBe(false);
  });

  it("제목 공백·200자 초과·제어 문자·잘못된 날짜는 400, 200자는 된다", async () => {
    for (const title of ["   ", "가".repeat(201), "a\tb"]) {
      expect(statusOf(await createTodo({ requestId: uuid(2), input: { title, dueDate: null } })), title.slice(0, 5)).toBe(400);
    }
    expect(messageOf(await transport({ method: "POST", path: "/me/todos", body: { requestId: uuid(3), title: "x", dueDate: "2026-02-31" } }))).toBe(DEMO_TEXT.invalidTodoDate);
    expect((await createTodo({ requestId: uuid(4), input: { title: "가".repeat(200), dueDate: null } })).ok).toBe(true);
    expect(statusOf(await transport({ method: "POST", path: "/me/todos", body: { requestId: "not-uuid", title: "x" } }))).toBe(400);
  });

  it("완료 처리는 데모 저장소 업무에 반영되고 done=true 목록으로 옮겨진다. 다른 사람·없는 할 일은 404", async () => {
    const todo = state.tasks.find((t) => t.name === "PM 정기 회의 안건 준비");
    if (!todo) throw new Error("시드 없음");
    expect(must(await updateTodo({ todoId: taskNo(todo.id), input: { title: todo.name, dueDate: todo.endDate }, done: true })).done).toBe(true);
    expect(state.tasks.find((t) => t.id === todo.id)?.status).toBe("done");
    expect(must(await fetchAllTodos({ done: true })).items.map((i) => i.title)).toContain("PM 정기 회의 안건 준비");
    const others = state.tasks.find((t) => t.personal && t.assigneeId !== "u1");
    if (others) expect(messageOf(await updateTodo({ todoId: taskNo(others.id), input: { title: "x", dueDate: null }, done: false }))).toBe(DEMO_TEXT.todoNotFound);
    expect(statusOf(await deleteTodo({ todoId: 9_999_999 }))).toBe(404);
  });

  it("게이트 승인 역할인 산출물 승인 요청은 진행 중 목록 끝(마감 없음)에 DELIVERABLE_APPROVAL로 오고, 완료 목록에는 없다", async () => {
    // 기본 사용자를 PM이 아닌 프로젝트의 게이트 승인 역할(qa)로 두고, 다른 사람이 제출한 산출물을 하나 만든다
    const meId = state.currentUserId;
    const target = state.projects.find((project) => project.pmId !== meId);
    if (!target) throw new Error("시드에 다른 PM의 프로젝트가 필요하다");
    state = {
      ...state,
      projects: state.projects.map((project) =>
        project.id === target.id
          ? { ...project, gateApproverRole: "qa", members: [...project.members.filter((member) => member.userId !== meId), { userId: meId, role: "qa" }] }
          : project,
      ),
      deliverables: [
        ...state.deliverables,
        {
          id: "d9001",
          projectId: target.id,
          stage: "analysis",
          name: "승인 요청 테스트 산출물",
          required: true,
          plannedDate: "2026-11-01",
          actualDate: null,
          status: "submitted",
          currentVersion: "v1",
          versions: [{ id: "dv9001", version: "v1", submitterId: target.pmId, submittedAt: "2026-11-05", note: "", fileName: "a.pdf" }],
          reviewComment: "",
          reviewedBy: null,
          reviewedAt: null,
        },
      ],
    };
    const me = state.users.find((user) => user.id === meId);
    const expected = approvalRequestsForUser(state.projects, state.deliverables, me);
    expect(expected.length).toBeGreaterThan(0);
    const { items } = must(await fetchAllTodos({ done: false }));
    const approvals = items.filter((i) => i.source === "deliverableApproval");
    expect(approvals.map((i) => i.deliverableId).sort()).toEqual(expected.map(({ deliverable }) => toDemoNumber("deliverable", deliverable.id)).sort());
    expect(approvals.every((i) => i.dueDate === null && i.urgency === 4 && !i.done && i.projectId !== null)).toBe(true);
    expect(approvals[0]?.title).toBe(expected.find(({ deliverable }) => toDemoNumber("deliverable", deliverable.id) === approvals[0]?.deliverableId)?.deliverable.name);
    // 마감 없음(4) 묶음 안에서는 개인 → 업무 → 승인 요청 순
    const lastGroup = items.filter((i) => i.urgency === 4).map((i) => i.source);
    expect(lastGroup.slice(lastGroup.indexOf("deliverableApproval")).every((source) => source === "deliverableApproval")).toBe(true);
    const done = must(await fetchAllTodos({ done: true }));
    expect(done.items.some((i) => i.source === "deliverableApproval")).toBe(false);
  });

  it("목록 크기는 1~100, 잘못된 커서는 400", async () => {
    expect(statusOf(await transport({ path: "/me/todos?size=0" }))).toBe(400);
    expect(statusOf(await transport({ path: "/me/todos?size=101" }))).toBe(400);
    expect(statusOf(await transport({ path: "/me/todos?cursor=@@" }))).toBe(400);
    const firstPage = must(await transport<{ items: unknown[]; nextCursor: string | null; hasNext: boolean }>({ path: "/me/todos?size=1" }));
    expect(firstPage.items).toHaveLength(1);
    if (firstPage.hasNext) expect((await transport({ path: `/me/todos?size=1&cursor=${firstPage.nextCursor}` })).ok).toBe(true);
  });
});

describe("06-2 개인 일정", () => {
  const range = { from: "2026-11-01T00:00:00Z", to: "2026-12-31T00:00:00Z" };

  it("본인 일정을 [from, to)로 주고, 등록·수정·삭제(데모 전용)가 데모 저장소에 반영된다", async () => {
    const before = must(await fetchEvents(range)).items;
    expect(before.length).toBeGreaterThan(0);
    const created = must(await createEvent({ requestId: TEST_REQUEST_ID, input: { title: "치과", startAt: "2026-11-20T01:00:00Z", endAt: "2026-11-20T02:00:00Z", allDay: false, memo: "정기 검진" } }));
    expect(created).toMatchObject({ title: "치과", allDay: false, memo: "정기 검진", startAt: "2026-11-20T01:00:00.000Z" });
    expect(state.schedules.some((s) => s.title === "치과" && s.date === "2026-11-20" && s.startTime === "10:00")).toBe(true);
    if (!created) throw new Error("생성 실패");
    must(await updateEvent({ eventId: created.id, input: { title: "치과(변경)", startAt: "2026-11-19T15:00:00Z", endAt: "2026-11-21T15:00:00Z", allDay: true, memo: "" } }));
    expect(must(await fetchEvents(range)).items.find((e) => e.id === created.id)).toMatchObject({ title: "치과(변경)", allDay: true });
    expect((await deleteEvent({ eventId: created.id })).ok).toBe(true);
    expect(statusOf(await deleteEvent({ eventId: created.id }))).toBe(404);
  });

  it("시작 ≥ 종료는 400 INVALID_SCHEDULE_PERIOD, 기간 조회는 from < to·366일 이내만, 다른 사람 일정은 404", async () => {
    expect(messageOf(await createEvent({ requestId: TEST_REQUEST_ID, input: { title: "x", startAt: "2026-11-20T02:00:00Z", endAt: "2026-11-20T02:00:00Z", allDay: false, memo: "" } }))).toBe(DEMO_TEXT.invalidSchedulePeriod);
    expect(messageOf(await transport({ path: "/me/events?from=2026-11-02T00:00:00Z&to=2026-11-01T00:00:00Z" }))).toBe(DEMO_TEXT.invalidQueryRange);
    expect(statusOf(await transport({ path: "/me/events?from=2026-01-01T00:00:00Z&to=2027-01-03T00:00:00Z" }))).toBe(400);
    const others = state.schedules.find((s) => s.userId !== "u1");
    if (others) expect(messageOf(await updateEvent({ eventId: toDemoNumber("schedule", others.id), input: { title: "x", startAt: "2026-11-20T01:00:00Z", endAt: "2026-11-20T02:00:00Z", allDay: false, memo: "" } }))).toBe(DEMO_TEXT.scheduleNotFound);
  });

  it("통합 일정에는 담당 업무(종일)·마일스톤(목표일 하루)·회의(09:00 한 점)가 프로젝트 ID와 함께 온다", async () => {
    const items = must(await fetchCalendarItems({ from: "2026-09-01T00:00:00Z", to: "2026-12-31T00:00:00Z" })).items;
    const sources = new Set(items.map((i) => i.source));
    expect(sources.has("TASK")).toBe(true);
    expect(sources.has("MILESTONE")).toBe(true);
    const task = items.find((i) => i.source === "TASK");
    expect(task).toMatchObject({ allDay: true });
    expect(task?.projectId).toBeGreaterThan(0);
    const meeting = items.find((i) => i.source === "MEETING");
    if (meeting) expect(meeting.startAt).toBe(meeting.endAt);
  });
});

describe("06-2 업무일지 (명세 구조: 날짜당 노트 1건 + 업무별 기록)", () => {
  it("데모 일지를 날짜별 노트로 옮겨 시작하고, 기간 목록은 날짜 오름차순·양끝 포함", async () => {
    const list = must(await fetchWorklogs({ from: "2026-11-09", to: "2026-12-17" }));
    expect(list.length).toBeGreaterThan(0);
    const dates = list.map((w) => w.logDate);
    expect(dates).toEqual([...dates].sort());
    expect(new Set(dates).size).toBe(dates.length);
  });

  it("저장은 덮어쓰기(같은 내용은 그대로), 없는 날은 404→빈 노트, 10,000자 초과는 400, 기간이 틀리면 400", async () => {
    expect(must(await fetchWorklog({ logDate: "2026-12-25" })).content).toBe("");
    expect(must(await saveWorklog({ logDate: "2026-12-25", content: "성탄 정리" })).content).toBe("성탄 정리");
    expect(must(await fetchWorklog({ logDate: "2026-12-25" })).content).toBe("성탄 정리");
    expect(messageOf(await saveWorklog({ logDate: "2026-12-25", content: "가".repeat(10_001) }))).toBe(DEMO_TEXT.worklogTooLong);
    expect((await saveWorklog({ logDate: "2026-12-25", content: "가".repeat(10_000) })).ok).toBe(true);
    expect(messageOf(await transport({ path: "/me/worklogs?from=2026-11-09&to=2026-11-08" }))).toBe(DEMO_TEXT.invalidQueryRange);
  });

  it("업무별 기록은 본인 담당만(403), 완료는 진척 100 필요(400), version이 다르면 409, 저장하면 데모 업무 진척에 반영된다", async () => {
    const mine = state.tasks.find((t) => !t.personal && t.projectId && (t.assigneeIds ?? [t.assigneeId]).includes("u1") && t.status !== "done");
    const notMine = state.tasks.find((t) => !t.personal && t.projectId && !(t.assigneeIds ?? [t.assigneeId]).includes("u1"));
    if (!mine || !notMine) throw new Error("시드 없음");
    const project = toDemoNumber("project", mine.projectId as string);
    const detail = must(await fetchTaskDetail({ projectId: project, taskId: taskNo(mine.id) }));
    const base = { projectId: project, content: "API 정리", progress: 60, spentMinutes: 90, completed: false, taskVersion: detail.version, version: 0 };
    expect(messageOf(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(notMine.id), input: base }))).toBe(DEMO_TEXT.assigneeOnly);
    expect(statusOf(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: { ...base, completed: true } }))).toBe(400);
    expect(statusOf(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: { ...base, spentMinutes: 1441 } }))).toBe(400);
    expect(statusOf(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: { ...base, taskVersion: detail.version + 5 } }))).toBe(409);
    expect(must(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: base }))).toMatchObject({ progress: 60, spentMinutes: 90, version: 1 });
    expect(state.tasks.find((t) => t.id === mine.id)?.progress).toBe(60);
    // 같은 값 재전송은 시간 중복 가산 없이 그대로
    expect(must(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: base }))).toMatchObject({ version: 1 });
    expect(must(await fetchWorklogTasks({ logDate: "2026-11-08" })).items.find((e) => e.taskId === taskNo(mine.id))).toMatchObject({ spentMinutes: 90 });
    // 업무 version이 올라 새 저장에는 새 version이 필요하다
    const after = must(await fetchTaskDetail({ projectId: project, taskId: taskNo(mine.id) }));
    expect(after.version).toBe(detail.version + 1);
    expect(must(await saveWorklogTask({ logDate: "2026-11-08", taskId: taskNo(mine.id), input: { ...base, progress: 100, completed: true, taskVersion: after.version, version: 1 } }))).toMatchObject({ completed: true });
    expect(state.tasks.find((t) => t.id === mine.id)?.status).toBe("done");
  });

  it("AI 요약(데모 규칙): 본문이 없으면 aiDraftId=null, 있으면 완료·진행·이슈와 근거·미작성 날짜를 준다", async () => {
    const empty = must(await summarizeWorklogs({ from: "2027-01-01", to: "2027-01-03" }));
    expect(empty).toMatchObject({ aiDraftId: null, completed: [], inProgress: [], issues: [], missingDates: ["2027-01-01", "2027-01-02", "2027-01-03"] });
    must(await saveWorklog({ logDate: "2027-01-01", content: "로그인 API 개발을 완료했습니다.\n배포 일정 지연 리스크가 있습니다." }));
    must(await saveWorklog({ logDate: "2027-01-02", content: "" }));
    const summary = must(await summarizeWorklogs({ from: "2027-01-01", to: "2027-01-03" }));
    expect(summary.aiDraftId).toBeGreaterThan(0);
    expect(summary.completed[0]).toMatchObject({ sourceDates: ["2027-01-01"] });
    expect(summary.issues.length).toBeGreaterThan(0);
    expect(summary.warnings).toEqual([DEMO_TEXT.ruleBasedSummary]);
    expect(summary.missingDates).toEqual(["2027-01-03"]);
    expect(summary.insufficientDates).toEqual(["2027-01-02"]);
    expect(statusOf(await summarizeWorklogs({ from: "2026-01-01", to: "2027-01-02" }))).toBe(400);
  });
});

describe("12 알림", () => {
  it("데모 알림을 명세 형식(id 내림차순, unreadOnly)으로 주고, 읽음 처리는 데모 저장소에 반영된다. 없는 알림은 404", async () => {
    const all = must(await fetchNotifications({ size: 100 })).items;
    expect(all.length).toBe(state.notifications.length);
    expect(all.map((n) => n.id)).toEqual([...all.map((n) => n.id)].sort((a, b) => b - a));
    const unread = must(await fetchUnreadCount({}));
    expect(unread).toBe(state.notifications.filter((n) => !n.read).length);
    const target = must(await fetchNotifications({ unreadOnly: true })).items[0];
    expect(must(await markNotificationRead({ notificationId: target.id }))?.read).toBe(true);
    expect(must(await fetchUnreadCount({}))).toBe(unread - 1);
    expect(messageOf(await markNotificationRead({ notificationId: 9_999_999 }))).toBe(DEMO_TEXT.notificationNotFound);
  });
});

describe("데모 저장소 연결이 없을 때", () => {
  it("내 업무 요청은 503으로 알린다(서버로 보내지 않음)", async () => {
    disconnect();
    expect(messageOf(await transport({ path: "/me/todos" }))).toBe(DEMO_TEXT.demoStoreUnavailable);
    expect(statusOf(await transport({ path: "/notifications" }))).toBe(503);
  });
});
