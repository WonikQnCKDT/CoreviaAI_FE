import { approvalRequestsForUser } from "@/features/gate/utils/gate";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { classifyJournal, condense } from "@/features/mywork/utils/journalSummary";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { everyOrNull, fail, isRecord, ok, parsePageSize, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { addDays as addWorkDays, isWorkday, nextWorkday, runRiskEngine, workdaysBetween } from "@/mocks/demoApi/riskEngine";
import { calculatedAt, createDemoRiskModel, latestOfficialBase, RULE_VERSION } from "@/mocks/demoApi/riskModel";
import { bumpTaskVersion, taskVersionOf, workMetaStore } from "@/mocks/demoApi/workMeta";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge, type DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Journal, Project, Schedule, Task, TaskStatus } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 데모 내 업무 API — 06 개인 TODO, 06-2 개인 일정·통합 일정·업무일지·업무별 기록·AI 요약, 12 알림(업무 상세는 projects.ts).
 * 데모 모드의 api 화면(ServerMyWorkPage·ServerNotificationBell)이 보내는 요청을 받아 명세와 같은 형식으로 답한다.
 * 데이터는 데모 저장소(DemoStore: 사용자·프로젝트·업무·일정·알림)를 연결 고리로 읽고 바꾸며, 업무일지는 명세 구조
 * (날짜당 노트 1건 + 업무별 기록)로 이 저장소에 따로 둔다(처음에는 데모 일지에서 옮겨 시작).
 * 10 AI 리스크 v2: 배정 업무 줄의 taskProgress·taskVersion·leafTask·risk, GET /me/risk-overloads(내 공수 전망).
 * 데모의 공식 분석은 현재 데모 업무로 다시 계산하므로 진척률을 바꾸면 판정도 곧바로 바뀐다(실서버는 다음 공식 분석부터).
 * 명세에 없는 것: 개인 일정 삭제(DELETE /me/events/{id})는 데모에서만 동작한다(06-2 보류, docs/backend-requests.md 14-1).
 * 오늘은 데모 기준일(TODAY, 한국 날짜)이다.
 */
export const DEMO_MYWORK_STORAGE_KEY = "coreviaai-demo-api-mywork-v1";

const KST_OFFSET = "+09:00";
const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 366;
const DUE_SOON_DAYS = 3;
const TITLE_MAX = 200;
const MEMO_MAX = 2000;
const WORKLOG_MAX = 10_000;
const TODO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL = /[\u0000-\u001f\u007f]/;
/** 데모 회의에는 시각이 없어 캘린더 회의 시각은 09:00(한국 시각)으로 둔다 */
const MEETING_TIME = "09:00";
/** 내 공수 전망 기간 최대 일수(10 AI 리스크 v2)와 과부하 기준(%) */
const OVERLOAD_MAX_DAYS = 90;
const OVERLOAD_THRESHOLD = 100;

interface StoredNote {
  id: number;
  userId: string;
  logDate: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredEntry {
  id: number;
  userId: string;
  logDate: string;
  taskId: string;
  content: string | null;
  progress: number;
  spentMinutes: number;
  completed: boolean;
  version: number;
}

interface MyworkData {
  notes: StoredNote[];
  entries: StoredEntry[];
  /** `${사용자}:${requestId}` → 만든 개인 할 일(멱등 키) */
  todoRequests: Record<string, { taskId: string; hash: string }>;
  /** 삭제한 개인 할 일(재삭제 204, 재등록 409 TODO_DELETED) */
  deletedTodos: string[];
  aiDraftSeq: number;
}

/* ===== 시각·날짜 ===== */

const kstInstant = (date: string, time = "00:00") => new Date(`${date}T${time}:00${KST_OFFSET}`).toISOString();
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const kstDateOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);
const kstTimeOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16);
/** 실제 있는 날짜만(2026-02-31처럼 넘치는 날짜는 거부) */
const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !TODO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const isInstant = (value: unknown): value is string => typeof value === "string" && /T/.test(value) && !Number.isNaN(Date.parse(value));
const overlaps = (start: string, end: string, from: number, to: number) => Date.parse(start) < to && Date.parse(end) > from;

/* ===== 데모 저장소 값 ===== */

const assigneesOf = (task: Task) => (task.assigneeIds && task.assigneeIds.length > 0 ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : []);
const isMember = (project: Project, userId: string) => project.pmId === userId || project.members.some((m) => m.userId === userId);
const STATUS_TO_DTO: Record<TaskStatus, string> = { todo: "TODO", progress: "IN_PROGRESS", review: "REVIEW", done: "DONE" };
const taskNumber = (task: Task) => toDemoNumber("task", task.id);
const projectNumber = (projectId: string) => toDemoNumber("project", projectId);

/** 배정 업무로 보이는 업무(06·06-2): 프로젝트 멤버이고 WBS·칸반 중 하나가 켜진 프로젝트의 본인 담당 업무 */
const assignedTasks = (state: DemoState, userId: string) =>
  state.tasks.filter((task) => {
    if (task.personal || !task.projectId || !assigneesOf(task).includes(userId)) return false;
    const project = state.projects.find((p) => p.id === task.projectId);
    if (!project || !isMember(project, userId)) return false;
    const features = effectiveFeatures(project);
    return features.includes("wbs") || features.includes("kanban");
  });

const personalTodos = (state: DemoState, userId: string) => state.tasks.filter((task) => task.personal && assigneesOf(task).includes(userId));

/* ===== 업무일지 시드: 데모 일지(하루 여러 건)를 명세 구조로 옮긴다 ===== */

