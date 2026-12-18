import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Avatar from "@/components/ui/Avatar";
import ProgressBar from "@/components/ui/ProgressBar";
import InfoTip from "@/components/ui/InfoTip";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { BEHIND_THRESHOLD, elapsedPercent, projectVerdict, type Verdict, type VerdictLevel } from "@/features/project/utils/overviewRules";
import type { RiskScore, RiskSummary } from "@/features/risk/api/riskScoreApi";
import { fmt } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate, formatShort } from "@/utils/date";
import { projectDepts } from "@/utils/permission";
import type { Project, User } from "@/types";

interface Props {
  project: Project;
  users: User[];
  /** 전체 진척률. 모르면 null */
  progress: number | null;
  /** 지연 업무 수. 아직 모르거나 WBS를 쓰지 않으면 null */
  lateCount: number | null;
  /** 최하위 업무 수. 0이면 '준비 중'. 모르거나 WBS를 쓰지 않으면 null */
  taskCount: number | null;
  today: string;
  /** AI 리스크 요약(10 GET risk-score). 판정·지연 업무·종료 칸과 아래 AI 줄에 함께 쓴다 */
  risk: SectionState<RiskScore | null>;
  onRetryRisk: () => void;
  /** AI 줄 아래 이슈 한 줄(예전 맨 아래 이슈 카드). 이슈 기능을 쓰지 않으면 없다 */
  issueLine?: ReactNode;
}

/** 판정별 모양. 색만으로 구분하지 않도록 아이콘과 판정 글자를 함께 둔다 */
const VERDICT_STYLE: Record<VerdictLevel, { icon: string; word: string; label: string }> = {
  ok: { icon: "ri-checkbox-circle-fill text-emerald-500", word: "text-emerald-700", label: T.verdictOk },
  caution: { icon: "ri-error-warning-fill text-amber-500", word: "text-amber-700", label: T.verdictCaution },
  risk: { icon: "ri-alarm-warning-fill text-rose-500", word: "text-rose-600", label: T.verdictRisk },
  done: { icon: "ri-flag-fill text-foreground-400", word: "text-foreground-700", label: T.verdictDone },
  preparing: { icon: "ri-seedling-line text-foreground-400", word: "text-foreground-600", label: T.verdictPreparing },
  unknown: { icon: "ri-question-line text-foreground-400", word: "text-foreground-600", label: T.verdictUnknown },
};

/**
 * 판정 문장: 큰 문장 하나(가장 무거운 이유)와 작은 근거. 이유 순서는 종료일 지남 → 뒤처짐 → 지연 업무 → AI 종료 지연 예상 → 정상.
 * 근거는 '·'로 나열하는 짧은 항목이라 문장을 이어 붙이지 않는다.
 */
const verdictLines = function (verdict: Verdict, progress: number | null, elapsed: number | null, lateCount: number | null): { main: string; sub: string } {
  const numbers = progress !== null && elapsed !== null ? formatLabel(T.verdictNumbersSub, { progress, elapsed }) : "";
  const late = lateCount ? formatLabel(T.verdictLateSub, { count: lateCount }) : "";
  const ai = verdict.aiDelayDays !== null ? formatLabel(T.verdictAiDelaySub, { days: fmt(verdict.aiDelayDays) }) : "";
  const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  if (verdict.level === "done") return { main: T.verdictDoneText, sub: numbers };
  if (verdict.level === "preparing") return { main: T.verdictPreparingText, sub: T.verdictPreparingSub };
  if (verdict.level === "unknown") return { main: T.verdictUnknownText, sub: "" };
  if (verdict.daysLeft !== null && verdict.daysLeft < 0) return { main: formatLabel(T.verdictOverdueMain, { days: -verdict.daysLeft }), sub: join(numbers, late, ai) };
  if (verdict.gap !== null && verdict.gap >= BEHIND_THRESHOLD && progress !== null && elapsed !== null) {
    return { main: formatLabel(T.verdictBehindMain, { elapsed, progress }), sub: join(formatLabel(T.verdictBehindSub, { gap: verdict.gap }), late, ai) };
  }
  if (lateCount) return { main: formatLabel(T.verdictLateMain, { count: lateCount }), sub: join(numbers, ai) };
  if (verdict.aiDelayDays !== null) return { main: formatLabel(T.verdictAiDelayMain, { days: fmt(verdict.aiDelayDays) }), sub: numbers };
  return { main: T.verdictOnTrackMain, sub: numbers || T.verdictNoLate };
};

