import { analysisPath, isObj, type Dto, list, mapResult, nullable, num, projectPath, str, strOrNull } from "@/features/risk/api/riskDto";
import { apiRequest } from "@/shared/api/client";

/**
 * AI 리스크 점수·이력·업무별 판정·과부하 기간 전망·수동 분석·시뮬레이션.
 * 기준: Confluence 10. AI 리스크 분석 (API), 10-1. 수동 리스크 분석·시뮬레이션·AI 대응 방안 (API) — SCRUM-89, FR-AIR-01·03·04·06~09.
 * 서버 값은 여기서 화면용 모델로 바꾼다. null(미산정·조회 제한)은 0으로 바꾸지 않는다.
 */

export type DelayJudgment = "delayOccurred" | "delayRisk" | "progressBehind" | "normal" | "completed";
export type ImpactStatus = "projectEnd" | "milestone" | "successor" | "none";
export type ImpactCause = "selfDelay" | "predecessorDelay" | "noDelay";
export type LoadJudgment = "overloadRisk" | "normal";
export type PreviewStatus = "ready" | "noRemainingWorkdays" | "noInput";

export interface RiskSummary {
  taskCount: number;
  delayOccurred: number;
  delayRisk: number;
  progressBehind: number;
  normal: number;
  completed: number;
  /** 리스크 상세 열람(공개 범위 안 내부 사용자)만. 그 밖은 null(조회 제한) */
  overloadedCount: number | null;
  projectEndImpact: number;
  milestoneImpact: number;
  successorImpact: number;
  plannedEnd: string | null;
  expectedEnd: string | null;
  projectDelayDays: number;
}

/** 점수 근거. 리스크 상세 열람 권한이 없으면 버전·승인 종료일만 오고 나머지는 null */
export interface ScoreBasis {
  scoreVersion: string;
  planVersion: string;
  approvedEnd: string | null;
  delayPoints: number | null;
  loadPoints: number | null;
  impactPoints: number | null;
  peakLoadPct: number | null;
  overrunWorkdays: number | null;
}

export interface RiskTaskDetail {
  taskId: number;
  delayJudgment: DelayJudgment;
  impactStatus: ImpactStatus;
  impactCause: ImpactCause;
  /** 잔여 계획 영업일 */
  d03: number;
  /** 계획 진척률(%) */
  d04: number;
  /** 계획 대비 진척률 차이(%p) */
  d05: number;
  /** 부족 공수(MD). 음수는 여유 */
  d09: number;
  /** 마감 경과 영업일 */
  d11: number;
  zeroCapacity: boolean;
  /** 예상 완료일 */
  i02: string;
  /** 예상 지연(영업일) */
  i03: number;
  /** 앞 업무에서 넘어온 지연 */
  i05: number;
  /** 영향받는 후행 업무 수 */
  i06: number;
  /** 영향받는 마일스톤 수 */
  i07: number;
  /** 프로젝트 종료 초과 영업일 */
  i12: number;
  /** 이 업무에서 추가로 늦어진 일수 */
  i14: number;
}

export interface RiskScore {
  /** false 또는 필드 미제공: 원본 입력 미저장 등으로 시뮬레이션 불가 */
  simulationAvailable?: boolean;
  snapshotId: number;
  baseDate: string;
  calculatedAt: string;
  ruleVersion: string;
  /** null = 미산정(기준 계획 없음 등). 실제 0점과 다르다 */
  riskScore: number | null;
  scoreBasis: ScoreBasis | null;
  summary: RiskSummary | null;
  /** includeTasks일 때만 */
  tasks: RiskTaskDetail[];
}

export interface RiskHistoryItem {
  /** 프로젝트별 전체 공식 분석 회차. 구버전 서버는 미제공. */
  analysisVersion?: number | null;
  snapshotId: number;
  baseDate: string;
  calculatedAt: string;
  riskScore: number | null;
  planVersion: string;
}

export interface RiskBaseline {
  /** 0이면 아직 확정 전 */
  version: number;
  plannedEnd: string | null;
  taskCount: number | null;
  approvedAt: string | null;
}

