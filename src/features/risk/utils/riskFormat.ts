import type { ResponseSource } from "@/features/risk/api/riskActionApi";
import type { ImpactCause, ImpactStatus } from "@/features/risk/api/riskScoreApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";

/** AI 리스크 화면 표시 도우미: 숫자 형식, 상태 색, 영향 범위·원인 이름 */

const NUMBER = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
export const fmt = (value: number) => NUMBER.format(value);
/** 부호를 붙인 숫자(+3, -2.5). 0은 부호 없이 */
export const signed = (value: number) => (value > 0 ? `+${fmt(value)}` : fmt(value));

export const TONE = {
  danger: "border-danger-line bg-danger-soft text-danger",
  warning: "border-warning-line bg-warning-soft text-warning",
  info: "border-info-line bg-info-soft text-info",
  success: "border-success-line bg-success-soft text-success",
  neutral: "border-line bg-surface-subtle text-fg-muted",
} as const;

export const SCOPE_LABEL: Record<ImpactStatus, () => string> = {
  projectEnd: () => T.scopeProjectEnd,
  milestone: () => T.scopeMilestone,
  successor: () => T.scopeSuccessor,
  none: () => T.scopeNone,
};
export const CAUSE_LABEL: Record<ImpactCause, () => string> = {
  selfDelay: () => T.causeSelf,
  predecessorDelay: () => T.causePredecessor,
  noDelay: () => T.causeNone,
};

export const responseSourceLabel = (source: ResponseSource) => source === "llm" ? T.sourceLlm : source === "mixed" ? T.sourceMixed : T.sourceRule;

export const assigneeText = (assignees: { name: string }[]) => (assignees.length > 0 ? assignees.map((a) => a.name).join(", ") : T.unassigned);

/** 위험 점수 구간 색(60 이상 위험, 30 이상 주의). 색만으로 뜻을 전하지 않도록 항상 숫자와 함께 쓴다 */
export const scoreTone = (score: number): keyof typeof TONE => (score >= 60 ? "danger" : score >= 30 ? "warning" : "success");

/** 실제 저장 시각(KST). 시각 정보가 없으면 기준일만 보여 주고 임의 시각을 만들지 않는다. */
export const formatAnalysisTime = (calculatedAt: string, baseDate: string) => {
  const date = new Date(calculatedAt);
  if (!Number.isFinite(date.getTime())) return baseDate;
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(date);
};
