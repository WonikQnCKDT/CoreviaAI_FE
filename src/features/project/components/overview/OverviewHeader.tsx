import { useState, type ReactNode } from "react";
import Avatar from "@/components/ui/Avatar";
import ProgressBar from "@/components/ui/ProgressBar";
import InfoTip from "@/components/ui/InfoTip";
import { Badge, HealthBadge } from "@/components/ui/Badge";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { BEHIND_THRESHOLD, elapsedPercent, projectVerdict, type Verdict, type VerdictLevel } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate } from "@/utils/date";
import { projectDepts } from "@/utils/permission";
import type { Project, User } from "@/types";

interface Props {
  project: Project;
  users: User[];
  /** 전체 진척률. 모르면 null */
  progress: number | null;
  /** 지연 업무 수. 아직 모르거나 WBS를 쓰지 않으면 null */
  lateCount: number | null;
  today: string;
}

/** 판정별 모양. 색만으로 구분하지 않도록 아이콘과 판정 글자를 함께 둔다 */
const VERDICT_STYLE: Record<VerdictLevel, { box: string; icon: string; label: string; word: string }> = {
  ok: { box: "border-emerald-200 bg-emerald-50/70 text-emerald-900", icon: "ri-checkbox-circle-line text-emerald-600", label: "text-emerald-700", word: T.verdictOk },
  caution: { box: "border-amber-200 bg-amber-50/70 text-amber-900", icon: "ri-error-warning-line text-amber-600", label: "text-amber-700", word: T.verdictCaution },
  risk: { box: "border-rose-200 bg-rose-50/70 text-rose-900", icon: "ri-alarm-warning-line text-rose-600", label: "text-rose-700", word: T.verdictRisk },
  done: { box: "border-background-200 bg-background-100 text-foreground-800", icon: "ri-flag-line text-foreground-500", label: "text-foreground-700", word: T.verdictDone },
  unknown: { box: "border-background-200 bg-background-100 text-foreground-800", icon: "ri-question-line text-foreground-500", label: "text-foreground-700", word: T.verdictUnknown },
};

/** 판정 이유 한 문장. 가장 무거운 이유를 고른다(종료일 지남 → 뒤처짐 → 지연 업무 → 정상) */
const verdictText = function (verdict: Verdict, progress: number | null, elapsed: number | null, lateCount: number | null): string {
  if (verdict.level === "done") return T.verdictDoneText;
  if (verdict.level === "unknown") return T.verdictUnknownText;
  if (verdict.daysLeft !== null && verdict.daysLeft < 0) return formatLabel(T.verdictOverdue, { days: -verdict.daysLeft });
  if (verdict.gap !== null && verdict.gap >= BEHIND_THRESHOLD && progress !== null && elapsed !== null) return formatLabel(T.verdictBehind, { elapsed, progress, gap: verdict.gap });
  if (lateCount !== null && lateCount > 0) return formatLabel(T.verdictLate, { count: lateCount });
  if (progress !== null && elapsed !== null) return formatLabel(T.verdictOnTrack, { elapsed, progress });
  return T.verdictNoLate;
};

/**
 * ① 지금 상태: 코드·상태·공개 범위, 정상/주의/위험 판정 한 줄과 근거(진척률·기간 경과·지연 업무·종료까지), 주관 부서·PM·기간·인원.
 * 여러 프로젝트를 오가는 사람이 "이 프로젝트를 지금 신경 써야 하나"를 먼저 알 수 있게 판정을 맨 위에 둔다.
 */
