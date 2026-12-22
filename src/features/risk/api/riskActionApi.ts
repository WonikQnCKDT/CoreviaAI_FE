import { analysisPath, idOf, isObj, list, mapResult, nullable, num, projectPath, str, strOrNull, type Dto } from "@/features/risk/api/riskDto";
import { toSide, type SimulationChange, type SimulationSide } from "@/features/risk/api/riskScoreApi";
import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * AI 리스크 개선 추천·추천 설명·AI 대응안·시나리오·PDF 리포트(Confluence 10-1, SCRUM-89, FR-AIR-06~09).
 * 추천·대응안·시나리오는 실제 WBS를 바꾸지 않는다. 점수 감소량은 서버 값만 쓰고 화면에서 다시 계산하지 않는다.
 */

export type RecommendationStatus = "improved" | "noChange" | "worsened" | "notScored";
export type ResponseSource = "llm" | "mixed" | "ruleBased";
export type ResponseType = "delay" | "overload" | "impact";

export interface Recommendation {
  priority: number;
  candidateId: string;
  title: string;
  /** 후보가 바꾸는 업무들(우선순위 목록의 '−N점 예상' 연결용) */
  taskIds: number[];
  changes: unknown[];
  status: RecommendationStatus;
  beforeScore: number | null;
  afterScore: number | null;
  /** 표시용 감소 점수. 양수 개선. 점수를 낼 수 없으면 null */
  reduction: number | null;
  beforeExpectedEnd: string | null;
  afterExpectedEnd: string | null;
  beforeDelayDays: number | null;
  afterDelayDays: number | null;
}

export interface RecommendationView {
  snapshotId: number;
  scoreAvailable: boolean;
  evaluatedCount: number;
  searchLimited: boolean;
  items: Recommendation[];
}

export interface RecommendationExplanation {
  candidateId: string;
  priority: number;
  rationale: string;
  assumption: string;
}

export interface ExplanationView {
  source: ResponseSource;
  items: RecommendationExplanation[];
}

export interface ResponseItem {
  type: ResponseType;
  priority: number;
  targetId: number | null;
  judgment: string;
  evidence: string;
  action: string;
  assumption: string;
}

export interface RiskResponse {
  snapshotId: number;
  baseDate: string;
  riskScore: number | null;
  source: ResponseSource;
  counts: Record<ResponseType, number>;
  items: ResponseItem[];
}

export interface ScenarioSummary {
  scenarioId: number;
  name: string;
  createdAt: string;
  beforeRiskScore: number | null;
  afterRiskScore: number | null;
  reduction: number | null;
  afterExpectedEnd: string | null;
  afterDelayDays: number | null;
}

export interface ScenarioPage {
  items: ScenarioSummary[];
  page: number;
  totalElements: number;
  totalPages: number;
}

export interface ScenarioComparison {
  maxRiskReduction: number | null;
  bestScenarioIds: number[];
  scenarios: ScenarioSummary[];
}

const STATUS: Record<string, RecommendationStatus> = { IMPROVED: "improved", NO_CHANGE: "noChange", WORSENED: "worsened", NOT_SCORED: "notScored" };
const TYPE: Record<string, ResponseType> = { DELAY: "delay", OVERLOAD: "overload", IMPACT: "impact" };
const source = (v: unknown): ResponseSource => (v === "LLM" ? "llm" : v === "MIXED" ? "mixed" : "ruleBased");
/** 후보 ID는 서버가 문자열 또는 숫자로 줄 수 있다 */
const candidateIdOf = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

