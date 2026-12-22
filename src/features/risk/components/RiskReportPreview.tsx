import { ProcessingSteps } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import { downloadRiskReport } from "@/features/risk/api/riskActionApi";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { TONE } from "@/features/risk/utils/riskFormat";
import { saveBlob } from "@/features/file/utils/saveBlob";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * AI 리스크 리포트 미리보기 창(10-1 GET risk-report, SCRUM-89).
 * 서버 PDF를 한 번 받아 창 안에 보여 주고, 내려받기는 받아 둔 파일을 그대로 저장한다(서버를 다시 부르지 않음).
 * 보여 줄 주소는 형식을 application/pdf로 고정해 만든다(서버가 형식을 잘못 붙여도 HTML로 열리지 않게). 창을 닫으면 주소를 푼다.
 */

type State = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; blob: Blob; url: string };

const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.status === 403 ? T.detailOnly : T.downloadFailed);

export default function RiskReportPreview({ projectId, snapshotId, baseDate, onClose }: { projectId: number; snapshotId: number; baseDate: string; onClose: () => void }) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    setState({ phase: "loading" });
    downloadRiskReport({ projectId, snapshotId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok !== true) return setState({ phase: "error", failure: result.failure });
      url = URL.createObjectURL(result.data.slice(0, result.data.size, "application/pdf"));
      setState({ phase: "ready", blob: result.data, url });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [projectId, snapshotId, attempt]);

  const fileName = formatLabel(T.reportFileName, { project: projectId, date: baseDate });
  const ready = state.phase === "ready" ? state : null;

  return (
    <Modal
      open
      title={T.previewTitle}
      description={formatLabel(T.previewDescription, { date: baseDate })}
      onClose={onClose}
      width="max-w-5xl"
      footer={
        <>
          {ready && (
            <a className="btn-outline" href={ready.url} target="_blank" rel="noopener noreferrer">
              <i className="ri-external-link-line" aria-hidden="true" /> {T.previewOpenTab}
            </a>
          )}
          <button type="button" className="btn-primary" disabled={!ready} onClick={() => ready && saveBlob(ready.blob, fileName)}>
            <i className="ri-download-2-line" aria-hidden="true" /> {T.download}
          </button>
        </>
      }
    >
      {state.phase === "loading" && (
        <ProcessingSteps title={T.previewLoading} steps={[P.analysisSelected, P.pdfPreview, P.pdfReview]} activeIndex={1} />
      )}
      {state.phase === "error" && (
        <div className="space-y-2 py-6">
          <p role="alert" className={`rounded-lg border px-3 py-2 text-label ${TONE.danger}`}>
            {failureText(state.failure)}
          </p>
          {!(state.failure.kind === "http" && state.failure.status === 403) && (
            <button type="button" className="btn-outline py-1 text-label" onClick={() => setAttempt((n) => n + 1)}>
              {T.retry}
            </button>
          )}
        </div>
      )}
      {ready && (
        <div className="space-y-2">
          <iframe title={T.previewFrame} src={ready.url} className="h-[62vh] w-full rounded-lg border border-line bg-surface-subtle" />
          <p className="text-caption text-fg-muted">{T.previewNoViewer}</p>
        </div>
      )}
    </Modal>
  );
}
