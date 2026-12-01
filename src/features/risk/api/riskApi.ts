import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * AI 리스크 조회·처리 — 서버 API 없음(docs/backend-requests.md 14-6 제안 형식, ERD 10 구조). 지금은 데모 API만 답한다.
 * api 모드 화면은 이 함수들을 부르지 않고 "리스크 계산 전(서버 지원 전)"으로 안내한다. 인력 편중은 overloadApi(03 명세).
 */

export type RiskGrade = "normal" | "caution" | "danger";
export type DelayReason = "overdue" | "progressBehind" | "predecessorDelay" | "milestoneAtRisk";
export type ResponseType = "reschedule" | "reassign" | "rescope";
export type ResponseStatus = "proposed" | "approved" | "rejected";

interface ScoreDto {
  runDate: string | null;
  score: number;
  grade: string;
  factors: { code: string; label: string; value: string; detail: string; level: string }[] | null;
  explanation: string | null;
}

interface DetectionDto {
  id: number;
  reasonCode: string;
  targetType: string;
  targetId: number;
  targetName: string | null;
  metricValue: number | null;
}

interface ResponseDto {
  id: number;
  responseType: string;
  priority: number;
  taskId: number;
  taskName: string | null;
  title: string | null;
  explanation: string | null;
  changes: { field: string; label: string; before: string; after: string }[] | null;
  status: string;
  decidedByName: string | null;
  decidedAt: string | null;
}

export interface RiskScore {
  runDate: string | null;
  score: number;
  grade: RiskGrade;
  factors: { code: string; label: string; value: string; detail: string; level: RiskGrade }[];
  explanation: string;
}

export interface DelayDetection {
  id: number;
  reason: DelayReason;
  targetType: "task" | "milestone";
  targetId: number;
  targetName: string;
  /** 지연일(마감 경과·선행 지연), 뒤처진 %p(진척 부족), 목표일까지 남은 일수(마일스톤) */
  metricValue: number;
}

export interface RiskResponse {
  id: number;
  type: ResponseType;
  priority: number;
  taskId: number;
  taskName: string;
  title: string;
  explanation: string;
  changes: { label: string; before: string; after: string }[];
  status: ResponseStatus;
  decidedByName: string | null;
  decidedAt: string | null;
}

const GRADE: Record<string, RiskGrade> = { NORMAL: "normal", CAUTION: "caution", DANGER: "danger" };
const REASON: Record<string, DelayReason> = { OVERDUE: "overdue", PROGRESS_BEHIND: "progressBehind", PREDECESSOR_DELAY: "predecessorDelay", MILESTONE_AT_RISK: "milestoneAtRisk" };
const TYPE: Record<string, ResponseType> = { RESCHEDULE: "reschedule", REASSIGN: "reassign", RESCOPE: "rescope" };
const STATUS: Record<string, ResponseStatus> = { PROPOSED: "proposed", APPROVED: "approved", REJECTED: "rejected" };
const MAX_ROWS = 500;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const pick = <T>(map: Record<string, T>, value: unknown): T | null => (typeof value === "string" && Object.hasOwn(map, value) ? map[value] : null);
const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};
const projectPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}`;

const toResponse = (dto: ResponseDto): RiskResponse | null => {
  const type = pick(TYPE, dto?.responseType);
  const status = pick(STATUS, dto?.status);
  if (!type || !status || typeof dto.id !== "number") return null;
  return {
    id: dto.id,
    type,
    priority: typeof dto.priority === "number" ? dto.priority : 0,
    taskId: dto.taskId,
    taskName: text(dto.taskName),
    title: text(dto.title),
    explanation: text(dto.explanation),
    changes: (Array.isArray(dto.changes) ? dto.changes : []).map((c) => ({ label: text(c?.label), before: text(c?.before), after: text(c?.after) })),
    status,
    decidedByName: dto.decidedByName ?? null,
    decidedAt: dto.decidedAt ?? null,
  };
};

/** GET .../risk-score — 최근 계산의 점수·등급·기여 요인 상위 3개(FR-AIR-06·07) */
export const fetchRiskScore = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<ScoreDto>({ path: `${projectPath(projectId)}/risk-score`, signal });
  return mapResult(result, (dto): RiskScore => ({
    runDate: dto?.runDate ?? null,
    score: typeof dto?.score === "number" ? Math.min(100, Math.max(0, Math.round(dto.score))) : 0,
    grade: pick(GRADE, dto?.grade) ?? "normal",
    factors: (Array.isArray(dto?.factors) ? dto.factors : []).slice(0, 3).map((f) => ({
      code: text(f?.code),
      label: text(f?.label),
      value: text(f?.value),
      detail: text(f?.detail),
      level: pick(GRADE, f?.level) ?? "normal",
    })),
    explanation: text(dto?.explanation),
  }));
};

/** GET .../risk-detections?type=DELAY — 최근 계산의 지연 감지(FR-AIR-01). 모르는 사유는 버린다 */
export const fetchDelayDetections = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<{ runDate: string | null; items: DetectionDto[] | null }>({ path: `${projectPath(projectId)}/risk-detections?type=DELAY`, signal });
  return mapResult(result, (dto) => ({
    runDate: dto?.runDate ?? null,
    items: (Array.isArray(dto?.items) ? dto.items : []).slice(0, MAX_ROWS).flatMap((d): DelayDetection[] => {
      const reason = pick(REASON, d?.reasonCode);
      if (!reason || (d.targetType !== "TASK" && d.targetType !== "MILESTONE")) return [];
      return [{ id: d.id, reason, targetType: d.targetType === "TASK" ? "task" : "milestone", targetId: d.targetId, targetName: text(d.targetName), metricValue: typeof d.metricValue === "number" ? d.metricValue : 0 }];
    }),
  }));
};

/** GET .../risk-responses — 대응 제안(우선순위 순, PM만, FR-AIR-08) */
export const fetchRiskResponses = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  const result = await apiRequest<{ items: ResponseDto[] | null }>({ path: `${projectPath(projectId)}/risk-responses`, signal });
  return mapResult(result, (dto) => (Array.isArray(dto?.items) ? dto.items : []).map(toResponse).filter((r): r is RiskResponse => r !== null));
};

/** POST .../risk-responses/{id}/decision — PM 승인(반영)·거절(FR-AIR-09). 이미 처리했으면 409 */
export const decideRiskResponse = async function ({ projectId, responseId, approve, signal }: { projectId: number; responseId: number; approve: boolean; signal?: AbortSignal }) {
  const result = await apiRequest<ResponseDto>({
    method: "POST",
    path: `${projectPath(projectId)}/risk-responses/${encodeURIComponent(String(responseId))}/decision`,
    body: { decision: approve ? "APPROVE" : "REJECT" },
    signal,
  });
  return mapResult(result, toResponse);
};
