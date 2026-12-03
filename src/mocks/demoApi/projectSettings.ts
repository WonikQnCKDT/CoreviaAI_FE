import { sameActors, sortActors } from "@/features/project/utils/memberRules";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { actionPermissionRows, applyActionPermissions, type DemoActionScopes } from "@/mocks/demoApi/actionPermissions";
import { readDemoDirectory } from "@/mocks/demoApi/directory";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { demoMemberRoles, hasDemoOwnTaskRole } from "@/mocks/demoApi/projectMembers";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, isRecord, ok, parsePageSize, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge, type DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, MethodKey, Project, ProjectFeatureKey, RoleKey, StageKey, Task, Visibility } from "@/types";
import { TODAY } from "@/utils/date";
import { projectDepts } from "@/utils/permission";

/**
 * 데모 프로젝트 설정·멤버 API — 03 명세(상세, 생성 선택지, 설정 변경·이력, 액터별 행위 권한, 멤버 초대·역할 변경·제외·이력, 인력 편중)와
 * 일반 사용자용 부서 목록·사용자 검색(SCRUM-98), 서버에 아직 없는 단계별 게이트 승인자 지정(docs/backend-requests.md 14-4 제안).
 * 프로젝트·멤버 본체는 데모 저장소(DemoStore)를 그대로 바꾸고, 명세에만 있는 값(version·주관 부서 ID·이력)은 여기 저장소에 둔다.
 * PM은 복수다(역할 변경으로 추가·해제). 데모 저장소의 pmId(대표 PM)는 PM 멤버 중 하나로 맞춘다.
 */

const STORAGE_KEY = "coreviaai-demo-api-project-v1";
const STAGES: StageKey[] = ["analysis", "design", "dev", "test", "deploy"];
const ACTOR_TO_DTO: Record<RoleKey, string> = { pm: "PM", biz: "BUSINESS_OWNER", dev: "DEVELOPER", qa: "QA" };
const ACTOR_FROM_DTO: Record<string, RoleKey> = { PM: "pm", BUSINESS_OWNER: "biz", DEVELOPER: "dev", QA: "qa" };
const VISIBILITY_TO_DTO: Record<Visibility, string> = { company: "COMPANY", department: "DEPARTMENT", members: "MEMBERS_ONLY" };
const VISIBILITY_FROM_DTO: Record<string, Visibility> = { COMPANY: "company", DEPARTMENT: "department", MEMBERS_ONLY: "members" };
const METHOD_TO_DTO: Record<MethodKey, string> = { none: "NONE", waterfall: "WATERFALL", agile: "AGILE" };
const METHOD_FROM_DTO: Record<string, MethodKey> = { NONE: "none", WATERFALL: "waterfall" };
const FEATURE_TO_DTO: Record<ProjectFeatureKey, string> = {
  wbs: "WBS", kanban: "KANBAN", board: "BOARD", meeting: "MEETING", deliverable: "DELIVERABLE", issue: "ISSUE", file: "FILE", note: "NOTE", calendar: "CALENDAR", git: "GIT",
};
/** BE ProjectFeature(enabled, requiresPhases). GIT은 아직 고를 수 없다 */
const FEATURE_OPTIONS: { value: string; enabled: boolean; requiresPhases: boolean }[] = [
  { value: "WBS", enabled: true, requiresPhases: false },
  { value: "KANBAN", enabled: true, requiresPhases: false },
  { value: "BOARD", enabled: true, requiresPhases: false },
  { value: "MEETING", enabled: true, requiresPhases: false },
  { value: "DELIVERABLE", enabled: true, requiresPhases: true },
  { value: "ISSUE", enabled: true, requiresPhases: false },
  { value: "FILE", enabled: true, requiresPhases: false },
  { value: "NOTE", enabled: true, requiresPhases: false },
  { value: "CALENDAR", enabled: false, requiresPhases: false },
  { value: "GIT", enabled: false, requiresPhases: false },
];
const FEATURE_FROM_DTO = Object.fromEntries(Object.entries(FEATURE_TO_DTO).map(([key, value]) => [value, key])) as Record<string, ProjectFeatureKey>;
const MAX_INVITE = 100;
const MAX_DEPARTMENTS = 20;
const OVERLOAD_THRESHOLD = 120;
const SEARCH_MAX = 20;
const CREATED_AT = "2026-08-01T00:00:00Z";

type MemberChange = "INVITED" | "ROLE_CHANGED" | "REMOVED" | "PM_ADDED" | "PM_RELEASED";
type SettingChange = "BASIC_INFO" | "METHODOLOGY" | "ACTORS" | "FEATURES" | "GATE_APPROVER";

