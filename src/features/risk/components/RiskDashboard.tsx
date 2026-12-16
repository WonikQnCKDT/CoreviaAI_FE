import { useMemo, useState, type ReactNode } from "react";
import { confirmRiskBaseline, fetchRiskBaseline, type RiskScore } from "@/features/risk/api/riskScoreApi";
import RiskDelayTab from "@/features/risk/components/RiskDelayTab";
import RiskGuideDialog, { type RiskGuide } from "@/features/risk/components/RiskGuideDialog";
import RiskImpactTab from "@/features/risk/components/RiskImpactTab";
import RiskOverloadTab from "@/features/risk/components/RiskOverloadTab";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import RiskSimulationDialog, { type SimulationOutcome } from "@/features/risk/components/RiskSimulationDialog";
import RiskSummaryTab from "@/features/risk/components/RiskSummaryTab";
import { useOverloadPreview, useRiskDashboardData, type RiskDashboardData } from "@/features/risk/hooks/useRiskDashboardData";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { assigneeOptions, filterRows, hasImpact, isDelaySignal, milestoneOutlook, priorityRows, scoreDelta, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, formatShort } from "@/utils/date";

type Tab = "summary" | "delay" | "overload" | "impact";

/** 분석 기간 기본값: 기준일 다음 날부터 1주(서버가 그 안의 영업일만 센다) */
const PERIOD_DAYS = 7;
const MAX_PERIOD_DAYS = 90;
const isPeriodValid = (p: { start: string; end: string }) => Boolean(p.start && p.end) && p.start <= p.end && (Date.parse(p.end) - Date.parse(p.start)) / 86_400_000 + 1 <= MAX_PERIOD_DAYS;

const failureText = (failure: ApiFailure) => {
  if (failure.kind === "http" && failure.status === 404) return T.notFoundApi;
  if (failure.kind === "http" && failure.status === 403) return T.forbidden;
  return T.loadFailed;
};

interface Props {
  projectId: number;
  /** 내부 PM 여부(세부 점수·과부하·시뮬레이션·기준 계획). 최종 권한은 서버가 판정한다 */
  isPm: boolean;
  /** 기준일을 모를 때(점수 없음) 기간 기본값의 출발점 */
  today: string;
}

/**
 * AI 리스크 분석(Confluence 10·10-1, SCRUM-89, FR-AIR-01·03·04·06~09).
 * 종합·지연·과부하·영향도 네 카드. 필터·리포트(인쇄)는 화면에서만 처리하고, 점수·판정·대응 효과는 서버 값만 보여 준다.
 */
export default function RiskDashboard({ projectId, isPm, today }: Props) {
  const { state, reload } = useRiskDashboardData(projectId);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-title font-semibold text-fg-strong">{T.title}</h2>
          <p className="mt-0.5 text-label text-fg-muted">{T.description}</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button type="button" className="btn-outline" onClick={reload} disabled={state.phase === "loading"}>
            <i className="ri-history-line" aria-hidden="true" /> {T.refresh}
          </button>
          <button type="button" className="btn-primary" onClick={() => window.print()} disabled={state.phase !== "ready" || state.data.score === null}>
            <i className="ri-download-2-line" aria-hidden="true" /> {T.download}
          </button>
        </div>
      </div>
      {state.phase === "loading" && (
        <p role="status" className="card px-5 py-6 text-label text-fg-muted">
          {T.loading}
        </p>
      )}
      {state.phase === "error" && (
        <div className="card space-y-2 px-5 py-6">
          <p role="alert" className="text-label text-danger">
            {failureText(state.failure)}
          </p>
          <button type="button" className="btn-outline py-1 text-label" onClick={reload}>
            {T.retry}
          </button>
        </div>
      )}
      {state.phase === "ready" &&
        (state.data.score === null || state.data.score.riskScore === null ? (
          <NoScore projectId={projectId} isPm={isPm} />
        ) : (
          <Ready key={state.data.score.snapshotId} projectId={projectId} isPm={isPm} today={today} score={state.data.score} data={state.data} />
        ))}
    </div>
  );
}