const toRecommendation = (v: Dto): Recommendation | null => {
  const a = isObj(v.assessment) ? v.assessment : {};
  const c = isObj(a.candidate) ? a.candidate : {};
  const candidateId = candidateIdOf(c.candidateId);
  const status = STATUS[str(a.status)];
  if (!candidateId || !status) return null;
  const changes = Array.isArray(c.changes) ? c.changes : [];
  const taskIds = [...new Set(changes.flatMap((change) => (isObj(change) && idOf(change.taskId) !== null ? [change.taskId as number] : [])))];
  return {
    priority: num(v.priority),
    candidateId,
    title: str(c.title),
    taskIds,
    changes,
    status,
    beforeScore: nullable(a.displayBeforeScore),
    afterScore: nullable(a.displayAfterScore),
    reduction: nullable(a.displayRiskReduction),
    beforeExpectedEnd: strOrNull(a.beforeExpectedEnd),
    afterExpectedEnd: strOrNull(a.afterExpectedEnd),
    beforeDelayDays: nullable(a.beforeDelayDays),
    afterDelayDays: nullable(a.afterDelayDays),
  };
};

const toRecommendationView = (dto: unknown, snapshotId: number): RecommendationView => {
  const d = isObj(dto) ? dto : {};
  return {
    snapshotId: num(d.snapshotId, snapshotId),
    scoreAvailable: d.scoreAvailable !== false,
    evaluatedCount: num(d.evaluatedCount),
    searchLimited: d.searchLimited === true,
    items: list(d.recommendations)
      .map(toRecommendation)
      .filter((r): r is Recommendation => r !== null)
      .sort((a, b) => a.priority - b.priority),
  };
};

/** 시나리오 요약. 목록 항목 모양과 상세(simulation 포함) 모양을 모두 받는다 */
const toScenario = (v: Dto): ScenarioSummary | null => {
  const scenarioId = idOf(v.scenarioId);
  if (scenarioId === null) return null;
  const sim = isObj(v.simulation) ? v.simulation : null;
  const before: SimulationSide | null = sim ? toSide(sim.before) : null;
  const after: SimulationSide | null = sim ? toSide(sim.after) : null;
  return {
    scenarioId,
    name: str(v.name),
    createdAt: str(v.createdAt),
    beforeRiskScore: before ? before.riskScore : nullable(v.beforeRiskScore),
    afterRiskScore: after ? after.riskScore : nullable(v.afterRiskScore),
    reduction: nullable(sim ? sim.displayRiskReduction : v.displayRiskReduction),
    afterExpectedEnd: after ? after.projectExpectedEnd : strOrNull(v.afterExpectedEnd),
    afterDelayDays: after ? after.projectDelayDays : nullable(v.afterDelayDays),
  };
};
const scenarios = (v: unknown) => list(v).map(toScenario).filter((s): s is ScenarioSummary => s !== null);

/** GET .../risk-analyses/{snapshotId}/recommendations — 정량 효과 순 개선 추천(LLM 미사용) */
export const fetchRecommendations = async function ({ projectId, snapshotId, signal }: { projectId: number; snapshotId: number; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ path: `${analysisPath(projectId, snapshotId)}/recommendations`, signal, timeoutMs: 60_000 });
  return mapResult(result, (dto) => toRecommendationView(dto, snapshotId));
};

/** POST .../recommendations/explanations — 추천마다 근거·가정 설명. LLM이 실패하면 서버가 규칙 문장으로 대신한다 */
export const requestExplanations = async function ({ projectId, snapshotId, signal }: { projectId: number; snapshotId: number; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ method: "POST", path: `${analysisPath(projectId, snapshotId)}/recommendations/explanations`, signal, timeoutMs: 200_000 });
  return mapResult(result, (dto): ExplanationView => {
    const d = isObj(dto) ? dto : {};
    return {
      source: source(d.source),
      items: list(d.explanations).flatMap((e) => {
        const candidateId = candidateIdOf(e.candidateId);
        return candidateId ? [{ candidateId, priority: num(e.priority), rationale: str(e.rationale), assumption: str(e.assumption) }] : [];
      }),
    };
  });
};

