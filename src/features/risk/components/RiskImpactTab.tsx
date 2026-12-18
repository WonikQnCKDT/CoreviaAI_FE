import { Badge } from "@/components/ui/Badge";
import type { ImpactCause, ImpactStatus, RiskSummary } from "@/features/risk/api/riskScoreApi";
import { Empty, Kpi, Section, Table, Td } from "@/features/risk/components/RiskParts";
import { CAUSE_LABEL, fmt, SCOPE_LABEL, TONE } from "@/features/risk/utils/riskFormat";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { hasImpact, type MilestoneOutlook, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 일정 영향도: 종료일 전망, 계획 대비 예상 완료, 영향 범위·원인, 업무별 I 지표, 마일스톤 */

const SCOPES: ImpactStatus[] = ["projectEnd", "milestone", "successor"];
const CAUSES: ImpactCause[] = ["selfDelay", "predecessorDelay"];

export default function RiskImpactTab({ summary, rows, milestones, milestonesFailed }: { summary: RiskSummary | null; rows: RiskTaskRow[]; milestones: MilestoneOutlook[]; milestonesFailed: boolean }) {
  const impacted = rows.filter(hasImpact).sort((a, b) => b.i03 - a.i03 || a.taskId - b.taskId);
  const delayDays = summary?.projectDelayDays ?? 0;
  return (
    <div className="space-y-4">
      <Section title={T.tabImpact}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi label={T.kpiPlannedEnd} value={formatShort(summary?.plannedEnd)} />
          <Kpi label={T.kpiExpectedEnd} value={formatShort(summary?.expectedEnd)} tone={delayDays > 0 ? "warning" : "neutral"} />
          <Kpi label={T.kpiDelayDays} value={formatLabel(T.delayDaysValue, { value: fmt(delayDays) })} tone={delayDays > 0 ? "danger" : "neutral"} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-surface-subtle px-4 py-3">
            <p className="text-caption font-semibold text-fg-strong">{T.scopeTitle}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {SCOPES.map((s) => (
                <li key={s}>
                  <Badge className={TONE.neutral}>
                    {SCOPE_LABEL[s]()} {formatLabel(T.tabCount, { count: impacted.filter((r) => r.impactStatus === s).length })}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-surface-subtle px-4 py-3">
            <p className="text-caption font-semibold text-fg-strong">{T.causeTitle}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {CAUSES.map((c) => (
                <li key={c}>
                  <Badge className={TONE.neutral}>
                    {CAUSE_LABEL[c]()} {formatLabel(T.tabCount, { count: impacted.filter((r) => r.impactCause === c).length })}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section title={T.timelineTitle}>
        {impacted.length === 0 ? (
          <Empty text={T.impactEmpty} />
        ) : (
          <Table caption={T.timelineTitle} head={[T.colTask, T.timelinePlan, T.timelineExpected, T.timelineGap]}>
            {impacted.map((r) => (
              <tr key={r.taskId} className="border-b border-line-subtle">
                <Td className="font-medium text-fg-strong">{r.name}</Td>
                <Td>{formatShort(r.plannedEnd)}</Td>
                <Td className="font-semibold text-warning">{formatShort(r.i02)}</Td>
                <Td>{formatLabel(T.delayDaysValue, { value: fmt(r.i03) })}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      {impacted.length > 0 && (
        <Section title={T.colScope}>
          <Table caption={T.tabImpact} head={[T.colTask, T.colDelay, T.colInherited, T.colOwn, T.colSuccessors, T.colMilestones, T.colEndOver, T.colScope, T.colCause]}>
            {impacted.map((r) => (
              <tr key={r.taskId} className="border-b border-line-subtle">
                <Td className="font-medium text-fg-strong">{r.name}</Td>
                <Td>{fmt(r.i03)}</Td>
                <Td>{fmt(r.i05)}</Td>
                <Td>{fmt(r.i14)}</Td>
                <Td>{fmt(r.i06)}</Td>
                <Td>{fmt(r.i07)}</Td>
                <Td>{fmt(r.i12)}</Td>
                <Td>{SCOPE_LABEL[r.impactStatus]()}</Td>
                <Td>{CAUSE_LABEL[r.impactCause]()}</Td>
              </tr>
            ))}
          </Table>
        </Section>
      )}

      <Section title={T.milestoneTitle}>
        {milestonesFailed ? (
          <p role="alert" className="text-label text-danger">{T.milestoneFailed}</p>
        ) : milestones.length === 0 ? (
          <Empty text={T.milestoneEmpty} />
        ) : (
          <Table caption={T.milestoneTitle} head={[T.colMilestone, T.colTarget, T.colExpected, T.colJudgment]}>
            {milestones.map((m) => (
              <tr key={m.id} className="border-b border-line-subtle">
                <Td className="font-medium text-fg-strong">{m.name}</Td>
                <Td>{formatShort(m.targetDate)}</Td>
                <Td>{formatShort(m.expectedDate)}</Td>
                <Td>{m.expectedDate === null ? "-" : <Badge className={m.late ? TONE.danger : TONE.success}>{m.late ? T.milestoneLate : T.milestoneOnTime}</Badge>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