/** 점수 미산정(기준 계획 없음 등). 0점과 구분해 안내하고, PM은 기준 계획을 확정할 수 있다 */
function NoScore({ projectId, isPm }: { projectId: number; isPm: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const current = await fetchRiskBaseline({ projectId });
    const result = current.ok === true ? await confirmRiskBaseline({ projectId, expectedVersion: current.data.version }) : current;
    setBusy(false);
    if (result.ok === true) return setNotice({ tone: "success", text: formatLabel(T.baselineConfirmed, { version: `V${result.data.version}` }) });
    const conflict = result.failure.kind === "http" && result.failure.status === 409;
    setNotice({ tone: "danger", text: conflict ? T.baselineConflict : T.baselineFailed });
  };
  return (
    <section className="card px-5 py-6" aria-label={T.noScoreTitle}>
      <h3 className="text-body font-semibold text-fg-strong">{T.noScoreTitle}</h3>
      <p className="mt-1 text-label text-fg-muted">{T.noScoreBody}</p>
      {isPm ? (
        <button type="button" className="btn-primary mt-3" onClick={confirm} disabled={busy}>
          {T.confirmBaseline}
        </button>
      ) : (
        <p className="mt-3 text-caption text-fg-muted">{T.baselinePmOnly}</p>
      )}
      {notice && (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={`mt-3 rounded-lg border px-3 py-2 text-label ${TONE[notice.tone]}`}>
          {notice.text}
        </p>
      )}
    </section>
  );
}

