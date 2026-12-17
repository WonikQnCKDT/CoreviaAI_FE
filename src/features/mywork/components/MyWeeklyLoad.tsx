import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import InfoTip from "@/components/ui/InfoTip";
import ProgressBar from "@/components/ui/ProgressBar";
import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { fetchMyRiskOverloads, type MyOverload } from "@/features/mywork/api/myRiskApi";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 내 업무 옆 '이번 주' 패널 위쪽의 내 공수(GET /me/risk-overloads, SCRUM-89).
 * 위쪽 요약 카드 줄과 겹치지 않게 부하율 막대 하나와 필요·가용·초과 세 값만 둔다.
 * '공수'가 화면에 처음 나오는 곳이라 제목 옆 툴팁으로 뜻을 알린다.
 * READY가 아니거나 값이 없으면 0으로 그리지 않고 안내만 보인다. 서버에 기능이 없으면(404) 기능 없음으로 알린다.
 */

type State = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; data: MyOverload };

const md = (value: number) => formatLabel(T.loadMd, { value: fmt(value) });

function Amount({ label, value, className = "text-fg-strong" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-lg bg-surface-subtle px-2 py-1.5">
      <dt className="text-[11px] text-fg-tertiary">{label}</dt>
      <dd className={`text-[13px] font-semibold tabular-nums ${className}`}>{value}</dd>
    </div>
  );
}

export default function MyWeeklyLoad() {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchMyRiskOverloads({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", failure: result.failure });
    });
    return () => controller.abort();
  }, [attempt]);

  const data = state.phase === "ready" ? state.data : null;

  const body = () => {
    if (state.phase === "loading") return <p role="status" className="text-[12px] text-fg-tertiary">{T.loadLoading}</p>;
    if (state.phase === "error") {
      const missing = state.failure.kind === "http" && state.failure.status === 404;
      return (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-[12px] text-fg-muted">
          {missing ? T.loadUnavailable : T.loadFailed}
          {!missing && (
            <button type="button" className="btn-outline px-2 py-1 text-[12px]" onClick={() => setAttempt((n) => n + 1)}>
              {T.loadRetry}
            </button>
          )}
        </p>
      );
    }
    const d = state.data;
    if (d.status !== "ready" || d.requiredMd === null || d.availableMd === null) {
      return <p className="text-[12px] text-fg-tertiary">{d.status === "noRemainingWorkdays" ? T.loadNoWorkdays : T.loadNoInput}</p>;
    }
    const excess = d.excessMd ?? d.requiredMd - d.availableMd;
    return (
      <>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-[12px] text-fg-muted">{T.loadPct}</span>
          <span className={`text-[18px] font-bold tabular-nums ${d.overloaded ? "text-danger" : "text-fg-strong"}`}>
            {d.loadPct === null ? "-" : formatLabel(T.loadPctValue, { value: fmt(d.loadPct) })}
          </span>
        </div>
        {/* 100%를 넘으면 막대는 가득 차고, 넘은 정도는 위 숫자와 아래 '초과'로 알린다 */}
        <ProgressBar value={d.loadPct === null ? null : Math.min(100, d.loadPct)} color={d.overloaded ? "bg-danger" : "bg-action"} size="md" />
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Amount label={T.loadRequired} value={md(d.requiredMd)} />
          <Amount label={T.loadAvailable} value={md(d.availableMd)} />
          {/* 초과와 여유는 이름을 나눠 보여 색에만 기대지 않는다 */}
          <Amount label={excess > 0 ? T.loadExcess : T.loadSpare} value={md(Math.abs(excess))} className={excess > 0 ? "text-danger" : "text-success"} />
        </dl>
        {d.hasRestrictedTasks && <p className="mt-2 text-[11.5px] text-fg-tertiary">{T.loadRestricted}</p>}
      </>
    );
  };

  return (
    <section aria-label={T.loadTitle}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1 text-[14px] font-semibold text-fg-strong">
          {T.loadHeading}
          <InfoTip label={T.loadHelpLabel} text={data ? `${T.loadHelp} ${formatLabel(T.loadThreshold, { value: data.thresholdPercent })}` : T.loadHelp} />
        </h4>
        {data?.overloaded !== null && data?.overloaded !== undefined && (
          <Badge className={TONE[data.overloaded ? "danger" : "success"]}>{data.overloaded ? T.loadOver : T.loadNormal}</Badge>
        )}
      </div>
      {body()}
      {data && (
        <p className="mt-2 text-[11.5px] text-fg-tertiary">
          {formatLabel(T.loadPeriod, { start: monthDayWeekday(data.startDate), end: monthDayWeekday(data.endDate), days: data.workdays, count: data.tasks.length, base: monthDayWeekday(data.baseDate) })}
        </p>
      )}
    </section>
  );
}
