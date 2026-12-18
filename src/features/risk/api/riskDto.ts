import type { ApiResult } from "@/shared/api/client";

/** 리스크 API 응답을 화면 모델로 바꿀 때 쓰는 공통 도구. null(미산정·조회 제한)은 0으로 바꾸지 않는다 */

/** 목록 응답은 이 이상 받지 않는다(말단 업무 수 상한) */
export const MAX_ROWS = 1000;

export type Dto = Record<string, unknown>;
export const isObj = (v: unknown): v is Dto => Boolean(v) && typeof v === "object" && !Array.isArray(v);
export const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback);
/** 없거나 숫자가 아니면 null(미산정·조회 제한) */
export const nullable = (v: unknown): number | null => {
  const n = num(v, Number.NaN);
  return Number.isNaN(n) ? null : n;
};
export const str = (v: unknown) => (typeof v === "string" ? v : "");
export const strOrNull = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
export const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, MAX_ROWS).filter(isObj) : []);
export const idOf = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
export const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};
export const projectPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}`;
export const analysisPath = (projectId: number, snapshotId: number) => `${projectPath(projectId)}/risk-analyses/${encodeURIComponent(String(snapshotId))}`;
