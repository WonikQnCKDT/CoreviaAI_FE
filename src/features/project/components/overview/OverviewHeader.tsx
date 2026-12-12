import { useState } from "react";
import Avatar from "@/components/ui/Avatar";
import ProgressBar from "@/components/ui/ProgressBar";
import InfoTip from "@/components/ui/InfoTip";
import { Badge, HealthBadge } from "@/components/ui/Badge";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { BEHIND_THRESHOLD, elapsedPercent } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";
import { diffDays, formatDate } from "@/utils/date";
import { projectDepts } from "@/utils/permission";
import type { Project, User } from "@/types";

interface Props {
  project: Project;
  users: User[];
  /** 전체 진척률. 모르면 null */
  progress: number | null;
  today: string;
}

/**
 * 개요 머리: 코드·상태·공개 범위, 설명(있을 때만), 주관 부서·PM·기간·인원, 전체 진척률과 기간 경과율.
 * 경과율과 나란히 보여 단계가 없는 프로젝트도 늦고 있는지 한눈에 보게 한다.
 */
export default function OverviewHeader({ project, users, progress, today }: Props) {
  const [codeCopied, setCodeCopied] = useState(false);
  const pm = users.find((u) => u.id === project.pmId);
  const elapsed = elapsedPercent(project.startDate, project.endDate, today);
  const gap = progress !== null && elapsed !== null ? elapsed - progress : null;
  const behind = gap !== null && gap >= BEHIND_THRESHOLD && project.status !== "done";
  const daysLeft = project.endDate ? diffDays(today, project.endDate) : null;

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
    {
      label: T.period,
      node: (
        <span className="font-medium text-foreground-900">
          {formatDate(project.startDate)} ~ {formatDate(project.endDate)}
          {daysLeft !== null && project.status !== "done" && (
            <span className={`ml-1.5 text-[11px] font-normal ${daysLeft < 0 ? "text-rose-600" : "text-foreground-500"}`}>
              {daysLeft < 0 ? formatLabel(T.overdueEnd, { days: -daysLeft }) : formatLabel(T.remaining, { days: daysLeft })}
            </span>
          )}
        </span>
      ),
    },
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
        <p className="mt-2 w-full min-w-0 whitespace-normal text-[12.5px] leading-6 text-foreground-700 [overflow-wrap:anywhere] [word-break:keep-all]">
          {project.description}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-background-200 pt-3 text-[12px] lg:grid-cols-4">
        {metaItems.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[10.5px] text-foreground-500">{item.label}</dt>
            <dd className="mt-0.5 truncate">{item.node}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3.5 border-t border-background-200 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[11.5px] text-foreground-600">
            {T.progress}
            <InfoTip label={T.progressTipLabel} text={T.progressTip} />
          </span>
          <span className="text-[16px] font-semibold tabular-nums leading-none text-primary-700">{progress === null ? "-" : `${progress}%`}</span>
        </div>
        <ProgressBar value={progress} size="md" color="bg-primary-500" className="mt-2" />
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] text-foreground-500">
          {elapsed === null ? (
            T.noPeriod
          ) : (
            <>
              <span>{formatLabel(T.elapsed, { percent: elapsed })}</span>
              {project.status !== "done" &&
                (behind ? (
                  <span className="font-medium text-rose-600">
                    <i className="ri-arrow-down-line" aria-hidden="true" /> {formatLabel(T.behind, { gap })}
                  </span>
                ) : (
                  progress !== null && <span className="text-emerald-700">{T.onTrack}</span>
                ))}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