const seedFromJournals = (journals: Journal[]): MyworkData => {
  const notes: StoredNote[] = [];
  const entries: StoredEntry[] = [];
  const byDay = new Map<string, Journal[]>();
  [...journals]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .forEach((journal) => {
      const key = `${journal.userId}|${journal.date}`;
      byDay.set(key, [...(byDay.get(key) ?? []), journal]);
    });
  byDay.forEach((list) => {
    const [first] = list;
    const at = list[list.length - 1].createdAt;
    notes.push({ id: notes.length + 1, userId: first.userId, logDate: first.date, content: list.map((j) => j.content.trim()).filter(Boolean).join("\n\n"), createdAt: first.createdAt, updatedAt: at });
    const byTask = new Map<string, Journal[]>();
    list.filter((j) => j.taskId).forEach((j) => byTask.set(j.taskId as string, [...(byTask.get(j.taskId as string) ?? []), j]));
    byTask.forEach((taskJournals, taskId) => {
      const progress = Math.max(...taskJournals.map((j) => Math.min(100, Math.max(0, Math.round(j.progress)))));
      const minutes = Math.min(1440, Math.round(taskJournals.reduce((sum, j) => sum + j.hours, 0) * 60));
      entries.push({
        id: entries.length + 1,
        userId: first.userId,
        logDate: first.date,
        taskId,
        content: taskJournals.map((j) => j.content.trim()).filter(Boolean).join("\n") || null,
        progress,
        spentMinutes: minutes,
        completed: progress >= 100,
        version: 0,
      });
    });
  });
  return { notes, entries, todoRequests: {}, deletedTodos: [], aiDraftSeq: 0 };
};

const parseData = (raw: unknown): MyworkData | null => {
  if (!isRecord(raw)) return null;
  const notes = everyOrNull<StoredNote>(raw.notes, (n) => isRecord(n) && Number.isInteger(n.id) && typeof n.userId === "string" && isDate(n.logDate) && typeof n.content === "string");
  const entries = everyOrNull<StoredEntry>(raw.entries, (e) => isRecord(e) && Number.isInteger(e.id) && typeof e.taskId === "string" && isDate(e.logDate));
  if (!notes || !entries || !isRecord(raw.todoRequests) || !Array.isArray(raw.deletedTodos)) return null;
  return {
    notes,
    entries,
    todoRequests: raw.todoRequests as MyworkData["todoRequests"],
    deletedTodos: raw.deletedTodos.filter((id): id is string => typeof id === "string"),
    aiDraftSeq: Number.isInteger(raw.aiDraftSeq) ? (raw.aiDraftSeq as number) : 0,
  };
};

/* ===== 응답 모양 ===== */

const urgencyOf = (due: string | null, today: string) => {
  if (!due) return { urgency: 4, overdue: false };
  if (due === today) return { urgency: 0, overdue: false };
  if (due < today) return { urgency: 2, overdue: true };
  return { urgency: daysBetween(today, due) <= DUE_SOON_DAYS ? 1 : 3, overdue: false };
};

const dueOf = (task: Task) => (isDate(task.endDate) ? task.endDate : null);
/** 같은 긴급도·마감일 안의 순서(BE source_order와 같다) */
const SOURCE_ORDER = { PERSONAL: 0, TASK: 1, DELIVERABLE_APPROVAL: 2 } as const;

const personalTodoDto = (task: Task) => ({
  id: taskNumber(task),
  title: task.name,
  dueDate: dueOf(task),
  done: task.status === "done",
  doneAt: task.status === "done" ? task.lastUpdated ?? null : null,
  createdAt: null,
  updatedAt: task.lastUpdated ?? null,
});

const scheduleRange = (schedule: Schedule) => {
  const endDate = schedule.endDate && isDate(schedule.endDate) ? schedule.endDate : schedule.date;
  if (schedule.allDay || !schedule.startTime) return { startAt: kstInstant(schedule.date), endAt: kstInstant(addDays(endDate, 1)), allDay: true };
  return { startAt: kstInstant(schedule.date, schedule.startTime), endAt: kstInstant(endDate, schedule.endTime || schedule.startTime), allDay: false };
};

const scheduleDto = (schedule: Schedule) => ({
  id: toDemoNumber("schedule", schedule.id),
  title: schedule.title,
  ...scheduleRange(schedule),
  memo: schedule.memo ?? null,
  createdAt: null,
  updatedAt: null,
});

const NOTIFICATION_TYPE: Record<string, { type: string; key: string }> = {
  assign: { type: "ASSIGNED", key: "notification.assigned" },
  status: { type: "STATUS_CHANGED", key: "notification.statusChanged" },
  due: { type: "DUE_SOON", key: "notification.dueSoon" },
  mention: { type: "MENTIONED", key: "notification.mentioned" },
  deliverable: { type: "APPROVAL_REQUESTED", key: "notification.approvalRequested" },
  missing: { type: "MISSING_TASK", key: "notification.missingTask" },
  risk: { type: "RISK_UP", key: "notification.riskUp" },
};

/* ===== 입력 확인 ===== */

const textOk = (value: unknown, max: number): value is string => typeof value === "string" && value.trim() !== "" && value.trim().length <= max && !CONTROL.test(value.trim());

const pageOf = function <T>(items: T[], query: URLSearchParams) {
  const pageText = query.get("page");
  const pageNo = pageText === null ? 0 : /^\d{1,6}$/.test(pageText) ? Number(pageText) : null;
  const size = parsePageSize(query.get("size"));
  if (pageNo === null || size === null) return null;
  return { items: items.slice(pageNo * size, pageNo * size + size), page: pageNo, size, hasNext: items.length > (pageNo + 1) * size };
};

