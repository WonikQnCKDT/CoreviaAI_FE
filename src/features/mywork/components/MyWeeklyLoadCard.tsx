import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { fetchMyRiskOverloads, type MyOverload } from "@/features/mywork/api/myRiskApi";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { Kpi } from "@/features/risk/components/RiskParts";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 내 할 일 위의 "이번 주 내 공수" 카드(GET /me/risk-overloads, SCRUM-89).
 * 여러 프로젝트에 걸친 내 필요 공수와 가용 공수를 비교한다. READY가 아니거나 값이 없으면 0으로 그리지 않고 안내만 보인다.
 * 서버에 기능이 없으면(404) 기능 없음으로 알린다.
 */

type State = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; data: MyOverload };

const md = (value: number) => formatLabel(T.loadMd, { value: fmt(value) });

export default function MyWeeklyLoadCard() {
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

  const body = () => {
    if (state.phase === "loading") return <p role="status" className="text-caption text-fg-muted">{T.loadLoading}</p>;
    if (state.phase === "error") {
      const missing = state.failure.kind === "http" && state.failure.status === 404;
      return (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-caption text-fg-muted">
          <span>{missing ? T.loadUnavailable : T.loadFailed}</span>
          {!missing && (
            <button type="button" className="btn-outline px-2 py-1 text-caption" onClick={() => setAttempt((n) => n + 1)}>
              {T.loadRetry}
            </button>
          )}
        </div>
      );
    }
    const d = state.data;
    if (d.status !== "ready" || d.requiredMd === null || d.availableMd === null) {
      return <p className="text-caption text-fg-muted">{d.status === "noRemainingWorkdays" ? T.loadNoWorkdays : T.loadNoInput}</p>;
    }
    const excess = d.excessMd ?? d.requiredMd - d.availableMd;
    return (
      <>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Kpi label={T.loadRequired} value={md(d.requiredMd)} />
          <Kpi label={T.loadAvailable} value={md(d.availableMd)} />
          {/* 초과와 여유는 이름을 나눠 보여 색에만 기대지 않는다 */}
          <Kpi label={excess > 0 ? T.loadExcess : T.loadSpare} value={md(Math.abs(excess))} tone={excess > 0 ? "danger" : "success"} />
          <Kpi label={T.loadPct} value={d.loadPct === null ? "-" : formatLabel(T.loadPctValue, { value: fmt(d.loadPct) })} tone={d.overloaded ? "danger" : "neutral"} />
        </div>
        <p className="mt-2 text-caption text-fg-muted">
          {formatLabel(T.loadThreshold, { value: d.thresholdPercent })} · {formatLabel(T.loadTaskCount, { count: d.tasks.length })}
        </p>
        {d.hasRestrictedTasks && <p className="mt-1 text-caption text-fg-muted">{T.loadRestricted}</p>}
      </>
    );
  };

  const data = state.phase === "ready" ? state.data : null;
  return (
    <section className="card px-5 py-4" aria-label={T.loadTitle}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold text-fg-strong">{T.loadTitle}</h3>
        {data?.overloaded !== null && data?.overloaded !== undefined && (
          <Badge className={TONE[data.overloaded ? "danger" : "success"]}>{data.overloaded ? T.loadOver : T.loadNormal}</Badge>
        )}
        {data && (
          <span className="text-caption text-fg-muted">
            {formatLabel(T.loadPeriod, { start: data.startDate, end: data.endDate, days: data.workdays, base: data.baseDate })}
          </span>
        )}
      </div>
      {body()}
    </section>
  );
}