export interface LoadPerson {
  userId: number;
  name: string;
  requiredMd: number;
  availableMd: number;
  /** 필요 - 가용. 음수는 여유 */
  excessMd: number;
  loadPct: number | null;
  judgment: LoadJudgment;
}

export interface OverloadPreview {
  status: PreviewStatus;
  baseDate: string;
  effectiveStartDate: string | null;
  effectiveEndDate: string | null;
  workdays: number;
  thresholdPercent: number;
  overloadedCount: number | null;
  /** 내부 사용자. 경영진은 departments */
  assignees: LoadPerson[];
  departments: { name: string; overloadedCount: number }[];
}

export interface SimulationSide {
  riskScore: number | null;
  projectExpectedEnd: string | null;
  projectDelayDays: number;
  delayedCount: number;
  overloadedCount: number | null;
}

export interface SimulationResult {
  /** 시뮬레이션의 기준 분석(공식 또는 수동) */
  snapshotId: number;
  before: SimulationSide;
  after: SimulationSide;
  /** 서버 표시용 감소 점수. 양수 개선, 0 변화 없음, 음수 위험 증가. 점수를 낼 수 없으면 null */
  displayRiskReduction: number | null;
}

/** 가상 변경(10-1). 실제 WBS는 바뀌지 않는다 */
export type SimulationChange =
  | { type: "PROGRESS"; taskId: number; progressPercent: number }
  | { type: "ASSIGNEES"; taskId: number; assigneeIds: number[] }
  | { type: "ESTIMATED_MD"; taskId: number; estimatedMd: number }
  | { type: "TASK_DATES"; taskId: number; startDate: string; endDate: string }
  | { type: "SUPPORT"; taskId: number; assigneeIds: [number]; estimatedMd: number; startDate: string };

/** GET /api/projects 항목의 risk(10). 분석 전이면 목록에서 null */
export interface ProjectRisk {
  snapshotId: number;
  baseDate: string;
  riskScore: number | null;
  summary: RiskSummary;
}

const JUDGMENT: Record<string, DelayJudgment> = { DELAY_OCCURRED: "delayOccurred", DELAY_RISK: "delayRisk", PROGRESS_BEHIND: "progressBehind", NORMAL: "normal", COMPLETED: "completed" };
const IMPACT: Record<string, ImpactStatus> = { PROJECT_END: "projectEnd", MILESTONE: "milestone", SUCCESSOR: "successor", NONE: "none" };
const CAUSE: Record<string, ImpactCause> = { SELF_DELAY: "selfDelay", PREDECESSOR_DELAY: "predecessorDelay", NO_DELAY: "noDelay" };
const PREVIEW: Record<string, PreviewStatus> = { READY: "ready", NO_REMAINING_WORKDAYS: "noRemainingWorkdays", NO_INPUT: "noInput" };
export const toRiskSummary = (v: unknown): RiskSummary | null =>
  isObj(v)
    ? {
        taskCount: num(v.taskCount),
        delayOccurred: num(v.delayOccurred),
        delayRisk: num(v.delayRisk),
        progressBehind: num(v.progressBehind),
        normal: num(v.normal),
        completed: num(v.completed),
        overloadedCount: nullable(v.overloadedCount),
        projectEndImpact: num(v.projectEndImpact),
        milestoneImpact: num(v.milestoneImpact),
        successorImpact: num(v.successorImpact),
        plannedEnd: strOrNull(v.plannedEnd),
        expectedEnd: strOrNull(v.expectedEnd),
        projectDelayDays: num(v.projectDelayDays),
      }
    : null;

const toBasis = (v: unknown): ScoreBasis | null =>
  isObj(v)
    ? {
        scoreVersion: str(v.scoreVersion),
        planVersion: str(v.planVersion),
        approvedEnd: strOrNull(v.approvedEnd),
        delayPoints: nullable(v.delayPoints),
        loadPoints: nullable(v.loadPoints),
        impactPoints: nullable(v.impactPoints),
        peakLoadPct: nullable(v.peakLoadPct),
        overrunWorkdays: nullable(v.overrunWorkdays),
      }
    : null;

