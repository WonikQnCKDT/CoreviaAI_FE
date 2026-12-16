import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, isRecord, ok, parsePositiveInt, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { workMetaStore } from "@/mocks/demoApi/workMeta";
import { addDays, displayScore, isWorkday, nextWorkday, runRiskEngine, type EngineInput, type EngineResult, type EngineTask } from "@/mocks/demoApi/riskEngine";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 데모 AI 리스크 점수 API — Confluence 10·10-1 경로와 응답 모양을 데모 데이터로 흉내 낸다(SCRUM-89).
 * - GET .../risk-score(?snapshotId, includeTasks), GET .../risk-score/history
 * - GET·POST .../risk-baseline, GET .../risk-overloads/preview
 * - POST .../risk-analyses, POST .../risk-analyses/{id}/simulations
 * 마일스톤 연결은 workMeta(데모 마일스톤 API와 같은 저장값)를 따른다. 계산은 riskEngine.ts의 데모 규칙이며 LLM을 쓰지 않는다. 기준 계획·수동 분석은 새로고침하면 처음 상태로 돌아간다.
 */

/** 기준일 = 데모 오늘의 전날(명세: KST 현재일의 전날) */
const BASE_DATE = addDays(TODAY, -1);
/** 공식 이력으로 보여 줄 분석 횟수(기준일까지 영업일마다 1회) */
const HISTORY_COUNT = 4;
const MAX_PERIOD_DAYS = 90;
const MAX_CHANGES = 30;
const RULE_VERSION = "DEMO-1";
const SCORE_VERSION = "S1";
const DAY = 86_400_000;

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const spanDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;
/** 기준일 다음 5영업일(명세의 기본 분석 기간) */
const defaultPeriod = (base: string) => {
  const start = nextWorkday(base);
  let end = start;
  for (let i = 1; i < 5; i += 1) end = nextWorkday(end);
  return { start, end };
};
/** 기준일까지의 최근 영업일 n개(오래된 것부터) */
const recentWorkdays = (base: string, n: number) => {
  const out: string[] = [];
  for (let d = base; out.length < n; d = addDays(d, -1)) if (isWorkday(d)) out.unshift(d);
  return out;
};

interface Scope {
  state: DemoState;
  project: Project;
  projectNumber: number;
  pm: boolean;
}

interface Baseline {
  version: number;
  approvedAt: string;
}

interface Manual {
  projectNumber: number;
  input: EngineInput;
}