/** POST .../risk-response?snapshotId= — 지연·과부하·영향 유형별 AI 대응안. snapshotId를 빼면 최신 공식 분석 */
export const requestRiskResponse = async function ({ projectId, snapshotId, signal }: { projectId: number; snapshotId?: number; signal?: AbortSignal }) {
  const query = snapshotId === undefined ? "" : `?snapshotId=${encodeURIComponent(String(snapshotId))}`;
  const result = await apiRequest<unknown>({ method: "POST", path: `${projectPath(projectId)}/risk-response${query}`, signal, timeoutMs: 200_000 });
  return mapResult(result, (dto): RiskResponse => {
    const d = isObj(dto) ? dto : {};
    return {
      snapshotId: num(d.snapshotId, snapshotId ?? 0),
      baseDate: str(d.baseDate),
      riskScore: nullable(d.riskScore),
      source: source(d.source),
      counts: { delay: num(d.delayCandidateCount), overload: num(d.overloadCandidateCount), impact: num(d.impactCandidateCount) },
      items: list(d.recommendations).flatMap((r) => {
        const type = TYPE[str(r.type)];
        return type ? [{ type, priority: num(r.priority), targetId: idOf(r.targetId), judgment: str(r.judgment), evidence: str(r.evidence), action: str(r.action), assumption: str(r.assumption) }] : [];
      }),
    };
  });
};

/** POST .../scenarios — 시나리오 저장(PM). requestId가 같으면 서버가 한 번만 저장한다(다른 내용이면 409 REQUEST_ID_CONFLICT) */
export const saveScenario = async function ({
  projectId,
  snapshotId,
  requestId,
  name,
  changes,
  signal,
}: {
  projectId: number;
  snapshotId: number;
  requestId: string;
  name: string;
  changes: SimulationChange[];
  signal?: AbortSignal;
}): Promise<ApiResult<ScenarioSummary | null>> {
  const result = await apiRequest<unknown>({ method: "POST", path: `${analysisPath(projectId, snapshotId)}/scenarios`, body: { requestId, name, changes }, signal, timeoutMs: 60_000 });
  return mapResult(result, (dto) => (isObj(dto) ? toScenario(dto) : null));
};

/** GET .../scenarios?page&size — 저장한 시나리오(최신순, size 1~50) */
export const fetchScenarios = async function ({ projectId, snapshotId, page = 0, size = 20, signal }: { projectId: number; snapshotId: number; page?: number; size?: number; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ path: `${analysisPath(projectId, snapshotId)}/scenarios?page=${page}&size=${size}`, signal });
  return mapResult(result, (dto): ScenarioPage => {
    const d = isObj(dto) ? dto : {};
    return { items: scenarios(d.items), page: num(d.page), totalElements: num(d.totalElements), totalPages: num(d.totalPages) };
  });
};

/** POST .../scenarios/compare — 2~5개 비교(읽기 전용) */
export const compareScenarios = async function ({ projectId, snapshotId, scenarioIds, signal }: { projectId: number; snapshotId: number; scenarioIds: number[]; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ method: "POST", path: `${analysisPath(projectId, snapshotId)}/scenarios/compare`, body: { scenarioIds }, signal, timeoutMs: 60_000 });
  return mapResult(result, (dto): ScenarioComparison => {
    const d = isObj(dto) ? dto : {};
    return {
      maxRiskReduction: nullable(d.maxRiskReduction),
      bestScenarioIds: Array.isArray(d.bestScenarioIds) ? d.bestScenarioIds.filter((id): id is number => idOf(id) !== null) : [],
      scenarios: scenarios(d.scenarios),
    };
  });
};

/**
 * GET .../risk-report?snapshotId= — PDF 리포트. 오류는 JSON으로 오며 공통 client가 실패로 돌려준다.
 * 성공 응답인데 PDF가 아니면(프록시 오류 페이지 등) 실패로 본다.
 */
export const downloadRiskReport = async function ({ projectId, snapshotId, signal }: { projectId: number; snapshotId: number; signal?: AbortSignal }): Promise<ApiResult<Blob>> {
  const result = await apiRequest<Blob>({ path: `${projectPath(projectId)}/risk-report?snapshotId=${encodeURIComponent(String(snapshotId))}`, responseType: "blob", signal, timeoutMs: 60_000 });
  if (result.ok === false) return result;
  const blob = result.data;
  if (!(blob instanceof Blob) || /json|html/i.test(blob.type)) return { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
  return result;
};
