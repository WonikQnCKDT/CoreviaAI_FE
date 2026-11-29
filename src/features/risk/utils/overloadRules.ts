import type { ApiFailure } from "@/shared/api/client";
import { OVERLOAD_TEXT } from "@/features/risk/i18n/ko";

export type OverloadFailure = { kind: "forbidden" } | { kind: "message"; message: string };

/** status 기준(오류 본문에 code 없음). 403(OVERLOAD_VIEW_FORBIDDEN)은 데이터 없이 권한 안내만 */
export const interpretOverloadFailure = function (failure: ApiFailure): OverloadFailure {
  if (failure.kind === "network") return { kind: "message", message: OVERLOAD_TEXT.network };
  if (failure.kind === "timeout") return { kind: "message", message: OVERLOAD_TEXT.timeout };
  if (failure.kind !== "http") return { kind: "message", message: OVERLOAD_TEXT.unknown };
  if (failure.status === 403) return { kind: "forbidden" };
  if (failure.status === 404) return { kind: "message", message: OVERLOAD_TEXT.notFound };
  if (failure.status >= 500) return { kind: "message", message: OVERLOAD_TEXT.serverError };
  return { kind: "message", message: failure.message || OVERLOAD_TEXT.unknown };
};

/** 숫자 표시는 locale API로 한다(소수 첫째 자리까지). 화면 언어(문서 lang)를 따른다 */
export const formatDecimal = (value: number) =>
  new Intl.NumberFormat(typeof document !== "undefined" && document.documentElement.lang ? document.documentElement.lang : undefined, {
    maximumFractionDigits: 1,
  }).format(value);

/** 임계값을 몇 %p 넘었는지(음수면 0) */
export const overBy = (rate: number, threshold: number) => Math.max(0, rate - threshold);
