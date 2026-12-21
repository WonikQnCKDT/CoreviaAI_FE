import type { NoteReportKind, ReportKind } from "@/features/report/api/noteReportApi";
import { REPORT_KIND_TEXT, REPORT_LIST_TEXT as L } from "@/features/report/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";

/** 화면에서 보여 주는 보고서 종류 순서(시안: 리스크·진행·주간·회의록) */
export const KIND_ORDER: readonly ReportKind[] = ["RISK", "PROGRESS", "WEEKLY", "MEETING"];

export const KIND_ICON: Record<ReportKind, string> = {
  RISK: "ri-alarm-warning-line",
  PROGRESS: "ri-line-chart-line",
  WEEKLY: "ri-calendar-line",
  MEETING: "ri-file-list-3-line",
};

/** 종류에서 정해지는 노트 태그(명세 11 보고서 유형과 노트 태그) */
export const KIND_TAG: Record<NoteReportKind, "PROGRESS_REPORT" | "WEEKLY_REPORT" | "MEETING"> = {
  PROGRESS: "PROGRESS_REPORT",
  WEEKLY: "WEEKLY_REPORT",
  MEETING: "MEETING",
};

export const kindLabel = (kind: ReportKind) => REPORT_KIND_TEXT[kind];
export const kindHint = (kind: ReportKind) => REPORT_KIND_TEXT[`${kind}_hint`];

/* ===== 날짜(YYYY-MM-DD, 서울 기준 날짜 값을 UTC 자정으로 계산해 실행 환경 timezone에 기대지 않는다) ===== */

const DAY = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toTime(value));
export const shiftDays = (date: string, days: number) => new Date(toTime(date) + days * DAY).toISOString().slice(0, 10);
/** 그 날짜가 든 주의 월요일 */
export const mondayOf = (date: string) => shiftDays(date, -((new Date(toTime(date)).getUTCDay() + 6) % 7));

const DATE_FORMAT = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "UTC" });
const DATE_TIME_FORMAT = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });

/** 날짜만 있는 값(보고 기간 등). 형식이 아니면 '-' */
export const formatDay = (date: string | null | undefined) => (date && isIsoDate(date) ? DATE_FORMAT.format(new Date(toTime(date))) : "-");
/** 시점(발행 시각)은 서울 시각으로 */
export const formatInstant = (value: string | null | undefined) => {
  const time = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? "-" : DATE_TIME_FORMAT.format(new Date(time));
};

/* ===== 오류 ===== */

/** 네트워크·timeout·5xx 같은 공통 실패 문구 */
export const commonFailureText = (failure: ApiFailure) => {
  if (failure.kind === "network") return L.network;
  if (failure.kind === "timeout") return L.timeout;
  if (failure.kind === "http" && failure.status >= 500) return L.serverError;
  if (failure.kind === "http" && failure.code === "PROJECT_ARCHIVED_READ_ONLY") return L.archived;
  return L.unknown;
};

export const isHttp = (failure: ApiFailure, status: number, code?: string) =>
  failure.kind === "http" && failure.status === status && (code === undefined || failure.code === code);

/* ===== 파일 ===== */

export const reportFileName = (id: string, type: "markdown" | "html" | "pdf", kind: ReportKind) =>
  type === "pdf" ? `${kind === "RISK" ? "risk-report" : "report"}-${id}.pdf` : `report-${id}.${type === "markdown" ? "md" : "html"}`;