interface ProjectMeta {
  versions: Record<string, number>;
  /** 프로젝트 ID → 주관 부서 ID(설정에서 바꾼 경우). 없으면 데모 프로젝트의 부서 이름으로 찾는다 */
  departmentIds: Record<string, number[]>;
  updatedAt: Record<string, string>;
  memberHistories: { id: number; projectId: string; userId: string; changeType: MemberChange; beforeActor: RoleKey | null; afterActor: RoleKey | null; changedBy: string; occurredAt: string }[];
  settingHistories: { id: number; projectId: string; changeType: SettingChange; before: Record<string, unknown>; after: Record<string, unknown>; changedBy: string; occurredAt: string }[];
  /** 프로젝트 ID → 기본값에서 바꾼 행위 권한. 이 값이 생기기 전 저장 데이터에는 없다 */
  actionScopes?: Record<string, DemoActionScopes>;
  seq: number;
}

const empty = (): ProjectMeta => ({ versions: {}, departmentIds: {}, updatedAt: {}, memberHistories: [], settingHistories: [], seq: 0 });
const parse = (raw: unknown): ProjectMeta | null => {
  if (!isRecord(raw) || !isRecord(raw.versions) || !isRecord(raw.departmentIds) || !isRecord(raw.updatedAt)) return null;
  if (!Array.isArray(raw.memberHistories) || !Array.isArray(raw.settingHistories) || !Number.isInteger(raw.seq)) return null;
  return raw as unknown as ProjectMeta;
};

const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const has = <T extends Record<string, unknown>>(map: T, key: unknown): key is keyof T & string => typeof key === "string" && Object.hasOwn(map, key);
const assigneesOf = (task: Task) => (task.assigneeIds && task.assigneeIds.length > 0 ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : []);
const roleOf = (project: Project, userId: string): RoleKey | null => project.members.find((m) => m.userId === userId)?.role ?? (project.pmId === userId ? "pm" : null);
const pmsOf = (project: Project) => {
  const ids = project.members.filter((m) => m.role === "pm").map((m) => m.userId);
  return ids.length > 0 ? ids : [project.pmId];
};
const approversOf = (project: Project) => new Set(Object.values(project.gateApprovers ?? {}).filter((id): id is string => Boolean(id)));
const projectTasks = (state: DemoState, project: Project) => state.tasks.filter((t) => t.projectId === project.id && !t.personal);
const sameList = (a: readonly unknown[], b: readonly unknown[]) => JSON.stringify([...a].map(String).sort()) === JSON.stringify([...b].map(String).sort());

interface Scope {
  bridge: DemoStoreBridge;
  state: DemoState;
  project: Project;
  me: string;
  role: RoleKey | null;
}

