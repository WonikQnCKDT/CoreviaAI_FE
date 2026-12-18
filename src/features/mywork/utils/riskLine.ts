import type { TodoItem } from "@/features/mywork/api/todoApi";
import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import type { MyWeeklyLoadState } from "@/features/mywork/hooks/useMyWeeklyLoad";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { RISK_DASHBOARD_TEXT } from "@/features/risk/i18n/ko";
import { fmt } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 내 업무 배너 아래 AI 리스크 문장(SCRUM-89, 2026-12-18 배너와 합침).
 * - risk: 지연 발생·지연 위험 판정 업무가 있거나 이번 주 내 공수가 과부하 → 강조하고, 판정 업무가 있으면 '위험 업무 보기'를 둔다
 * - calm: 분석은 됐고 위험이 없음 → 연하게 확인만
 * - unknown: 분석 전이거나 확인하지 못함 → '위험 없음'으로 보이지 않게 따로 알린다
 * 배정 업무가 없고 공수도 계산되지 않았으면(분석할 것이 없음) 문장을 두지 않는다(null).
 */

export type RiskLineTone = "risk" | "calm" | "unknown";
export interface RiskLine {
  tone: RiskLineTone;
  text: string;
  /** 목록을 AI 위험 업무로 좁히는 버튼을 둘지 */
  canShowRisk: boolean;
}

export const riskLineOf = function (active: TodoItem[], load: MyWeeklyLoadState): RiskLine | null {
  const open = active.filter((item) => !item.done);
  const delayOccurred = open.filter((item) => item.risk?.delayJudgment === "delayOccurred").length;
  const delayRisk = open.filter((item) => item.risk?.delayJudgment === "delayRisk").length;
  const loadData = load.phase === "ready" && load.data.status === "ready" && load.data.loadPct !== null ? load.data : null;
  const overloaded = loadData?.overloaded === true;
  const loadNormal = loadData?.overloaded === false;
  const judgedBase = open.find((item) => item.risk?.baseDate)?.risk?.baseDate;
  const baseDate = loadData?.baseDate || judgedBase || null;
  const analyzed = open.some((item) => item.risk !== null && item.risk !== undefined) || loadData !== null;
  const hasTasks = open.some((item) => item.source === "task");
  const date = baseDate ? monthDayWeekday(baseDate) : T.riskLatest;

  const judged = [
    delayOccurred > 0 ? formatLabel(T.riskJudgedPart, { judgment: RISK_DASHBOARD_TEXT.judgeDelayOccurred, count: delayOccurred }) : null,
    delayRisk > 0 ? formatLabel(T.riskJudgedPart, { judgment: RISK_DASHBOARD_TEXT.judgeDelayRisk, count: delayRisk }) : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
  const canShowRisk = judged.length > 0;
  const value = loadData?.loadPct !== null && loadData?.loadPct !== undefined ? fmt(loadData.loadPct) : "";

  if (judged && overloaded) return { tone: "risk", canShowRisk, text: formatLabel(T.riskBoth, { date, judged, value }) };
  if (judged) return { tone: "risk", canShowRisk, text: formatLabel(T.riskJudged, { date, judged }) };
  if (overloaded) return { tone: "risk", canShowRisk, text: formatLabel(T.riskLoad, { date, value }) };
  if (!hasTasks && loadData === null) return null;
  if (!analyzed) return { tone: "unknown", canShowRisk, text: load.phase === "error" ? T.riskUnknown : T.riskNotAnalyzed };
  if (loadNormal) return { tone: "calm", canShowRisk, text: formatLabel(T.riskCalmBoth, { date }) };
  if (load.phase === "error") return { tone: "calm", canShowRisk, text: formatLabel(T.riskCalmLoadFailed, { date }) };
  return { tone: "calm", canShowRisk, text: formatLabel(T.riskCalm, { date }) };
};