const toTask = (v: Dto): RiskTaskDetail | null => {
  const delayJudgment = JUDGMENT[str(v.delayJudgment)];
  const impactStatus = IMPACT[str(v.impactStatus)];
  const impactCause = CAUSE[str(v.impactCause)];
  if (typeof v.taskId !== "number" || !delayJudgment || !impactStatus || !impactCause) return null;
  return {
    taskId: v.taskId,
    delayJudgment,
    impactStatus,
    impactCause,
    d03: num(v.d03),
    d04: num(v.d04),
    d05: num(v.d05),
    d09: num(v.d09),
    d11: num(v.d11),
    zeroCapacity: v.zeroCapacity === true,
    i02: str(v.i02),
    i03: num(v.i03),
    i05: num(v.i05),
    i06: num(v.i06),
    i07: num(v.i07),
    i12: num(v.i12),
    i14: num(v.i14),
  };
};

const toScore = (v: unknown): RiskScore | null => {
  if (!isObj(v) || typeof v.snapshotId !== "number") return null;
  return {
    snapshotId: v.snapshotId,
    simulationAvailable: v.simulationAvailable === true,
    baseDate: str(v.baseDate),
    calculatedAt: str(v.calculatedAt),
    ruleVersion: str(v.ruleVersion),
    riskScore: nullable(v.riskScore),
    scoreBasis: toBasis(v.scoreBasis),
    summary: toRiskSummary(v.summary),
    tasks: list(v.tasks).map(toTask).filter((t): t is RiskTaskDetail => t !== null),
  };
};

/** 목록 항목의 risk. 모양이 맞지 않으면 null(미분석과 같게 본다) */
export const toProjectRisk = (v: unknown): ProjectRisk | null => {
  if (!isObj(v) || typeof v.snapshotId !== "number") return null;
  const summary = toRiskSummary(v);
  return summary ? { snapshotId: v.snapshotId, baseDate: str(v.baseDate), riskScore: nullable(v.riskScore), summary } : null;
};

const toPerson = (v: Dto): LoadPerson | null =>
  typeof v.userId === "number"
    ? { userId: v.userId, name: str(v.name), requiredMd: num(v.requiredMd), availableMd: num(v.availableMd), excessMd: num(v.excessMd), loadPct: nullable(v.loadPct), judgment: v.judgment === "OVERLOAD_RISK" ? "overloadRisk" : "normal" }
    : null;

export const toSide = (v: unknown): SimulationSide => {
  const d = isObj(v) ? v : {};
  return { riskScore: nullable(d.riskScore), projectExpectedEnd: strOrNull(d.projectExpectedEnd), projectDelayDays: num(d.projectDelayDays), delayedCount: num(d.delayedCount), overloadedCount: nullable(d.overloadedCount) };
};

/** GET .../risk-score — 최신(또는 snapshotId) 점수. 최신 포인터가 없으면 data가 null */
export const fetchRiskScore = async function ({ projectId, snapshotId, includeTasks = true, signal }: { projectId: number; snapshotId?: number; includeTasks?: boolean; signal?: AbortSignal }) {
  const query = new URLSearchParams({ includeTasks: String(includeTasks) });
  if (snapshotId !== undefined) query.set("snapshotId", String(snapshotId));
  const result = await apiRequest<unknown>({ path: `${projectPath(projectId)}/risk-score?${query}`, signal });
  return mapResult(result, toScore);
};

/** GET .../risk-score/history — 공식(자동) 분석 이력. 최신순 */
export const fetchRiskHistory = async function ({ projectId, size = 20, signal }: { projectId: number; size?: number; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ path: `${projectPath(projectId)}/risk-score/history?size=${size}`, signal });
  return mapResult(result, (dto): RiskHistoryItem[] =>
    list(isObj(dto) ? dto.items : null).flatMap((i) =>
      typeof i.snapshotId === "number" ? [{ snapshotId: i.snapshotId, baseDate: str(i.baseDate), calculatedAt: str(i.calculatedAt), riskScore: nullable(i.riskScore), planVersion: str(i.planVersion), analysisVersion: typeof i.analysisVersion === "number" && Number.isSafeInteger(i.analysisVersion) && i.analysisVersion > 0 ? i.analysisVersion : null }] : [],
    ),
  );
};

