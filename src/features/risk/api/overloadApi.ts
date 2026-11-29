import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 인력 편중 조회 (Confluence 03. 프로젝트 (API) 'GET /api/projects/{projectId}/risk-overloads', FR-AIR-03, SCRUM-137).
 * 계산은 BE 일일 배치가 한다(할당 공수 ÷ 가용 인일, 가용 인일 = 평일 × 투입률 100%). 이 API는 최근 성공 결과를 권한에 맞게 준다.
 * PM: 담당자 전원 · 개발자·QA: 본인만 · 경영진: 부서별 인원 수만(사람 목록 없음) · 그 밖: 403 OVERLOAD_VIEW_FORBIDDEN
 */

interface AssigneeDto {
  userId: number;
  name: string;
  allocationPercent: number | string;
  allocatedEffort: number | string;
  availableDays: number;
}

interface DepartmentDto {
  departmentId: number | null;
  name: string;
  overloadedCount: number;
}

interface OverloadDto {
  scope: string;
  thresholdPercent: number;
  runDate: string | null;
  assignees: AssigneeDto[] | null;
  departments: DepartmentDto[] | null;
}

export interface OverloadedAssignee {
  userId: number;
  name: string;
  /** 할당 공수 ÷ 가용 인일(퍼센트) */
  allocationPercent: number;
  /** 할당 공수(인일) */
  allocatedEffort: number;
  /** 가용 인일(평일) */
  availableDays: number;
}

export interface OverloadedDepartment {
  /** null = 소속 없음 */
  departmentId: number | null;
  name: string;
  overloadedCount: number;
}

export type ProjectOverload =
  | { scope: "assignees"; thresholdPercent: number; runDate: string | null; assignees: OverloadedAssignee[] }
  | { scope: "departments"; thresholdPercent: number; runDate: string | null; departments: OverloadedDepartment[] };

/** BigDecimal은 숫자나 문자열로 올 수 있다. 숫자가 아니면 버린다 */
const decimal = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const toAssignee = (dto: AssigneeDto): OverloadedAssignee | null => {
  const allocationPercent = decimal(dto?.allocationPercent);
  const allocatedEffort = decimal(dto?.allocatedEffort);
  if (!dto || typeof dto.userId !== "number" || dto.userId <= 0 || allocationPercent === null || allocatedEffort === null) return null;
  return {
    userId: dto.userId,
    name: typeof dto.name === "string" ? dto.name : "",
    allocationPercent,
    allocatedEffort,
    availableDays: Number.isInteger(dto.availableDays) && dto.availableDays >= 0 ? dto.availableDays : 0,
  };
};

const toDepartment = (dto: DepartmentDto): OverloadedDepartment | null =>
  dto && Number.isInteger(dto.overloadedCount) && dto.overloadedCount >= 0
    ? {
        departmentId: typeof dto.departmentId === "number" ? dto.departmentId : null,
        name: typeof dto.name === "string" ? dto.name : "",
        overloadedCount: dto.overloadedCount,
      }
    : null;

/**
 * 응답 → 화면 모델. scope가 부서 단위면 사람 목록은 받더라도 버린다
 * (경영진에게 개인 단위 업무량을 보이지 않는다 — 서버가 비워 주지만 FE도 한 번 더 막는다).
 * 모르는 scope는 실패로 본다(무엇을 보여야 할지 알 수 없다).
 */
export const toOverload = function (dto: OverloadDto): ProjectOverload | null {
  if (!dto) return null;
  const thresholdPercent = Number.isFinite(dto.thresholdPercent) ? dto.thresholdPercent : 0;
  const runDate = typeof dto.runDate === "string" && DATE_ONLY.test(dto.runDate) ? dto.runDate : null;
  if (dto.scope === "DEPARTMENTS") {
    return {
      scope: "departments",
      thresholdPercent,
      runDate,
      departments: (Array.isArray(dto.departments) ? dto.departments : []).map(toDepartment).filter((d): d is OverloadedDepartment => d !== null),
    };
  }
  if (dto.scope === "ASSIGNEES") {
    return {
      scope: "assignees",
      thresholdPercent,
      runDate,
      assignees: (Array.isArray(dto.assignees) ? dto.assignees : [])
        .map(toAssignee)
        .filter((a): a is OverloadedAssignee => a !== null)
        // 많이 넘친 사람부터
        .sort((a, b) => b.allocationPercent - a.allocationPercent || a.userId - b.userId),
    };
  }
  return null;
};

/** GET /api/projects/{projectId}/risk-overloads */
export const fetchProjectOverload = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }): Promise<ApiResult<ProjectOverload>> {
  const result = await apiRequest<OverloadDto>({ path: `/projects/${encodeURIComponent(String(projectId))}/risk-overloads`, signal });
  if (result.ok === false) return result;
  const overload = toOverload(result.data);
  return overload ? { ok: true, data: overload } : { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
};