function Ready({ projectId, isPm, today, score, data }: { projectId: number; isPm: boolean; today: string; score: RiskScore; data: RiskDashboardData }) {
  const [tab, setTab] = useState<Tab>("summary");
  const [assigneeId, setAssigneeId] = useState<number | null>(null);
  const [taskId, setTaskId] = useState<number | null>(null);
  const [guide, setGuide] = useState<RiskGuide | null>(null);
  const [simOpen, setSimOpen] = useState(false);
  const [outcome, setOutcome] = useState<SimulationOutcome | null>(null);
  const base = score.baseDate || today;
  const [period, setPeriod] = useState({ start: addDays(base, 1), end: addDays(base, PERIOD_DAYS) });
  const periodValid = isPeriodValid(period);
  const preview = useOverloadPreview(projectId, isPm && periodValid, period);

  const rows = useMemo(() => filterRows(data.rows, assigneeId, taskId), [data.rows, assigneeId, taskId]);
  const priorities = useMemo(() => priorityRows(rows), [rows]);
  const milestones = useMemo(() => milestoneOutlook(data.milestones, data.rows, data.leafIds), [data]);
  const people = useMemo(() => assigneeOptions(data.rows), [data.rows]);
  const taskOptions = useMemo(() => [...data.rows].sort((a, b) => a.name.localeCompare(b.name, "ko") || a.taskId - b.taskId), [data.rows]);
  const delta = scoreDelta(data.history);
  const overloaded = score.summary?.overloadedCount ?? null;

  const tabs: { id: Tab; label: string; icon: string; badge: string | null }[] = [
    { id: "summary", label: T.tabSummary, icon: "ri-dashboard-line", badge: null },
    { id: "delay", label: T.tabDelay, icon: "ri-time-line", badge: formatLabel(T.tabCount, { count: rows.filter(isDelaySignal).length }) },
    { id: "overload", label: T.tabOverload, icon: "ri-team-line", badge: overloaded === null ? T.tabRestricted : formatLabel(T.tabPeople, { count: overloaded }) },
    { id: "impact", label: T.tabImpact, icon: "ri-node-tree", badge: formatLabel(T.tabCount, { count: rows.filter(hasImpact).length }) },
  ];

  const openTask = (row: RiskTaskRow) => {
    setTaskId(row.taskId);
    setTab(isDelaySignal(row) ? "delay" : "impact");
  };

  const effect: ReactNode = !isPm ? (
    <p className="text-label text-fg-muted">{T.effectPmOnly}</p>
  ) : outcome ? (
    <Effect outcome={outcome} />
  ) : (
    <p className="rounded-lg bg-surface-subtle px-4 py-6 text-center text-label text-fg-muted">{T.effectEmpty}</p>
  );

  return (
    <>
      <div role="tablist" aria-label={T.title} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`risk-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="risk-tab-panel"
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-body font-semibold ${tab === t.id ? "border-line-focus bg-action-soft text-fg-selected" : "border-line bg-surface text-fg hover:bg-surface-hover"}`}
          >
            <i className={`${t.icon} text-lg`} aria-hidden="true" />
            <span className="flex-1">{t.label}</span>
            {t.badge && <span className="rounded-md bg-surface-subtle px-2 py-0.5 text-caption text-fg-muted">{t.badge}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap gap-2">
          <select aria-label={T.filterAssignee} className="field w-auto" value={assigneeId ?? ""} onChange={(e) => setAssigneeId(e.target.value === "" ? null : Number(e.target.value))}>
            <option value="">{T.allAssignees}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select aria-label={T.filterTask} className="field w-auto" value={taskId ?? ""} onChange={(e) => setTaskId(e.target.value === "" ? null : Number(e.target.value))}>
            <option value="">{T.allTasks}</option>
            {taskOptions.map((r) => (
              <option key={r.taskId} value={r.taskId}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <p className="text-caption text-fg-muted">{formatLabel(T.meta, { date: formatShort(score.baseDate), version: score.scoreBasis?.planVersion || "-" })}</p>
      </div>

      <div id="risk-tab-panel" role="tabpanel" aria-labelledby={`risk-tab-${tab}`}>
        {tab === "summary" && (
          <RiskSummaryTab
            score={score}
            delta={delta}
            history={data.history}
            historyFailed={data.historyFailed}
            priorities={priorities}
            canSimulate={isPm && periodValid}
            effect={effect}
            onCriteria={() => setGuide("criteria")}
            onOpenTask={openTask}
            onSimulate={() => setSimOpen(true)}
          />
        )}
        {tab === "delay" && <RiskDelayTab rows={rows} onDictionary={() => setGuide("dictionary")} onProcess={() => setGuide("process")} />}
        {tab === "overload" && <RiskOverloadTab isPm={isPm} state={preview.state} period={period} periodValid={periodValid} rows={data.rows} assigneeId={assigneeId} onPeriod={setPeriod} onRetry={preview.retry} />}
        {tab === "impact" && <RiskImpactTab summary={score.summary} rows={rows} milestones={milestones} milestonesFailed={data.milestonesFailed} />}
      </div>

      <RiskGuideDialog guide={guide} onClose={() => setGuide(null)} />
      {isPm && (
        <RiskSimulationDialog
          open={simOpen}
          projectId={projectId}
          period={period}
          targets={priorityRows(data.rows)}
          people={people}
          onClose={() => setSimOpen(false)}
          onDone={(next) => {
            setOutcome(next);
            setSimOpen(false);
          }}
        />
      )}
    </>
  );
}

function Effect({ outcome }: { outcome: SimulationOutcome }) {
  const { before, after, displayRiskReduction: reduction } = outcome.result;
  const scoreText = (v: number | null) => (v === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(v) }));
  const change = reduction > 0 ? formatLabel(T.reduction, { value: fmt(reduction) }) : reduction < 0 ? formatLabel(T.increase, { value: fmt(-reduction) }) : T.noChange;
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.currentScore}</p>
          <p className="mt-1 text-heading font-semibold text-fg-strong">{scoreText(before.riskScore)}</p>
        </div>
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.afterScore}</p>
          <p className="mt-1 text-heading font-semibold text-fg-selected">{scoreText(after.riskScore)}</p>
          <p className="text-caption text-fg-muted">{change}</p>
        </div>
        <div className="rounded-lg bg-surface-subtle px-4 py-3">
          <p className="text-caption text-fg-muted">{T.expectedEnd}</p>
          <p className="mt-1 text-heading font-semibold text-fg-strong">
            {formatShort(before.projectExpectedEnd)} → {formatShort(after.projectExpectedEnd)}
          </p>
        </div>
      </div>
      <ul className="space-y-1">
        {outcome.assumptions.map((a) => (
          <li key={a} className="rounded-lg bg-surface-subtle px-3 py-2 text-label text-fg">
            {a}
          </li>
        ))}
      </ul>
      <p className="text-caption text-fg-muted">{T.assumptionNote}</p>
    </div>
  );
}
