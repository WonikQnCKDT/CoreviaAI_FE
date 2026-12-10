import { analyzeMeetingContent, inferStage } from "@/features/knowledge/utils/aiDraft";
import { kstDateOf } from "@/features/mywork/utils/scheduleRules";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { stageOfPhase, stagesOf } from "@/mocks/demoApi/phases";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { DEMO_TEXT, demoText } from "@/mocks/demoApi/text";
import { fail, isRecord, ok, parsePageSize, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge, type DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, KnowledgeDoc, Meeting, MeetingActionItem, Project, RoleKey, StageKey, Task } from "@/types";
import { businessDaysBetween } from "@/utils/business";
import { addDays, TODAY } from "@/utils/date";

/**
 * 데모 회의록 API — 08 명세(목록·상세·작성·수정·삭제, AI 회의록 정리)와,
 * 서버에 아직 없는 두 기능을 docs/backend-requests.md 14-3 제안 형식으로 흉내 낸다.
 * - 액션아이템 → 업무: POST .../meetings/{meetingId}/action-items/{actionItemId}/task (FR-DOC-03, PM 승인)
 * - 지식 허브 저장: POST .../meetings/{meetingId}/knowledge-document (FR-KB-01, 멤버)
 * 회의록 본문(제목·날짜·참석자·내용·결정사항·액션아이템)은 데모 저장소(DemoStore)를 그대로 쓰고,
 * 명세에만 있는 값(version·작성자·회의 시각·외부 참석자·requestId)은 여기 저장소에 둔다.
 */

const STORAGE_KEY = "coreviaai-demo-api-meeting-v1";
const MAX_ITEMS = 100;
const TITLE_MAX = 200;
const CONTENT_MAX = 50000;
const ITEM_MAX = 1000;
const EXTERNAL_MAX = 50;
const KEYWORD_MAX = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MeetingMeta {
  versions: Record<string, number>;
  /** 회의록 ID → 작성자(없으면 프로젝트 PM) */
  authors: Record<string, string>;
  /** 회의록 ID → 회의 시각(UTC ISO). 없으면 회의 날짜 09:00(한국 시각) */
  heldAt: Record<string, string>;
  /** 회의록 ID → 외부 참석자 이름 */
  externals: Record<string, string[]>;
  /** 프로젝트|작성자|requestId → 만든 회의록과 요청 내용 */
  requests: Record<string, { meetingId: string; hash: string }>;
  deleted: string[];
  aiDraftSeq: number;
}

const empty = (): MeetingMeta => ({ versions: {}, authors: {}, heldAt: {}, externals: {}, requests: {}, deleted: [], aiDraftSeq: 0 });
const parse = (raw: unknown): MeetingMeta | null => {
  if (!isRecord(raw)) return null;
  const maps: (keyof MeetingMeta)[] = ["versions", "authors", "heldAt", "externals", "requests"];
  if (!maps.every((key) => isRecord(raw[key])) || !Array.isArray(raw.deleted)) return null;
  return { ...(raw as unknown as MeetingMeta), aiDraftSeq: Number.isInteger(raw.aiDraftSeq) ? (raw.aiDraftSeq as number) : 0 };
};

const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const isInstant = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
const filled = (value: unknown, max: number): value is string => typeof value === "string" && value.trim() !== "" && value.length <= max;
const uid = (prefix: string) => `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`;
const roleOf = (project: Project, userId: string): RoleKey | null =>
  project.pmId === userId ? "pm" : project.members.find((m) => m.userId === userId)?.role ?? null;
const assigneesOf = (task: Task) => (task.assigneeIds && task.assigneeIds.length > 0 ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : []);

interface Scope {
  bridge: DemoStoreBridge;
  state: DemoState;
  project: Project;
  me: string;
  role: RoleKey | null;
}

interface Normalized {
  title: string;
  heldAt: string;
  content: string;
  members: string[];
  externals: string[];
  decisions: string[];
  actionItems: { content: string; assignee: string | null; dueDate: string | null }[];
}

