import { ProcessingSteps, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { useEffect, useId, useRef, useState } from "react";
import { createRiskPdf, fetchRiskPeriod, type NoteReport, type RiskPeriod } from "@/features/report/api/noteReportApi";
import { REPORT_GEN_TEXT as G, REPORT_RISK_TEXT as T } from "@/features/report/i18n/ko";
import { commonFailureText, formatDay, isHttp, isIsoDate, shiftDays } from "@/features/report/utils/reportRules";
import { runManualAnalysis } from "@/features/risk/api/riskScoreApi";
import { TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * AI 리스크 분석 보고서(명세 11-1). 기준일·시작일은 서버가 정하고(오늘·다음 영업일), 사용자는 종료일만 고른다.
 * 보고서 생성 = 기간 확인(risk-period) → 수동 분석(risk-analyses) → PDF 저장(risk-pdf). 같은 분석으로 다시 저장하면
 * 새 보고서가 생기므로 진행 중에는 버튼을 막는다. 실패하면 목록을 확인하도록 안내한다(통신 실패 때도 저장됐을 수 있음).
 */

const MAX_DAYS = 90;
type Period = { status: "loading" } | { status: "error"; failure: ApiFailure } | { status: "ready"; period: RiskPeriod };
type Step = "period" | "analyze" | "pdf";
const STEPS: readonly Step[] = ["period", "analyze", "pdf"];

interface Props {
  projectId: number;
  projectEnd: string | null;
  blockedReason: string | null;
  onSaved: (report: NoteReport) => void;
  onShowSaved: () => void;
}

const riskFailureText = (failure: ApiFailure) => {
  if (isHttp(failure, 400)) return formatLabel(T.invalidPeriod, { max: MAX_DAYS });
  if (isHttp(failure, 403, "PROJECT_PM_ONLY")) return T.pmOnly;
  if (isHttp(failure, 404, "RISK_SNAPSHOT_NOT_FOUND")) return T.snapshotMissing;
  if (failure.kind === "http" && failure.status < 500 && failure.code !== "PROJECT_ARCHIVED_READ_ONLY") return T.failed;
  return commonFailureText(failure);
};

export default function RiskReportGenerator({ projectId, projectEnd, blockedReason, onSaved, onShowSaved }: Props) {
  const ids = { asOf: useId(), start: useId(), end: useId() };
  const [period, setPeriod] = useState<Period>({ status: "loading" });
  const [end, setEnd] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step | null>(null);
  const [notice, setNotice] = useState<{ tone: "danger" | "success"; text: string } | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setPeriod({ status: "loading" });
    fetchRiskPeriod({ projectId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) return setPeriod({ status: "error", failure: result.failure });
      setPeriod({ status: "ready", period: result.data });
      setEnd(result.data.end);
    });
    return () => controller.abort();
  }, [projectId, attempt]);

  useEffect(() => () => running.current?.abort(), []);

  const ready = period.status === "ready" ? period.period : null;
  const maxEnd = ready ? [shiftDays(ready.start, MAX_DAYS - 1), projectEnd && projectEnd >= ready.start ? projectEnd : null].filter((v): v is string => Boolean(v)).sort()[0] : undefined;

  const generate = async () => {
    if (!ready || running.current || blockedReason) return;
    if (!isIsoDate(end) || end < ready.start || (maxEnd && end > maxEnd)) return setNotice({ tone: "danger", text: formatLabel(T.invalidPeriod, { max: MAX_DAYS }) });
    const controller = new AbortController();
    running.current = controller;
    setNotice(null);
    const stop = (failure: ApiFailure) => {
      running.current = null;
      setStep(null);
      if (!controller.signal.aborted) setNotice({ tone: "danger", text: riskFailureText(failure) });
    };
    setStep("period");
    const checked = await fetchRiskPeriod({ projectId, end, signal: controller.signal });
    if (checked.ok === false) return stop(checked.failure);
    setStep("analyze");
    const analysis = await runManualAnalysis({ projectId, startDate: checked.data.start, endDate: checked.data.end, signal: controller.signal });
    if (analysis.ok === false) return stop(analysis.failure);
    if (!analysis.data) return stop({ kind: "http", status: 500, code: null, message: null });
    setStep("pdf");
    const title = formatLabel(T.defaultTitle, { start: formatDay(checked.data.start), end: formatDay(checked.data.end) });
    const saved = await createRiskPdf({ projectId, snapshotId: analysis.data.snapshotId, title, signal: controller.signal });
    if (saved.ok === false) return stop(saved.failure);
    running.current = null;
    setStep(null);
    setNotice({ tone: "success", text: T.created });
    onSaved(saved.data);
  };

  return (
    <div className="card px-5 py-4">
      {period.status === "loading" && (
        <p role="status" className="py-6 text-center text-[12px] text-foreground-500">
          {T.periodLoading}
        </p>
      )}
      {period.status === "error" && (
        <div className="space-y-2">
          <p role="alert" className={`rounded-lg border px-3 py-2 text-[12px] ${TONE.danger}`}>
            {T.periodFailed} {commonFailureText(period.failure)}
          </p>
          <button type="button" className="btn-outline py-1 text-[12px]" onClick={() => setAttempt((n) => n + 1)}>
            <i className="ri-refresh-line" aria-hidden="true" /> {G.retry}
          </button>
        </div>
      )}
      {ready && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label htmlFor={ids.asOf} className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{T.asOf}</span>
              <input id={ids.asOf} type="date" className="field w-auto bg-background-200 text-[12.5px]" value={ready.asOf} readOnly />
            </label>
            <label htmlFor={ids.start} className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{T.start}</span>
              <input id={ids.start} type="date" className="field w-auto bg-background-200 text-[12.5px]" value={ready.start} readOnly />
            </label>
            <label htmlFor={ids.end} className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{T.end}</span>
              <input id={ids.end} type="date" className="field w-auto text-[12.5px]" value={end} min={ready.start} max={maxEnd} onChange={(e) => setEnd(e.target.value)} disabled={Boolean(step)} />
            </label>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => void generate()} disabled={Boolean(blockedReason) || Boolean(step)} aria-busy={Boolean(step)}>
                {step ? <ProcessingSpinner /> : <i className="ri-file-chart-line" aria-hidden="true" />} {step ? T.generating : T.generate}
              </button>
              <button type="button" className="btn-outline" onClick={onShowSaved}>
                {T.showSaved}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-foreground-500">{projectEnd ? formatLabel(T.help, { projectEnd: formatDay(projectEnd), max: MAX_DAYS }) : formatLabel(T.helpNoEnd, { max: MAX_DAYS })}</p>
        </>
      )}
      {step && (
        <div className="mt-3"><ProcessingSteps title={P.riskReportTitle} description={P.riskReportHint} steps={[T.stepPeriod, T.stepAnalyze, T.stepPdf]} activeIndex={STEPS.indexOf(step)} /></div>
      )}
      {blockedReason && <p className={`mt-3 rounded-lg border px-3 py-2 text-[12px] ${TONE.neutral}`}>{blockedReason}</p>}
      {notice && (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={`mt-3 rounded-lg border px-3 py-2 text-[12px] ${TONE[notice.tone]}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
