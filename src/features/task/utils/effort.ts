import { TASK_EFFORT_TEXT } from "@/features/task/i18n/literal/effort";
import { formatLabel } from "@/shared/i18n/store";
/**
 * 공수(작업량) 표기 공통 규칙.
 * 값과 진척률 계산은 그대로 두고, 화면에 보이는 표현만 다듬습니다.
 */

export const EFFORT_TOOLTIP =
  () => TASK_EFFORT_TEXT.m1inileun1myeongiHaruDonganSuhaenghaneun;

/** 숫자만 정리합니다. (3.0 → "3", 2.5 → "2.5") */
export function formatEffortValue(value: number | null | undefined): string {
  const safe = Number.isFinite(value as number) ? Number(value) : 0;
  return safe.toFixed(1).replace(/\.0$/, "");
}

/** "3 MD" 처럼 단위를 붙인 표기 */
export function effortUnitText(value: number | null | undefined): string {
  return formatLabel(TASK_EFFORT_TEXT.p1Inil, { p1: formatEffortValue(value) });
}

/** 상세 설명용 표기: "1명 기준 3일 분량" */
export function effortDetailText(value: number | null | undefined): string {
  return formatLabel(TASK_EFFORT_TEXT.m1myeongGijunP1IlBunryang, { p1: formatEffortValue(value) });
}