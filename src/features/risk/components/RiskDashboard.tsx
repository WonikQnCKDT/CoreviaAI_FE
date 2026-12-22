import { ProcessingStatus, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { requestRiskAnalysis, fetchRiskScore, runSimulation, type SimulationChange, type RiskScore } from "@/features/risk/api/riskScoreApi";
import { Empty } from "@/features/risk/components/RiskParts";
import RiskDelayTab from "@/features/risk/components/RiskDelayTab";
import RiskEffect from "@/features/risk/components/RiskEffect";
import RiskReportPreview from "@/features/risk/components/RiskReportPreview";
import RiskGuideDialog, { type RiskGuide } from "@/features/risk/components/RiskGuideDialog";
import RiskImpactTab from "@/features/risk/components/RiskImpactTab";
import RiskOverloadTab from "@/features/risk/components/RiskOverloadTab";
import RiskRecommendations from "@/features/risk/components/RiskRecommendations";
import type { Recommendation } from "@/features/risk/api/riskActionApi";
import RiskResponsePanel from "@/features/risk/components/RiskResponsePanel";
import RiskScenarios from "@/features/risk/components/RiskScenarios";
import RiskSimulationDialog, { type SimulationOutcome } from "@/features/risk/components/RiskSimulationDialog";
import RiskSummaryTab from "@/features/risk/components/RiskSummaryTab";
import { useOverloadPreview, useRecommendations, useRiskDashboardData, type RiskDashboardData } from "@/features/risk/hooks/useRiskDashboardData";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { assigneeOptions, filterRows, hasImpact, isDelaySignal, milestoneOutlook, priorityRows, scoreDelta, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { formatAnalysisTime, TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { addDays } from "@/utils/date";

export type RiskTab = "summary" | "delay" | "overload" | "impact";

/** 분석 기간 기본값: 기준일 다음 날부터 1주(서버가 그 안의 영업일만 센다) */
const PERIOD_DAYS = 7;
const MAX_PERIOD_DAYS = 90;
const isPeriodValid = (p: { start: string; end: string }) => Boolean(p.start && p.end) && p.start <= p.end && (Date.parse(p.end) - Date.parse(p.start)) / 86_400_000 + 1 <= MAX_PERIOD_DAYS;

const failureText = (failure: ApiFailure) => {
  if (failure.kind === "timeout") return T.requestTimeout;
  if (failure.kind === "http" && failure.status === 404) return T.notFoundApi;
  if (failure.kind === "http" && failure.status === 403) return T.forbidden;
  return T.loadFailed;
};

/** 다른 화면(내 업무 판정 배지 등)에서 특정 탭·업무·분석을 열 때 */
export interface RiskFocus {
  tab?: RiskTab;
  taskId?: number;
  snapshotId?: number;
}

interface Props {
  projectId: number;
  /** 프로젝트 PM: 공식 분석 요청·수동 분석(기간 지정)·시나리오 저장 */
  isPm: boolean;
  /** 리스크 상세 열람(공개 범위 안 내부 사용자): 세부 점수·업무 상세·과부하·시뮬레이션·추천·AI 대응안·시나리오 조회·리포트. 최종 권한은 서버가 판정한다 */
  canViewDetail: boolean;
  /** 기준일을 모를 때(점수 없음) 기간 기본값의 출발점 */
  today: string;
  focus?: RiskFocus;
}

/**
 * AI 리스크 분석(Confluence 10·10-1, SCRUM-89, FR-AIR-01·03·04·06~09).
 * 종합·지연·과부하·영향도 네 카드. 필터는 화면에서만 처리하고, 점수·판정·대응 효과는 서버 값만 보여 준다.
 */
export default function RiskDashboard({ projectId, isPm, canViewDetail, today, focus }: Props) {
  const { state, reload } = useRiskDashboardData(projectId, focus?.snapshotId);
  /** 서버 PDF 리포트(10-1 GET risk-report)를 지금 보고 있는 분석 기준으로 미리 본 뒤 내려받는다 */
  const [previewOpen, setPreviewOpen] = useState(false);
  const score = state.phase === "ready" ? state.data.score : null;

  const actions = (
    <>
          <button type="button" className="btn-outline" onClick={reload} disabled={state.phase === "loading"}>
            <i className="ri-history-line" aria-hidden="true" /> {T.refresh}
          </button>
          {canViewDetail && (
            <button type="button" className="btn-outline" onClick={() => setPreviewOpen(true)} disabled={!score || score.riskScore === null}>
              <i className="ri-file-pdf-2-line" aria-hidden="true" /> {T.preview}
            </button>
          )}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-title font-semibold text-fg-strong">{T.title}</h2>
          <p className="mt-0.5 text-label text-fg-muted">{T.description}</p>
          {score?.calculatedAt && <p className="mt-1 text-caption text-fg-muted">{formatLabel(T.analysisTime, { time: formatAnalysisTime(score.calculatedAt, score.baseDate) })} · {formatLabel(T.analysisBusinessDate, { date: score.baseDate })}</p>}
        </div>
        <div className="ml-auto max-w-full print:hidden">
          {isPm && state.phase === "ready" && focus?.snapshotId === undefined ? (
            <RequestAnalysis
              key={projectId}
              projectId={projectId}
              previousId={score?.snapshotId}
              onReady={reload}
            >
              {actions}
            </RequestAnalysis>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {actions}
            </div>
          )}
        </div>
      </div>
      {previewOpen && score && <RiskReportPreview projectId={projectId} snapshotId={score.snapshotId} baseDate={score.baseDate} onClose={() => setPreviewOpen(false)} />}
      {state.phase === "loading" && (
        <ProcessingStatus title={T.loading} />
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
          <NoScore isPm={isPm} />
        ) : (
          <Ready key={state.data.score.snapshotId} projectId={projectId} isPm={isPm} canViewDetail={canViewDetail} today={today} score={state.data.score} data={state.data} focus={focus} />
        ))}
    </div>
  );
}

/** PM의 명시적 요청 → 공식 분석 대기열 → 새로운 저장 결과만 완료로 처리한다. */
function RequestAnalysis({ projectId, previousId, onReady, children }: { projectId: number; previousId?: number; onReady: () => void; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => {
    controller.current?.abort();
    clearTimeout(timer.current);
  }, []);

  const request = async () => {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setNotice(null);
    const finish = (text?: string, error = false) => {
      if (current.signal.aborted) return;
      controller.current = null;
      setBusy(false);
      if (text) setNotice({ error, text });
      else {
        setNotice(null);
        onReady();
      }
    };
    const accepted = await requestRiskAnalysis({ projectId, signal: current.signal });
    if (current.signal.aborted) return;
    if (accepted.ok !== true) return finish(failureText(accepted.failure), true);
    const since = Date.parse(accepted.data.requestedAt);
    if (!Number.isFinite(since) || accepted.data.baselineVersion < 1) return finish(T.analysisRequestFailed, true);
    setNotice({ error: false, text: T.analysisQueued });
    const deadline = Date.now() + 120_000;
    const check = async () => {
      if (Date.now() >= deadline) return finish(T.analysisWaitExpired);
      const result = await fetchRiskScore({ projectId, includeTasks: false, signal: current.signal });
      if (current.signal.aborted) return;
      if (result.ok !== true && result.failure.kind === "http" && result.failure.status === 403) return finish(T.forbidden, true);
      const data = result.ok ? result.data : null;
      if (data && data.snapshotId !== previousId && data.riskScore !== null &&
          data.scoreBasis?.planVersion === `V${accepted.data.baselineVersion}` &&
          Date.parse(data.calculatedAt) >= since) return finish();
      timer.current = setTimeout(check, 5_000);
    };
    timer.current = setTimeout(check, 2_000);
  };

  return (
    <div className="flex max-w-full flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          className="btn-primary min-w-[164px] justify-center"
          onClick={request}
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? <ProcessingSpinner /> : <i className="ri-refresh-line" aria-hidden="true" />}
          {busy ? T.analysisRunning : T.analysisRequest}
        </button>
        {children}
      </div>
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={`w-0 min-w-full break-words text-right text-caption ${
            notice.error ? "text-danger" : "text-fg-muted"
          }`}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}

/** 아직 산정되지 않은 점수는 0점으로 표현하지 않는다. */
function NoScore({ isPm }: { isPm: boolean }) {
  return (
    <section className="card px-5 py-6" aria-label={T.noScoreTitle}>
      <h3 className="text-body font-semibold text-fg-strong">{T.noScoreTitle}</h3>
      <div className="mt-3"><Empty text={isPm ? T.analysisFirstHint : T.analysisPmHint} /></div>
    </section>
  );
}

interface ReadyProps {
  projectId: number;
  isPm: boolean;
  canViewDetail: boolean;
  today: string;
  score: RiskScore;
  data: RiskDashboardData;
  focus?: RiskFocus;
}

function Ready({ projectId, isPm, canViewDetail, today, score, data, focus }: ReadyProps) {
  // 다른 화면에서 업무를 지정해 열면 그 업무만 거르고 지정한 탭을 연다(목록에 없는 업무면 거르지 않는다)
  const focusTask = focus?.taskId !== undefined && data.rows.some((r) => r.taskId === focus.taskId) ? focus.taskId : null;
  const [tab, setTab] = useState<RiskTab>(focus?.tab ?? "summary");
  const [assigneeId, setAssigneeId] = useState<number | null>(null);
  const [taskId, setTaskId] = useState<number | null>(focusTask);
  const [guide, setGuide] = useState<RiskGuide | null>(null);
  const [simOpen, setSimOpen] = useState(false);
  const [outcome, setOutcome] = useState<SimulationOutcome | null>(null);
  const [scenarioSnapshot, setScenarioSnapshot] = useState(score.snapshotId);
  const [scenarioReload, setScenarioReload] = useState(0);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [recError, setRecError] = useState(false);
  const simController = useRef<AbortController | null>(null);
  useEffect(() => () => simController.current?.abort(), []);
  const base = score.baseDate || today;
  const [period, setPeriod] = useState({ start: addDays(base, 1), end: addDays(base, PERIOD_DAYS) });
  const periodValid = isPeriodValid(period);
  const preview = useOverloadPreview(projectId, canViewDetail && periodValid, period);
  const simulationAvailable = canViewDetail && score.simulationAvailable === true;
  const recommendations = useRecommendations(projectId, score.snapshotId, simulationAvailable);

  const rows = useMemo(() => filterRows(data.rows, assigneeId, taskId), [data.rows, assigneeId, taskId]);
  const priorities = useMemo(() => priorityRows(rows), [rows]);
  const milestones = useMemo(() => milestoneOutlook(data.milestones, data.rows, data.leafIds), [data]);
  const people = useMemo(() => assigneeOptions(data.rows), [data.rows]);
  const taskOptions = useMemo(() => [...data.rows].sort((a, b) => a.name.localeCompare(b.name, "ko") || a.taskId - b.taskId), [data.rows]);
  const delta = scoreDelta(data.history);
  const overloaded = score.summary?.overloadedCount ?? null;

  const tabs: { id: RiskTab; label: string; icon: string; badge: string | null }[] = [
    { id: "summary", label: T.tabSummary, icon: "ri-dashboard-line", badge: null },
    { id: "delay", label: T.tabDelay, icon: "ri-time-line", badge: formatLabel(T.tabCount, { count: rows.filter(isDelaySignal).length }) },
    { id: "overload", label: T.tabOverload, icon: "ri-team-line", badge: overloaded === null ? T.tabRestricted : formatLabel(T.tabPeople, { count: overloaded }) },
    { id: "impact", label: T.tabImpact, icon: "ri-node-tree", badge: formatLabel(T.tabCount, { count: rows.filter(hasImpact).length }) },
  ];

  const openTask = (row: RiskTaskRow) => {
    setTaskId(row.taskId);
    setTab(isDelaySignal(row) ? "delay" : "impact");
  };

  /** 정량 대안의 기존 가상 변경만 사용하고 실제 업무는 변경하지 않는다. */
  const simulateRecommendation = async (rec: Recommendation) => {
    if (!simulationAvailable || simController.current || rec.changes.length === 0 ||
        recommendations.state.phase !== "ready" || recommendations.state.data.snapshotId !== score.snapshotId) return;
    const current = new AbortController();
    simController.current = current;
    setSimulatingId(rec.candidateId);
    setRecError(false);
    const changes = rec.changes as SimulationChange[];
    const result = await runSimulation({ projectId, snapshotId: score.snapshotId, changes, signal: current.signal });
    if (current.signal.aborted) return;
    simController.current = null;
    setSimulatingId(null);
    if (result.ok !== true) return setRecError(true);
    setOutcome({ result: result.data, changes, assumptions: [rec.title] });
  };

  const expectedEffects: ReactNode = !canViewDetail ? null : simulationAvailable ? (
    <RiskRecommendations
      key={score.snapshotId}
      currentScore={score.riskScore}
      state={recommendations.state}
      onRetry={recommendations.retry}
      onSimulate={simulateRecommendation}
      simulatingId={simulatingId}
      simulationFailed={recError}
    />
  ) : (
    <section className="card px-5 py-4" aria-label={T.recTitle}>
      <h3 className="text-body font-semibold text-fg-strong">{T.recTitle}</h3>
      <div className="mt-3"><Empty text={T.analysisUnavailable} /></div>
    </section>
  );

  const effect: ReactNode = !canViewDetail ? (
    <p className="text-label text-fg-muted">{T.effectPmOnly}</p>
  ) : !simulationAvailable ? (
    <Empty text={T.analysisUnavailable} />
  ) : outcome ? (
    <RiskEffect
      key={`${outcome.result.snapshotId}-${outcome.assumptions.join("|")}`}
      projectId={projectId}
      outcome={outcome}
      canSave={isPm}
      onSaved={(snapshotId) => {
        setScenarioSnapshot(snapshotId);
        setScenarioReload((n) => n + 1);
      }}
    />
  ) : (
    <p className="rounded-lg bg-surface-subtle px-4 py-6 text-center text-label text-fg-muted">{T.effectEmpty}</p>
  );

  const insights: ReactNode = canViewDetail ? (
    <RiskResponsePanel key={score.snapshotId} projectId={projectId} snapshotId={score.snapshotId} rows={data.rows} />
  ) : (
    <p className="card px-5 py-4 text-label text-fg-muted">{T.detailOnly}</p>
  );

  return (
    <>
      {data.snapshotFallback && (
        <p role="status" className={`rounded-lg border px-3 py-2 text-label ${TONE.info}`}>
          {T.snapshotFallback}
        </p>
      )}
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
        {tab === "summary" ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline py-1 text-label" onClick={() => setGuide("dictionary")}>{T.delayDictionary}</button>
            <button type="button" className="btn-outline py-1 text-label" onClick={() => setGuide("process")}>{T.delayProcess}</button>
          </div>
        ) : null}
      </div>

      <div id="risk-tab-panel" role="tabpanel" aria-labelledby={`risk-tab-${tab}`}>
        {tab === "summary" && (
          <RiskSummaryTab
            score={score}
            delta={delta}
            history={data.history}
            historyFailed={data.historyFailed}
            priorities={priorities}
            canSimulate={simulationAvailable && simulatingId === null}
            expectedEffects={expectedEffects}
            insights={insights}
            effect={effect}
            scenarios={simulationAvailable ? <RiskScenarios key={`${scenarioSnapshot}-${scenarioReload}`} projectId={projectId} snapshotId={scenarioSnapshot} /> : null}
            onCriteria={() => setGuide("criteria")}
            onOpenTask={openTask}
            onSimulate={() => setSimOpen(true)}
          />
        )}
        {tab === "delay" && <RiskDelayTab rows={rows} />}
        {tab === "overload" && <RiskOverloadTab canView={canViewDetail} state={preview.state} period={period} periodValid={periodValid} rows={data.rows} assigneeId={assigneeId} onPeriod={setPeriod} onRetry={preview.retry} />}
        {tab === "impact" && <RiskImpactTab summary={score.summary} rows={rows} milestones={milestones} milestonesFailed={data.milestonesFailed} />}
      </div>

      <RiskGuideDialog guide={guide} onClose={() => setGuide(null)} />
      {simulationAvailable && (
        <RiskSimulationDialog
          open={simOpen}
          projectId={projectId}
          period={period}
          canAnalyze={isPm && periodValid && focus?.snapshotId === undefined}
          officialSnapshotId={score.snapshotId}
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