export const createMeetingHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, STORAGE_KEY, parse, empty);

  const scopeOf = (rawProjectId: string): Scope | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const project = state.projects.find((p) => p.id === fromDemoNumber("project", number));
    const me = state.currentUserId;
    const user = state.users.find((u) => u.id === me);
    if (!project || !user) return fail(404, DEMO_TEXT.projectNotFound);
    const role = roleOf(project, me);
    // 공개 범위(03): 시스템 관리자 불가, 경영진은 소속 범위(하위 부서 포함) 전부, 부서 공개는 주관 부서 소속자
    if (!canSeeDemoProject(context, state, project, me)) return fail(404, DEMO_TEXT.projectNotFound);
    if (!effectiveFeatures(project).includes("meeting")) return fail(404, DEMO_TEXT.featureDisabled);
    return { bridge, state, project, me, role };
  };
  const isScope = (value: Scope | DemoResult): value is Scope => "project" in value;

  /* ===== 응답 ===== */

  const authorOf = (meta: MeetingMeta, meeting: Meeting, project: Project) => meta.authors[meeting.id] ?? project.pmId;
  const heldAtOf = (meta: MeetingMeta, meeting: Meeting) => meta.heldAt[meeting.id] ?? new Date(`${meeting.date}T09:00:00+09:00`).toISOString();
  const nameOf = (state: DemoState, userId: string | null) => (userId ? state.users.find((u) => u.id === userId)?.name ?? null : null);

  const summaryDto = (state: DemoState, meta: MeetingMeta, project: Project, meeting: Meeting) => {
    const author = authorOf(meta, meeting, project);
    return {
      id: toDemoNumber("meeting", meeting.id),
      title: meeting.title,
      heldAt: heldAtOf(meta, meeting),
      authorUserId: toDemoNumber("user", author),
      authorName: nameOf(state, author),
      version: meta.versions[meeting.id] ?? 0,
      createdAt: meeting.createdAt,
      updatedAt: meeting.updatedAt,
    };
  };

  const detailDto = (state: DemoState, meta: MeetingMeta, project: Project, meeting: Meeting) => ({
    ...summaryDto(state, meta, project, meeting),
    projectId: toDemoNumber("project", project.id),
    content: meeting.content || null,
    attendees: [
      ...meeting.attendees.map((userId) => ({ userId: toDemoNumber("user", userId), name: nameOf(state, userId), external: false })),
      ...(meta.externals[meeting.id] ?? []).map((name) => ({ userId: null, name, external: true })),
    ].map((a, index) => ({ id: index + 1, ...a })),
    decisions: meeting.decisions.map((content, index) => ({ id: index + 1, content, sortOrder: index + 1, source: "MANUAL" })),
    actionItems: meeting.actionItems.map((a) => ({
      id: toDemoNumber("actionItem", a.id),
      content: a.text,
      assigneeUserId: a.assigneeId ? toDemoNumber("user", a.assigneeId) : null,
      assigneeName: nameOf(state, a.assigneeId),
      dueDate: isDate(a.dueDate) ? a.dueDate : null,
      status: a.taskId ? "CONVERTED" : "OPEN",
      source: "MANUAL",
      taskId: a.taskId ? toDemoNumber("task", a.taskId) : null,
    })),
    // 제안 필드(14-3): 지식 허브에 저장한 문서
    knowledgeDocumentId: meeting.kbDocId ? toDemoNumber("knowledgeDoc", meeting.kbDocId) : null,
  });

  const findMeeting = (scope: Scope, rawId: string): Meeting | DemoResult => {
    const number = parsePositiveInt(rawId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const meetingId = fromDemoNumber("meeting", number);
    return scope.state.meetings.find((m) => m.id === meetingId && m.projectId === scope.project.id) ?? fail(404, DEMO_TEXT.meetingNotFound);
  };
  const isMeeting = (value: Meeting | DemoResult): value is Meeting => "projectId" in value;

  /* ===== 목록 ===== */

  const list = (scope: Scope, query: URLSearchParams): DemoResult => {
    const size = parsePageSize(query.get("size"));
    const keyword = (query.get("keyword") ?? "").trim();
    if (size === null || keyword.length > KEYWORD_MAX) return fail(400, DEMO_TEXT.invalidRequest);
    const meta = store.read();
    const needle = keyword.toLowerCase();
    const matches = (m: Meeting) =>
      !needle || [m.title, m.content, ...m.decisions, ...m.actionItems.map((a) => a.text)].some((text) => text.toLowerCase().includes(needle));
    const rows = scope.state.meetings
      .filter((m) => m.projectId === scope.project.id && matches(m))
      .map((m) => summaryDto(scope.state, meta, scope.project, m))
      .sort((a, b) => b.heldAt.localeCompare(a.heldAt) || b.id - a.id);
    // 커서 = "검색어|마지막 항목 ID". 다른 검색어의 커서는 거부한다
    const cursor = query.get("cursor");
    let start = 0;
    if (cursor) {
      const split = cursor.lastIndexOf("|");
      const lastId = Number(cursor.slice(split + 1));
      const index = rows.findIndex((r) => r.id === lastId);
      if (split < 0 || cursor.slice(0, split) !== keyword || index < 0) return fail(400, DEMO_TEXT.invalidCursor);
      start = index + 1;
    }
    const items = rows.slice(start, start + size);
    const hasNext = rows.length > start + size;
    return ok({ items, nextCursor: hasNext ? `${keyword}|${items[items.length - 1].id}` : null, hasNext });
  };

  /* ===== 작성·수정 ===== */

  const activeUser = (scope: Scope, value: unknown): string | null => {
    if (!Number.isInteger(value) || (value as number) < 1) return null;
    const userId = fromDemoNumber("user", value as number);
    const user = userId ? scope.state.users.find((u) => u.id === userId) : undefined;
    return user && user.active ? user.id : null;
  };

  /** 08 생성·수정 본문 검증. 형식 오류는 공통 400, 참석자·내용 규칙은 전용 400 */
  const normalize = (scope: Scope, body: Record<string, unknown>): Normalized | DemoResult => {
    const { title, heldAt, content, attendees, decisions, actionItems } = body;
    if (!filled(title, TITLE_MAX) || !isInstant(heldAt)) return fail(400, DEMO_TEXT.invalidRequest);
    if (content !== null && content !== undefined && (typeof content !== "string" || content.length > CONTENT_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
    if (!Array.isArray(attendees) || !Array.isArray(decisions) || !Array.isArray(actionItems)) return fail(400, DEMO_TEXT.invalidRequest);
    if (attendees.length > MAX_ITEMS || decisions.length > MAX_ITEMS || actionItems.length > MAX_ITEMS) return fail(400, DEMO_TEXT.invalidRequest);

    const members: string[] = [];
    const externals: string[] = [];
    for (const raw of attendees as unknown[]) {
      if (!isRecord(raw)) return fail(400, DEMO_TEXT.invalidMeetingAttendee);
      const hasUser = raw.userId !== undefined && raw.userId !== null;
      const hasExternal = raw.externalName !== undefined && raw.externalName !== null;
      if (hasUser === hasExternal) return fail(400, DEMO_TEXT.invalidMeetingAttendee);
      if (hasUser) {
        const userId = activeUser(scope, raw.userId);
        if (!userId || members.includes(userId)) return fail(400, DEMO_TEXT.invalidMeetingAttendee);
        members.push(userId);
      } else {
        if (!filled(raw.externalName, EXTERNAL_MAX)) return fail(400, DEMO_TEXT.invalidMeetingAttendee);
        const name = (raw.externalName as string).trim();
        if (externals.includes(name)) return fail(400, DEMO_TEXT.invalidMeetingAttendee);
        externals.push(name);
      }
    }
    if (!(decisions as unknown[]).every((d) => filled(d, ITEM_MAX))) return fail(400, DEMO_TEXT.invalidMeetingContent);
    const items: Normalized["actionItems"] = [];
    for (const raw of actionItems as unknown[]) {
      if (!isRecord(raw) || !filled(raw.content, ITEM_MAX)) return fail(400, DEMO_TEXT.invalidMeetingContent);
      const hasAssignee = raw.assigneeUserId !== undefined && raw.assigneeUserId !== null;
      const assignee = hasAssignee ? activeUser(scope, raw.assigneeUserId) : null;
      if (hasAssignee && !assignee) return fail(400, DEMO_TEXT.invalidMeetingContent);
      const due = raw.dueDate ?? null;
      if (due !== null && !isDate(due)) return fail(400, DEMO_TEXT.invalidRequest);
      items.push({ content: (raw.content as string).trim(), assignee, dueDate: due as string | null });
    }
    return {
      title: (title as string).trim(),
      heldAt: new Date(heldAt as string).toISOString(),
      content: typeof content === "string" ? content : "",
      members,
      externals,
      decisions: (decisions as string[]).map((d) => d.trim()),
      actionItems: items,
    };
  };
  const isNormalized = (value: Normalized | DemoResult): value is Normalized => "heldAt" in value && !("ok" in value);

  const toActionItems = (scope: Scope, items: Normalized["actionItems"]): MeetingActionItem[] =>
    items.map((item) => ({
      id: uid("ma"),
      text: item.content,
      assigneeId: item.assignee,
      dueDate: item.dueDate ?? "",
      estimate: 1,
      stage: stagesOf(scope.project).find((stage) => stage === inferStage(item.content)) ?? scope.project.stage,
      approved: false,
      taskId: null,
    }));

  /** 작성·수정·삭제·AI 정리의 공통 권한(BE MeetingAccessPolicy.getWritableProject). 막히면 그 응답, 통과하면 null */
  const denyWrite = (scope: Scope): DemoResult | null => {
    if (scope.role === null) return fail(403, DEMO_TEXT.meetingWriteForbidden);
    const allowed = demoActionGate(context, scope, "MEETING_EDIT");
    return allowed.pass === false ? allowed.result : null;
  };

  const create = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyWrite(scope);
    if (denied) return denied;
    if (!body || typeof body.requestId !== "string" || !UUID.test(body.requestId)) return fail(400, DEMO_TEXT.invalidRequest);
    const input = normalize(scope, body);
    if (!isNormalized(input)) return input;
    const meta = store.read();
    const key = `${scope.project.id}|${scope.me}|${body.requestId.toLowerCase()}`;
    const hash = JSON.stringify(input);
    const previous = meta.requests[key];
    if (previous) {
      if (meta.deleted.includes(previous.meetingId)) return fail(409, DEMO_TEXT.meetingRequestDeleted);
      if (previous.hash !== hash) return fail(409, DEMO_TEXT.meetingRequestConflict);
      const existing = scope.state.meetings.find((m) => m.id === previous.meetingId);
      if (existing) return ok(detailDto(scope.state, meta, scope.project, existing));
    }
    const now = new Date(context.now().getTime()).toISOString();
    const meeting: Meeting = {
      id: uid("mt"),
      projectId: scope.project.id,
      title: input.title,
      date: kstDateOf(input.heldAt),
      attendees: input.members,
      content: input.content,
      decisions: input.decisions,
      actionItems: toActionItems(scope, input.actionItems),
      status: "draft",
      createdAt: now,
      updatedAt: now,
    };
    const state = scope.bridge.update((s) => ({ ...s, meetings: [meeting, ...s.meetings] }));
    meta.versions[meeting.id] = 0;
    meta.authors[meeting.id] = scope.me;
    meta.heldAt[meeting.id] = input.heldAt;
    meta.externals[meeting.id] = input.externals;
    meta.requests[key] = { meetingId: meeting.id, hash };
    return store.write(meta) ? ok(detailDto(state, meta, scope.project, meeting)) : fail(500, DEMO_TEXT.storageFailed);
  };

  /** 수정·삭제는 쓸 수 있는 사람 중 작성자 또는 PM(requireEditor) */
  const denyEdit = (scope: Scope, meta: MeetingMeta, meeting: Meeting): DemoResult | null =>
    denyWrite(scope) ?? (scope.role === "pm" || authorOf(meta, meeting, scope.project) === scope.me ? null : fail(403, DEMO_TEXT.meetingWriteForbidden));
  /** 업무로 전환한 액션아이템이 있으면 보호(전체 교체·삭제가 그 연결을 지운다) */
  const isProtected = (meeting: Meeting) => meeting.actionItems.some((a) => a.taskId);

  const update = (scope: Scope, meeting: Meeting, body: Record<string, unknown> | null): DemoResult => {
    const meta = store.read();
    const denied = denyEdit(scope, meta, meeting);
    if (denied) return denied;
    if (!body || !Number.isInteger(body.version) || (body.version as number) < 0) return fail(400, DEMO_TEXT.invalidRequest);
    const input = normalize(scope, body);
    if (!isNormalized(input)) return input;
    if (body.version !== (meta.versions[meeting.id] ?? 0)) return fail(409, DEMO_TEXT.concurrentModification);
    if (isProtected(meeting)) return fail(409, DEMO_TEXT.meetingItemsProtected);
    const now = new Date(context.now().getTime()).toISOString();
    const next: Meeting = {
      ...meeting,
      title: input.title,
      date: kstDateOf(input.heldAt),
      attendees: input.members,
      content: input.content,
      decisions: input.decisions,
      actionItems: toActionItems(scope, input.actionItems),
      updatedAt: now,
    };
    const state = scope.bridge.update((s) => ({ ...s, meetings: s.meetings.map((m) => (m.id === meeting.id ? next : m)) }));
    meta.versions[meeting.id] = (meta.versions[meeting.id] ?? 0) + 1;
    meta.heldAt[meeting.id] = input.heldAt;
    meta.externals[meeting.id] = input.externals;
    return store.write(meta) ? ok(detailDto(state, meta, scope.project, next)) : fail(500, DEMO_TEXT.storageFailed);
  };

  const remove = (scope: Scope, meeting: Meeting): DemoResult => {
    const meta = store.read();
    const denied = denyEdit(scope, meta, meeting);
    if (denied) return denied;
    if (isProtected(meeting)) return fail(409, DEMO_TEXT.meetingItemsProtected);
    scope.bridge.update((s) => ({ ...s, meetings: s.meetings.filter((m) => m.id !== meeting.id) }));
    meta.deleted = [...meta.deleted, meeting.id];
    return store.write(meta) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  /* ===== AI 회의록 정리 (08 명세, 회의록은 바꾸지 않는다) ===== */

  const aiDraft = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    const denied = denyWrite(scope);
    if (denied) return denied;
    if (!body || !filled(body.title, TITLE_MAX) || !isInstant(body.heldAt) || !filled(body.meetingText, CONTENT_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
    const result = analyzeMeetingContent(body.meetingText as string);
    const heldDate = kstDateOf(new Date(body.heldAt as string).toISOString());
    // 담당자 후보는 프로젝트 멤버로 제한한다: 문장에 멤버 이름이 있으면 그 사람
    const memberIds = [scope.project.pmId, ...scope.project.members.map((m) => m.userId)];
    const people = scope.state.users.filter((u) => memberIds.includes(u.id));
    const meta = store.read();
    meta.aiDraftSeq += 1;
    if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return ok({
      aiDraftId: meta.aiDraftSeq,
      summary: result.summary,
      decisions: result.decisions,
      actionItems: result.actionItems.map((item) => {
        const person = people.find((u) => item.text.includes(u.name));
        return { content: item.text, assigneeUserId: person ? toDemoNumber("user", person.id) : null, dueDate: addDays(heldDate, 7) };
      }),
      warnings: [DEMO_TEXT.ruleBasedMeeting],
    });
  };

  /* ===== 제안 API: 액션아이템 → 업무 (FR-DOC-03, PM 승인) ===== */

  /** 담당자 가용 인일 초과 경고: 기간 안의 미완료 업무 예상 공수 합 + 새 업무 공수 > 영업일 수 */
  const overloadWarning = (state: DemoState, userId: string, start: string, end: string, estimate: number) => {
    const allocated =
      state.tasks
        .filter((t) => !t.personal && t.status !== "done" && assigneesOf(t).includes(userId) && t.startDate <= end && (!t.endDate || t.endDate >= start))
        .reduce((sum, t) => sum + t.estimate, 0) + estimate;
    const capacity = Math.max(businessDaysBetween(addDays(start, -1), end), 1);
    if (allocated <= capacity) return null;
    const name = state.users.find((u) => u.id === userId)?.name ?? userId;
    return demoText(DEMO_TEXT.overloadWarning, { name, start, end, allocated: Math.round(allocated * 10) / 10, capacity });
  };

  const convert = (scope: Scope, meeting: Meeting, rawItemId: string, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const features = effectiveFeatures(scope.project);
    if (!features.includes("wbs") && !features.includes("kanban")) return fail(404, DEMO_TEXT.featureDisabled);
    const number = parsePositiveInt(rawItemId);
    const itemId = number === null ? null : fromDemoNumber("actionItem", number);
    const item = meeting.actionItems.find((a) => a.id === itemId);
    if (!item) return fail(404, DEMO_TEXT.actionItemNotFound);
    if (item.taskId) return fail(409, DEMO_TEXT.actionItemConverted);
    const input = body ?? {};
    const meta = store.read();
    if (!Number.isInteger(input.version) || input.version !== (meta.versions[meeting.id] ?? 0)) {
      return Number.isInteger(input.version) ? fail(409, DEMO_TEXT.concurrentModification) : fail(400, DEMO_TEXT.invalidRequest);
    }
    const effort = input.estimatedEffort ?? null;
    if (effort !== null && (typeof effort !== "number" || !Number.isFinite(effort) || effort < 0.1)) return fail(400, DEMO_TEXT.invalidRequest);
    const due = input.dueDate ?? item.dueDate ?? null;
    if (!isDate(due)) return fail(400, DEMO_TEXT.actionItemNeedsDue);
    const hasAssignee = input.assigneeUserId !== undefined;
    const assignee = hasAssignee ? (input.assigneeUserId === null ? null : fromDemoNumber("user", input.assigneeUserId as number)) : item.assigneeId;
    if (assignee && roleOf(scope.project, assignee) === null) return fail(400, DEMO_TEXT.invalidAssignee);
    if (hasAssignee && input.assigneeUserId !== null && !assignee) return fail(400, DEMO_TEXT.invalidAssignee);
    const requested = stageOfPhase(scope.project, input.phaseId);
    if (requested === undefined) return fail(400, DEMO_TEXT.invalidPhase);
    const stage: StageKey | null = requested ?? (stagesOf(scope.project).length > 0 ? item.stage : null);
    const estimate = typeof effort === "number" ? Math.round(effort * 10) / 10 : item.estimate;
    const start = due >= TODAY ? TODAY : due;
    const warning = assignee ? overloadWarning(scope.state, assignee, start, due, estimate) : null;

    const at = new Date(context.now().getTime()).toISOString();
    const taskId = uid("t");
    const order =
      scope.state.tasks.filter((t) => t.projectId === scope.project.id && !t.parentId && t.stage === stage).reduce((max, t) => Math.max(max, t.order), 0) + 1;
    const task: Task = {
      id: taskId,
      projectId: scope.project.id,
      parentId: null,
      level: 2,
      stage,
      name: item.text,
      type: "task",
      assigneeId: assignee,
      assigneeIds: assignee ? [assignee] : [],
      startDate: start,
      endDate: due,
      estimate,
      progress: 0,
      status: "todo",
      priority: "normal",
      description: demoText(DEMO_TEXT.meetingTaskDescription, { title: meeting.title, date: meeting.date }),
      doneCondition: "",
      predecessors: [],
      order,
      lastUpdated: at,
    };
    const next: Meeting = {
      ...meeting,
      actionItems: meeting.actionItems.map((a) => (a.id === item.id ? { ...a, assigneeId: assignee, dueDate: due, estimate, stage: stage ?? a.stage, approved: true, taskId } : a)),
      updatedAt: at,
    };
    const state = scope.bridge.update((s) => ({
      ...s,
      tasks: [...s.tasks, task],
      meetings: s.meetings.map((m) => (m.id === meeting.id ? next : m)),
      history: [{ id: uid("h"), taskId, userId: scope.me, field: "등록", before: "-", after: demoText(DEMO_TEXT.meetingTaskHistory, { name: task.name }), createdAt: at }, ...s.history],
    }));
    meta.versions[meeting.id] = (meta.versions[meeting.id] ?? 0) + 1;
    if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return ok({
      actionItemId: toDemoNumber("actionItem", item.id),
      taskId: toDemoNumber("task", taskId),
      meeting: detailDto(state, meta, scope.project, next),
      warnings: warning ? [warning] : [],
    });
  };

  /* ===== 제안 API: 회의록 → 지식 허브 문서 (FR-KB-01, 멤버) ===== */

  const saveKnowledge = (scope: Scope, meeting: Meeting): DemoResult => {
    if (scope.role === null) return fail(403, DEMO_TEXT.kbWriteForbidden);
    const meta = store.read();
    // 이미 저장했으면 같은 문서를 돌려준다(재전송해도 문서가 늘지 않는다)
    if (meeting.kbDocId && scope.state.knowledgeDocs.some((d) => d.id === meeting.kbDocId)) {
      return ok({ documentId: toDemoNumber("knowledgeDoc", meeting.kbDocId), meeting: detailDto(scope.state, meta, scope.project, meeting) });
    }
    const state = scope.state;
    const label = DEMO_TEXT.kbMeetingLabels;
    const name = (userId: string | null) => nameOf(state, userId) ?? label.unassigned;
    const attendees = [...meeting.attendees.map((id) => name(id)), ...(meta.externals[meeting.id] ?? [])].join(", ") || label.none;
    const body = [
      `${label.heldAt}: ${meeting.date}`,
      `${label.attendees}: ${attendees}`,
      "",
      `[${label.content}]`,
      meeting.content,
      "",
      `[${label.decisions}]`,
      ...meeting.decisions.map((d) => `- ${d}`),
      "",
      `[${label.actionItems}]`,
      ...meeting.actionItems.map((a) => `- ${a.text} (${name(a.assigneeId)}${a.dueDate ? `, ${a.dueDate}` : ""})`),
    ].join("\n");
    const at = new Date(context.now().getTime()).toISOString();
    const title = demoText(DEMO_TEXT.kbMeetingTitle, { title: meeting.title });
    const doc: KnowledgeDoc = {
      id: uid("kd"),
      title,
      body,
      tags: [label.tag],
      dept: state.users.find((u) => u.id === scope.me)?.dept ?? "",
      projectId: scope.project.id,
      visibility: scope.project.visibility,
      authorId: scope.me,
      createdAt: at,
      updatedAt: at,
      versions: [{ id: uid("kv"), version: 1, title, body, editedBy: scope.me, editedAt: at, note: label.versionNote }],
      currentVersion: 1,
      sourceType: "meeting",
      sourceId: meeting.id,
    };
    const next: Meeting = { ...meeting, kbDocId: doc.id };
    const saved = scope.bridge.update((s) => ({
      ...s,
      knowledgeDocs: [doc, ...s.knowledgeDocs],
      meetings: s.meetings.map((m) => (m.id === meeting.id ? next : m)),
    }));
    return ok({ documentId: toDemoNumber("knowledgeDoc", doc.id), meeting: detailDto(saved, meta, scope.project, next) });
  };

  /* ===== 경로 ===== */

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/meetings(?:\/([^/]+)(?:\/(action-items\/([^/]+)\/task|knowledge-document))?)?$/.exec(url.pathname);
    if (!match) return null;
    const [, rawProjectId, rawMeetingId, sub, rawItemId] = match;
    const scope = scopeOf(rawProjectId);
    if (!isScope(scope)) return scope;

    if (!rawMeetingId) {
      if (method === "GET") return list(scope, url.searchParams);
      return method === "POST" ? create(scope, body) : fail(404, DEMO_TEXT.notFound);
    }
    if (rawMeetingId === "ai-draft" && !sub) return method === "POST" ? aiDraft(scope, body) : fail(404, DEMO_TEXT.notFound);

    const meeting = findMeeting(scope, rawMeetingId);
    if (!isMeeting(meeting)) return meeting;
    if (sub === "knowledge-document") return method === "POST" ? saveKnowledge(scope, meeting) : fail(404, DEMO_TEXT.notFound);
    if (sub) return method === "POST" ? convert(scope, meeting, rawItemId, body) : fail(404, DEMO_TEXT.notFound);
    if (method === "GET") return ok(detailDto(scope.state, store.read(), scope.project, meeting));
    if (method === "PATCH") return update(scope, meeting, body);
    if (method === "DELETE") return remove(scope, meeting);
    return fail(404, DEMO_TEXT.notFound);
  };
};

/** GET /ai/governance — 기능별 전송 범위(04 명세). 데모는 사내 모델만 쓴다 */
export const createAiGovernanceHandler = (): DemoHandler => ({ method, url }) => {
  if (url.pathname !== "/ai/governance") return null;
  if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
  return ok([
    { feature: "WBS_DRAFT", scope: "INTERNAL", externalSourceAllowed: false },
    { feature: "MEETING_SUMMARY", scope: "INTERNAL", externalSourceAllowed: false },
  ]);
};
