import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import type { DelayJudgment } from "@/features/risk/api/riskScoreApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { TONE } from "@/features/risk/utils/riskFormat";

/** AI 리스크 화면 공용 조각: 판정 배지, 지표 칸, 표 틀 */

const JUDGMENT: Record<DelayJudgment, { label: () => string; tone: keyof typeof TONE }> = {
  delayOccurred: { label: () => T.judgeDelayOccurred, tone: "danger" },
  delayRisk: { label: () => T.judgeDelayRisk, tone: "warning" },
  progressBehind: { label: () => T.judgeBehind, tone: "info" },
  normal: { label: () => T.judgeNormal, tone: "neutral" },
  completed: { label: () => T.judgeCompleted, tone: "success" },
};
export const JudgmentBadge = ({ judgment }: { judgment: DelayJudgment }) => <Badge className={TONE[JUDGMENT[judgment].tone]}>{JUDGMENT[judgment].label()}</Badge>;

export const Kpi = ({ label, value, tone = "neutral" }: { label: string; value: string; tone?: keyof typeof TONE }) => (
  <div className={`rounded-lg border px-4 py-3 ${TONE[tone]}`}>
    <p className="text-caption">{label}</p>
    <p className="mt-1 text-heading font-semibold text-fg-strong">{value}</p>
  </div>
);

export const Section = ({ title, actions, description, children, label }: { title: string; actions?: ReactNode; description?: string; children: ReactNode; label?: string }) => (
  <section className="card px-5 py-4" aria-label={label ?? title}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="text-body font-semibold text-fg-strong">{title}</h3>
        {description && <p className="mt-0.5 text-caption text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

/** 가로로 넘치면 표만 스크롤한다(작은 화면·200% 확대) */
export const Table = ({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[640px] border-collapse text-label">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-line text-left text-caption text-fg-muted">
          {head.map((h) => (
            <th key={h} scope="col" className="whitespace-nowrap px-2 py-2 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
export const Td = ({ children, className = "" }: { children: ReactNode; className?: string }) => <td className={`whitespace-nowrap px-2 py-2 text-fg ${className}`}>{children}</td>;

export const Empty = ({ text }: { text: string }) => <p className="rounded-lg bg-surface-subtle px-4 py-6 text-center text-label text-fg-muted">{text}</p>;
