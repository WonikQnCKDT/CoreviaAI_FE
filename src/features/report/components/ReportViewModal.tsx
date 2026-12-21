import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { downloadReportFile, fetchReport, type NoteReport } from "@/features/report/api/noteReportApi";
import { REPORT_LIST_TEXT as L } from "@/features/report/i18n/ko";
import { commonFailureText, formatDay, isHttp, kindLabel } from "@/features/report/utils/reportRules";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";
import { TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 저장된 보고서 열기. 노트 보고서는 상세(GET {id})의 Markdown을 안전한 미리보기로, 리스크는 보관한 PDF(GET {id}/pdf)를 창 안에 보여 준다.
 * PDF 주소는 형식을 application/pdf로 고정해 만들고 창을 닫으면 푼다.
 */

type State = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; report: NoteReport; pdf: { blob: Blob; url: string } | null };

interface Props {
  projectId: number;
  summary: NoteReport;
  canEdit: boolean;
  onEdit: (report: NoteReport) => void;
  onDownload: (report: NoteReport, type: "markdown" | "pdf") => void;
  onPrint: (report: NoteReport) => void;
  onClose: () => void;
}

const failureText = (failure: ApiFailure) => {
  if (isHttp(failure, 403)) return L.pdfForbidden;
  if (isHttp(failure, 404)) return L.loadFailed;
  return commonFailureText(failure);
};

export default function ReportViewModal({ projectId, summary, canEdit, onEdit, onDownload, onPrint, onClose }: Props) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    setState({ phase: "loading" });
    (async () => {
      const detail = await fetchReport({ projectId, id: summary.id, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (detail.ok === false) return setState({ phase: "error", failure: detail.failure });
      if (detail.data.kind !== "RISK") return setState({ phase: "ready", report: detail.data, pdf: null });
      const file = await downloadReportFile({ projectId, id: summary.id, type: "pdf", signal: controller.signal });
      if (controller.signal.aborted) return;
      if (file.ok === false) return setState({ phase: "error", failure: file.failure });
      url = URL.createObjectURL(file.data.slice(0, file.data.size, "application/pdf"));
      setState({ phase: "ready", report: detail.data, pdf: { blob: file.data, url } });
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [projectId, summary.id, attempt]);

  const ready = state.phase === "ready" ? state : null;
  const report = ready?.report;

  return (
    <Modal
      open
      title={summary.title}
      description={`${kindLabel(summary.kind)} · ${formatDay(summary.start)} ~ ${formatDay(summary.end)}`}
      onClose={onClose}
      width="max-w-4xl"
      footer={
        <>
          {report?.noteId != null && (
            <Link className="btn-outline mr-auto" to={`${PROJECT_NOTES_PATH}?note=${report.noteId}`}>
              <i className="ri-sticky-note-line" aria-hidden="true" /> {L.openNote}
            </Link>
          )}
          {report && report.kind !== "RISK" && canEdit && (
            <button type="button" className="btn-outline" onClick={() => onEdit(report)}>
              <i className="ri-edit-line" aria-hidden="true" /> {L.edit}
            </button>
          )}
          {report && report.kind !== "RISK" && (
            <>
              <button type="button" className="btn-outline" onClick={() => onDownload(summary, "markdown")}>
                <i className="ri-markdown-line" aria-hidden="true" /> {L.downloadMarkdown}
              </button>
              <button type="button" className="btn-outline" onClick={() => onPrint(report)}>
                <i className="ri-printer-line" aria-hidden="true" /> {L.print}
              </button>
            </>
          )}
          {report?.kind === "RISK" && (
            <button type="button" className="btn-outline" onClick={() => onDownload(summary, "pdf")}>
              <i className="ri-download-2-line" aria-hidden="true" /> {L.downloadPdf}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onClose}>
            {L.close}
          </button>
        </>
      }
    >
      {state.phase === "loading" && (
        <p role="status" className="py-12 text-center text-[12px] text-foreground-500">
          {L.loading}
        </p>
      )}
      {state.phase === "error" && (
        <div className="space-y-2 py-4">
          <p role="alert" className={`rounded-lg border px-3 py-2 text-[12px] ${TONE.danger}`}>
            {failureText(state.failure)}
          </p>
          {!isHttp(state.failure, 403) && (
            <button type="button" className="btn-outline py-1 text-[12px]" onClick={() => setAttempt((n) => n + 1)}>
              {L.retry}
            </button>
          )}
        </div>
      )}
      {ready?.pdf && <iframe title={L.previewFrame} src={ready.pdf.url} className="h-[62vh] w-full rounded-lg border border-background-300 bg-background-100" />}
      {ready && !ready.pdf && (
        <article className="rounded-lg border border-background-300 bg-background-50 px-6 py-5">
          <MarkdownPreview source={ready.report.body ?? ""} />
        </article>
      )}
    </Modal>
  );
}