const toBaseline = (dto: unknown): RiskBaseline => {
  const d = isObj(dto) ? dto : {};
  return { version: num(d.version), plannedEnd: strOrNull(d.plannedEnd), taskCount: nullable(d.taskCount), approvedAt: strOrNull(d.approvedAt) };
};

/** GET .../risk-baseline — 승인 기준 계획(내부 PM). 미확정은 version 0 */
export const fetchRiskBaseline = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return mapResult(await apiRequest<unknown>({ path: `${projectPath(projectId)}/risk-baseline`, signal }), toBaseline);
};

/** POST .../risk-baseline — 현재 WBS로 기준 계획 확정. 다른 사람이 먼저 바꿨으면 409 CONCURRENT_MODIFICATION */
export const confirmRiskBaseline = async function ({ projectId, expectedVersion, signal }: { projectId: number; expectedVersion: number; signal?: AbortSignal }) {
  return mapResult(await apiRequest<unknown>({ method: "POST", path: `${projectPath(projectId)}/risk-baseline`, body: { expectedVersion }, signal }), toBaseline);
};

/** 접수만 반환한다. 공식 자동 분석 결과는 기존 최신 점수 API에서 확인한다. */
export const requestRiskAnalysis = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ method: "POST", path: `${projectPath(projectId)}/risk-baseline/analyze`, signal });
  return mapResult(result, (dto) => {
    const d = isObj(dto) ? dto : {};
    return { baselineVersion: num(d.baselineVersion), requestedAt: str(d.requestedAt) };
  });
};

/** GET .../risk-overloads/preview — 기간별 과부하 전망(양끝 포함 최대 90일) */
export const fetchOverloadPreview = async function ({ projectId, startDate, endDate, signal }: { projectId: number; startDate: string; endDate: string; signal?: AbortSignal }) {
  const query = new URLSearchParams({ startDate, endDate });
  const result = await apiRequest<unknown>({ path: `${projectPath(projectId)}/risk-overloads/preview?${query}`, signal });
  return mapResult(result, (dto): OverloadPreview => {
    const d = isObj(dto) ? dto : {};
    return {
      status: PREVIEW[str(d.status)] ?? "noInput",
      baseDate: str(d.baseDate),
      effectiveStartDate: strOrNull(d.effectiveStartDate),
      effectiveEndDate: strOrNull(d.effectiveEndDate),
      workdays: num(d.workdays),
      thresholdPercent: num(d.thresholdPercent, 100),
      overloadedCount: nullable(d.overloadedCount),
      assignees: list(d.assignees).map(toPerson).filter((p): p is LoadPerson => p !== null),
      departments: list(d.departments).map((x) => ({ name: str(x.name), overloadedCount: num(x.overloadedCount) })),
    };
  });
};

/** POST .../risk-analyses — 선택 기간 수동 분석(내부 PM). 시뮬레이션의 출발점이 된다 */
export const runManualAnalysis = async function ({ projectId, startDate, endDate, signal }: { projectId: number; startDate: string; endDate: string; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({ method: "POST", path: `${projectPath(projectId)}/risk-analyses`, body: { startDate, endDate }, signal, timeoutMs: 60_000 });
  return mapResult(result, (dto) => (isObj(dto) && typeof dto.snapshotId === "number" ? { snapshotId: dto.snapshotId, result: toScore(dto.result) } : null));
};

/** POST .../risk-analyses/{snapshotId}/simulations — 가상 변경 1~30개 적용 전후. 실제 WBS는 바뀌지 않는다 */
export const runSimulation = async function ({ projectId, snapshotId, changes, signal }: { projectId: number; snapshotId: number; changes: SimulationChange[]; signal?: AbortSignal }) {
  const result = await apiRequest<unknown>({
    method: "POST",
    path: `${analysisPath(projectId, snapshotId)}/simulations`,
    body: { changes },
    signal,
    timeoutMs: 60_000,
  });
  return mapResult(result, (dto): SimulationResult => {
    const d = isObj(dto) ? dto : {};
    return { snapshotId: num(d.snapshotId, snapshotId), before: toSide(d.before), after: toSide(d.after), displayRiskReduction: nullable(d.displayRiskReduction) };
  });
};