/** 개인 TODO 커서: 이 데모에서는 목록 위치(불투명 문자열) */
const encodeCursor = (offset: number) => btoa(`o:${offset}`).replace(/=+$/, "");
const decodeCursor = (cursor: string | null): number | null => {
  if (cursor === null) return 0;
  if (cursor.length > 256) return null;
  try {
    const match = /^o:(\d{1,7})$/.exec(atob(cursor));
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
};

/** [from, to) 시각 범위(06-2: from < to, 366일 이내) */
const instantRange = (query: URLSearchParams) => {
  const from = query.get("from");
  const to = query.get("to");
  if (!isInstant(from) || !isInstant(to)) return null;
  const start = Date.parse(from);
  const end = Date.parse(to);
  if (start >= end || end - start > MAX_RANGE_DAYS * DAY_MS) return null;
  return { start, end };
};

/** [from, to] 날짜 범위(업무일지: from ≤ to, 양끝 포함 366일 이내) */
const dateRange = (from: unknown, to: unknown) => {
  if (!isDate(from) || !isDate(to)) return null;
  const days = daysBetween(from, to);
  return days >= 0 && days < MAX_RANGE_DAYS ? { from, to } : null;
};

export const createMyworkHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, DEMO_MYWORK_STORAGE_KEY, parseData, () => seedFromJournals(demoStoreBridge()?.read().journals ?? []));
  const nowIso = () => context.now().toISOString();

  const withBridge = (run: (bridge: DemoStoreBridge, me: string) => DemoResult): DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    return run(bridge, bridge.read().currentUserId);
  };
  const save = (data: MyworkData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));
  // 업무 version은 업무 API(projects.ts)와 함께 쓴다
  const meta = workMetaStore(context);
  const riskModel = createDemoRiskModel(context);

  /* ----- 06 개인 TODO ----- */
  const listTodos = (bridge: DemoStoreBridge, me: string, query: URLSearchParams): DemoResult => {
    const done = query.get("done");
    if (done !== null && done !== "true" && done !== "false") return fail(400, DEMO_TEXT.invalidRequest);
    const size = parsePageSize(query.get("size"));
    const offset = decodeCursor(query.get("cursor"));
    if (size === null || offset === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const work = meta.read();
    const isLeaf = (task: Task) => !state.tasks.some((t) => t.parentId === task.id);
    // 프로젝트마다 최신 공식 분석을 한 번만 구한다
    const latestByProject = new Map<string, ReturnType<typeof riskModel.latest>>();
    const latestOf = (projectId: string) => {
      if (!latestByProject.has(projectId)) {
        const project = state.projects.find((p) => p.id === projectId);
        latestByProject.set(projectId, project ? riskModel.latest(state, project) : null);
      }
      return latestByProject.get(projectId) ?? null;
    };
    const riskOf = (task: Task) => {
      const run = task.projectId && isLeaf(task) ? latestOf(task.projectId) : null;
      const outcome = run?.result.tasks.find((o) => o.taskId === taskNumber(task));
      return run && outcome ? { snapshotId: run.snapshotId, baseDate: run.base, calculatedAt: calculatedAt(run.base), ruleVersion: RULE_VERSION, delayJudgment: outcome.delayJudgment } : null;
    };
    const rows =
      done === "true"
        ? personalTodos(state, me).filter((t) => t.status === "done").map((t) => ({ task: t, source: "PERSONAL" as const }))
        : [
            ...personalTodos(state, me).filter((t) => t.status !== "done").map((t) => ({ task: t, source: "PERSONAL" as const })),
            ...assignedTasks(state, me).filter((t) => t.status !== "done").map((t) => ({ task: t, source: "TASK" as const })),
          ];
    // 산출물 승인 요청(BE와 같이 진행 중 목록에만, 마감일 없음). 데모에는 승인 요청 번호가 없어 산출물 번호를 쓴다
    const approvals =
      done === "true"
        ? []
        : approvalRequestsForUser(state.projects, state.deliverables, state.users.find((user) => user.id === me)).map(({ deliverable, project }) => ({
            id: toDemoNumber("deliverable", deliverable.id),
            source: "DELIVERABLE_APPROVAL" as const,
            title: deliverable.name,
            dueDate: null,
            done: false,
            doneAt: null,
            projectId: projectNumber(project.id),
            taskStatus: null,
            taskProgress: null,
            taskVersion: null,
            leafTask: null,
            risk: null,
            deliverableId: toDemoNumber("deliverable", deliverable.id),
            ...urgencyOf(null, TODAY),
          }));
    const items = [...rows
      .map(({ task, source }) => {
        const due = dueOf(task);
        return {
          id: taskNumber(task),
          source,
          title: task.name,
          dueDate: due,
          done: source === "PERSONAL" && task.status === "done",
          doneAt: source === "PERSONAL" && task.status === "done" ? task.lastUpdated ?? null : null,
          projectId: source === "TASK" && task.projectId ? projectNumber(task.projectId) : null,
          taskStatus: source === "TASK" ? STATUS_TO_DTO[task.status] : null,
          taskProgress: source === "TASK" ? task.progress : null,
          taskVersion: source === "TASK" ? taskVersionOf(work, task.id) : null,
          leafTask: source === "TASK" ? isLeaf(task) : null,
          risk: source === "TASK" ? riskOf(task) : null,
          ...urgencyOf(due, TODAY),
        };
      }), ...approvals]
      .sort((a, b) => a.urgency - b.urgency || (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] || a.id - b.id);
    const shown = items.slice(offset, offset + size);
    const hasNext = items.length > offset + size;
    return ok({ items: shown, nextCursor: hasNext ? encodeCursor(offset + size) : null, hasNext });
  };

  /* ----- 10 내 공수 전망(GET /me/risk-overloads) ----- */
  /** 기간 기본값은 이번 주 월~일(한국 날짜). 하나만 보내거나 순서가 뒤집히거나 90일을 넘으면 400 */
  const overloadPeriod = (query: URLSearchParams): { start: string; end: string } | null => {
    const start = query.get("startDate");
    const end = query.get("endDate");
    if (start === null && end === null) {
      const weekday = (new Date(`${TODAY}T00:00:00Z`).getUTCDay() + 6) % 7;
      const monday = addDays(TODAY, -weekday);
      return { start: monday, end: addDays(monday, 6) };
    }
    if (!isDate(start) || !isDate(end) || start > end || daysBetween(start, end) + 1 > OVERLOAD_MAX_DAYS) return null;
    return { start, end };
  };

  const myOverloads = (bridge: DemoStoreBridge, me: string, query: URLSearchParams): DemoResult => {
    const period = overloadPeriod(query);
    if (!period) return fail(400, DEMO_TEXT.myOverloadPeriodInvalid, "INVALID_PERIOD");
    const state = bridge.read();
    const meNumber = toDemoNumber("user", me);
    // 최신 공식 분석(프로젝트 목록·내 할 일 판정과 같은 회차)의 기준일로 계산한다
    const base = latestOfficialBase();
    const from = [period.start, nextWorkday(base)].sort().at(-1) as string;
    const workdays = workdaysBetween(from, period.end);
    let effectiveStart: string | null = null;
    let effectiveEnd: string | null = null;
    for (let d = from; workdays > 0 && d <= period.end; d = addWorkDays(d, 1)) if (isWorkday(d)) { effectiveStart = d; break; }
    for (let d = period.end; workdays > 0 && d >= from; d = addWorkDays(d, -1)) if (isWorkday(d)) { effectiveEnd = d; break; }
    // 내가 담당한 업무가 있는 프로젝트마다 같은 기간으로 계산해 내 몫만 더한다(가용 공수는 사람 기준이라 한 번만 센다)
    const projectIds = [...new Set(assignedTasks(state, me).map((t) => t.projectId as string))];
    const tasks = projectIds.flatMap((projectId) => {
      const project = state.projects.find((p) => p.id === projectId);
      if (!project) return [];
      const result = runRiskEngine(riskModel.inputOf(state, project, base, period));
      return result.taskLoads.filter((l) => l.userId === meNumber).map((l) => ({ projectId: projectNumber(projectId), taskId: l.taskId, requiredMd: Math.round(l.requiredMd * 10) / 10 }));
    });
    const status = workdays === 0 ? "NO_REMAINING_WORKDAYS" : tasks.length === 0 ? "NO_INPUT" : "READY";
    const ready = status === "READY";
    const requiredMd = ready ? Math.round(tasks.reduce((sum, t) => sum + t.requiredMd, 0) * 10) / 10 : null;
    const loadPct = ready && requiredMd !== null ? Math.round((requiredMd / workdays) * 100) : null;
    return ok({
      baseDate: base,
      calculatedAt: calculatedAt(base),
      startDate: period.start,
      endDate: period.end,
      effectiveStartDate: effectiveStart,
      effectiveEndDate: effectiveEnd,
      workdays,
      status,
      thresholdPercent: OVERLOAD_THRESHOLD,
      requiredMd,
      availableMd: ready ? workdays : null,
      excessMd: ready && requiredMd !== null ? Math.round((requiredMd - workdays) * 10) / 10 : null,
      loadPct,
      judgment: loadPct === null ? null : loadPct > OVERLOAD_THRESHOLD ? "OVERLOAD_RISK" : "NORMAL",
      tasks: ready ? tasks.sort((a, b) => b.requiredMd - a.requiredMd) : [],
      hasRestrictedTasks: false,
    });
  };

  const readTodoBody = (body: Record<string, unknown> | null) => {
    if (!body || !textOk(body.title, TITLE_MAX)) return { error: fail(400, DEMO_TEXT.invalidRequest) };
    const dueDate = body.dueDate ?? null;
    if (dueDate !== null && !isDate(dueDate)) return { error: fail(400, DEMO_TEXT.invalidTodoDate) };
    return { title: (body.title as string).trim(), dueDate: dueDate as string | null };
  };

  const createTodo = (bridge: DemoStoreBridge, me: string, body: Record<string, unknown> | null): DemoResult => {
    const requestId = body?.requestId;
    if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) return fail(400, DEMO_TEXT.invalidRequest);
    const input = readTodoBody(body);
    if ("error" in input) return input.error as DemoResult;
    const data = store.read();
    const key = `${me}:${requestId}`;
    const hash = JSON.stringify([input.title, input.dueDate]);
    const known = data.todoRequests[key];
    if (known) {
      if (known.hash !== hash) return fail(409, DEMO_TEXT.todoRequestConflict);
      if (data.deletedTodos.includes(known.taskId)) return fail(409, DEMO_TEXT.todoDeleted);
      const existing = bridge.read().tasks.find((t) => t.id === known.taskId);
      if (existing) return ok(personalTodoDto(existing));
    }
    const at = nowIso();
    const id = `t${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const task: Task = {
      id,
      projectId: null,
      parentId: null,
      level: 2,
      stage: null,
      name: input.title,
      type: "task",
      assigneeId: me,
      assigneeIds: [me],
      startDate: input.dueDate ?? "",
      endDate: input.dueDate ?? "",
      estimate: 0,
      progress: 0,
      status: "todo",
      priority: "normal",
      description: "",
      doneCondition: "",
      predecessors: [],
      order: 0,
      personal: true,
      lastUpdated: at,
    };
    bridge.update((state) => ({ ...state, tasks: [...state.tasks, task] }));
    data.todoRequests[key] = { taskId: id, hash };
    return save(data, ok(personalTodoDto(task)));
  };

  const findOwnTodo = (bridge: DemoStoreBridge, me: string, rawId: string) => {
    const number = parsePositiveInt(rawId);
    if (number === null) return { error: fail(400, DEMO_TEXT.invalidRequest) };
    const taskId = fromDemoNumber("task", number);
    const task = bridge.read().tasks.find((t) => t.id === taskId && t.personal && assigneesOf(t).includes(me));
    return task ? { task } : { error: fail(404, DEMO_TEXT.todoNotFound), taskId };
  };

  const todoRoute = (bridge: DemoStoreBridge, me: string, method: string, rawId: string, body: Record<string, unknown> | null): DemoResult => {
    const found = findOwnTodo(bridge, me, rawId);
    if (method === "DELETE") {
      if ("task" in found && found.task) {
        const { task } = found;
        bridge.update((state) => ({ ...state, tasks: state.tasks.filter((t) => t.id !== task.id) }));
        const data = store.read();
        data.deletedTodos = [...new Set([...data.deletedTodos, task.id])];
        return save(data, ok(null));
      }
      // 이미 지운 본인 항목은 204(멱등), 그 밖은 404
      return found.taskId && store.read().deletedTodos.includes(found.taskId) ? ok(null) : (found.error as DemoResult);
    }
    if (!("task" in found) || !found.task) return found.error as DemoResult;
    const { task } = found;
    if (method === "GET") return ok(personalTodoDto(task));
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const input = readTodoBody(body);
    if ("error" in input) return input.error as DemoResult;
    if (typeof body?.done !== "boolean") return fail(400, DEMO_TEXT.invalidRequest);
    const status: TaskStatus = body.done ? "done" : "todo";
    const unchanged = task.name === input.title && dueOf(task) === input.dueDate && (task.status === "done") === body.done;
    if (unchanged) return ok(personalTodoDto(task));
    const next: Task = { ...task, name: input.title, startDate: input.dueDate ?? "", endDate: input.dueDate ?? "", status, progress: body.done ? 100 : 0, lastUpdated: nowIso() };
    bridge.update((state) => ({ ...state, tasks: state.tasks.map((t) => (t.id === task.id ? next : t)) }));
    return ok(personalTodoDto(next));
  };

  /* ----- 06-2 개인 일정 ----- */
  const readEventBody = (body: Record<string, unknown> | null) => {
    if (!body || !textOk(body.title, TITLE_MAX) || !isInstant(body.startAt) || !isInstant(body.endAt)) return { error: fail(400, DEMO_TEXT.invalidRequest) };
    const memo = body.memo ?? null;
    if (memo !== null && (typeof memo !== "string" || memo.length > MEMO_MAX)) return { error: fail(400, DEMO_TEXT.invalidRequest) };
    if (Date.parse(body.startAt) >= Date.parse(body.endAt)) return { error: fail(400, DEMO_TEXT.invalidSchedulePeriod) };
    const allDay = body.allDay === true;
    const startAt = body.startAt;
    const endAt = body.endAt;
    // 종일은 시작일 00:00 ~ 종료일 다음 날 00:00(한국 시각)
    const date = kstDateOf(startAt);
    const endDate = allDay ? addDays(kstDateOf(endAt), -1) : kstDateOf(endAt);
    return {
      fields: {
        title: (body.title as string).trim(),
        date,
        endDate: endDate < date ? date : endDate,
        startTime: allDay ? "" : kstTimeOf(startAt),
        endTime: allDay ? "" : kstTimeOf(endAt),
        allDay,
        memo: typeof memo === "string" && memo.trim() ? memo.trim() : undefined,
      },
    };
  };

  const eventsRoute = (bridge: DemoStoreBridge, me: string, method: string, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult => {
    if (method === "GET") {
      const range = instantRange(query);
      if (!range) return fail(400, DEMO_TEXT.invalidQueryRange);
      const items = bridge
        .read()
        .schedules.filter((s) => s.userId === me)
        .map(scheduleDto)
        .filter((s) => overlaps(s.startAt, s.endAt, range.start, range.end))
        .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.id - b.id);
      const result = pageOf(items, query);
      return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const input = readEventBody(body);
    if ("error" in input) return input.error as DemoResult;
    const schedule: Schedule = { id: `s${Date.now()}${Math.floor(Math.random() * 1000)}`, userId: me, type: "personal", projectId: null, ...input.fields };
    bridge.update((state) => ({ ...state, schedules: [...state.schedules, schedule] }));
    return ok(scheduleDto(schedule));
  };

  const eventRoute = (bridge: DemoStoreBridge, me: string, method: string, rawId: string, body: Record<string, unknown> | null): DemoResult => {
    const number = parsePositiveInt(rawId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const scheduleId = fromDemoNumber("schedule", number);
    const schedule = bridge.read().schedules.find((s) => s.id === scheduleId && s.userId === me);
    if (!schedule) return fail(404, DEMO_TEXT.scheduleNotFound);
    if (method === "DELETE") {
      // 명세에 없는 데모 전용 동작(06-2 삭제 API 보류)
      bridge.update((state) => ({ ...state, schedules: state.schedules.filter((s) => s.id !== schedule.id) }));
      return ok(null);
    }
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const input = readEventBody(body);
    if ("error" in input) return input.error as DemoResult;
    const next: Schedule = { ...schedule, ...input.fields };
    bridge.update((state) => ({ ...state, schedules: state.schedules.map((s) => (s.id === schedule.id ? next : s)) }));
    return ok(scheduleDto(next));
  };

  /* ----- 06-2 통합 일정 ----- */
  const calendar = (bridge: DemoStoreBridge, me: string, query: URLSearchParams): DemoResult => {
    const range = instantRange(query);
    if (!range) return fail(400, DEMO_TEXT.invalidQueryRange);
    const state = bridge.read();
    const data = store.read();
    const spentOf = (taskId: string) => data.entries.filter((e) => e.taskId === taskId).reduce((sum, e) => sum + e.spentMinutes, 0);
    const projectItem = { taskStatus: null, progress: null, spentMinutes: null };
    const memberProjects = state.projects.filter((p) => isMember(p, me));
    const items = [
      ...state.schedules
        .filter((s) => s.userId === me)
        .map((s) => ({ ...scheduleDto(s), source: "PERSONAL", projectId: null, ...projectItem })),
      ...assignedTasks(state, me)
        .filter((t) => isDate(t.startDate) && isDate(t.endDate))
        .map((t) => ({
          id: taskNumber(t),
          source: "TASK",
          title: t.name,
          startAt: kstInstant(t.startDate),
          endAt: kstInstant(addDays(t.endDate, 1)),
          allDay: true,
          projectId: projectNumber(t.projectId as string),
          taskStatus: STATUS_TO_DTO[t.status],
          progress: t.progress,
          spentMinutes: spentOf(t.id),
        })),
      ...memberProjects
        .filter((p) => effectiveFeatures(p).includes("wbs"))
        .flatMap((p) =>
          p.milestones
            .filter((m) => isDate(m.date))
            .map((m) => ({ id: toDemoNumber("milestone", m.id), source: "MILESTONE", title: m.name, startAt: kstInstant(m.date), endAt: kstInstant(addDays(m.date, 1)), allDay: true, projectId: projectNumber(p.id), ...projectItem })),
        ),
      ...state.meetings
        .filter((m) => isDate(m.date) && memberProjects.some((p) => p.id === m.projectId && effectiveFeatures(p).includes("meeting")))
        .map((m) => {
          const at = kstInstant(m.date, MEETING_TIME);
          return { id: toDemoNumber("meeting", m.id), source: "MEETING", title: m.title, startAt: at, endAt: at, allDay: false, projectId: projectNumber(m.projectId), ...projectItem };
        }),
    ]
      // 회의는 시작·종료가 같은 점 구간이라 [from, to) 안의 시각이면 포함
      .filter((item) => (item.startAt === item.endAt ? Date.parse(item.startAt) >= range.start && Date.parse(item.startAt) < range.end : overlaps(item.startAt, item.endAt, range.start, range.end)))
      .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.source.localeCompare(b.source) || a.id - b.id);
    const result = pageOf(items, query);
    return result ? ok({ items: result.items, page: result.page, size: result.size, hasNext: result.hasNext }) : fail(400, DEMO_TEXT.invalidRequest);
  };

  /* ----- 06-2 업무일지 ----- */
  const noteDto = (note: StoredNote) => ({ logDate: note.logDate, content: note.content, createdAt: note.createdAt, updatedAt: note.updatedAt });
  const entryDto = (entry: StoredEntry) => ({
    id: entry.id,
    taskId: toDemoNumber("task", entry.taskId),
    logDate: entry.logDate,
    content: entry.content,
    progress: entry.progress,
    spentMinutes: entry.spentMinutes,
    completed: entry.completed,
    version: entry.version,
  });

  const worklogs = (me: string, method: string, query: URLSearchParams): DemoResult => {
    if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
    const range = dateRange(query.get("from"), query.get("to"));
    if (!range) return fail(400, DEMO_TEXT.invalidQueryRange);
    const items = store
      .read()
      .notes.filter((n) => n.userId === me && n.logDate >= range.from && n.logDate <= range.to)
      .sort((a, b) => a.logDate.localeCompare(b.logDate))
      .map(noteDto);
    return ok(items);
  };

  const worklog = (me: string, method: string, logDate: string, body: Record<string, unknown> | null): DemoResult => {
    if (!isDate(logDate)) return fail(400, DEMO_TEXT.invalidRequest);
    const data = store.read();
    const note = data.notes.find((n) => n.userId === me && n.logDate === logDate);
    if (method === "GET") return note ? ok(noteDto(note)) : fail(404, DEMO_TEXT.worklogNotFound);
    if (method !== "PUT") return fail(404, DEMO_TEXT.notFound);
    const content = body?.content ?? "";
    if (typeof content !== "string") return fail(400, DEMO_TEXT.invalidRequest);
    if (content.length > WORKLOG_MAX) return fail(400, DEMO_TEXT.worklogTooLong);
    if (note) {
      // 같은 내용이면 수정 시각도 바꾸지 않는다(06-2)
      if (note.content === content) return ok(noteDto(note));
      note.content = content;
      note.updatedAt = nowIso();
      return save(data, ok(noteDto(note)));
    }
    const at = nowIso();
    const created: StoredNote = { id: data.notes.reduce((max, n) => Math.max(max, n.id), 0) + 1, userId: me, logDate, content, createdAt: at, updatedAt: at };
    data.notes.push(created);
    return save(data, ok(noteDto(created)));
  };

  const worklogTasks = (me: string, logDate: string, query: URLSearchParams): DemoResult => {
    if (!isDate(logDate)) return fail(400, DEMO_TEXT.invalidRequest);
    const items = store
      .read()
      .entries.filter((e) => e.userId === me && e.logDate === logDate)
      .sort((a, b) => a.id - b.id)
      .map(entryDto);
    const result = pageOf(items, query);
    return result ? ok({ items: result.items, page: result.page, size: result.size, hasNext: result.hasNext }) : fail(400, DEMO_TEXT.invalidRequest);
  };

  const saveWorklogTask = (bridge: DemoStoreBridge, me: string, logDate: string, rawTaskId: string, body: Record<string, unknown> | null): DemoResult => {
    const number = parsePositiveInt(rawTaskId);
    if (!isDate(logDate) || number === null || !body) return fail(400, DEMO_TEXT.invalidRequest);
    const { progress, spentMinutes, completed, taskVersion: sentTaskVersion, version } = body;
    const content = body.content ?? null;
    if (
      !Number.isInteger(progress) || (progress as number) < 0 || (progress as number) > 100 ||
      !Number.isInteger(spentMinutes) || (spentMinutes as number) < 0 || (spentMinutes as number) > 1440 ||
      typeof completed !== "boolean" || !Number.isInteger(sentTaskVersion) || !Number.isInteger(version) ||
      (content !== null && (typeof content !== "string" || content.length > WORKLOG_MAX))
    ) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    if (completed && progress !== 100) return fail(400, DEMO_TEXT.invalidRequest);
    const taskId = fromDemoNumber("task", number);
    const task = bridge.read().tasks.find((t) => t.id === taskId && !t.personal);
    if (!task) return fail(404, DEMO_TEXT.taskNotFound);
    // 업무일지로 진척률을 바꾸는 것도 업무 수정이다(BE WorklogTaskService)
    const state = bridge.read();
    const project = state.projects.find((p) => p.id === task.projectId);
    if (!project) return fail(404, DEMO_TEXT.taskNotFound);
    const allowed = demoActionGate(context, { state, project, me }, "TASK_EDIT");
    if (allowed.pass === false) return allowed.result;
    if (!assigneesOf(task).includes(me)) return fail(403, DEMO_TEXT.assigneeOnly);
    const data = store.read();
    const entry = data.entries.find((e) => e.userId === me && e.logDate === logDate && e.taskId === task.id);
    const trimmed = typeof content === "string" && content.trim() ? content.trim() : null;
    // 같은 값 재전송은 시간을 중복 가산하지 않는다(06-2)
    if (entry && entry.content === trimmed && entry.progress === progress && entry.spentMinutes === spentMinutes && entry.completed === completed) return ok(entryDto(entry));
    const work = meta.read();
    if (sentTaskVersion !== taskVersionOf(work, task.id) || version !== (entry?.version ?? 0)) return fail(409, DEMO_TEXT.concurrentModification);
    const next: StoredEntry = entry
      ? { ...entry, content: trimmed, progress: progress as number, spentMinutes: spentMinutes as number, completed, version: entry.version + 1 }
      : { id: data.entries.reduce((max, e) => Math.max(max, e.id), 0) + 1, userId: me, logDate, taskId: task.id, content: trimmed, progress: progress as number, spentMinutes: spentMinutes as number, completed, version: 1 };
    data.entries = entry ? data.entries.map((e) => (e.id === entry.id ? next : e)) : [...data.entries, next];
    bumpTaskVersion(work, task.id);
    if (!meta.write(work)) return fail(500, DEMO_TEXT.storageFailed);
    // 업무 진척률·완료를 데모 업무에도 반영한다(데모 WBS·칸반이 같은 값을 보인다)
    const status: TaskStatus = completed ? "done" : task.status === "done" ? "progress" : task.status;
    bridge.update((state) => ({ ...state, tasks: state.tasks.map((t) => (t.id === task.id ? { ...t, progress: progress as number, status, lastUpdated: nowIso() } : t)) }));
    return save(data, ok(entryDto(next)));
  };

  /** AI 업무일지 요약(06-2). 데모는 AI 대신 문장 규칙으로 나누고, 그 사실을 warnings로 알린다 */
  const summarize = (me: string, body: Record<string, unknown> | null): DemoResult => {
    const range = dateRange(body?.from, body?.to);
    if (!range) return fail(400, DEMO_TEXT.invalidQueryRange);
    const data = store.read();
    const notes = data.notes.filter((n) => n.userId === me && n.logDate >= range.from && n.logDate <= range.to).sort((a, b) => a.logDate.localeCompare(b.logDate));
    const days = daysBetween(range.from, range.to);
    const written = new Set(notes.map((n) => n.logDate));
    const missingDates = Array.from({ length: days + 1 }, (_, i) => addDays(range.from, i)).filter((d) => !written.has(d));
    const insufficientDates = notes.filter((n) => n.content.trim() === "").map((n) => n.logDate);
    const valid = notes.filter((n) => n.content.trim() !== "");
    const empty = { completed: [], inProgress: [], issues: [], warnings: [], sources: [] };
    if (valid.length === 0) return ok({ aiDraftId: null, ...empty, missingDates, insufficientDates });
    const buckets: Record<"done" | "progress" | "issue", { text: string; sourceWorklogIds: number[] }[]> = { done: [], progress: [], issue: [] };
    [...valid].reverse().forEach((note) => {
      note.content
        .split(/\n+/)
        .map((line) => condense(line))
        .filter(Boolean)
        .forEach((text) => {
          const journal: Journal = { id: String(note.id), date: note.logDate, userId: me, content: text, taskId: null, progress: 0, hours: 0, createdAt: note.createdAt };
          buckets[classifyJournal(journal, undefined, TODAY)].push({ text, sourceWorklogIds: [note.id] });
        });
    });
    data.aiDraftSeq += 1;
    return save(
      data,
      ok({
        aiDraftId: data.aiDraftSeq,
        completed: buckets.done,
        inProgress: buckets.progress,
        issues: buckets.issue,
        warnings: [DEMO_TEXT.ruleBasedSummary],
        sources: valid.map((n) => ({ worklogId: n.id, date: n.logDate, url: `/api/me/worklogs/${n.logDate}` })),
        missingDates,
        insufficientDates,
      }),
    );
  };

  /* ----- 12 알림 ----- */
  const notificationDto = (state: DemoState, n: DemoState["notifications"][number]) => {
    const kind = NOTIFICATION_TYPE[n.type] ?? NOTIFICATION_TYPE.assign;
    const task = n.taskId ? state.tasks.find((t) => t.id === n.taskId) : undefined;
    const taskName = n.taskName ?? task?.name;
    const params: Record<string, string> = {};
    if (taskName) params.taskName = taskName;
    if (n.type === "status" && task) params.status = STATUS_TO_DTO[task.status];
    if (n.type === "due" && task && isDate(task.endDate)) params.endDate = task.endDate;
    return {
      id: toDemoNumber("notification", n.id),
      notificationType: kind.type,
      projectId: n.projectId ? projectNumber(n.projectId) : null,
      targetType: n.taskId ? "TASK" : n.projectId ? "PROJECT" : null,
      targetId: n.taskId ? toDemoNumber("task", n.taskId) : n.projectId ? projectNumber(n.projectId) : null,
      messageKey: kind.key,
      messageParams: params,
      channel: "IN_APP",
      readAt: n.read ? n.createdAt : null,
      createdAt: n.createdAt,
    };
  };

  const notifications = (bridge: DemoStoreBridge, method: string, path: string, query: URLSearchParams): DemoResult | null => {
    const state = bridge.read();
    // 받는 사람이 정해진 알림(멘션 등)은 그 사람에게만 보인다
    const mine = state.notifications.filter((n) => !n.userId || n.userId === state.currentUserId);
    if (path === "/notifications") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const unreadOnly = query.get("unreadOnly");
      if (unreadOnly !== null && unreadOnly !== "true" && unreadOnly !== "false") return fail(400, DEMO_TEXT.invalidRequest);
      const size = parsePageSize(query.get("size"));
      const cursorText = query.get("cursor");
      const cursor = cursorText === null ? Number.MAX_SAFE_INTEGER : parsePositiveInt(cursorText);
      if (size === null || cursor === null) return fail(400, DEMO_TEXT.invalidRequest);
      const items = mine
        .filter((n) => unreadOnly !== "true" || !n.read)
        .map((n) => notificationDto(state, n))
        .filter((n) => n.id < cursor)
        .sort((a, b) => b.id - a.id);
      const shown = items.slice(0, size);
      const hasNext = items.length > size;
      return ok({ items: shown, nextCursor: hasNext ? String(shown[shown.length - 1].id) : null, hasNext });
    }
    if (path === "/notifications/unread-count") return method === "GET" ? ok({ unreadCount: mine.filter((n) => !n.read).length }) : fail(404, DEMO_TEXT.notFound);
    const match = /^\/notifications\/([^/]+)\/read$/.exec(path);
    if (!match) return null;
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const number = parsePositiveInt(match[1]);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const target = mine.find((n) => toDemoNumber("notification", n.id) === number);
    if (!target) return fail(404, DEMO_TEXT.notificationNotFound);
    const next = bridge.update((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === target.id ? { ...n, read: true } : n)) }));
    return ok(notificationDto(next, { ...target, read: true }));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    const query = url.searchParams;
    if (path === "/me/todos") return withBridge((bridge, me) => (method === "GET" ? listTodos(bridge, me, query) : method === "POST" ? createTodo(bridge, me, body) : fail(404, DEMO_TEXT.notFound)));
    const todo = /^\/me\/todos\/([^/]+)$/.exec(path);
    if (todo) return withBridge((bridge, me) => todoRoute(bridge, me, method, todo[1], body));
    if (path === "/me/risk-overloads") return withBridge((bridge, me) => (method === "GET" ? myOverloads(bridge, me, query) : fail(404, DEMO_TEXT.notFound)));
    if (path === "/me/events") return withBridge((bridge, me) => eventsRoute(bridge, me, method, query, body));
    const event = /^\/me\/events\/([^/]+)$/.exec(path);
    if (event) return withBridge((bridge, me) => eventRoute(bridge, me, method, event[1], body));
    if (path === "/me/calendar") return withBridge((bridge, me) => (method === "GET" ? calendar(bridge, me, query) : fail(404, DEMO_TEXT.notFound)));
    if (path === "/me/worklogs") return withBridge((_, me) => worklogs(me, method, query));
    if (path === "/me/worklogs/summary") return withBridge((_, me) => (method === "POST" ? summarize(me, body) : fail(404, DEMO_TEXT.notFound)));
    const taskEntries = /^\/me\/worklogs\/([^/]+)\/tasks$/.exec(path);
    if (taskEntries) return withBridge((_, me) => (method === "GET" ? worklogTasks(me, taskEntries[1], query) : fail(404, DEMO_TEXT.notFound)));
    const taskEntry = /^\/me\/worklogs\/([^/]+)\/tasks\/([^/]+)$/.exec(path);
    if (taskEntry) return withBridge((bridge, me) => (method === "PUT" ? saveWorklogTask(bridge, me, taskEntry[1], taskEntry[2], body) : fail(404, DEMO_TEXT.notFound)));
    const day = /^\/me\/worklogs\/([^/]+)$/.exec(path);
    if (day) return withBridge((_, me) => worklog(me, method, day[1], body));
    if (path === "/notifications" || path.startsWith("/notifications/")) {
      const bridge = demoStoreBridge();
      if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
      return notifications(bridge, method, path, query);
    }
    return null;
  };
};
