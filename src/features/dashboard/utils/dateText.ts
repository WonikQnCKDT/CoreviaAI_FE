/**
 * 대시보드 날짜 표시. 날짜만 있는 값(YYYY-MM-DD)을 달력 날짜 그대로 보이도록 UTC 자정으로 읽어 Intl로 쓴다
 * (실행 환경의 시간대가 달라도 하루가 밀리지 않는다).
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_DAY_WEEKDAY = new Intl.DateTimeFormat("ko-KR", { month: "2-digit", day: "2-digit", weekday: "short", timeZone: "UTC" });
const MONTH_DAY = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "UTC" });
const PARTS = new Intl.DateTimeFormat("ko-KR", { day: "numeric", weekday: "short", timeZone: "UTC" });

const asDate = (date: string) => (DATE_ONLY.test(date) ? new Date(`${date}T00:00:00Z`) : null);

/** 2026-12-03 → "12. 03. (목)" */
export const monthDayWeekday = (date: string) => {
  const value = asDate(date);
  return value ? MONTH_DAY_WEEKDAY.format(value) : "-";
};

/** 2026-12-05 → "12월 5일" */
export const monthDay = (date: string) => {
  const value = asDate(date);
  return value ? MONTH_DAY.format(value) : "-";
};

/** 토·일요일인가(달력 날짜 그대로, 실행 환경 시간대와 무관). 공휴일은 따로 알 수 없어 넣지 않는다 */
export const isWeekend = (date: string) => {
  const day = asDate(date)?.getUTCDay();
  return day === 0 || day === 6;
};

/** 2026-11-30 → { day: "30", weekday: "월" } */
export const dayParts = (date: string) => {
  const value = asDate(date);
  if (!value) return { day: "-", weekday: "" };
  const parts = PARTS.formatToParts(value);
  return { day: (parts.find((part) => part.type === "day")?.value ?? "").replace(/\D/g, ""), weekday: parts.find((part) => part.type === "weekday")?.value ?? "" };
};
