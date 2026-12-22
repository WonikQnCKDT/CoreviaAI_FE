import { ProcessingStatus } from "@/components/ui/ProcessingStatus";
import { Badge } from "@/components/ui/Badge";
import type { OverloadPreview } from "@/features/risk/api/riskScoreApi";
import type { LoadState } from "@/features/risk/hooks/useRiskDashboardData";
import { Empty, Kpi, Section, Table, Td } from "@/features/risk/components/RiskParts";
import { fmt, signed, TONE } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import type { RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

interface Props {
  /** 리스크 상세 열람(공개 범위 안 내부 사용자) */
  canView: boolean;
  state: LoadState<OverloadPreview>;
  period: { start: string; end: string };
  periodValid: boolean;
  rows: RiskTaskRow[];
  /** 담당자 필터. null이면 전체 */
  assigneeId: number | null;
  onPeriod: (period: { start: string; end: string }) => void;
  onRetry: () => void;
}

/** 업무 과부하: 선택 기간의 담당자별 필요·가용 공수와 부하율(W01~W04). PM만 본다 */
export default function RiskOverloadTab({ canView, state, period, periodValid, rows, assigneeId, onPeriod, onRetry }: Props) {
  if (!canView) {
    return (
      <Section title={T.tabOverload}>
        <Empty text={T.overloadPmOnly} />
      </Section>
    );
  }
  const periodInputs = (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-caption text-fg-muted">
        {T.periodStart}
        <input type="date" className="field mt-0.5 block w-[142px]" value={period.start} max={period.end} onChange={(e) => onPeriod({ ...period, start: e.target.value })} />
      </label>
      <label className="text-caption text-fg-muted">
        {T.periodEnd}
        <input type="date" className="field mt-0.5 block w-[142px]" value={period.end} min={period.start} onChange={(e) => onPeriod({ ...period, end: e.target.value })} />
      </label>
    </div>
  );
  const body = () => {
    if (!periodValid) return <p role="alert" className="text-label text-danger">{T.periodInvalid}</p>;
    if (state.phase === "loading") return <ProcessingStatus title={T.loading} compact />;
    if (state.phase === "error") {
      const invalid = state.failure.kind === "http" && state.failure.status === 400;
      return (
        <div className="space-y-2">
          <p role="alert" className="text-label text-danger">{invalid ? T.periodInvalid : T.overloadLoadFailed}</p>
          {!invalid && (
            <button type="button" className="btn-outline py-1 text-label" onClick={onRetry}>
              {T.retry}
            </button>
          )}
        </div>
      );
    }
    const preview = state.data;
    if (preview.status === "noRemainingWorkdays") return <Empty text={T.noWorkdays} />;
    if (preview.status === "noInput") return <Empty text={T.noInput} />;
    const people = preview.assignees.filter((p) => assigneeId === null || p.userId === assigneeId);
    const loads = preview.assignees.map((p) => p.loadPct).filter((v): v is number => v !== null);
    const excess = preview.assignees.reduce((sum, p) => sum + Math.max(0, p.excessMd), 0);
    const related = (userId: number) =>
      rows
        .filter((r) => r.delayJudgment !== "completed" && r.assignees.some((a) => a.id === userId))
        .map((r) => r.name)
        .join(", ");
    return (
      <>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi label={T.kpiOverloaded} value={formatLabel(T.kpiOverloadedValue, { count: preview.overloadedCount ?? 0, total: preview.assignees.length })} tone={(preview.overloadedCount ?? 0) > 0 ? "danger" : "neutral"} />
          <Kpi label={T.kpiPeak} value={loads.length > 0 ? `${fmt(Math.max(...loads))}%` : "-"} />
          <Kpi label={T.kpiExcess} value={formatLabel(T.mdValue, { value: fmt(excess) })} />
        </div>
        <p className="mt-3 text-caption text-fg-muted">
          {formatLabel(T.periodMeta, { start: formatShort(preview.effectiveStartDate), end: formatShort(preview.effectiveEndDate), workdays: preview.workdays, threshold: preview.thresholdPercent })}
        </p>
        <div className="mt-3">
          <Table caption={T.tabOverload} head={[T.colAssignee, T.colRelated, T.colLoad, T.colRequired, T.colAvailable, T.colExcess, T.colJudgment]}>
            {people.map((p) => {
              const over = p.judgment === "overloadRisk";
              const scale = Math.max(200, p.loadPct ?? 0);
              return (
                <tr key={p.userId} className="border-b border-line-subtle">
                  <Td className="font-medium text-fg-strong">{p.name}</Td>
                  <Td className="max-w-[220px] truncate">{related(p.userId) || "-"}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="relative h-1.5 w-28 rounded-full bg-surface-strong" aria-hidden="true">
                        <div className={`h-full rounded-full ${over ? "bg-danger" : "bg-action"}`} style={{ width: `${Math.min(100, ((p.loadPct ?? 0) / scale) * 100)}%` }} />
                        <div className="absolute -top-1 h-3.5 w-px bg-fg-muted" style={{ left: `${(preview.thresholdPercent / scale) * 100}%` }} />
                      </div>
                      <span>{p.loadPct === null ? "-" : `${fmt(p.loadPct)}%`}</span>
                    </div>
                  </Td>
                  <Td>{formatLabel(T.mdValue, { value: fmt(p.requiredMd) })}</Td>
                  <Td>{formatLabel(T.mdValue, { value: fmt(p.availableMd) })}</Td>
                  <Td>{formatLabel(T.mdValue, { value: signed(p.excessMd) })}</Td>
                  <Td>
                    <Badge className={over ? TONE.danger : TONE.neutral}>{over ? T.loadOver : T.loadNormal}</Badge>
                  </Td>
                </tr>
              );
            })}
          </Table>
        </div>
      </>
    );
  };
  return (
    <Section title={T.tabOverload} actions={periodInputs}>
      {body()}
    </Section>
  );
}
