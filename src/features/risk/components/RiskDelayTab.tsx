import { Empty, JudgmentBadge, Kpi, Section, Table, Td } from "@/features/risk/components/RiskParts";
import { assigneeText, fmt, signed } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { isDelaySignal, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 지연 신호: 판정별 건수와 업무별 파생지표(D03·D04·D05·D09·D11) */
export default function RiskDelayTab({ rows, onDictionary, onProcess }: { rows: RiskTaskRow[]; onDictionary: () => void; onProcess: () => void }) {
  const signals = rows.filter(isDelaySignal);
  const count = (j: RiskTaskRow["delayJudgment"]) => rows.filter((r) => r.delayJudgment === j).length;
  const actions = (
    <>
      <button type="button" className="btn-outline py-1 text-label" onClick={onDictionary}>
        {T.delayDictionary}
      </button>
      <button type="button" className="btn-outline py-1 text-label" onClick={onProcess}>
        {T.delayProcess}
      </button>
    </>
  );
  return (
    <Section title={T.tabDelay} actions={actions}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label={T.kpiDelayOccurred} value={formatLabel(T.tabCount, { count: count("delayOccurred") })} tone="danger" />
        <Kpi label={T.kpiDelayRisk} value={formatLabel(T.tabCount, { count: count("delayRisk") })} tone="warning" />
        <Kpi label={T.kpiBehind} value={formatLabel(T.tabCount, { count: count("progressBehind") })} tone="info" />
      </div>
      <div className="mt-4">
        {signals.length === 0 ? (
          <Empty text={T.delayEmpty} />
        ) : (
          <Table caption={T.tabDelay} head={[T.colTask, T.colAssignee, T.colPlannedEnd, T.colProgress, T.colOverdue, T.colShortage, T.colGap, T.colJudgment]}>
            {signals.map((r) => (
              <tr key={r.taskId} className="border-b border-line-subtle">
                <Td className="font-medium text-fg-strong">{r.name}</Td>
                <Td>{assigneeText(r.assignees)}</Td>
                <Td>{formatShort(r.plannedEnd)}</Td>
                <Td>{formatLabel(T.progressValue, { actual: fmt(r.d04), planned: fmt(r.d03) })}</Td>
                <Td>{formatLabel(T.daysValue, { value: fmt(r.d11) })}</Td>
                <Td>{formatLabel(T.mdValue, { value: signed(r.d09) })}</Td>
                <Td>{formatLabel(T.pointValue, { value: signed(r.d05) })}</Td>
                <Td>
                  <JudgmentBadge judgment={r.delayJudgment} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </Section>
  );
}
