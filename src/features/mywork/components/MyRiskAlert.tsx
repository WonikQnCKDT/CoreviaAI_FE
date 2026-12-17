import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import type { MyOverload } from "@/features/mywork/api/myRiskApi";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { RISK_DASHBOARD_TEXT } from "@/features/risk/i18n/ko";
import { fmt } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 내 업무 맨 위 AI 리스크 경고 줄(SCRUM-89). 위험이 있을 때만 보이고, 없으면 아무것도 그리지 않는다.
 * 위험 = 내 미완료 업무 중 지연 발생·지연 위험 판정이 있거나, 이번 주 내 공수가 과부하 위험(overloaded=true)일 때.
 * 공수 값이 아직 없거나(불러오는 중·실패·계산 안 함) 판정이 없으면 위험으로 보지 않는다(0이나 정상으로 꾸미지 않고 그 항목만 뺀다).
 */

interface Props {
  delayOccurred: number;
  delayRisk: number;
  /** 이번 주 내 공수. 받지 못했으면 null */
  load: MyOverload | null;
  /** 판정을 낸 분석 기준일(할 일 판정 또는 내 공수에서). 모르면 null */
  baseDate: string | null;
  /** 목록을 AI 위험 업무로 좁힌다 */
  onShowRisk: () => void;
}

export default function MyRiskAlert({ delayOccurred, delayRisk, load, baseDate, onShowRisk }: Props) {
  const overloaded = load?.overloaded === true && load.loadPct !== null;
  if (delayOccurred + delayRisk === 0 && !overloaded) return null;
  const parts = [
    delayOccurred > 0 ? formatLabel(T.alertJudged, { judgment: RISK_DASHBOARD_TEXT.judgeDelayOccurred, count: delayOccurred }) : null,
    delayRisk > 0 ? formatLabel(T.alertJudged, { judgment: RISK_DASHBOARD_TEXT.judgeDelayRisk, count: delayRisk }) : null,
    overloaded && load?.loadPct != null ? formatLabel(T.alertLoad, { value: fmt(load.loadPct) }) : null,
  ].filter((part) => part !== null);
  return (
    <section aria-label={T.alertTitle} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3">
      <i className="ri-alarm-warning-line text-[20px] text-danger" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold text-danger">
          {T.alertTitle}
          {baseDate && <span className="ml-1.5 text-[12px] font-normal text-fg-muted">{formatLabel(T.alertBase, { date: monthDayWeekday(baseDate) })}</span>}
        </p>
        <p className="mt-0.5 text-[12.5px] text-fg-strong">{parts.join(" · ")}</p>
      </div>
      {delayOccurred + delayRisk > 0 && (
        <button type="button" className="btn-outline shrink-0 bg-surface" onClick={onShowRisk}>
          {T.alertShow}
        </button>
      )}
    </section>
  );
}