export const createRiskScoreHandler = function (context: DemoContext): DemoHandler {
  // 기준 계획: 데모 프로젝트는 시작 시점에 V1이 승인된 것으로 둔다
  const workMeta = workMetaStore(context);
  const baselines = new Map<number, Baseline>();
  const manuals = new Map<number, Manual>();
  let nextManualId = 9001;

  const scopeOf = (raw: string): Scope | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const projectNumber = parsePositiveInt(raw);
    if (projectNumber === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const project = state.projects.find((p) => p.id === fromDemoNumber("project", projectNumber));
    if (!project || !canSeeDemoProject(context, state, project, state.currentUserId)) return fail(404, DEMO_TEXT.projectNotFound);
    const me = state.currentUserId;
    const pm = project.pmId === me || project.members.some((m) => m.userId === me && m.role === "pm");
    return { state, project, projectNumber, pm };
  };
  const isScope = (v: Scope | DemoResult): v is Scope => "project" in v;

  const baselineOf = (scope: Scope): Baseline => {
    const found = baselines.get(scope.projectNumber);
    if (found) return found;
    const seeded = { version: 1, approvedAt: `${scope.project.startDate}T00:00:00Z` };
    baselines.set(scope.projectNumber, seeded);
    return seeded;
  };

  const inputOf = (scope: Scope, base: string, period = defaultPeriod(base)): EngineInput => {
    const all = scope.state.tasks.filter((t) => t.projectId === scope.project.id && !t.personal);
    const leaves = all.filter((t) => !all.some((c) => c.parentId === t.id));
    const tasks: EngineTask[] = leaves.map((t) => ({
      id: toDemoNumber("task", t.id),
      assigneeIds: (t.assigneeIds?.length ? t.assigneeIds : t.assigneeId ? [t.assigneeId] : []).map((u) => toDemoNumber("user", u)),
      startDate: t.startDate,
      endDate: t.endDate,
      estimate: Math.max(0, t.estimate || 0),
      progress: Math.min(100, Math.max(0, t.progress || 0)),
      done: t.status === "done" || t.progress >= 100,
      predecessorIds: t.predecessors.filter((p) => leaves.some((l) => l.id === p)).map((p) => toDemoNumber("task", p)),
    }));
    // 마일스톤 연결 작업은 데모 마일스톤 API와 같은 저장값을 쓴다. 상위 작업이 연결됐으면 그 아래 말단 작업으로 펼친다
    const links = workMeta.read().milestoneTasks;
    const leavesUnder = (id: string): string[] => (leaves.some((l) => l.id === id) ? [id] : all.filter((c) => c.parentId === id).flatMap((c) => leavesUnder(c.id)));
    const milestones = scope.project.milestones.map((m, i) => ({
      id: i + 1,
      targetDate: m.date,
      taskIds: [...new Set((links[m.id] ?? []).flatMap(leavesUnder))].map((id) => toDemoNumber("task", id)),
    }));
    return { baseDate: base, projectEnd: scope.project.endDate, periodStart: period.start, periodEnd: period.end, tasks, milestones };
  };

  const basisDto = (r: EngineResult, scope: Scope) => {
    const head = { scoreVersion: SCORE_VERSION, planVersion: `V${baselineOf(scope).version}`, approvedEnd: scope.project.endDate };
    return scope.pm ? { ...head, ...r.basis } : head;
  };
  const summaryDto = (r: EngineResult, scope: Scope) => {
    const count = (code: string) => r.tasks.filter((t) => t.delayJudgment === code).length;
    const impact = (code: string) => r.tasks.filter((t) => t.impactStatus === code).length;
    return {
      taskCount: r.tasks.length,
      delayOccurred: count("DELAY_OCCURRED"),
      delayRisk: count("DELAY_RISK"),
      progressBehind: count("PROGRESS_BEHIND"),
      normal: count("NORMAL"),
      completed: count("COMPLETED"),
      overloadedCount: scope.pm ? r.basis.overloaded : null,
      projectEndImpact: impact("PROJECT_END"),
      milestoneImpact: impact("MILESTONE"),
      successorImpact: impact("SUCCESSOR"),
      plannedEnd: scope.project.endDate,
      expectedEnd: r.expectedEnd,
      projectDelayDays: r.projectDelayDays,
    };
  };
  const scoreDto = (scope: Scope, snapshotId: number, base: string, r: EngineResult, includeTasks: boolean) => ({
    projectId: scope.projectNumber,
    snapshotId,
    baseDate: base,
    calculatedAt: `${base}T09:05:00Z`,
    ruleVersion: RULE_VERSION,
    riskScore: displayScore(r.exactScore),
    scoreBasis: basisDto(r, scope),
    summary: summaryDto(r, scope),
    ...(includeTasks ? { tasks: r.tasks } : {}),
  });

  /** 공식 이력: 기준일까지 최근 영업일마다 한 번. ID는 프로젝트 번호에 묶는다 */
  const history = (scope: Scope) =>
    recentWorkdays(BASE_DATE, HISTORY_COUNT).map((base, i) => ({ snapshotId: scope.projectNumber * 100 + i + 1, base, result: runRiskEngine(inputOf(scope, base)) }));

  const score = (scope: Scope, query: URLSearchParams): DemoResult => {
    const list = history(scope);
    const raw = query.get("snapshotId");
    const includeTasks = query.get("includeTasks") === "true";
    if (raw === null) {
      const latest = list.at(-1);
      return ok(latest ? scoreDto(scope, latest.snapshotId, latest.base, latest.result, includeTasks) : null);
    }
    const found = list.find((h) => String(h.snapshotId) === raw);
    return found ? ok(scoreDto(scope, found.snapshotId, found.base, found.result, includeTasks)) : fail(404, DEMO_TEXT.riskSnapshotNotFound, "RISK_SNAPSHOT_NOT_FOUND");
  };

  const historyList = (scope: Scope): DemoResult => {
    const planVersion = `V${baselineOf(scope).version}`;
    const items = history(scope)
      .reverse()
      .map((h) => ({ snapshotId: h.snapshotId, baseDate: h.base, calculatedAt: `${h.base}T09:05:00Z`, riskScore: displayScore(h.result.exactScore), planVersion, scoreVersion: SCORE_VERSION, ruleVersion: RULE_VERSION }));
    return ok({ items, nextCursor: null, hasNext: false });
  };

  const baselineDto = (scope: Scope) => {
    const b = baselineOf(scope);
    const input = inputOf(scope, BASE_DATE);
    return {
      version: b.version,
      plannedEnd: scope.project.endDate,
      taskCount: input.tasks.length,
      assigneeCount: new Set(input.tasks.flatMap((t) => t.assigneeIds)).size,
      milestoneCount: input.milestones.length,
      approvedBy: toDemoNumber("user", scope.project.pmId),
      approvedAt: b.approvedAt,
    };
  };

  const confirmBaseline = (scope: Scope, body: unknown): DemoResult => {
    const expected = isRecord(body) ? body.expectedVersion : undefined;
    if (typeof expected !== "number") return fail(400, DEMO_TEXT.invalidRequest);
    const current = baselineOf(scope);
    if (expected !== current.version) return fail(409, DEMO_TEXT.riskBaselineConflict, "CONCURRENT_MODIFICATION");
    baselines.set(scope.projectNumber, { version: current.version + 1, approvedAt: context.now().toISOString() });
    return ok(baselineDto(scope));
  };

  const readPeriod = (start: unknown, end: unknown) => {
    if (!isDate(start) || !isDate(end) || start > end || spanDays(start, end) > MAX_PERIOD_DAYS) return null;
    return { start, end };
  };

  const preview = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (!scope.pm) return fail(403, DEMO_TEXT.riskPmOnly);
    const period = readPeriod(query.get("startDate"), query.get("endDate"));
    if (!period) return fail(400, DEMO_TEXT.riskPeriodInvalid, "INVALID_RISK_ANALYSIS_PERIOD");
    const r = runRiskEngine(inputOf(scope, BASE_DATE, period));
    const names = new Map(scope.state.users.map((u) => [toDemoNumber("user", u.id), u.name]));
    const status = r.workdays === 0 ? "NO_REMAINING_WORKDAYS" : r.persons.length === 0 ? "NO_INPUT" : "READY";
    return ok({
      projectId: scope.projectNumber,
      scope: "ASSIGNEES",
      baseDate: BASE_DATE,
      calculatedAt: `${BASE_DATE}T09:05:00Z`,
      startDate: period.start,
      endDate: period.end,
      effectiveStartDate: r.effectiveStart,
      effectiveEndDate: r.effectiveEnd,
      workdays: r.workdays,
      status,
      thresholdPercent: 100,
      assigneeCount: r.persons.length,
      overloadedCount: status === "READY" ? r.basis.overloaded : null,
      assignees: status === "READY" ? r.persons.map((p) => ({ ...p, name: names.get(p.userId) ?? "" })) : [],
      departments: [],
    });
  };

  const analyze = (scope: Scope, body: unknown): DemoResult => {
    if (!scope.pm) return fail(403, DEMO_TEXT.riskPmOnly);
    const b = isRecord(body) ? body : {};
    const period = b.startDate === undefined && b.endDate === undefined ? defaultPeriod(BASE_DATE) : readPeriod(b.startDate, b.endDate);
    if (!period) return fail(400, DEMO_TEXT.riskPeriodInvalid, "INVALID_RISK_ANALYSIS_PERIOD");
    const input = inputOf(scope, BASE_DATE, period);
    const snapshotId = nextManualId++;
    manuals.set(snapshotId, { projectNumber: scope.projectNumber, input });
    const r = runRiskEngine(input);
    return ok({ snapshotId, projectId: scope.projectNumber, baseDate: BASE_DATE, startDate: period.start, endDate: period.end, workdays: r.workdays, result: scoreDto(scope, snapshotId, BASE_DATE, r, true) });
  };

  const side = (r: EngineResult) => ({
    riskScore: displayScore(r.exactScore),
    exactRiskScore: r.exactScore,
    projectExpectedEnd: r.expectedEnd,
    projectDelayDays: r.projectDelayDays,
    delayedCount: r.basis.late,
    delayRiskCount: r.basis.atRisk,
    progressBehindCount: r.basis.behind,
    overloadedCount: r.basis.overloaded,
    affectedMilestones: r.lateMilestones,
    affectedSuccessors: r.affectedSuccessors,
  });

  const simulate = (scope: Scope, rawId: string, body: unknown): DemoResult => {
    if (!scope.pm) return fail(403, DEMO_TEXT.riskPmOnly);
    const manual = manuals.get(Number(rawId));
    if (!manual || manual.projectNumber !== scope.projectNumber) return fail(404, DEMO_TEXT.riskSnapshotNotFound, "RISK_SNAPSHOT_NOT_FOUND");
    const changes = isRecord(body) && Array.isArray(body.changes) ? body.changes : null;
    const invalid = () => fail(400, DEMO_TEXT.riskSimulationInvalid, "INVALID_RISK_SIMULATION");
    if (!changes || changes.length < 1 || changes.length > MAX_CHANGES) return invalid();
    const tasks = manual.input.tasks.map((t) => ({ ...t }));
    for (const c of changes) {
      const task = isRecord(c) ? tasks.find((t) => t.id === c.taskId) : undefined;
      if (!isRecord(c) || !task || task.done) return invalid();
      if (c.type === "PROGRESS" && typeof c.progressPercent === "number" && c.progressPercent >= 0 && c.progressPercent <= 100) {
        task.progress = c.progressPercent;
        // 100%로 가정하면 완료로 본다(남은 공수 0)
        task.done = c.progressPercent === 100;
      }
      else if (c.type === "ESTIMATED_MD" && typeof c.estimatedMd === "number" && c.estimatedMd >= 0) task.estimate = c.estimatedMd;
      else if (c.type === "ASSIGNEES" && Array.isArray(c.assigneeIds) && c.assigneeIds.length > 0 && c.assigneeIds.every((id) => typeof id === "number")) task.assigneeIds = [...new Set(c.assigneeIds as number[])];
      else return invalid();
    }
    const before = runRiskEngine(manual.input);
    const after = runRiskEngine({ ...manual.input, tasks });
    const reduction = Math.round((before.exactScore - after.exactScore) * 10) / 10;
    return ok({
      snapshotId: Number(rawId),
      projectId: scope.projectNumber,
      baseDate: manual.input.baseDate,
      startDate: manual.input.periodStart,
      endDate: manual.input.periodEnd,
      planVersion: `V${baselineOf(scope).version}`,
      ruleVersion: RULE_VERSION,
      changes,
      before: side(before),
      after: side(after),
      riskReduction: reduction,
      displayRiskReduction: displayScore(before.exactScore) - displayScore(after.exactScore),
    });
  };

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/(risk-score(?:\/history)?|risk-baseline|risk-overloads\/preview|risk-analyses)(?:\/([^/]+)(\/simulations)?)?$/.exec(url.pathname);
    if (!match) return null;
    const [, rawProject, resource, rawId, simulations] = match;
    const scope = scopeOf(rawProject);
    if (!isScope(scope)) return scope;
    if (resource === "risk-score" && !rawId) return method === "GET" ? score(scope, url.searchParams) : fail(404, DEMO_TEXT.notFound);
    if (resource === "risk-score/history" && !rawId) return method === "GET" ? historyList(scope) : fail(404, DEMO_TEXT.notFound);
    if (resource === "risk-baseline" && !rawId) {
      if (!scope.pm) return fail(403, DEMO_TEXT.riskPmOnly);
      if (method === "GET") return ok(baselineDto(scope));
      return method === "POST" ? confirmBaseline(scope, body) : fail(404, DEMO_TEXT.notFound);
    }
    if (resource === "risk-overloads/preview" && !rawId) return method === "GET" ? preview(scope, url.searchParams) : fail(404, DEMO_TEXT.notFound);
    if (resource === "risk-analyses" && !rawId) return method === "POST" ? analyze(scope, body) : fail(404, DEMO_TEXT.notFound);
    if (resource === "risk-analyses" && rawId && simulations) return method === "POST" ? simulate(scope, rawId, body) : fail(404, DEMO_TEXT.notFound);
    return fail(404, DEMO_TEXT.notFound);
  };
};
