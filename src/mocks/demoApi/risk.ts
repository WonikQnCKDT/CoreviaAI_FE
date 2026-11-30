import { riskFactors } from "@/features/risk/utils/risk";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { DEMO_TEXT, demoText } from "@/mocks/demoApi/text";
import { fail, ok, parsePositiveInt, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { workMetaStore } from "@/mocks/demoApi/workMeta";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge, type DemoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, HistoryEntry, Project, RiskSuggestion, RoleKey, Task } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 데모 AI 리스크 API — 서버에 아직 없는 조회·처리를 docs/backend-requests.md 14-6 제안 형식으로 흉내 낸다(ERD 10 구조).
 * - GET .../risk-score: 프로젝트 리스크 점수·등급·기여 요인 상위 3개(project_risk_scores, FR-AIR-06·07)
 * - GET .../risk-detections?type=DELAY: 지연 감지 4사유(risk_detections, FR-AIR-01). impact_days(파급효과)는 ERD대로 null
 * - GET .../risk-responses, POST .../risk-responses/{id}/decision: 대응 제안과 PM 승인·거절(risk_responses, FR-AIR-08·09)
 * 인력 편중(OVERLOAD)은 서버 API가 있어 projectSettings.ts가 03 명세대로 답한다. 모두 규칙 계산이고 LLM을 쓰지 않는다.
 */

const DAY = 86_400_000;
/** 진척률이 기간 경과율보다 이만큼(%p) 뒤처지면 PROGRESS_BEHIND */
const PROGRESS_BEHIND_MARGIN = 20;
/** 목표일까지 이 일수 이내인데 연결 작업이 미완료면 MILESTONE_AT_RISK */
const MILESTONE_WINDOW_DAYS = 7;
const GRADE: Record<string, string> = { normal: "NORMAL", caution: "CAUTION", danger: "DANGER" };
const STATUS_TO_DTO: Record<RiskSuggestion["status"], string> = { pending: "PROPOSED", approved: "APPROVED", rejected: "REJECTED" };
const TONE_ORDER = { danger: 0, caution: 1, normal: 2 } as const;

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
const uid = (prefix: string) => `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`;
const roleOf = (project: Project, userId: string): RoleKey | null => project.members.find((m) => m.userId === userId)?.role ?? (project.pmId === userId ? "pm" : null);

interface Scope {
  bridge: DemoStoreBridge;
  state: DemoState;
  project: Project;
  me: string;
  role: RoleKey | null;
}

