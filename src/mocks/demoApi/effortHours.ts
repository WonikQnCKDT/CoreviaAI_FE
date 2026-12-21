import { hoursToMd, parseHoursInput, plainDecimal } from "@/features/wbs/utils/effortHours";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, ok, type DemoHandler } from "@/mocks/demoApi/http";

/**
 * 데모 예상 소요 시간 규칙(BE PR 206 EffortHours·EffortPreviewController와 같게, SCRUM-89).
 * 시간은 JSON 숫자로 받고, 0 초과 799999.2 이하·정수 6자리·소수 30자리 이내만 받는다. MD는 시간 / 8을 소수 첫째 자리까지 올린다.
 */

/** 요청 값 → { hours, md }. 없거나 null이면 null, 형식·범위 밖이면 undefined(400) */
export const readDemoHours = function (raw: unknown): { hours: number; md: number } | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "number") return undefined;
  const text = plainDecimal(raw);
  const parsed = text === null ? null : parseHoursInput(text);
  if (!parsed || parsed.ok === false || parsed.value === null) return undefined;
  const md = hoursToMd(parsed.value);
  return md === null ? undefined : { hours: raw, md };
};

/** POST /me/effort-preview — 저장 없이 시간 → MD 환산만 돌려준다 */
export const createEffortPreviewHandler = (): DemoHandler => ({ method, url, body }) => {
  if (url.pathname !== "/me/effort-preview") return null;
  if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
  const hours = readDemoHours(body?.estimatedHours);
  if (!hours) return fail(400, DEMO_TEXT.invalidRequest);
  return ok({ estimatedHours: hours.hours, estimatedEffort: hours.md });
};
