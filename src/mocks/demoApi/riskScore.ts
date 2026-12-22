import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { DEMO_TEXT, demoText } from "@/mocks/demoApi/text";
import { fail, isRecord, ok, parsePositiveInt, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { displayScore, nextWorkday, runRiskEngine, type EngineInput, type EngineResult, type EngineTask } from "@/mocks/demoApi/riskEngine";
import { BASE_DATE, calculatedAt, canViewRiskDetail, createDemoRiskModel, defaultPeriod, RULE_VERSION, SCORE_VERSION } from "@/mocks/demoApi/riskModel";
import { buildRiskReportPdf, fillReport, REPORT_TEXT as R } from "@/mocks/demoApi/riskReportPdf";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 AI 리스크 API — Confluence 10·10-1 경로·응답 모양·권한을 데모 데이터로 흉내 낸다(SCRUM-89).
 * - GET .../risk-score(?snapshotId, includeTasks), GET .../risk-score/history
 * - GET·POST .../risk-baseline, GET .../risk-overloads/preview
 * - POST·GET .../risk-analyses, GET .../risk-analyses/{id}
 * - POST .../risk-analyses/{id}/simulations, GET .../recommendations, POST .../recommendations/explanations
 * - POST·GET .../risk-analyses/{id}/scenarios, GET .../scenarios/{scenarioId}, POST .../scenarios/compare
 * - POST .../risk-response(?snapshotId), GET .../risk-report(?snapshotId)
 * 권한: 총점·요약은 프로젝트를 볼 수 있는 사람, 상세(세부 점수·시뮬레이션·추천·대응안·시나리오 조회·리포트)는 공개 범위 안 내부 사용자,
 * 기준 계획·수동 분석·시나리오 저장은 PM. 계산은 riskEngine.ts 규칙이며 LLM을 쓰지 않는다(source RULE_BASED).
 * 기준 계획·수동 분석·시나리오는 메모리에만 두어 새로고침하면 처음 상태로 돌아간다.
 */

const MAX_PERIOD_DAYS = 90;
const MAX_CHANGES = 30;
const MAX_MANUAL_PAGE = 10_000;
const MAX_MANUAL_SIZE = 100;
const MAX_SCENARIO_SIZE = 50;
const MAX_NAME = 100;
const MIN_COMPARE = 2;
const MAX_COMPARE = 5;
/** 추천 후보는 지연 신호 업무 상위 몇 개까지만 평가한다(서버의 탐색 제한 흉내) */
const MAX_CANDIDATES = 5;
/** 대응안은 유형마다 이만큼까지 */
const RESPONSE_PER_TYPE = 3;
const DAY = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const spanDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;
const isIdList = (v: unknown): v is number[] => Array.isArray(v) && v.every((id) => typeof id === "number" && Number.isInteger(id));
const round1 = (n: number) => Math.round(n * 10) / 10;
/** page·size 쿼리. 없으면 기본값, 범위를 벗어나면 null */
const intParam = (raw: string | null, fallback: number, min: number, max: number) => {
  if (raw === null) return fallback;
  const n = Number(raw);
  return /^\d+$/.test(raw) && n >= min && n <= max ? n : null;
};

interface Scope {
  state: DemoState;
  project: Project;
  projectNumber: number;
  me: number;
  pm: boolean;
  /** 리스크 상세 열람(공개 범위 안 내부 사용자) */
  detail: boolean;
  exec: boolean;
}

interface Baseline {
  version: number;
  approvedAt: string;
}

interface Manual {
  snapshotId: number;
  projectNumber: number;
  requestedBy: number;
  calculatedAt: string;
  input: EngineInput;
}

interface Simulation {
  before: { riskScore: number };
  after: { riskScore: number; projectExpectedEnd: string; projectDelayDays: number };
  riskReduction: number;
  displayRiskReduction: number;
}

interface Scenario {
  scenarioId: number;
  projectNumber: number;
  baseSnapshotId: number;
  requestId: string;
  name: string;
  createdBy: number;
  createdAt: string;
  changes: unknown[];
  simulation: Simulation & Record<string, unknown>;
}

export const createRiskScoreHandler = function (context: DemoContext): DemoHandler {
  const model = createDemoRiskModel(context);
  // 기준 계획: 데모 프로젝트는 시작 시점에 V1이 승인된 것으로 둔다
  const baselines = new Map<number, Baseline>();
  const manuals = new Map<number, Manual>();
  const requestedOfficial = new Map<number, { snapshotId: number; projectNumber: number; input: EngineInput; result: EngineResult; calculatedAt: string; baselineVersion: number }>();
  let nextOfficialId = 1_000_000;
  const scenarios = new Map<number, Scenario>();
  let nextManualId = 9001;
  let nextScenarioId = 1;

  const scopeOf = (raw: string): Scope | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const projectNumber = parsePositiveInt(raw);
    if (projectNumber === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const project = state.projects.find((p) => p.id === fromDemoNumber("project", projectNumber));
    if (!project || !canSeeDemoProject(context, state, project, state.currentUserId)) return fail(404, DEMO_TEXT.projectNotFound);
    const me = state.currentUserId;
    const user = state.users.find((u) => u.id === me);
    const pm = project.pmId === me || project.members.some((m) => m.userId === me && m.role === "pm");
    return { state, project, projectNumber, me: toDemoNumber("user", me), pm, detail: canViewRiskDetail(user), exec: user?.systemRole === "exec" };
  };
  const isScope = (v: Scope | DemoResult): v is Scope => "project" in v;
  const detailOnly = () => fail(403, DEMO_TEXT.riskDetailForbidden, "PROJECT_ACTION_FORBIDDEN");
  const pmOnly = () => fail(403, DEMO_TEXT.riskPmOnly, "PROJECT_PM_ONLY");
  const snapshotMissing = () => fail(404, DEMO_TEXT.riskSnapshotNotFound, "RISK_SNAPSHOT_NOT_FOUND");
  const scenarioMissing = () => fail(404, DEMO_TEXT.riskScenarioNotFound, "RISK_SCENARIO_NOT_FOUND");

  const baselineOf = (scope: Scope): Baseline => {
    const found = baselines.get(scope.projectNumber);
    if (found) return found;
    const seeded = { version: 1, approvedAt: `${scope.project.startDate}T00:00:00Z` };
    baselines.set(scope.projectNumber, seeded);
    return seeded;
  };

  const basisDto = (r: EngineResult, scope: Scope) => {
    const head = { scoreVersion: SCORE_VERSION, planVersion: `V${baselineOf(scope).version}`, approvedEnd: scope.project.endDate };
    if (!scope.detail) return head;
    const input = model.inputOf(scope.state, scope.project, BASE_DATE);
    return {
      ...head,
      approvedTasks: input.tasks.length,
      approvedAssignees: new Set(input.tasks.flatMap((t) => t.assigneeIds)).size,
      approvedMilestones: input.milestones.length,
      ...r.basis,
    };
  };
  const scoreDto = (scope: Scope, snapshotId: number, base: string, r: EngineResult, includeTasks: boolean) => ({
    projectId: scope.projectNumber,
    snapshotId,
    baseDate: base,
    calculatedAt: calculatedAt(base),
    ruleVersion: RULE_VERSION,
    riskScore: displayScore(r.exactScore),
    simulationAvailable: scope.detail,
    scoreBasis: basisDto(r, scope),
    summary: model.summaryDto(r, scope.project, scope.detail),
    // 업무별 상세(공수 포함)는 리스크 상세 열람 권한이 있을 때만
    ...(includeTasks && scope.detail ? { tasks: r.tasks } : {}),
  });

  const officialRequests = (scope: Scope) => [...requestedOfficial.values()].filter((entry) => entry.projectNumber === scope.projectNumber);
  const requestOfficial = (scope: Scope): DemoResult => {
    if (!scope.pm) return pmOnly();
    const input = model.inputOf(scope.state, scope.project, BASE_DATE);
    if (input.tasks.length === 0) return fail(400, DEMO_TEXT.invalidRequest);
    const timestamp = context.now().toISOString();
    const baselineVersion = baselineOf(scope).version;
    const snapshotId = nextOfficialId++;
    requestedOfficial.set(snapshotId, { snapshotId, projectNumber: scope.projectNumber, input, result: runRiskEngine(input), calculatedAt: timestamp, baselineVersion });
    return ok({ baselineVersion, requestedAt: timestamp });
  };

  /** 공식(생략 시 최신) 또는 같은 프로젝트의 수동 분석 입력. 없으면 null */
  const snapshotInput = (scope: Scope, rawId: string | null): { snapshotId: number; input: EngineInput } | null => {
    if (rawId === null) {
      const requested = officialRequests(scope).at(-1);
      if (requested) return { snapshotId: requested.snapshotId, input: requested.input };
      const latest = model.latest(scope.state, scope.project);
      return latest ? { snapshotId: latest.snapshotId, input: model.inputOf(scope.state, scope.project, latest.base) } : null;
    }
    const id = parsePositiveInt(rawId);
    if (id === null) return null;
    const requested = requestedOfficial.get(id);
    if (requested) return requested.projectNumber === scope.projectNumber ? { snapshotId: id, input: requested.input } : null;
    const manual = manuals.get(id);
    if (manual) return manual.projectNumber === scope.projectNumber ? { snapshotId: id, input: manual.input } : null;
    const official = model.history(scope.state, scope.project).find((h) => h.snapshotId === id);
    return official ? { snapshotId: id, input: model.inputOf(scope.state, scope.project, official.base) } : null;
  };

  const score = (scope: Scope, query: URLSearchParams): DemoResult => {
    const list = model.history(scope.state, scope.project);
    const raw = query.get("snapshotId");
    const includeTasks = query.get("includeTasks") === "true";
    const requested = raw === null ? officialRequests(scope).at(-1) : officialRequests(scope).find((entry) => String(entry.snapshotId) === raw);
    if (requested) {
      const dto = scoreDto(scope, requested.snapshotId, requested.input.baseDate, requested.result, includeTasks);
      return ok({ ...dto, calculatedAt: requested.calculatedAt, scoreBasis: { ...dto.scoreBasis, planVersion: `V${requested.baselineVersion}` } });
    }
    if (raw === null) {
      const latest = list.at(-1);
      return ok(latest ? scoreDto(scope, latest.snapshotId, latest.base, latest.result, includeTasks) : null);
    }
    const found = list.find((h) => String(h.snapshotId) === raw);
    return found ? ok(scoreDto(scope, found.snapshotId, found.base, found.result, includeTasks)) : snapshotMissing();
  };

  const historyList = (scope: Scope, params: URLSearchParams): DemoResult => {
    const planVersion = `V${baselineOf(scope).version}`;
    const items = model
      .history(scope.state, scope.project)
      .reverse()
      .map((h) => ({ snapshotId: h.snapshotId, baseDate: h.base, calculatedAt: calculatedAt(h.base), riskScore: displayScore(h.result.exactScore), planVersion, scoreVersion: SCORE_VERSION, ruleVersion: RULE_VERSION }));
    const newlyRequested = officialRequests(scope).reverse().map((h) => ({
      snapshotId: h.snapshotId, baseDate: h.input.baseDate, calculatedAt: h.calculatedAt,
      riskScore: displayScore(h.result.exactScore), planVersion: `V${h.baselineVersion}`, scoreVersion: SCORE_VERSION, ruleVersion: RULE_VERSION,
    }));
    const all = [...newlyRequested, ...items].map((item, index, rows) => ({ ...item, analysisVersion: rows.length - index }));
    const size = Number(params.get("size") ?? 20);
    if (!Number.isInteger(size) || size < 1 || size > 100) return fail(400, DEMO_TEXT.invalidRequest);
    const offset = Number(params.get("cursor") ?? 0);
    if (!Number.isInteger(offset) || offset < 0) return fail(400, DEMO_TEXT.invalidRequest);
    const hasNext = offset + size < all.length;
    return ok({ items: all.slice(offset, offset + size), nextCursor: hasNext ? String(offset + size) : null, hasNext });
  };

  const baselineDto = (scope: Scope) => {
    const b = baselineOf(scope);
    const input = model.inputOf(scope.state, scope.project, BASE_DATE);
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

  const userNames = (scope: Scope) => new Map(scope.state.users.map((u) => [toDemoNumber("user", u.id), u.name]));
  const taskNames = (scope: Scope) => new Map(scope.state.tasks.filter((t) => t.projectId === scope.project.id).map((t) => [toDemoNumber("task", t.id), t.name]));

  const preview = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (!scope.detail && !scope.exec) return fail(403, DEMO_TEXT.overloadForbidden, "OVERLOAD_VIEW_FORBIDDEN");
    const period = readPeriod(query.get("startDate"), query.get("endDate"));
    if (!period) return fail(400, DEMO_TEXT.riskPeriodInvalid, "INVALID_RISK_ANALYSIS_PERIOD");
    const r = runRiskEngine(model.inputOf(scope.state, scope.project, BASE_DATE, period));
    const names = userNames(scope);
    const status = r.workdays === 0 ? "NO_REMAINING_WORKDAYS" : r.persons.length === 0 ? "NO_INPUT" : "READY";
    const ready = status === "READY";
    // 경영진은 담당자 대신 부서별 과부하 인원만 본다(10 과부하 전망 scope DEPARTMENTS)
    const deptOf = (userId: number) => scope.state.users.find((u) => toDemoNumber("user", u.id) === userId)?.dept || DEMO_TEXT.unaffiliated;
    const departments = [...new Set(r.persons.map((p) => deptOf(p.userId)))].map((name, i) => ({
      departmentId: i + 1,
      name,
      overloadedCount: r.persons.filter((p) => deptOf(p.userId) === name && p.judgment === "OVERLOAD_RISK").length,
    }));
    return ok({
      projectId: scope.projectNumber,
      scope: scope.detail ? "ASSIGNEES" : "DEPARTMENTS",
      baseDate: BASE_DATE,
      calculatedAt: calculatedAt(BASE_DATE),
      startDate: period.start,
      endDate: period.end,
      effectiveStartDate: r.effectiveStart,
      effectiveEndDate: r.effectiveEnd,
      workdays: r.workdays,
      status,
      thresholdPercent: 100,
      assigneeCount: r.persons.length,
      overloadedCount: ready ? r.basis.overloaded : null,
      assignees: ready && scope.detail ? r.persons.map((p) => ({ ...p, name: names.get(p.userId) ?? "" })) : [],
      departments: ready && !scope.detail ? departments : [],
    });
  };

  const analysisDto = (scope: Scope, manual: Manual) => {
    const r = runRiskEngine(manual.input);
    return {
      snapshotId: manual.snapshotId,
      projectId: scope.projectNumber,
      baseDate: manual.input.baseDate,
      startDate: manual.input.periodStart,
      endDate: manual.input.periodEnd,
      workdays: r.workdays,
      result: scoreDto(scope, manual.snapshotId, manual.input.baseDate, r, true),
    };
  };

  const analyze = (scope: Scope, body: unknown): DemoResult => {
    if (!scope.pm) return pmOnly();
    const b = isRecord(body) ? body : {};
    const period = b.startDate === undefined && b.endDate === undefined ? defaultPeriod(BASE_DATE) : readPeriod(b.startDate, b.endDate);
    if (!period) return fail(400, DEMO_TEXT.riskPeriodInvalid, "INVALID_RISK_ANALYSIS_PERIOD");
    const manual: Manual = {
      snapshotId: nextManualId++,
      projectNumber: scope.projectNumber,
      requestedBy: scope.me,
      calculatedAt: context.now().toISOString(),
      input: model.inputOf(scope.state, scope.project, BASE_DATE, period),
    };
    manuals.set(manual.snapshotId, manual);
    return ok(analysisDto(scope, manual));
  };

  const manualList = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (!scope.pm) return pmOnly();
    const page = intParam(query.get("page"), 0, 0, MAX_MANUAL_PAGE);
    const size = intParam(query.get("size"), 20, 1, MAX_MANUAL_SIZE);
    if (page === null || size === null) return fail(400, DEMO_TEXT.invalidRequest, "INVALID_RISK_HISTORY_SIZE");
    const items = [...manuals.values()]
      .filter((m) => m.projectNumber === scope.projectNumber)
      .sort((a, b) => b.snapshotId - a.snapshotId)
      .slice(page * size, page * size + size)
      .map((m) => {
        const r = runRiskEngine(m.input);
        return {
          snapshotId: m.snapshotId,
          baseDate: m.input.baseDate,
          calculatedAt: m.calculatedAt,
          requestedBy: m.requestedBy,
          startDate: m.input.periodStart,
          endDate: m.input.periodEnd,
          workdays: r.workdays,
          riskScore: displayScore(r.exactScore),
          planVersion: `V${baselineOf(scope).version}`,
          scoreVersion: SCORE_VERSION,
          ruleVersion: RULE_VERSION,
          projectExpectedEnd: r.expectedEnd,
        };
      });
    return ok({ page, size, items });
  };

  /** 가상 변경을 입력에 적용한다. 잘못된 변경이 하나라도 있으면 null. ADD_TASK는 데모에서 받지 않는다 */
  const applyChanges = (input: EngineInput, changes: unknown[]): EngineInput | null => {
    const tasks: EngineTask[] = input.tasks.map((t) => ({ ...t, assigneeIds: [...t.assigneeIds], predecessorIds: [...t.predecessorIds] }));
    let projectEnd = input.projectEnd;
    for (const c of changes) {
      if (!isRecord(c)) return null;
      if (c.type === "PROJECT_END") {
        if (!isDate(c.endDate)) return null;
        projectEnd = c.endDate;
        continue;
      }
      const task = tasks.find((t) => t.id === c.taskId);
      if (!task || task.done) return null;
      if (c.type === "PROGRESS" && typeof c.progressPercent === "number" && c.progressPercent >= 0 && c.progressPercent <= 100) {
        task.progress = c.progressPercent;
        // 100%로 가정하면 완료로 본다(남은 공수 0)
        task.done = c.progressPercent === 100;
      } else if (c.type === "ESTIMATED_MD" && typeof c.estimatedMd === "number" && c.estimatedMd >= 0) task.estimate = c.estimatedMd;
      else if (c.type === "ASSIGNEES" && isIdList(c.assigneeIds) && c.assigneeIds.length > 0) task.assigneeIds = [...new Set(c.assigneeIds)];
      else if (c.type === "TASK_DATES" && isDate(c.startDate) && isDate(c.endDate) && c.startDate <= c.endDate) {
        task.startDate = c.startDate;
        task.endDate = c.endDate;
      } else if (c.type === "PREDECESSORS" && isIdList(c.predecessorIds) && !c.predecessorIds.includes(task.id)) task.predecessorIds = [...new Set(c.predecessorIds)];
      else if (c.type === "SUPPORT" && isIdList(c.assigneeIds) && c.assigneeIds.length === 1 && typeof c.estimatedMd === "number" && c.estimatedMd > 0 && isDate(c.startDate)) {
        // 데모: 지원 인력은 담당자 한 명이 늘어난 것으로 계산한다
        task.assigneeIds = [...new Set([...task.assigneeIds, c.assigneeIds[0]])];
      } else return null;
    }
    return { ...input, projectEnd, tasks };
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

  const simulationDto = (scope: Scope, snapshotId: number, input: EngineInput, changes: unknown[], after: EngineInput) => {
    const b = runRiskEngine(input);
    const a = runRiskEngine(after);
    return {
      snapshotId,
      projectId: scope.projectNumber,
      baseDate: input.baseDate,
      startDate: input.periodStart,
      endDate: input.periodEnd,
      planVersion: `V${baselineOf(scope).version}`,
      ruleVersion: RULE_VERSION,
      changes,
      before: side(b),
      after: side(a),
      riskReduction: round1(b.exactScore - a.exactScore),
      displayRiskReduction: displayScore(b.exactScore) - displayScore(a.exactScore),
      tasks: a.tasks.map(({ taskId, delayJudgment, impactStatus, impactCause, zeroCapacity, d01, d02, d03, d04, d05, d06, d07, d08, d09, d10, d11, i01, i02, i03, i05, i06, i07, i12, i14 }) => ({
        taskId,
        delayJudgment,
        impactStatus,
        impactCause,
        delay: { d01, d02, d03, d04, d05, d06, d07, d08, d09, d10, d11, zeroCapacity },
        impact: { i01, i02, i03, i05Inbound: i05, i06, i07, i12, i14 },
      })),
      persons: a.persons.map((p) => ({ personId: p.userId, w01: p.requiredMd, w02: p.availableMd, w03: p.excessMd, w04: p.loadPct, judgment: p.judgment })),
    };
  };

  const readChanges = (body: unknown) => {
    const changes = isRecord(body) && Array.isArray(body.changes) ? body.changes : null;
    return changes && changes.length >= 1 && changes.length <= MAX_CHANGES ? changes : null;
  };

  const simulate = (scope: Scope, rawId: string, body: unknown): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const changes = readChanges(body);
    const after = changes ? applyChanges(snap.input, changes) : null;
    if (!changes || !after) return fail(400, DEMO_TEXT.riskSimulationInvalid, "INVALID_RISK_SIMULATION");
    return ok(simulationDto(scope, snap.snapshotId, snap.input, changes, after));
  };

  /** 정량 추천: 지연 신호 업무마다 가장 한가한 다른 멤버를 지원으로 넣어 실제로 다시 계산한다(진척률·공수 수정은 후보에서 뺀다) */
  const rankRecommendations = (scope: Scope, input: EngineInput) => {
    const before = runRiskEngine(input);
    const tasksById = taskNames(scope);
    const usersById = userNames(scope);
    const load = new Map(before.persons.map((p) => [p.userId, p.loadPct ?? 0]));
    const members = [...new Set([scope.project.pmId, ...scope.project.members.map((m) => m.userId)])].map((id) => toDemoNumber("user", id));
    const signals = before.tasks
      .filter((t) => t.delayJudgment === "DELAY_OCCURRED" || t.delayJudgment === "DELAY_RISK" || t.delayJudgment === "PROGRESS_BEHIND")
      .sort((a, b) => b.i12 - a.i12 || b.d11 - a.d11 || b.d09 - a.d09 || a.taskId - b.taskId);
    const supportStart = nextWorkday(input.baseDate);
    const ranked = signals.slice(0, MAX_CANDIDATES).flatMap((t) => {
      const source = input.tasks.find((x) => x.id === t.taskId) as EngineTask;
      const helper = members.filter((u) => !source.assigneeIds.includes(u)).sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0) || a - b)[0];
      if (helper === undefined) return [];
      const md = Math.max(1, Math.min(5, Math.round(t.d06 / 2)));
      const changes = [{ type: "SUPPORT", taskId: t.taskId, assigneeIds: [helper], estimatedMd: md, startDate: supportStart }];
      const after = runRiskEngine(applyChanges(input, changes) as EngineInput);
      const beforeScore = displayScore(before.exactScore);
      const afterScore = displayScore(after.exactScore);
      return [
        {
          params: { task: tasksById.get(t.taskId) ?? "", helper: usersById.get(helper) ?? "", start: supportStart, md, before: beforeScore, after: afterScore },
          assessment: {
            candidate: { candidateId: `support-${t.taskId}-${helper}`, title: "", changes },
            status: after.exactScore < before.exactScore ? "IMPROVED" : after.exactScore > before.exactScore ? "WORSENED" : "NO_CHANGE",
            impactScope: t.impactStatus,
            beforeScore: before.exactScore,
            afterScore: after.exactScore,
            riskReduction: round1(before.exactScore - after.exactScore),
            displayBeforeScore: beforeScore,
            displayAfterScore: afterScore,
            displayRiskReduction: beforeScore - afterScore,
            beforeExpectedEnd: before.expectedEnd,
            afterExpectedEnd: after.expectedEnd,
            beforeDelayDays: before.projectDelayDays,
            afterDelayDays: after.projectDelayDays,
          },
        },
      ];
    });
    ranked.forEach((r) => (r.assessment.candidate.title = demoText(DEMO_TEXT.riskCandidateSupport, r.params)));
    ranked.sort((a, b) => b.assessment.riskReduction - a.assessment.riskReduction || a.assessment.afterDelayDays - b.assessment.afterDelayDays);
    return { before, ranked, searchLimited: signals.length > MAX_CANDIDATES };
  };

  const recommendationView = (scope: Scope, snapshotId: number, input: EngineInput) => {
    const { before, ranked, searchLimited } = rankRecommendations(scope, input);
    return {
      ranked,
      view: {
        projectId: scope.projectNumber,
        snapshotId,
        baseDate: input.baseDate,
        riskScore: displayScore(before.exactScore),
        exactRiskScore: before.exactScore,
        projectExpectedEnd: before.expectedEnd,
        projectDelayDays: before.projectDelayDays,
        scoreAvailable: true,
        evaluatedCount: ranked.length,
        searchLimited,
        recommendations: ranked.map((r, i) => ({ priority: i + 1, assessment: r.assessment })),
      },
    };
  };

  const recommendations = (scope: Scope, rawId: string): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    return snap ? ok(recommendationView(scope, snap.snapshotId, snap.input).view) : snapshotMissing();
  };

  const explanations = (scope: Scope, rawId: string): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const { view, ranked } = recommendationView(scope, snap.snapshotId, snap.input);
    return ok({
      analysis: view,
      source: "RULE_BASED",
      explanations: ranked.map((r, i) => ({
        candidateId: r.assessment.candidate.candidateId,
        priority: i + 1,
        rationale: demoText(DEMO_TEXT.riskRationaleSupport, r.params),
        assumption: demoText(DEMO_TEXT.riskAssumptionSupport, r.params),
      })),
    });
  };

  const riskResponse = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, query.get("snapshotId"));
    if (!snap) return snapshotMissing();
    const r = runRiskEngine(snap.input);
    const tasksById = taskNames(scope);
    const usersById = userNames(scope);
    const delays = r.tasks.filter((t) => t.delayJudgment === "DELAY_OCCURRED" || t.delayJudgment === "DELAY_RISK").sort((a, b) => b.d11 - a.d11 || b.d09 - a.d09);
    const overloads = r.persons.filter((p) => p.judgment === "OVERLOAD_RISK").sort((a, b) => (b.loadPct ?? 0) - (a.loadPct ?? 0));
    const impacts = r.tasks.filter((t) => t.impactStatus === "PROJECT_END" || t.impactStatus === "MILESTONE").sort((a, b) => b.i12 - a.i12 || b.i06 - a.i06);
    const assumption = DEMO_TEXT.riskResponseAssumption;
    const items = [
      ...delays.slice(0, RESPONSE_PER_TYPE).map((t, i) => ({
        type: "DELAY",
        priority: i + 1,
        targetId: t.taskId,
        judgment: t.delayJudgment,
        evidence: demoText(DEMO_TEXT.riskResponseDelayEvidence, { task: tasksById.get(t.taskId) ?? "", actual: round1(t.d04 + t.d05), planned: t.d04, expected: t.i02 }),
        action: DEMO_TEXT.riskResponseDelayAction,
        assumption,
      })),
      ...overloads.slice(0, RESPONSE_PER_TYPE).map((p, i) => ({
        type: "OVERLOAD",
        priority: i + 1,
        targetId: p.userId,
        judgment: p.judgment,
        evidence: demoText(DEMO_TEXT.riskResponseOverloadEvidence, { name: usersById.get(p.userId) ?? "", required: p.requiredMd, available: p.availableMd, load: p.loadPct ?? "-" }),
        action: DEMO_TEXT.riskResponseOverloadAction,
        assumption,
      })),
      ...impacts.slice(0, RESPONSE_PER_TYPE).map((t, i) => ({
        type: "IMPACT",
        priority: i + 1,
        targetId: t.taskId,
        judgment: t.impactStatus,
        evidence: demoText(DEMO_TEXT.riskResponseImpactEvidence, { task: tasksById.get(t.taskId) ?? "", successors: t.i06, milestones: t.i07 }),
        action: DEMO_TEXT.riskResponseImpactAction,
        assumption,
      })),
    ];
    return ok({
      projectId: scope.projectNumber,
      snapshotId: snap.snapshotId,
      baseDate: snap.input.baseDate,
      riskScore: displayScore(r.exactScore),
      source: "RULE_BASED",
      sourceUrl: null,
      delayCandidateCount: delays.length,
      overloadCandidateCount: overloads.length,
      impactCandidateCount: impacts.length,
      recommendations: items,
    });
  };

  const scenarioView = (s: Scenario) => ({ scenarioId: s.scenarioId, projectId: s.projectNumber, baseSnapshotId: s.baseSnapshotId, name: s.name, createdBy: s.createdBy, createdAt: s.createdAt, simulation: s.simulation });
  const scenarioSummary = (s: Scenario) => ({
    scenarioId: s.scenarioId,
    baseSnapshotId: s.baseSnapshotId,
    name: s.name,
    createdBy: s.createdBy,
    createdAt: s.createdAt,
    beforeRiskScore: s.simulation.before.riskScore,
    afterRiskScore: s.simulation.after.riskScore,
    riskReduction: s.simulation.riskReduction,
    displayRiskReduction: s.simulation.displayRiskReduction,
    afterExpectedEnd: s.simulation.after.projectExpectedEnd,
    afterDelayDays: s.simulation.after.projectDelayDays,
  });
  const scenariosOf = (scope: Scope, snapshotId: number) => [...scenarios.values()].filter((s) => s.projectNumber === scope.projectNumber && s.baseSnapshotId === snapshotId);

  const saveScenario = (scope: Scope, rawId: string, body: unknown): DemoResult => {
    if (!scope.pm) return pmOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const b = isRecord(body) ? body : {};
    const name = typeof b.name === "string" ? b.name.trim() : "";
    const changes = readChanges(b);
    if (typeof b.requestId !== "string" || !UUID.test(b.requestId) || name.length < 1 || name.length > MAX_NAME || !changes) return fail(400, DEMO_TEXT.riskScenarioInvalid, "INVALID_RISK_SIMULATION");
    const same = [...scenarios.values()].find((s) => s.projectNumber === scope.projectNumber && s.requestId === b.requestId);
    if (same) {
      // 같은 요청 번호 재전송: 같은 내용이면 저장된 결과를 그대로, 다르면 409
      const identical = same.baseSnapshotId === snap.snapshotId && same.name === name && JSON.stringify(same.changes) === JSON.stringify(changes);
      return identical ? ok(scenarioView(same)) : fail(409, DEMO_TEXT.riskRequestIdConflict, "REQUEST_ID_CONFLICT");
    }
    const after = applyChanges(snap.input, changes);
    if (!after) return fail(400, DEMO_TEXT.riskSimulationInvalid, "INVALID_RISK_SIMULATION");
    const saved: Scenario = {
      scenarioId: nextScenarioId++,
      projectNumber: scope.projectNumber,
      baseSnapshotId: snap.snapshotId,
      requestId: b.requestId,
      name,
      createdBy: scope.me,
      createdAt: context.now().toISOString(),
      changes,
      simulation: simulationDto(scope, snap.snapshotId, snap.input, changes, after),
    };
    scenarios.set(saved.scenarioId, saved);
    return ok(scenarioView(saved));
  };

  const scenarioList = (scope: Scope, rawId: string, query: URLSearchParams): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const page = intParam(query.get("page"), 0, 0, MAX_MANUAL_PAGE);
    const size = intParam(query.get("size"), 20, 1, MAX_SCENARIO_SIZE);
    if (page === null || size === null) return fail(400, DEMO_TEXT.invalidRequest);
    const all = scenariosOf(scope, snap.snapshotId).sort((a, b) => b.scenarioId - a.scenarioId);
    return ok({ items: all.slice(page * size, page * size + size).map(scenarioSummary), page, size, totalElements: all.length, totalPages: Math.ceil(all.length / size) });
  };

  const scenarioDetail = (scope: Scope, rawId: string, rawScenario: string): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const found = scenariosOf(scope, snap.snapshotId).find((s) => String(s.scenarioId) === rawScenario);
    return found ? ok(scenarioView(found)) : scenarioMissing();
  };

  const compare = (scope: Scope, rawId: string, body: unknown): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, rawId);
    if (!snap) return snapshotMissing();
    const ids = isRecord(body) ? body.scenarioIds : null;
    if (!isIdList(ids) || new Set(ids).size !== ids.length || ids.length < MIN_COMPARE || ids.length > MAX_COMPARE) return fail(400, DEMO_TEXT.riskScenarioCompareInvalid, "RISK_SCENARIO_COMPARE_INVALID");
    const own = scenariosOf(scope, snap.snapshotId);
    const picked = ids.map((id) => own.find((s) => s.scenarioId === id));
    if (picked.some((s) => !s)) return scenarioMissing();
    const list = picked as Scenario[];
    const max = Math.max(...list.map((s) => s.simulation.displayRiskReduction));
    return ok({
      projectId: scope.projectNumber,
      baseSnapshotId: snap.snapshotId,
      scenarioCount: list.length,
      maxRiskReduction: max,
      bestScenarioIds: list.filter((s) => s.simulation.displayRiskReduction === max).map((s) => s.scenarioId),
      scenarios: list.map(scenarioView),
    });
  };

  const report = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (!scope.detail) return detailOnly();
    const snap = snapshotInput(scope, query.get("snapshotId"));
    if (!snap) return snapshotMissing();
    const r = runRiskEngine(snap.input);
    const tasksById = taskNames(scope);
    const usersById = userNames(scope);
    const count = (code: string) => r.tasks.filter((t) => t.delayJudgment === code).length;
    const SEVERITY: Record<string, number> = { DELAY_OCCURRED: 0, DELAY_RISK: 1, PROGRESS_BEHIND: 2 };
    const delays = r.tasks.filter((t) => t.delayJudgment in SEVERITY).sort((a, b) => SEVERITY[a.delayJudgment] - SEVERITY[b.delayJudgment] || b.i03 - a.i03);
    const overloaded = r.persons.filter((p) => p.judgment === "OVERLOAD_RISK").length;
    const delayText = (days: number) => (days > 0 ? fillReport(R.delayDays, { days }) : R.onTime);
    // 권장 대응은 AI 대응안(risk-response)과 같은 규칙 문장을 쓴다
    const actions = [
      ...delays.slice(0, RESPONSE_PER_TYPE).map((t) => `${tasksById.get(t.taskId) ?? ""}: ${DEMO_TEXT.riskResponseDelayAction}`),
      ...r.persons.filter((p) => p.judgment === "OVERLOAD_RISK").slice(0, RESPONSE_PER_TYPE).map((p) => `${usersById.get(p.userId) ?? ""}: ${DEMO_TEXT.riskResponseOverloadAction}`),
    ];
    const pdf = buildRiskReportPdf({
      projectName: scope.project.name,
      baseDate: snap.input.baseDate,
      snapshotId: snap.snapshotId,
      ruleVersion: RULE_VERSION,
      summary: [
        [R.score, fillReport(R.scoreValue, { score: displayScore(r.exactScore) })],
        [R.tasks, fillReport(R.countValue, { count: r.tasks.length })],
        [R.judgments, fillReport(R.counts, { occurred: count("DELAY_OCCURRED"), risk: count("DELAY_RISK"), behind: count("PROGRESS_BEHIND"), normal: count("NORMAL"), done: count("COMPLETED") })],
        [R.end, fillReport(R.endValue, { planned: snap.input.projectEnd, expected: r.expectedEnd, delay: delayText(r.projectDelayDays) })],
        [R.overloaded, fillReport(R.people, { count: overloaded })],
      ],
      delays: delays.map((t) => ({
        name: tasksById.get(t.taskId) ?? String(t.taskId),
        judgment: R.judge[t.delayJudgment] ?? t.delayJudgment,
        progress: fillReport(R.progress, { planned: t.d04, actual: round1(t.d04 + t.d05) }),
        expectedEnd: t.i02,
        delay: delayText(t.i03),
      })),
      persons: [...r.persons]
        .sort((a, b) => (b.loadPct ?? -1) - (a.loadPct ?? -1))
        .map((p) => ({
          name: usersById.get(p.userId) ?? String(p.userId),
          required: fillReport(R.md, { value: p.requiredMd }),
          available: fillReport(R.md, { value: p.availableMd }),
          load: p.loadPct === null ? "-" : fillReport(R.pct, { value: p.loadPct }),
          judgment: R.overload[p.judgment] ?? p.judgment,
        })),
      impacts: r.tasks
        .filter((t) => t.impactStatus !== "NONE")
        .sort((a, b) => b.i12 - a.i12 || b.i06 - a.i06)
        .map((t) => ({ name: tasksById.get(t.taskId) ?? String(t.taskId), scope: R.scope[t.impactStatus] ?? t.impactStatus, successors: String(t.i06), milestones: String(t.i07) })),
      actions,
    });
    return ok(new Blob([pdf], { type: "application/pdf" }));
  };

  const RESOURCES = ["risk-score", "risk-baseline", "risk-overloads", "risk-analyses", "risk-response", "risk-report"];

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/(risk-[a-z-]+)((?:\/[^/]+)*)$/.exec(url.pathname);
    if (!match || !RESOURCES.includes(match[2])) return null;
    const [, rawProject, resource, rest] = match;
    const parts = rest.split("/").filter(Boolean);
    // risk-overloads(최신 공식 과부하)는 프로젝트 설정 데모 API가 답한다
    if (resource === "risk-overloads" && parts[0] !== "preview") return null;
    const scope = scopeOf(rawProject);
    if (!isScope(scope)) return scope;
    const only = (expected: string, run: () => DemoResult) => (method === expected ? run() : fail(404, DEMO_TEXT.notFound));
    const path = parts.join("/");
    if (resource === "risk-score" && path === "") return only("GET", () => score(scope, url.searchParams));
    if (resource === "risk-score" && path === "history") return only("GET", () => historyList(scope, url.searchParams));
    if (resource === "risk-baseline" && path === "analyze") return only("POST", () => requestOfficial(scope));
    if (resource === "risk-baseline" && path === "") {
      if (!scope.pm) return pmOnly();
      return method === "GET" ? ok(baselineDto(scope)) : only("POST", () => confirmBaseline(scope, body));
    }
    if (resource === "risk-overloads" && path === "preview") return only("GET", () => preview(scope, url.searchParams));
    if (resource === "risk-response" && path === "") return only("POST", () => riskResponse(scope, url.searchParams));
    if (resource === "risk-report" && path === "") return only("GET", () => report(scope, url.searchParams));
    if (resource !== "risk-analyses") return fail(404, DEMO_TEXT.notFound);
    const [rawId, sub, third, fourth] = parts;
    if (!rawId) return method === "POST" ? analyze(scope, body) : only("GET", () => manualList(scope, url.searchParams));
    if (fourth !== undefined) return fail(404, DEMO_TEXT.notFound);
    if (!sub) {
      if (!scope.pm) return pmOnly();
      const manual = manuals.get(Number(rawId));
      return only("GET", () => (manual && manual.projectNumber === scope.projectNumber ? ok(analysisDto(scope, manual)) : snapshotMissing()));
    }
    if (sub === "simulations" && !third) return only("POST", () => simulate(scope, rawId, body));
    if (sub === "recommendations" && !third) return only("GET", () => recommendations(scope, rawId));
    if (sub === "recommendations" && third === "explanations") return only("POST", () => explanations(scope, rawId));
    if (sub === "scenarios" && !third) return method === "POST" ? saveScenario(scope, rawId, body) : only("GET", () => scenarioList(scope, rawId, url.searchParams));
    if (sub === "scenarios" && third === "compare") return only("POST", () => compare(scope, rawId, body));
    if (sub === "scenarios" && third) return only("GET", () => scenarioDetail(scope, rawId, third));
    return fail(404, DEMO_TEXT.notFound);
  };
};
