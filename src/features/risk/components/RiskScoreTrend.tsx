import type { RiskHistoryItem } from "@/features/risk/api/riskScoreApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import { fmt, signed } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

/** 공식 분석 이력. 미산정 지점에서는 선을 끊고, 승인 계획 버전은 표시하지 않는다. */
const H = 184;
const roundOf = (p: RiskHistoryItem) => p.analysisVersion == null ? T.trendVersionUnknown : formatLabel(T.trendRound, { count: p.analysisVersion });
const PAD = { left: 100, right: 100, top: 24, bottom: 16 };
const TICKS = [0, 25, 50, 75, 100];
const DATE = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const TIME = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const timestamp = (value: string) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return { date: T.trendTimeUnknown, time: "" };
  const parts = DATE.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { date: [get("year"), get("month"), get("day")].join("."), time: TIME.format(date) };
};

export default function RiskScoreTrend({ history, failed }: { history: RiskHistoryItem[]; failed: boolean }) {
  const points = [...history].reverse();
  const latest = points.at(-1);
  const latestPrevious = points.at(-2);
  const latestDelta = latest?.riskScore != null && latestPrevious?.riskScore != null ? latest.riskScore - latestPrevious.riskScore : null;
  const W = Math.max(440, PAD.left + PAD.right + Math.max(0, points.length - 1) * 160);
  const x = (i: number) => points.length === 1 ? W / 2
    : points.length === 2 ? W * (i === 0 ? 0.23 : 0.77)
    : PAD.left + i * (W - PAD.left - PAD.right) / (points.length - 1);
  const y = (score: number) => PAD.top + (100 - Math.min(100, Math.max(0, score))) * (H - PAD.top - PAD.bottom) / 100;
  const segments: string[] = [];
  let current = "";
  points.forEach((p, i) => {
    if (p.riskScore === null) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    current += `${current ? " L" : "M"}${x(i)} ${y(p.riskScore)}`;
  });
  if (current) segments.push(current);

  return (
    <Section title={T.trendTitle} description={T.trendDescription} actions={points.length > 0 ? <span className="rounded-md bg-surface-subtle px-2 py-0.5 text-caption text-fg-muted">{latest?.analysisVersion != null ? formatLabel(T.trendCount, { count: latest.analysisVersion }) : formatLabel(T.trendRecentCount, { count: points.length })}</span> : undefined}>
      {failed ? <p role="alert" className="text-label text-danger">{T.trendFailed}</p> : !latest ? <Empty text={T.trendEmpty} /> : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-surface-subtle px-4 py-3">
              <p className="text-label font-medium text-fg-muted">{T.trendLatest}</p>
              <p className="mt-1 text-heading font-bold tabular-nums text-fg-strong">{latest.riskScore === null ? T.noScore : <>{fmt(latest.riskScore)} <span className="text-label font-medium text-fg-muted">{T.trendScoreUnit}</span></>}</p>
            </div>
            <div className="rounded-lg border border-line bg-surface-subtle px-4 py-3">
              <p className="text-label font-medium text-fg-muted">{T.trendChange}</p>
              <p className={`mt-1 text-heading font-bold tabular-nums ${latestDelta === null || latestDelta === 0 ? "text-fg-strong" : latestDelta > 0 ? "text-warning" : "text-success"}`}>{latestDelta === null ? T.trendNoPrevious : formatLabel(T.scoreValue, { value: signed(latestDelta) })}</p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-line px-3 py-3">
            <div className="mx-auto" style={{ width: "100%", minWidth: W }}>
              <div className="relative h-[184px]">
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                  {TICKS.map((t) => <line key={t} x1={36} x2={W - 24} y1={y(t)} y2={y(t)} strokeDasharray={t === 0 ? undefined : "3 4"} className="stroke-line" vectorEffect="non-scaling-stroke" />)}
                  {segments.map((d) => <path key={d} d={d} fill="none" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-action" />)}
                </svg>
                {TICKS.map((t) => <span key={t} aria-hidden="true" className="absolute -translate-y-1/2 text-caption tabular-nums text-fg-muted" style={{ top: y(t), left: 0 }}>{t}</span>)}
                {points.map((p, i) => p.riskScore === null ? null : <div key={p.snapshotId} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x(i) / W * 100}%`, top: y(p.riskScore) }} aria-hidden="true">
                  <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-label font-semibold tabular-nums text-fg-strong">{fmt(p.riskScore)}</span>
                  <span className={`block h-3 w-3 rounded-full border-2 border-white bg-action ${p === latest ? "ring-4 ring-action-soft" : ""}`} />
                </div>)}
              </div>
              <div className="relative h-[76px]" role="list" aria-label={T.trendTitle}>
                {points.map((p, i) => {
                  const time = timestamp(p.calculatedAt);
                  return <div key={p.snapshotId} role="listitem"
                    style={{ left: `${x(i) / W * 100}%` }}
                    className={`absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-lg border px-3 py-1.5 text-center tabular-nums ${p === latest ? "border-info-line bg-action-soft" : "border-transparent"}`}>
                    <p className={`text-label font-semibold ${p === latest ? "text-fg-selected" : "text-fg-strong"}`}>{roundOf(p)}</p>
                    <p className="mt-0.5 text-caption text-fg-muted">{time.date}</p>
                    {time.time && <p className="text-caption text-fg-muted">{time.time}</p>}
                    <span className="sr-only">{p.riskScore === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(p.riskScore) })}</span>
                    {p.riskScore === null && <span aria-hidden="true" className="block text-caption text-fg-muted">{T.noScore}</span>}
                  </div>;
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </Section>
  );
}