/**
 * 프로젝트 상태: 판정(정상·주의·위험·준비 중)을 큰 글자로 먼저 보이고, 근거 숫자 4개(진척률·기간 경과·지연 업무·종료까지)를 나란히,
 * 주관 부서·PM·기간·인원·코드는 맨 아래 한 줄로 작게 둔다. 프로젝트 설명은 접어 둔다.
 * AI 리스크를 이 카드에 합친다(2026-12-18, SCRUM-155): 판정에 AI 종료 지연을 반영하고, 지연 업무 칸에 지연 위험 건수,
 * 종료 칸에 지연 예상(늦을 때만), 숫자 아래 한 줄에 분석 기준일·점수·진행 부진·과부하를 둔다. 오늘 기준 값과 섞이지 않게 'AI'를 붙인다.
 * 그 아래에 미해결 이슈·4주 추이 한 줄(issueLine)을 둔다(맨 아래 이슈 카드를 합침).
 */
export default function OverviewHeader({ project, users, progress, lateCount, taskCount, today, risk, onRetryRisk, issueLine }: Props) {
  const [codeCopied, setCodeCopied] = useState(false);
  const pm = users.find((u) => u.id === project.pmId);
  const elapsed = elapsedPercent(project.startDate, project.endDate, today);
  const done = project.status === "done";
  const aiSummary = risk.phase === "ready" ? risk.data?.summary ?? null : null;
  const aiDelayDays = aiSummary && aiSummary.projectDelayDays > 0 ? aiSummary.projectDelayDays : null;
  const verdict = projectVerdict({ progress, startDate: project.startDate, endDate: project.endDate, lateCount, taskCount, aiDelayDays, done, today });
  const style = VERDICT_STYLE[verdict.level];
  const lines = verdictLines(verdict, progress, elapsed, lateCount);
  const { daysLeft } = verdict;
  const overdue = daysLeft !== null && daysLeft < 0 && !done;
  const depts = projectDepts(project);

  const copyProjectCode = async () => {
    try {
      await navigator.clipboard.writeText(project.code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1600);
    } catch {
      setCodeCopied(false);
    }
  };

  return (
    <section className="card px-5 py-4 md:px-6 md:py-5" aria-label={project.name}>
      <div className="flex items-start gap-3">
        <i className={`${style.icon} mt-0.5 text-[26px] leading-none`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 id="overview-status" className="flex items-center gap-1 text-[12px] font-medium text-foreground-500">
            {T.statusTitle}
            <InfoTip label={T.verdictTipLabel} text={T.verdictTip} />
          </h3>
          <p className="mt-0.5 text-[17px] font-semibold leading-7 text-foreground-950 [word-break:keep-all]">
            <span className={`mr-2 ${style.word}`}>{style.label}</span>
            {lines.main}
          </p>
          {lines.sub && <p className="mt-0.5 text-[13.5px] text-foreground-600 [word-break:keep-all]">{lines.sub}</p>}
        </div>
        <span className="shrink-0 text-[12px] text-foreground-500">{formatLabel(T.baseDate, { date: formatDate(today) })}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={
            <span className="flex items-center gap-1">
              {T.progress}
              <InfoTip label={T.progressTipLabel} text={T.progressTip} />
            </span>
          }
          value={progress === null ? "-" : `${progress}%`}
        >
          <ProgressBar value={progress} size="md" color="bg-primary-500" className="mt-2" />
        </Stat>
        <Stat label={T.elapsedLabel} value={elapsed === null ? "-" : `${elapsed}%`}>
          {elapsed === null ? <span className="mt-1.5 block text-[12px] text-foreground-500">{T.noPeriod}</span> : <ProgressBar value={elapsed} size="md" color="bg-foreground-400" className="mt-2" />}
        </Stat>
        <Stat label={T.lateCount} value={lateCount === null ? "-" : formatLabel(T.countValue, { count: lateCount })} tone={lateCount ? "text-rose-600" : undefined}>
          {aiSummary && aiSummary.delayRisk > 0 ? (
            <span className="mt-1.5 block text-[12px] font-medium text-amber-700">{formatLabel(T.aiLateRisk, { count: aiSummary.delayRisk })}</span>
          ) : (
            <span className="mt-1.5 block text-[12px] text-foreground-500">{T.lateCountSub}</span>
          )}
        </Stat>
        <Stat
          label={T.untilEnd}
          value={daysLeft === null || done ? "-" : overdue ? formatLabel(T.overdueEnd, { days: -daysLeft }) : formatLabel(T.remaining, { days: daysLeft })}
          tone={overdue ? "text-rose-600" : undefined}
        >
          <span className="mt-1.5 block text-[12px] text-foreground-500">{formatLabel(T.endOn, { date: formatDate(project.endDate) })}</span>
          {aiDelayDays !== null && !done && <span className="mt-0.5 block text-[12px] font-medium text-rose-600">{formatLabel(T.aiEndDelay, { days: fmt(aiDelayDays) })}</span>}
        </Stat>
      </dl>

      <AiLine projectId={project.id} risk={risk} onRetry={onRetryRisk} />
      {issueLine}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-background-200 pt-3 text-[13px] text-foreground-700">
        <Meta label={T.dept}>{depts.length > 0 ? depts.join(", ") : "-"}</Meta>
        <Meta label="PM">
          <span className="inline-flex items-center gap-1.5">
            {pm && <Avatar name={pm.name} size="xs" />}
            {pm?.name || T.unassigned}
          </span>
        </Meta>
        <Meta label={T.period}>
          {formatDate(project.startDate)} ~ {formatDate(project.endDate)}
        </Meta>
        <Meta label={T.members}>{formatLabel(T.membersValue, { count: project.members.length })}</Meta>
        {project.visibility === "members" && <span className="rounded bg-background-100 px-1.5 py-0.5 text-[12px] text-foreground-600">{T.membersOnly}</span>}
        <span className="ml-auto flex items-center gap-1 text-[12px] text-foreground-500">
          <span className="font-mono">{project.code}</span>
          <button
            type="button"
            onClick={copyProjectCode}
            aria-label={BUTTON_TEXT.copyProjectCode}
            title={codeCopied ? BUTTON_TEXT.copiedDone : BUTTON_TEXT.copyProjectCode}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded hover:bg-background-100 hover:text-primary-600"
          >
            <i className={codeCopied ? "ri-check-line text-emerald-600" : "ri-file-copy-line"} aria-hidden="true" />
          </button>
        </span>
      </div>

      {project.description.trim() && (
        <details className="group mt-2">
          <summary className="inline-flex min-h-[24px] cursor-pointer list-none items-center gap-1 text-[12.5px] font-medium text-foreground-600 hover:text-primary-600 [&::-webkit-details-marker]:hidden">
            <i className="ri-arrow-right-s-line transition-transform group-open:rotate-90" aria-hidden="true" />
            {T.descriptionToggle}
          </summary>
          <p className="mt-1.5 text-[13.5px] leading-6 text-foreground-700 [overflow-wrap:anywhere] [word-break:keep-all]">{project.description}</p>
        </details>
      )}
    </section>
  );
}

function Stat({ label, value, tone, children }: { label: ReactNode; value: string; tone?: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg bg-background-100/70 px-4 py-3">
      <dt className="text-[12.5px] text-foreground-600">{label}</dt>
      <dd>
        <span className={`mt-1 block text-[22px] font-semibold leading-tight tabular-nums ${tone ?? "text-foreground-950"}`}>{value}</span>
        {children}
      </dd>
    </div>
  );
}

/**
 * 숫자 아래 AI 리스크 한 줄. 분석 기준일을 꼭 붙여 오늘 기준 숫자와 구분한다.
 * 분석 전·권한 없음·불러오는 중·실패는 0이나 '정상'으로 보이지 않게 글로 알린다.
 */
function AiLine({ projectId, risk, onRetry }: { projectId: string; risk: SectionState<RiskScore | null>; onRetry: () => void }) {
  if (risk.phase === "off") return null;
  const open = (label: string) => (
    <Link to={`/projects/${projectId}/risk`} className="ml-auto inline-flex min-h-[24px] shrink-0 items-center text-[12.5px] font-medium text-primary-600 hover:underline">
      {label}
      <i className="ri-arrow-right-s-line" aria-hidden="true" />
    </Link>
  );
  const body = (): ReactNode => {
    if (risk.phase === "loading") return <span role="status" className="text-foreground-500">{T.aiLineLoading}</span>;
    if (risk.phase === "forbidden") return <span className="text-foreground-500">{T.aiLineForbidden}</span>;
    if (risk.phase === "error") {
      return (
        <>
          <span className="text-rose-600">{risk.message}</span>
          <button type="button" className="btn-ghost min-h-[24px] px-2 py-0.5 text-[12.5px]" onClick={onRetry}>
            {T.retry}
          </button>
        </>
      );
    }
    const score = risk.data;
    if (!score || !score.summary) return <><span className="text-foreground-500">{T.aiLineNotAnalyzed}</span>{open(T.aiLineOpenScreen)}</>;
    return <><span className="text-foreground-700">{aiParts(score, score.summary).join(" · ")}</span>{open(T.aiLineOpen)}</>;
  };
  return (
    <div role="group" aria-label={T.aiLineLabel} className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-background-100/70 px-4 py-2 text-[13px]">
      <i className="ri-sparkling-2-line text-primary-600" aria-hidden="true" />
      {body()}
    </div>
  );
}

const aiParts = (score: RiskScore, summary: RiskSummary): string[] =>
  [
    formatLabel(T.aiLineBase, { date: formatShort(score.baseDate) }),
    score.riskScore === null ? T.aiLineNotScored : formatLabel(T.aiLineScore, { value: fmt(score.riskScore) }),
    summary.progressBehind > 0 ? formatLabel(T.aiLineBehind, { count: summary.progressBehind }) : null,
    summary.overloadedCount === null ? null : summary.overloadedCount > 0 ? formatLabel(T.aiLineOverloaded, { count: summary.overloadedCount }) : T.aiLineNoOverload,
  ].filter((part): part is string => part !== null);

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-[12px] text-foreground-500">{label}</span>
      <span className="font-medium text-foreground-900">{children}</span>
    </span>
  );
}
