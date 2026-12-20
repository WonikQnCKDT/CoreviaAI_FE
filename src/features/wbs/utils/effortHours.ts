/**
 * 예상 소요 시간(h) 규칙(SCRUM-89, BE EffortHours와 같게).
 * - 1MD = 8시간. MD = 시간 / 8을 소수 첫째 자리까지 무조건 올림(CEILING)
 * - 시간은 0 초과 ~ 799999.2h, 정수 6자리·소수 30자리 이내
 * 화면에 보이는 환산 MD는 서버 미리보기(/me/effort-preview)와 저장 응답 값을 쓰고,
 * 이 파일의 계산은 입력 검증과 데모 API(서버 대역)에서 쓴다. 부동소수점 오차가 없도록 정수(BigInt)로 계산한다.
 */

import { WBS_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

export const HOURS_PER_MD = 8;
/** 저장 가능한 최대 시간(99999.9MD × 8) */
export const HOURS_MAX = 799999.2;
const FRACTION_MAX = 30;
const SCALE = 10n ** BigInt(FRACTION_MAX);
const MAX_SCALED = 7999992n * 10n ** BigInt(FRACTION_MAX - 1);
const HOURS_PATTERN = /^(\d{1,6})(?:\.(\d{1,30}))?$/;

/** 소수 문자열을 10^30 배 정수로. 형식이 틀리면 null */
const scaled = function (text: string): bigint | null {
  const match = HOURS_PATTERN.exec(text);
  if (!match) return null;
  return BigInt(match[1]) * SCALE + BigInt((match[2] ?? "").padEnd(FRACTION_MAX, "0"));
};

/** 입력칸 문자열 → 시간 문자열. 빈 값은 null(미입력), 형식·범위 밖이면 ok:false */
export const parseHoursInput = function (raw: string): { ok: true; value: string | null } | { ok: false } {
  const text = raw.trim();
  if (!text) return { ok: true, value: null };
  const value = scaled(text);
  if (value === null || value <= 0n || value > MAX_SCALED) return { ok: false };
  return { ok: true, value: text };
};

/**
 * 숫자를 지수 표기 없는 소수 문자열로(예: 1e-7 → "0.0000001"). 음수·NaN·무한대는 null.
 * 서버가 JSON 숫자로 준 시간을 입력칸·계산에 쓸 때 쓴다.
 */
export const plainDecimal = function (value: number): string | null {
  if (!Number.isFinite(value) || value < 0) return null;
  const text = String(value);
  if (!/e/i.test(text)) return text;
  const [mantissa, exponentText] = text.toLowerCase().split("e");
  const exponent = Number(exponentText);
  const [intPart, fracPart = ""] = mantissa.split(".");
  const digits = intPart + fracPart;
  const point = intPart.length + exponent;
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`.replace(/\.?0+$/, "");
  if (point >= digits.length) return digits + "0".repeat(point - digits.length);
  return `${digits.slice(0, point)}.${digits.slice(point)}`.replace(/\.?0+$/, "");
};

/** 시간 문자열 → MD(시간 / 8, 소수 첫째 자리 올림). 형식이 틀리거나 0 이하면 null */
export const hoursToMd = function (hours: string): number | null {
  const value = scaled(hours.trim());
  if (value === null || value <= 0n) return null;
  const divisor = BigInt(HOURS_PER_MD) * SCALE;
  const tenths = (value * 10n + divisor - 1n) / divisor;
  return Number(tenths) / 10;
};

const HOURS_FORMAT = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 20 });

/** 화면 표시용 시간 숫자(천 단위 구분, 소수는 있는 만큼) */
export const formatHours = (hours: number): string => HOURS_FORMAT.format(hours);

/**
 * 예상 공수 표기. 시간이 있으면 "16h (2 MD)", 예전 MD만 있는 업무는 "2 MD"(시간을 지어내지 않는다),
 * MD 없이 시간만 오면(AI 초안 등) "16h". 둘 다 없으면 null
 */
export const effortLabel = function (md: number | null, hours: number | null): string | null {
  if (hours === null) return md === null ? null : formatLabel(WBS_TEXT.personDays, { value: md });
  if (md === null) return formatLabel(WBS_TEXT.hoursOnly, { hours: formatHours(hours) });
  return formatLabel(WBS_TEXT.hoursWithMd, { hours: formatHours(hours), md });
};
