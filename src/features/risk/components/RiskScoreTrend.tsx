import { useState } from "react";
import type { RiskHistoryItem } from "@/features/risk/api/riskScoreApi";
import { Empty, Section } from "@/features/risk/components/RiskParts";
import { fmt, signed } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 위험 점수 추이(공식 분석 이력). 점은 아래 버튼으로도 고를 수 있어 키보드로 쓸 수 있다. 미산정 점은 선을 끊고 표시하지 않는다 */

const W = 1000;
const H = 220;
const PAD = { left: 32, right: 16, top: 16, bottom: 20 };
const TICKS = [0, 25, 50, 75, 100];

export default function RiskScoreTrend({ history, failed }: { history: RiskHistoryItem[]; failed: boolean }) {
  const points = [...history].reverse();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = points.find((p) => p.snapshotId === selectedId) ?? points.at(-1) ?? null;
  const index = selected ? points.indexOf(selected) : -1;
  const previous = index > 0 ? points[index - 1] : null;
  const delta = selected?.riskScore != null && previous?.riskScore != null ? selected.riskScore - previous.riskScore : null;

  const x = (i: number) => PAD.left + (points.length <= 1 ? (W - PAD.left - PAD.right) / 2 : (i * (W - PAD.left - PAD.right)) / (points.length - 1));
  const y = (score: number) => PAD.top + ((100 - Math.min(100, Math.max(0, score))) * (H - PAD.top - PAD.bottom)) / 100;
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
    <Section title={T.trendTitle} description={T.trendDescription} actions={points.length > 0 ? <span className="rounded-md bg-surface-subtle px-2 py-0.5 text-caption text-fg-muted">{formatLabel(T.trendCount, { count: points.length })}</span> : undefined}>
      {failed ? (
        <p role="alert" className="text-label text-danger">{T.trendFailed}</p>
      ) : points.length === 0 ? (
        <Empty text={T.trendEmpty} />
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" aria-hidden="true">
            {TICKS.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line-subtle" />
                <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="fill-fg-muted text-[13px]">
                  {t}
                </text>
              </g>
            ))}
            {segments.map((d) => (
              <path key={d} d={d} fill="none" strokeWidth="2.5" className="stroke-action" />
            ))}
            {points.map((p, i) =>
              p.riskScore === null ? null : (
                <g key={p.snapshotId}>
                  <circle cx={x(i)} cy={y(p.riskScore)} r={p === selected ? 6 : 4} className="fill-action" />
                  <text x={x(i)} y={y(p.riskScore) - 10} textAnchor="middle" className="fill-fg-strong text-[16px] font-semibold">
                    {fmt(p.riskScore)}
                  </text>
                </g>
              ),
            )}
          </svg>
          <div className="relative mt-1 h-12" role="group" aria-label={T.trendTitle}>
            {points.map((p, i) => (
              <button
                key={p.snapshotId}
                type="button"
                aria-pressed={p === selected}
                aria-label={formatLabel(T.trendPoint, { date: formatShort(p.baseDate), score: p.riskScore === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(p.riskScore) }) })}
                onClick={() => setSelectedId(p.snapshotId)}
                style={{ left: `${(x(i) / W) * 100}%` }}
                className={`absolute top-0 min-h-6 min-w-6 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-caption ${p === selected ? "bg-action-soft font-semibold text-fg-selected" : "text-fg-muted hover:bg-surface-hover"}`}
              >
                {formatShort(p.baseDate)}
                <span className="block">{p.planVersion}</span>
              </button>
            ))}
          </div>
          {selected && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-subtle px-4 py-3 text-label" aria-live="polite">
              <div>
                <p className="font-semibold text-fg-strong">{formatLabel(T.trendSelected, { date: formatShort(selected.baseDate), version: selected.planVersion })}</p>
                {delta !== null && <p className="text-caption text-fg-muted">{formatLabel(T.trendDelta, { value: signed(delta) })}</p>}
              </div>
              <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-semibold text-fg-strong">{selected.riskScore === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(selected.riskScore) })}</span>
            </div>
          )}
        </>
      )}
    </Section>
  );
}