export const createRiskHandler = function (context: DemoContext): DemoHandler {
  const workMeta = workMetaStore(context);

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
    return { bridge, state, project, me, role };
  };
  const isScope = (value: Scope | DemoResult): value is Scope => "project" in value;

  const leavesOf = (state: DemoState, project: Project) => {
    const tasks = state.tasks.filter((t) => t.projectId === project.id && !t.personal);
    return tasks.filter((t) => !tasks.some((c) => c.parentId === t.id));
  };

  /* ===== 점수 (FR-AIR-06·07): 0~100 점수·등급, 기여 요인 상위 3개 ===== */

  const score = (scope: Scope): DemoResult => {
    const { state, project } = scope;
    const factors = riskFactors(project, state.tasks, state.issues, state.users, state.riskSettings)
      .sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || b.weight - a.weight)
      .slice(0, 3);
    const { caution, danger } = state.riskSettings.thresholds;
    const grade = project.riskScore >= danger ? "danger" : project.riskScore >= caution ? "caution" : "normal";
    return ok({
      runDate: TODAY,
      score: project.riskScore,
      grade: GRADE[grade],
      factors: factors.map((f) => ({ code: f.key.toUpperCase(), label: f.label, value: f.value, detail: f.detail, weight: f.weight, level: GRADE[f.tone] })),
      // 규칙이 고른 요인으로 템플릿 문장을 만든다(LLM 실패 때의 템플릿 문장과 같은 방식, FR-AIR-07)
      explanation: demoText(DEMO_TEXT.riskExplanation, { factors: factors.map((f) => `${f.label} ${f.value}`).join(", ") }),
    });
  };

  /* ===== 지연 감지 (FR-AIR-01, risk_detections DELAY) ===== */

  const delays = (scope: Scope): DemoResult => {
    const { state, project } = scope;
    const leaves = leavesOf(state, project).filter((t) => t.status !== "done");
    const items: { reasonCode: string; targetType: string; targetId: number; targetName: string; metricValue: number }[] = [];
    const overdue = new Map<string, number>();
    leaves.forEach((t) => {
      if (isDate(t.endDate) && t.endDate < TODAY) {
        const late = days(t.endDate, TODAY);
        overdue.set(t.id, late);
        items.push({ reasonCode: "OVERDUE", targetType: "TASK", targetId: toDemoNumber("task", t.id), targetName: t.name, metricValue: late });
        return;
      }
      if (isDate(t.startDate) && isDate(t.endDate) && t.startDate <= TODAY && TODAY <= t.endDate) {
        const span = Math.max(days(t.startDate, t.endDate), 1);
        const elapsed = Math.round((days(t.startDate, TODAY) / span) * 100);
        const gap = elapsed - t.progress;
        if (gap > PROGRESS_BEHIND_MARGIN) items.push({ reasonCode: "PROGRESS_BEHIND", targetType: "TASK", targetId: toDemoNumber("task", t.id), targetName: t.name, metricValue: gap });
      }
    });
    // 선행 작업이 마감을 넘긴 미완료 작업
    const all = state.tasks.filter((t) => t.projectId === project.id && !t.personal);
    all
      .filter((t) => t.status !== "done")
      .forEach((t) => {
        const late = Math.max(0, ...t.predecessors.map((p) => overdue.get(p) ?? 0));
        if (late > 0) items.push({ reasonCode: "PREDECESSOR_DELAY", targetType: "TASK", targetId: toDemoNumber("task", t.id), targetName: t.name, metricValue: late });
      });
    // 목표일이 가까운데(지났거나 7일 이내) 연결 작업이 미완료인 마일스톤
    const meta = workMeta.read();
    project.milestones.forEach((m) => {
      const linked = (meta.milestoneTasks[m.id] ?? []).map((id) => all.find((t) => t.id === id)).filter((t): t is Task => Boolean(t));
      const left = days(TODAY, m.date);
      if (left <= MILESTONE_WINDOW_DAYS && linked.some((t) => t.status !== "done")) {
        items.push({ reasonCode: "MILESTONE_AT_RISK", targetType: "MILESTONE", targetId: toDemoNumber("milestone", m.id), targetName: m.name, metricValue: left });
      }
    });
    return ok({ runDate: TODAY, items: items.map((item, index) => ({ id: index + 1, ...item, impactDays: null })) });
  };

  /* ===== 대응 제안 (FR-AIR-08·09, PM만) ===== */

  const responseType = (s: RiskSuggestion) => (s.proposed.assigneeId !== undefined ? "REASSIGN" : s.proposed.endDate || s.proposed.startDate ? "RESCHEDULE" : "RESCOPE");
  const responseDto = (state: DemoState, s: RiskSuggestion, priority: number) => ({
    id: toDemoNumber("riskResponse", s.id),
    responseType: responseType(s),
    priority,
    taskId: toDemoNumber("task", s.taskId),
    taskName: state.tasks.find((t) => t.id === s.taskId)?.name ?? "",
    title: s.title,
    explanation: s.reason,
    changes: s.changes,
    status: STATUS_TO_DTO[s.status],
    decidedByName: s.decidedBy ? state.users.find((u) => u.id === s.decidedBy)?.name ?? null : null,
    decidedAt: s.decidedAt ?? null,
  });
  const projectResponses = (state: DemoState, project: Project) =>
    state.riskSuggestions.filter((s) => s.projectId === project.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const responses = (scope: Scope): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    return ok({ items: projectResponses(scope.state, scope.project).map((s, index) => responseDto(scope.state, s, index + 1)) });
  };

  /** 승인하면 제안 값(담당자·기간·우선순위)을 업무에 반영하고 이력을 남긴다. 거절은 기록만(승인 전 데이터 변경 없음) */
  const decide = (scope: Scope, rawId: string, body: Record<string, unknown> | null): DemoResult => {
    if (scope.role !== "pm") return fail(403, DEMO_TEXT.pmOnly);
    const number = parsePositiveInt(rawId);
    const id = number === null ? null : fromDemoNumber("riskResponse", number);
    const suggestion = scope.state.riskSuggestions.find((s) => s.id === id && s.projectId === scope.project.id);
    if (!suggestion) return fail(404, DEMO_TEXT.riskResponseNotFound);
    const decision = body?.decision;
    if (decision !== "APPROVE" && decision !== "REJECT") return fail(400, DEMO_TEXT.invalidRequest);
    if (suggestion.status !== "pending") return fail(409, DEMO_TEXT.riskResponseDecided);
    const at = new Date(context.now().getTime()).toISOString();
    const approved = decision === "APPROVE";
    const state = scope.bridge.update((s) => {
      let tasks = s.tasks;
      let history = s.history;
      const target = s.tasks.find((t) => t.id === suggestion.taskId);
      if (approved && target) {
        const patch: Partial<Task> = { ...suggestion.proposed };
        if (suggestion.proposed.assigneeId !== undefined) patch.assigneeIds = suggestion.proposed.assigneeId ? [suggestion.proposed.assigneeId] : [];
        const entries: HistoryEntry[] = suggestion.changes.map((c) => ({
          id: uid("h"),
          taskId: target.id,
          userId: s.currentUserId,
          field: demoText(DEMO_TEXT.riskResponseHistory, { label: c.label }),
          before: c.before,
          after: c.after,
          createdAt: at,
        }));
        tasks = s.tasks.map((t) => (t.id === target.id ? { ...t, ...patch, lastUpdated: at } : t));
        history = [...entries, ...s.history];
      }
      return {
        ...s,
        tasks,
        history,
        riskSuggestions: s.riskSuggestions.map((r) => (r.id === suggestion.id ? { ...r, status: approved ? "approved" : "rejected", decidedBy: s.currentUserId, decidedAt: at } : r)),
      };
    });
    const list = projectResponses(state, scope.project);
    const index = list.findIndex((s) => s.id === suggestion.id);
    return ok(responseDto(state, list[index], index + 1));
  };

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/(risk-score|risk-detections|risk-responses)(?:\/([^/]+)\/decision)?$/.exec(url.pathname);
    if (!match) return null;
    const [, rawProjectId, resource, responseId] = match;
    const scope = scopeOf(rawProjectId);
    if (!isScope(scope)) return scope;
    if (resource === "risk-score") return method === "GET" ? score(scope) : fail(404, DEMO_TEXT.notFound);
    if (resource === "risk-detections") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      return url.searchParams.get("type") === "DELAY" ? delays(scope) : fail(400, DEMO_TEXT.invalidRequest);
    }
    if (responseId) return method === "POST" ? decide(scope, responseId, body) : fail(404, DEMO_TEXT.notFound);
    return method === "GET" ? responses(scope) : fail(404, DEMO_TEXT.notFound);
  };
};
