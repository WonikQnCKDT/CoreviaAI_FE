import { isObj, list, mapResult, nullable, str, strOrNull, type Dto } from "@/features/risk/api/riskDto";
import { apiRequest } from "@/shared/api/client";

/**
 * 내 공수 전망 API(Confluence 10. AI 리스크 분석 (API) v2, GET /me/risk-overloads, SCRUM-89).
 * 내가 담당한 업무가 있는 모든 프로젝트의 최신 공식 분석을 합쳐 기간 안 필요 공수와 가용 공수를 돌려준다.
 * 기간을 보내지 않으면 서버가 이번 주 월~일(한국 날짜)로 계산한다. 최대 90일.
 */

export type MyOverloadStatus = "ready" | "noRemainingWorkdays" | "noInput";

export interface MyOverload {
  baseDate: string;
  startDate: string;
  endDate: string;
  workdays: number;
  status: MyOverloadStatus;
  thresholdPercent: number;
  /** READY가 아니면 null(0으로 바꾸지 않는다) */
  requiredMd: number | null;
  availableMd: number | null;
  excessMd: number | null;
  loadPct: number | null;
  overloaded: boolean | null;
  tasks: { projectId: number; taskId: number; requiredMd: number }[];
  /** 내가 볼 수 없는 업무가 합계에 들어 있다 */
  hasRestrictedTasks: boolean;
}

const STATUS: Record<string, MyOverloadStatus> = { READY: "ready", NO_REMAINING_WORKDAYS: "noRemainingWorkdays", NO_INPUT: "noInput" };

const toMyOverload = (dto: Dto): MyOverload => {
  const status = STATUS[str(dto.status)] ?? "noInput";
  const ready = status === "ready";
  return {
    baseDate: str(dto.baseDate),
    startDate: str(dto.startDate),
    endDate: str(dto.endDate),
    workdays: nullable(dto.workdays) ?? 0,
    status,
    thresholdPercent: nullable(dto.thresholdPercent) ?? 100,
    requiredMd: ready ? nullable(dto.requiredMd) : null,
    availableMd: ready ? nullable(dto.availableMd) : null,
    excessMd: ready ? nullable(dto.excessMd) : null,
    loadPct: ready ? nullable(dto.loadPct) : null,
    overloaded: ready && strOrNull(dto.judgment) !== null ? dto.judgment === "OVERLOAD_RISK" : null,
    tasks: list(dto.tasks).map((t) => ({ projectId: nullable(t.projectId) ?? 0, taskId: nullable(t.taskId) ?? 0, requiredMd: nullable(t.requiredMd) ?? 0 })),
    hasRestrictedTasks: dto.hasRestrictedTasks === true,
  };
};

export const fetchMyRiskOverloads = async function ({ startDate, endDate, signal }: { startDate?: string; endDate?: string; signal?: AbortSignal } = {}) {
  const query = new URLSearchParams();
  if (startDate && endDate) {
    query.set("startDate", startDate);
    query.set("endDate", endDate);
  }
  const result = await apiRequest<unknown>({ method: "GET", path: `/me/risk-overloads${query.size > 0 ? `?${query.toString()}` : ""}`, signal });
  return mapResult(result, (data) => toMyOverload(isObj(data) ? data : {}));
};