export default function OverviewHeader({ project, users, progress, lateCount, today }: Props) {
  const [codeCopied, setCodeCopied] = useState(false);
  const pm = users.find((u) => u.id === project.pmId);
  const elapsed = elapsedPercent(project.startDate, project.endDate, today);
  const done = project.status === "done";
  const verdict = projectVerdict({ progress, startDate: project.startDate, endDate: project.endDate, lateCount, done, today });
  const style = VERDICT_STYLE[verdict.level];
  const { daysLeft } = verdict;

  const copyProjectCode = async () => {
    try {
      await navigator.clipboard.writeText(project.code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1600);
    } catch {
      setCodeCopied(false);
    }
  };

  const depts = projectDepts(project);
  const metaItems = [
    { label: T.dept, node: <span className="font-medium text-foreground-900">{depts.length > 0 ? depts.join(", ") : "-"}</span> },
    {
      label: "PM",
      node: (
        <span className="flex items-center gap-1.5 font-medium text-foreground-900">
          {pm && <Avatar name={pm.name} size="xs" />}
          {pm?.name || T.unassigned}
        </span>
      ),
    },
    { label: T.period, node: <span className="font-medium text-foreground-900">{formatDate(project.startDate)} ~ {formatDate(project.endDate)}</span> },
    {
      label: T.members,
      node: (
        <span className="flex items-center gap-1.5 font-medium text-foreground-900">
          {formatLabel(T.membersValue, { count: project.members.length })}
          <span className="flex -space-x-1" aria-hidden="true">
            {project.members.slice(0, 4).map((member) => {
              const user = users.find((u) => u.id === member.userId);
              return <Avatar key={member.userId} name={user?.name || "?"} size="xs" className="ring-2 ring-background-50" />;
            })}
          </span>
        </span>
      ),
    },
  ];

  return (
    <section className="card px-4 py-3.5 md:px-5" aria-label={project.name}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1 rounded border border-background-200 bg-background-100 px-1.5 py-[1px]">
          <i className="ri-price-tag-3-line text-[11px] text-foreground-400" aria-hidden="true" />
          <span className="font-mono text-[11px] text-foreground-600">{project.code}</span>
          <button
            type="button"
            onClick={copyProjectCode}
            aria-label={BUTTON_TEXT.copyProjectCode}
            title={codeCopied ? BUTTON_TEXT.copiedDone : BUTTON_TEXT.copyProjectCode}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-foreground-400 hover:text-primary-600"
          >
            <i className={codeCopied ? "ri-check-line text-[11px] text-emerald-600" : "ri-file-copy-line text-[11px]"} aria-hidden="true" />
          </button>
        </span>
        <HealthBadge health={project.status} />
        {project.visibility === "members" && <Badge className="border-background-300 bg-background-100 text-foreground-600">{T.membersOnly}</Badge>}
        <span className="ml-auto text-[10.5px] text-foreground-500">{formatLabel(T.baseDate, { date: formatDate(today) })}</span>
      </div>

      {project.description.trim() && (
        <p className="mt-2 line-clamp-2 w-full min-w-0 text-[12.5px] leading-6 text-foreground-700 [overflow-wrap:anywhere] [word-break:keep-all]" title={project.description}>
          {project.description}
        </p>
      )}

      <div className={`mt-3 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 ${style.box}`} aria-labelledby="overview-status" role="group">
        <i className={`${style.icon} mt-px text-[18px] leading-none`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 id="overview-status" className="flex items-center gap-1.5 text-[11px] font-medium text-foreground-600">
            {T.statusTitle}
            <InfoTip label={T.verdictTipLabel} text={T.verdictTip} />
          </h3>
          <p className="mt-0.5 text-[13px] leading-5 [word-break:keep-all]">
            <strong className={`mr-1.5 font-semibold ${style.label}`}>{style.word}</strong>
            {verdictText(verdict, progress, elapsed, lateCount)}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-2.5">
          <Meter
            label={
              <span className="flex items-center gap-1">
                {T.progress}
                <InfoTip label={T.progressTipLabel} text={T.progressTip} />
              </span>
            }
            value={progress}
            color="bg-primary-500"
          />
          {elapsed === null ? <p className="text-[11px] text-foreground-500">{T.noPeriod}</p> : <Meter label={T.elapsedLabel} value={elapsed} color="bg-foreground-400" />}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 self-center text-[12px] sm:grid-cols-1">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[11px] text-foreground-500">{T.lateCount}</dt>
            <dd className={`text-[15px] font-semibold tabular-nums ${lateCount ? "text-rose-600" : "text-foreground-800"}`}>
              {lateCount === null ? "-" : formatLabel(T.countValue, { count: lateCount })}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[11px] text-foreground-500">{T.untilEnd}</dt>
            <dd className={`text-[15px] font-semibold tabular-nums ${daysLeft !== null && daysLeft < 0 && !done ? "text-rose-600" : "text-foreground-800"}`}>
              {daysLeft === null || done ? "-" : daysLeft < 0 ? formatLabel(T.overdueEnd, { days: -daysLeft }) : formatLabel(T.remaining, { days: daysLeft })}
            </dd>
          </div>
        </dl>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-background-200 pt-3 text-[12px] lg:grid-cols-4">
        {metaItems.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[10.5px] text-foreground-500">{item.label}</dt>
            <dd className="mt-0.5 truncate">{item.node}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Meter({ label, value, color }: { label: ReactNode; value: number | null; color: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[11.5px] text-foreground-600">
        {label}
        <span className="text-[13px] font-semibold tabular-nums text-foreground-900">{value === null ? "-" : `${value}%`}</span>
      </div>
      <ProgressBar value={value} size="md" color={color} className="mt-1" />
    </div>
  );
}