export const createProjectSettingsHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, STORAGE_KEY, parse, empty);
  const now = () => context.now().toISOString();

  /** 프로젝트 API는 USER·EXECUTIVE만(시스템 관리자 404). 멤버 전용 프로젝트는 멤버만 본다 */
  const viewer = (): { bridge: DemoStoreBridge; state: DemoState; me: string } | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const user = state.users.find((u) => u.id === state.currentUserId);
    if (!user || user.systemRole === "admin") return fail(404, DEMO_TEXT.notFound);
    return { bridge, state, me: user.id };
  };
  const isViewer = (value: { bridge: DemoStoreBridge } | DemoResult): value is { bridge: DemoStoreBridge; state: DemoState; me: string } => "bridge" in value;

  const scopeOf = (rawProjectId: string): Scope | DemoResult => {
    const base = viewer();
    if (!isViewer(base)) return base;
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const project = base.state.projects.find((p) => p.id === fromDemoNumber("project", number));
    if (!project) return fail(404, DEMO_TEXT.projectNotFound);
    const role = roleOf(project, base.me);
    if (!canSeeDemoProject(context, base.state, project, base.me)) return fail(404, DEMO_TEXT.projectNotFound);
    return { ...base, project, role };
  };
  const isScope = (value: Scope | DemoResult): value is Scope => "project" in value;

  /* ===== 응답 ===== */

  const departmentsOf = (meta: ProjectMeta, project: Project) => {
    const departments = readDemoDirectory(context).departments;
    const names = projectDepts(project);
    const ids = meta.departmentIds[project.id] ?? names.flatMap((name) => departments.filter((d) => d.name === name).map((d) => d.id));
    return ids.flatMap((id) => {
      const dept = departments.find((d) => d.id === id);
      return dept ? [{ id: dept.id, name: dept.name }] : [];
    });
  };

  /** 프로젝트 진척률: 리프 업무의 예상 공수 가중 평균(공수 미입력은 1인일, 04 명세) */
  const progressOf = (state: DemoState, project: Project) => {
    const tasks = projectTasks(state, project);
    const leaves = tasks.filter((t) => !tasks.some((c) => c.parentId === t.id));
    const weight = (t: Task) => (t.estimate > 0 ? t.estimate : 1);
    const total = leaves.reduce((sum, t) => sum + weight(t), 0);
    return total > 0 ? Math.round(leaves.reduce((sum, t) => sum + t.progress * weight(t), 0) / total) : 0;
  };

  const detailDto = (state: DemoState, meta: ProjectMeta, project: Project) => ({
    id: toDemoNumber("project", project.id),
    code: project.code,
    name: project.name,
    status: "IN_PROGRESS",
    template: project.method === "waterfall" ? "IT_PROJECT" : "EMPTY",
    methodology: METHOD_TO_DTO[project.method],
    visibility: VISIBILITY_TO_DTO[project.visibility],
    departments: departmentsOf(meta, project),
    pms: pmsOf(project).map((id) => ({ id: toDemoNumber("user", id), name: state.users.find((u) => u.id === id)?.name ?? "" })),
    startDate: isDate(project.startDate) ? project.startDate : null,
    endDate: isDate(project.endDate) ? project.endDate : null,
    createdAt: CREATED_AT,
    departmentType: "SW",
    createdBy: toDemoNumber("user", project.pmId),
    actors: project.actors.map((a) => ACTOR_TO_DTO[a]),
    features: effectiveFeatures(project).map((f) => FEATURE_TO_DTO[f]),
    progress: progressOf(state, project),
    updatedAt: meta.updatedAt[project.id] ?? CREATED_AT,
    version: meta.versions[project.id] ?? 0,
  });

  const memberDto = (state: DemoState, project: Project, userId: string) => ({
    userId: toDemoNumber("user", userId),
    name: state.users.find((u) => u.id === userId)?.name ?? "",
    actor: ACTOR_TO_DTO[demoMemberRoles(project, userId)[0]],
    actors: demoMemberRoles(project, userId).map((role) => ACTOR_TO_DTO[role]),
    assignedTaskCount: projectTasks(state, project).filter((t) => t.status !== "done" && assigneesOf(t).includes(userId)).length,
  });

  const nameOf = (state: DemoState, userId: string) => state.users.find((u) => u.id === userId)?.name ?? "";

  /** 커서 목록(id 내림차순 = 최신순). 커서는 마지막 항목 ID */
  const latestFirst = <T extends { id: number }>(rows: T[], query: URLSearchParams): DemoResult | { items: T[]; nextCursor: string | null; hasNext: boolean } => {
    const size = parsePageSize(query.get("size"));
    const cursorText = query.get("cursor");
    const cursor = cursorText === null ? null : parsePositiveInt(cursorText);
    if (size === null || (cursorText !== null && cursor === null)) return fail(400, DEMO_TEXT.invalidRequest);
    const sorted = [...rows].sort((a, b) => b.id - a.id).filter((r) => cursor === null || r.id < cursor);
    const items = sorted.slice(0, size);
    const hasNext = sorted.length > size;
    return { items, nextCursor: hasNext ? String(items[items.length - 1].id) : null, hasNext };
  };
  const isPage = (value: unknown): value is { items: unknown[] } => isRecord(value) && Array.isArray(value.items);

  /* ===== 멤버 (03 FR-PRJ-04) ===== */

  const addHistory = (meta: ProjectMeta, scope: Scope, userId: string, changeType: MemberChange, beforeActor: RoleKey | null, afterActor: RoleKey | null) => {
    meta.seq += 1;
    meta.memberHistories.push({ id: meta.seq, projectId: scope.project.id, userId, changeType, beforeActor, afterActor, changedBy: scope.me, occurredAt: now() });
  };

  /** 멤버 구성을 바꾸고 대표 PM(pmId)을 PM 멤버 중 하나로 맞춘다 */
  const saveMembers = (scope: Scope, members: Project["members"]) => {
    const pms = members.filter((m) => m.role === "pm").map((m) => m.userId);
    const pmId = pms.includes(scope.project.pmId) ? scope.project.pmId : pms[0] ?? scope.project.pmId;
    return scope.bridge.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === scope.project.id ? { ...p, members, pmId } : p)) }));
  };

  const memberUser = (scope: Scope, raw: string) => {
    const number = parsePositiveInt(raw);
    const userId = number === null ? null : fromDemoNumber("user", number);
    return userId && scope.project.members.some((m) => m.userId === userId) ? userId : null;
  };

  /** 요청의 역할 목록(1개 이상, 중복 제거). 형식이 틀리거나 프로젝트에 지정하지 않은 액터면 400 */
  const requestedRoles = (scope: Scope, raw: unknown): RoleKey[] | DemoResult => {
    if (!Array.isArray(raw) || raw.length === 0 || !raw.every((a) => has(ACTOR_FROM_DTO, a))) return fail(400, DEMO_TEXT.invalidRequest);
    const roles = sortActors((raw as string[]).map((a) => ACTOR_FROM_DTO[a]));
    return roles.every((role) => scope.project.actors.includes(role)) ? roles : fail(400, DEMO_TEXT.actorNotInProject);
  };

  const invite = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const list = body?.members;
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_INVITE) return fail(400, DEMO_TEXT.invalidRequest);
    const adds: { userId: string; role: RoleKey; roles: RoleKey[] }[] = [];
    for (const raw of list as unknown[]) {
      if (!isRecord(raw) || !Number.isInteger(raw.userId)) return fail(400, DEMO_TEXT.invalidRequest);
      const roles = requestedRoles(scope, raw.actors);
      if (!Array.isArray(roles)) return roles;
      if (roles.includes("pm")) return fail(400, DEMO_TEXT.pmNotInvitable);
      const userId = fromDemoNumber("user", raw.userId as number);
      const user = userId ? scope.state.users.find((u) => u.id === userId) : undefined;
      // 초대할 수 있는 사람: 활성 일반 사용자(경영진·시스템 관리자 제외)
      if (!user || !user.active || user.systemRole !== "user") return fail(400, DEMO_TEXT.invalidProjectMember);
      if (adds.some((a) => a.userId === user.id)) return fail(400, DEMO_TEXT.invalidRequest);
      if (scope.project.members.some((m) => m.userId === user.id)) return fail(409, DEMO_TEXT.alreadyMember);
      adds.push({ userId: user.id, role: roles[0], roles });
    }
    const meta = store.read();
    const state = saveMembers(scope, [...scope.project.members, ...adds]);
    const project = state.projects.find((p) => p.id === scope.project.id) as Project;
    adds.forEach((a) => addHistory(meta, scope, a.userId, "INVITED", null, a.role));
    if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return ok(adds.map((a) => memberDto(state, project, a.userId)).sort((a, b) => a.userId - b.userId));
  };

  const changeRole = (scope: Scope, rawUserId: string, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const userId = memberUser(scope, rawUserId);
    if (!userId) return fail(404, DEMO_TEXT.memberNotFound);
    const before = demoMemberRoles(scope.project, userId);
    const next = requestedRoles(scope, body?.actors);
    if (!Array.isArray(next)) return next;
    const wasPm = before.includes("pm");
    const becomesPm = next.includes("pm");
    if (sameActors(before, next)) return ok(memberDto(scope.state, scope.project, userId));
    // 게이트 승인자는 PM이 될 수 없고(400), 마지막 PM은 해제할 수 없다(409 LAST_PM_REQUIRED)
    if (!wasPm && becomesPm && approversOf(scope.project).has(userId)) return fail(400, DEMO_TEXT.pmTargetIsGateApprover);
    if (wasPm && !becomesPm && pmsOf(scope.project).length <= 1) return fail(409, DEMO_TEXT.lastPmRequired);
    const meta = store.read();
    const state = saveMembers(scope, scope.project.members.map((m) => (m.userId === userId ? { ...m, role: next[0], roles: next } : m)));
    // 서버처럼 이력에는 대표 역할만 남긴다
    addHistory(meta, scope, userId, wasPm === becomesPm ? "ROLE_CHANGED" : becomesPm ? "PM_ADDED" : "PM_RELEASED", before[0], next[0]);
    if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return ok(memberDto(state, state.projects.find((p) => p.id === scope.project.id) as Project, userId));
  };

  const remove = (scope: Scope, rawUserId: string): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const userId = memberUser(scope, rawUserId);
    if (!userId) return fail(404, DEMO_TEXT.memberNotFound);
    const before = roleOf(scope.project, userId) as RoleKey;
    if (before === "pm" && pmsOf(scope.project).length <= 1) return fail(409, DEMO_TEXT.lastPmRequired);
    if (approversOf(scope.project).has(userId)) return fail(409, DEMO_TEXT.approverInUse);
    // 미완료 담당 업무가 있으면 재배정할 목록과 함께 거부한다(03 C안)
    const open = projectTasks(scope.state, scope.project).filter((t) => t.status !== "done" && assigneesOf(t).includes(userId));
    if (open.length > 0) {
      const status: Record<string, string> = { todo: "TODO", progress: "IN_PROGRESS", review: "REVIEW", done: "DONE" };
      return {
        ok: false,
        failure: {
          kind: "http",
          status: 409,
          code: null,
          message: DEMO_TEXT.memberHasTasks,
          data: open.map((t) => ({ taskId: toDemoNumber("task", t.id), title: t.name, status: status[t.status] })),
        },
      };
    }
    const meta = store.read();
    saveMembers(scope, scope.project.members.filter((m) => m.userId !== userId));
    addHistory(meta, scope, userId, "REMOVED", before, null);
    return store.write(meta) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  const memberHistories = (scope: Scope, query: URLSearchParams): DemoResult => {
    const meta = store.read();
    const page = latestFirst(meta.memberHistories.filter((h) => h.projectId === scope.project.id), query);
    if (!isPage(page)) return page;
    return ok({
      ...page,
      items: page.items.map((h) => ({
        id: h.id,
        userId: toDemoNumber("user", h.userId),
        userName: nameOf(scope.state, h.userId),
        changeType: h.changeType,
        beforeActor: h.beforeActor ? ACTOR_TO_DTO[h.beforeActor] : null,
        afterActor: h.afterActor ? ACTOR_TO_DTO[h.afterActor] : null,
        changedBy: toDemoNumber("user", h.changedBy),
        changedByName: nameOf(scope.state, h.changedBy),
        occurredAt: h.occurredAt,
      })),
    });
  };

  /* ===== 설정 변경 (03 FR-PRJ-14, PM만) ===== */

  const updateSettings = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    if (!body || !Number.isInteger(body.version)) return fail(400, DEMO_TEXT.invalidRequest);
    const meta = store.read();
    if (body.version !== (meta.versions[scope.project.id] ?? 0)) return fail(409, DEMO_TEXT.concurrentModification);
    const { project } = scope;
    let next: Project = project;
    const changes: { changeType: SettingChange; before: Record<string, unknown>; after: Record<string, unknown> }[] = [];

    if (body.basicInfo !== undefined) {
      const info = body.basicInfo;
      if (!isRecord(info) || !has(VISIBILITY_FROM_DTO, info.visibility) || !Array.isArray(info.departmentIds)) return fail(400, DEMO_TEXT.invalidRequest);
      const start = info.startDate ?? null;
      const end = info.endDate ?? null;
      if ((start !== null && !isDate(start)) || (end !== null && !isDate(end)) || (start && end && start > end)) return fail(400, DEMO_TEXT.invalidPeriod);
      const ids = [...new Set(info.departmentIds as unknown[])];
      const departments = readDemoDirectory(context).departments;
      if (ids.length > MAX_DEPARTMENTS || !ids.every((id) => departments.some((d) => d.id === id && d.status === "ACTIVE"))) return fail(400, DEMO_TEXT.departmentInactive);
      const before = { startDate: isDate(project.startDate) ? project.startDate : null, endDate: isDate(project.endDate) ? project.endDate : null, departmentIds: departmentsOf(meta, project).map((d) => d.id), visibility: VISIBILITY_TO_DTO[project.visibility] };
      const after = { startDate: start, endDate: end, departmentIds: ids as number[], visibility: info.visibility };
      if (JSON.stringify({ ...before, departmentIds: [...before.departmentIds].sort() }) !== JSON.stringify({ ...after, departmentIds: [...after.departmentIds].sort() })) {
        const deptNames = (ids as number[]).flatMap((id) => departments.filter((d) => d.id === id).map((d) => d.name));
        next = { ...next, startDate: (start as string | null) ?? "", endDate: (end as string | null) ?? "", visibility: VISIBILITY_FROM_DTO[info.visibility as string], dept: deptNames[0] ?? "", depts: deptNames };
        meta.departmentIds[project.id] = ids as number[];
        changes.push({ changeType: "BASIC_INFO", before, after });
      }
    }

    if (body.methodology !== undefined) {
      if (!has(METHOD_FROM_DTO, body.methodology)) return fail(400, DEMO_TEXT.invalidRequest);
      const method = METHOD_FROM_DTO[body.methodology];
      if (method !== project.method) {
        // 처리 기준 확정 전까지 운영 방식 변경은 업무 0건 프로젝트에서만(FR-PRJ-14)
        if (projectTasks(scope.state, project).length > 0) return fail(409, DEMO_TEXT.methodologyLocked);
        next = { ...next, method, gateApprovers: method === "waterfall" ? next.gateApprovers : {} };
        changes.push({ changeType: "METHODOLOGY", before: { methodology: METHOD_TO_DTO[project.method] }, after: { methodology: METHOD_TO_DTO[method] } });
      }
    }

    if (body.actors !== undefined) {
      if (!Array.isArray(body.actors) || !body.actors.every((a) => has(ACTOR_FROM_DTO, a))) return fail(400, DEMO_TEXT.invalidRequest);
      const actors = [...new Set((body.actors as string[]).map((a) => ACTOR_FROM_DTO[a]))];
      if (!actors.includes("pm")) return fail(400, DEMO_TEXT.invalidRequest);
      // 그 역할의 멤버가 있는 액터는 해제할 수 없다(역할 변경 후 해제)
      if (project.members.some((m) => demoMemberRoles(project, m.userId).some((role) => !actors.includes(role)))) return fail(409, DEMO_TEXT.actorInUse);
      if (!sameList(actors, project.actors)) {
        next = { ...next, actors };
        changes.push({ changeType: "ACTORS", before: { actors: project.actors.map((a) => ACTOR_TO_DTO[a]) }, after: { actors: actors.map((a) => ACTOR_TO_DTO[a]) } });
      }
    }

    if (body.features !== undefined) {
      if (!Array.isArray(body.features)) return fail(400, DEMO_TEXT.invalidRequest);
      const options = body.features as unknown[];
      if (!options.every((f) => typeof f === "string" && Object.hasOwn(FEATURE_FROM_DTO, f))) return fail(400, DEMO_TEXT.invalidRequest);
      const features = [...new Set(options as string[])].map((f) => FEATURE_FROM_DTO[f]);
      const current = effectiveFeatures(project);
      // 생성 후 기능 추가는 거부하고 다른 설정·기존 데이터도 이 요청에서는 바꾸지 않는다(FR-PRJ-06).
      if (!sameList(features, current)) return fail(409, DEMO_TEXT.featuresImmutable, "PROJECT_FEATURES_IMMUTABLE");
    }

    if (body.gateApprover !== undefined) {
      if (!effectiveFeatures(project).includes("deliverable")) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
      if (!isRecord(body.gateApprover) || !("userId" in body.gateApprover)) return fail(400, DEMO_TEXT.invalidRequest);
      const raw = body.gateApprover.userId;
      if (next.method !== "waterfall") return fail(400, DEMO_TEXT.invalidRequest);
      const approver = raw === null ? null : Number.isInteger(raw) ? fromDemoNumber("user", raw as number) : undefined;
      if (approver === undefined || (raw !== null && !approver)) return fail(400, DEMO_TEXT.invalidRequest);
      if (approver && roleOf(next, approver) === null) return fail(400, DEMO_TEXT.approverMustBeMember);
      if (approver && roleOf(next, approver) === "pm") return fail(400, DEMO_TEXT.approverCannotBePm);
      const currentIds = STAGES.map((s) => next.gateApprovers?.[s] ?? null);
      const common = currentIds.every((id) => id === currentIds[0]) ? currentIds[0] : null;
      if (!currentIds.every((id) => id === approver)) {
        next = { ...next, gateApprovers: approver ? Object.fromEntries(STAGES.map((s) => [s, approver])) : {} };
        changes.push({
          changeType: "GATE_APPROVER",
          before: { userId: common ? toDemoNumber("user", common) : null },
          after: { userId: approver ? toDemoNumber("user", approver) : null },
        });
      }
    }

    if (changes.length === 0) return ok(detailDto(scope.state, meta, project));
    const at = now();
    const state = scope.bridge.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === project.id ? next : p)) }));
    meta.versions[project.id] = (meta.versions[project.id] ?? 0) + 1;
    meta.updatedAt[project.id] = at;
    changes.forEach((c) => {
      meta.seq += 1;
      meta.settingHistories.push({ id: meta.seq, projectId: project.id, ...c, changedBy: scope.me, occurredAt: at });
    });
    if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    return ok(detailDto(state, meta, state.projects.find((p) => p.id === project.id) as Project));
  };

  /* ===== 액터별 행위 권한 (FR-PRJ-15) ===== */

  const actionScopesOf = (meta: ProjectMeta, project: Project): DemoActionScopes => {
    const saved = isRecord(meta.actionScopes) ? meta.actionScopes[project.id] : undefined;
    return isRecord(saved) ? saved : {};
  };

  const updateActionPermissions = (scope: Scope, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const { project } = scope;
    const meta = store.read();
    const result = applyActionPermissions({
      saved: actionScopesOf(meta, project),
      changes: body?.changes,
      actors: project.actors.map((a) => ACTOR_TO_DTO[a]),
      features: effectiveFeatures(project).map((f) => FEATURE_TO_DTO[f]),
    });
    if (result.ok === false) return fail(400, result.message, result.code);
    if (result.changed) {
      meta.actionScopes = { ...(isRecord(meta.actionScopes) ? meta.actionScopes : {}), [project.id]: result.next };
      // 서버처럼 프로젝트 version도 올린다
      meta.versions[project.id] = (meta.versions[project.id] ?? 0) + 1;
      if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    }
    return ok(actionPermissionRows(result.next));
  };

  const settingHistories = (scope: Scope, query: URLSearchParams): DemoResult => {
    const meta = store.read();
    const page = latestFirst(meta.settingHistories.filter((h) => h.projectId === scope.project.id), query);
    if (!isPage(page)) return page;
    return ok({
      ...page,
      items: page.items.map((h) => ({
        id: h.id,
        changeType: h.changeType,
        before: h.before,
        after: h.after,
        changedBy: toDemoNumber("user", h.changedBy),
        changedByName: nameOf(scope.state, h.changedBy),
        occurredAt: h.occurredAt,
      })),
    });
  };

  /* ===== 제안 API: 단계별 게이트 승인자 (14-4, PM만) ===== */

  const setPhaseApprover = (scope: Scope, rawPhaseId: string, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const phaseId = parsePositiveInt(rawPhaseId);
    const projectNo = toDemoNumber("project", scope.project.id);
    if (scope.project.method !== "waterfall" || phaseId === null || Math.floor(phaseId / 10) !== projectNo || phaseId % 10 < 1 || phaseId % 10 > 5) {
      return fail(404, DEMO_TEXT.phaseNotFound);
    }
    if (!body || !("userId" in body)) return fail(400, DEMO_TEXT.invalidRequest);
    const raw = body.userId;
    const approver = raw === null ? null : Number.isInteger(raw) ? fromDemoNumber("user", raw as number) : undefined;
    if (approver === undefined || (raw !== null && !approver)) return fail(400, DEMO_TEXT.invalidRequest);
    if (approver && roleOf(scope.project, approver) === null) return fail(400, DEMO_TEXT.approverMustBeMember);
    if (approver && roleOf(scope.project, approver) === "pm") return fail(400, DEMO_TEXT.approverCannotBePm);
    const stage = STAGES[(phaseId % 10) - 1];
    const before = scope.project.gateApprovers?.[stage] ?? null;
    if (before !== approver) {
      const gateApprovers = { ...(scope.project.gateApprovers ?? {}) };
      if (approver) gateApprovers[stage] = approver;
      else delete gateApprovers[stage];
      scope.bridge.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === scope.project.id ? { ...p, gateApprovers } : p)) }));
      const meta = store.read();
      meta.seq += 1;
      meta.settingHistories.push({
        id: meta.seq,
        projectId: scope.project.id,
        changeType: "GATE_APPROVER",
        before: { phaseId, userId: before ? toDemoNumber("user", before) : null },
        after: { phaseId, userId: approver ? toDemoNumber("user", approver) : null },
        changedBy: scope.me,
        occurredAt: now(),
      });
      if (!store.write(meta)) return fail(500, DEMO_TEXT.storageFailed);
    }
    const state = scope.bridge.read();
    return ok({
      phaseId,
      gateApproverUserId: approver ? toDemoNumber("user", approver) : null,
      gateApproverName: approver ? nameOf(state, approver) : null,
    });
  };

  /* ===== 인력 편중 (FR-AIR-03, BE OverloadAllocationPolicy 규칙) ===== */

  const weekdaysInclusive = (start: string, end: string) => {
    let days = 0;
    for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += 86_400_000) {
      const day = new Date(t).getUTCDay();
      if (day !== 0 && day !== 6) days += 1;
    }
    return days;
  };

  const overloads = (scope: Scope): DemoResult => {
    const me = scope.state.users.find((u) => u.id === scope.me);
    const executive = me?.systemRole === "exec";
    if (!executive && scope.role !== "pm" && !hasDemoOwnTaskRole(scope.project, scope.me)) return fail(403, DEMO_TEXT.overloadForbidden);
    const tasks = projectTasks(scope.state, scope.project);
    const parents = new Set(tasks.map((t) => t.parentId).filter(Boolean));
    // 대상: 미완료 리프 업무, 확정 예상 공수 > 0, 기간 있음. 담당자가 여럿이면 각자에게 센다(14-5 결정 전 데모 규칙)
    const counted = tasks.filter((t) => t.status !== "done" && !parents.has(t.id) && t.estimate > 0 && isDate(t.startDate) && isDate(t.endDate) && t.endDate >= t.startDate);
    const byUser = new Map<string, Task[]>();
    counted.forEach((t) => assigneesOf(t).forEach((id) => byUser.set(id, [...(byUser.get(id) ?? []), t])));
    const hits = [...byUser.entries()].flatMap(([userId, list]) => {
      const start = list.map((t) => t.startDate).sort()[0];
      const end = list.map((t) => t.endDate).sort().reverse()[0];
      const availableDays = weekdaysInclusive(start, end);
      const allocated = list.reduce((sum, t) => sum + t.estimate, 0);
      if (availableDays === 0) return [];
      const percent = Math.round((allocated / availableDays) * 10000) / 100;
      return percent > OVERLOAD_THRESHOLD ? [{ userId, percent, allocated: Math.round(allocated * 10) / 10, availableDays }] : [];
    });
    if (executive) {
      const departments = readDemoDirectory(context).departments;
      const counts = new Map<string, number>();
      hits.forEach((h) => {
        const dept = scope.state.users.find((u) => u.id === h.userId)?.dept ?? "";
        counts.set(dept, (counts.get(dept) ?? 0) + 1);
      });
      return ok({
        scope: "DEPARTMENTS",
        thresholdPercent: OVERLOAD_THRESHOLD,
        runDate: TODAY,
        assignees: [],
        departments: [...counts.entries()].map(([name, overloadedCount]) => ({ departmentId: departments.find((d) => d.name === name)?.id ?? null, name: name || DEMO_TEXT.unaffiliated, overloadedCount })),
      });
    }
    const visible = scope.role === "pm" ? hits : hits.filter((h) => h.userId === scope.me);
    return ok({
      scope: "ASSIGNEES",
      thresholdPercent: OVERLOAD_THRESHOLD,
      runDate: TODAY,
      assignees: visible
        .map((h) => ({ userId: toDemoNumber("user", h.userId), name: nameOf(scope.state, h.userId), allocationPercent: h.percent, allocatedEffort: h.allocated, availableDays: h.availableDays }))
        .sort((a, b) => a.userId - b.userId),
      departments: [],
    });
  };

  /* ===== 생성 선택지·일반 사용자용 디렉터리 ===== */

  const creationOptions = (): DemoResult =>
    ok({
      templates: [
        { value: "EMPTY", name: "빈 템플릿", defaultMethodology: "NONE", defaultDepartmentType: null, defaultPhases: [], defaultActors: ["PM"], defaultFeatures: ["KANBAN", "BOARD", "MEETING", "ISSUE", "FILE", "NOTE"], requiredDeliverables: [] },
        {
          value: "IT_PROJECT",
          name: "IT 프로젝트",
          defaultMethodology: "WATERFALL",
          defaultDepartmentType: "SW",
          defaultPhases: ["분석", "설계", "개발", "테스트", "이행"],
          defaultActors: ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA"],
          defaultFeatures: ["WBS", "KANBAN", "BOARD", "MEETING", "DELIVERABLE", "ISSUE", "FILE", "NOTE"],
          requiredDeliverables: [],
        },
      ],
      methodologies: [
        { value: "NONE", enabled: true },
        { value: "WATERFALL", enabled: true },
        { value: "AGILE", enabled: false },
      ],
      departmentTypes: [
        {
          value: "SW",
          enabled: true,
          actors: [
            { value: "PM", enabled: true, required: true },
            { value: "BUSINESS_OWNER", enabled: true, required: false },
            { value: "DEVELOPER", enabled: true, required: false },
            { value: "QA", enabled: true, required: false },
          ],
        },
        { value: "MANUFACTURING", enabled: false, actors: [{ value: "DEPT_STAFF", enabled: false, required: false }, { value: "CUSTOMER_LIAISON", enabled: false, required: false }] },
      ],
      features: FEATURE_OPTIONS,
    });

  const departmentList = (): DemoResult =>
    ok(
      readDemoDirectory(context)
        .departments.filter((d) => d.status === "ACTIVE")
        .sort((a, b) => a.name.localeCompare(b.name, "ko") || a.id - b.id)
        .map((d) => ({ id: d.id, parentId: d.parentId, name: d.name })),
    );

  /** 초대할 수 있는 사용자(활성 일반 사용자, 본인 제외) 이름 부분 일치, 최대 20건 */
  const searchUsers = (state: DemoState, me: string, query: URLSearchParams): DemoResult => {
    const keyword = (query.get("keyword") ?? "").trim();
    const size = Number(query.get("size") ?? SEARCH_MAX);
    if ([...keyword].length < 2 || [...keyword].length > 50 || !Number.isInteger(size) || size < 1 || size > SEARCH_MAX) return fail(400, DEMO_TEXT.invalidRequest);
    return ok(
      state.users
        .filter((u) => u.active && u.systemRole === "user" && u.id !== me && u.name.includes(keyword))
        .slice(0, size)
        .map((u) => ({ id: toDemoNumber("user", u.id), name: u.name, departmentName: u.dept || null, jobTitle: u.job || null })),
    );
  };

  /* ===== 경로 ===== */

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (path === "/projects/creation-options" || path === "/departments" || path === "/users/search") {
      const base = viewer();
      if (!isViewer(base)) return base;
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      if (path === "/projects/creation-options") return creationOptions();
      if (path === "/departments") return departmentList();
      return searchUsers(base.state, base.me, url.searchParams);
    }
    const match = /^\/projects\/([^/]+)(?:\/(settings|setting-histories|action-permissions|risk-overloads|members\/histories|members|members\/([^/]+)\/role|members\/([^/]+)|phases\/([^/]+)\/gate-approver))?$/.exec(path);
    if (!match) return null;
    const [, rawProjectId, sub, roleUser, removeUser, phaseId] = match;
    // 멤버 목록(GET members)은 업무 API(projects.ts)가 답한다
    if (sub === "members" && method === "GET") return null;
    const scope = scopeOf(rawProjectId);
    if (!isScope(scope)) return scope;

    if (!sub) return method === "GET" ? ok(detailDto(scope.state, store.read(), scope.project)) : fail(404, DEMO_TEXT.notFound);
    if (sub === "settings") return method === "PATCH" ? updateSettings(scope, body) : fail(404, DEMO_TEXT.notFound);
    if (sub === "setting-histories") return method === "GET" ? settingHistories(scope, url.searchParams) : fail(404, DEMO_TEXT.notFound);
    if (sub === "action-permissions") {
      if (method === "GET") return ok(actionPermissionRows(actionScopesOf(store.read(), scope.project)));
      return method === "PATCH" ? updateActionPermissions(scope, body) : fail(404, DEMO_TEXT.notFound);
    }
    if (sub === "risk-overloads") return method === "GET" ? overloads(scope) : fail(404, DEMO_TEXT.notFound);
    if (sub === "members/histories") return method === "GET" ? memberHistories(scope, url.searchParams) : fail(404, DEMO_TEXT.notFound);
    if (sub === "members") return method === "POST" ? invite(scope, body) : fail(404, DEMO_TEXT.notFound);
    if (roleUser) return method === "PATCH" ? changeRole(scope, roleUser, body) : fail(404, DEMO_TEXT.notFound);
    if (removeUser) return method === "DELETE" ? remove(scope, removeUser) : fail(404, DEMO_TEXT.notFound);
    if (phaseId) return method === "PUT" ? setPhaseApprover(scope, phaseId, body) : fail(404, DEMO_TEXT.notFound);
    return null;
  };
};
