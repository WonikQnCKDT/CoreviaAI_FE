import { useEffect, useId, useState } from "react";
import Modal from "@/components/ui/Modal";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { deleteReport, REPORT_BODY_MAX, REPORT_TITLE_MAX, saveReport, type NoteReport, type ReportKind } from "@/features/report/api/noteReportApi";
import { REPORT_EDITOR_TEXT as T } from "@/features/report/i18n/ko";
import { commonFailureText, formatDay, isHttp, kindLabel } from "@/features/report/utils/reportRules";
import { TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 보고서 초안 생성 진행 → 편집·저장 창(시안 v14 생성 창).
 * - 생성 중: 단계 표시(참조 자료 수집 → 분석 → 초안 작성). 단계는 기다리는 동안의 안내이고 실제 완료는 응답이 오면이다.
 * - 완료: 제목·본문을 눌러 바로 고친다. 본문은 Markdown 원문을 저장하고, 미리보기는 원시 HTML·안전하지 않은 링크를 막는다.
 * - 저장: PUT(confirmed=true)로 발행(초안) 또는 수정(발행본). 초안을 저장하지 않고 닫으면 초안을 지운다(명세: 취소 시 DELETE).
 */

const STEP_MS = 1_200;
const STEPS = [T.stepCollect, T.stepAnalyze, T.stepDraft];

export type EditorSource = { phase: "generating"; kind: ReportKind } | { phase: "ready"; report: NoteReport };

interface Props {
  projectId: number;
  projectName: string;
  source: EditorSource;
  onSaved: (report: NoteReport) => void;
  onClose: () => void;
}

function GeneratingSteps() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="py-8 text-center" role="status" aria-live="polite">
      <i className="ri-sparkling-2-line text-[28px] text-primary-600" aria-hidden="true" />
      <p className="mt-2 text-[14px] font-semibold text-foreground-950">{T.generatingTitle}</p>
      <p className="mt-1 text-[12px] text-foreground-500">{T.generatingHint}</p>
      <ol className="mx-auto mt-5 max-w-sm space-y-2 text-left">
        {STEPS.map((label, index) => {
          const state = index < step ? T.stepDone : index === step ? T.stepActive : T.stepWaiting;
          const icon = index < step ? "ri-checkbox-circle-fill text-success" : index === step ? "ri-loader-4-line animate-spin text-primary-600" : "ri-checkbox-blank-circle-line text-foreground-400";
          return (
            <li key={label} className="flex items-center gap-2 rounded-lg border border-background-200 px-3 py-2 text-[12.5px]">
              <i className={icon} aria-hidden="true" />
              <span className="flex-1 text-foreground-800">{label}</span>
              <span className="text-[11px] text-foreground-500">{state}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ReadyEditor({ projectId, projectName, report, onSaved, onClose }: Omit<Props, "source"> & { report: NoteReport }) {
  const titleId = useId();
  const bodyId = useId();
  const [title, setTitle] = useState(report.title);
  const [body, setBody] = useState(report.body ?? "");
  const [editingBody, setEditingBody] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const isDraft = report.publishedAt === null;
  const dirty = title !== report.title || body !== (report.body ?? "");

  const close = () => {
    // 저장하지 않은 초안은 지운다. 초안은 작성자만 볼 수 있어 지우기에 실패해도 다른 사람에게 보이지 않는다(서버가 오래된 초안을 정리)
    if (isDraft) void deleteReport({ projectId, id: report.id, revision: report.revision });
    onClose();
  };
  // 저장 중에 닫으면 발행 중인 초안을 지우는 요청과 겹치므로 저장이 끝날 때까지 닫지 않는다
  const requestClose = () => {
    if (saving) return;
    if (dirty || isDraft) setConfirming(true);
    else onClose();
  };

  const save = async () => {
    if (saving) return;
    if (!title.trim() || title.trim().length > REPORT_TITLE_MAX) return setError(formatLabel(T.titleRequired, { max: REPORT_TITLE_MAX }));
    if (!body.trim() || body.length > REPORT_BODY_MAX) return setError(formatLabel(T.bodyRequired, { max: REPORT_BODY_MAX.toLocaleString("ko-KR") }));
    setSaving(true);
    setError("");
    const result = await saveReport({ projectId, id: report.id, title, body, revision: report.revision });
    setSaving(false);
    if (result.ok === true) return onSaved(result.data);
    const failure = result.failure;
    if (isHttp(failure, 409, "REQUEST_ID_CONFLICT")) return setError(T.conflict);
    if (isHttp(failure, 404)) return setError(T.expired);
    if (isHttp(failure, 400)) return setError(failure.kind === "http" && failure.message ? failure.message : T.saveFailed);
    setError(commonFailureText(failure));
  };

  return (
    <>
      <Modal
        open
        title={kindLabel(report.kind)}
        description={isDraft ? T.doneSubtitle : T.editSubtitle}
        onClose={requestClose}
        width="max-w-4xl"
        footer={
          <>
            <p className="mr-auto text-[11.5px] text-foreground-500">{T.footerHint}</p>
            <button type="button" className="btn-outline" onClick={requestClose} disabled={saving}>
              {T.cancel}
            </button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving} aria-busy={saving}>
              {saving ? T.saving : T.save}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-background-200 bg-background-100 px-3 py-2 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground-800">
              <i className="ri-sparkling-2-line text-primary-600" aria-hidden="true" /> {isDraft ? T.generatedBadge : kindLabel(report.kind)}
              {isDraft && <span className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${TONE.warning}`}>{T.aiDraftBadge}</span>}
            </span>
            <span className="text-primary-700">{T.clickToEdit}</span>
          </div>
          {report.personalReview && (
            <p role="note" className={`rounded-lg border px-3 py-2 text-[12px] ${TONE.warning}`}>
              <i className="ri-error-warning-line mr-1" aria-hidden="true" />
              {T.personalWarning}
            </p>
          )}
          {error && (
            <p role="alert" className={`rounded-lg border px-3 py-2 text-[12px] ${TONE.danger}`}>
              {error}
            </p>
          )}
          <article className="rounded-lg border border-background-300 bg-background-50 px-6 py-5">
            <label htmlFor={titleId} className="sr-only">
              {T.titleLabel}
            </label>
            <input
              id={titleId}
              value={title}
              maxLength={REPORT_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-1 text-center text-[18px] font-semibold text-foreground-950 hover:border-background-300 focus:border-primary-400 focus:outline-none"
            />
            <p className="mt-1 border-b-2 border-foreground-900 pb-2 text-center text-[11.5px] text-foreground-500">
              {projectName} · {formatDay(report.start)} ~ {formatDay(report.end)}
            </p>
            <div className="mt-4">
              {editingBody ? (
                <div className="space-y-1.5">
                  <label htmlFor={bodyId} className="text-[11.5px] font-medium text-foreground-700">
                    {T.bodyLabel}
                  </label>
                  <textarea
                    id={bodyId}
                    value={body}
                    maxLength={REPORT_BODY_MAX}
                    onChange={(e) => setBody(e.target.value)}
                    rows={18}
                    className="field font-mono text-[12px] leading-5"
                    // 바로 고칠 수 있게 연 직후 입력 칸에 둔다
                    autoFocus
                  />
                  <div className="flex items-center justify-between text-[11px] text-foreground-500">
                    <span>{formatLabel(T.charCount, { count: body.length.toLocaleString("ko-KR"), max: REPORT_BODY_MAX.toLocaleString("ko-KR") })}</span>
                    <button type="button" className="btn-outline py-1 text-[11.5px]" onClick={() => setEditingBody(false)}>
                      <i className="ri-eye-line" aria-hidden="true" /> {T.doneEditing}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="group relative">
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={T.editBody}
                    onClick={() => setEditingBody(true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setEditingBody(true);
                      }
                    }}
                    className="cursor-text rounded-md border border-transparent p-1 hover:border-background-300 focus:border-primary-400 focus:outline-none"
                  >
                    <MarkdownPreview source={body} />
                  </div>
                </div>
              )}
            </div>
          </article>
        </div>
      </Modal>
      {confirming && (
        <Modal
          open
          title={dirty ? T.confirmCancelTitle : T.confirmDiscardDraft}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="btn-outline" onClick={() => setConfirming(false)}>
                {T.keepEditing}
              </button>
              <button type="button" className="btn-primary" onClick={close}>
                {T.discard}
              </button>
            </>
          }
        >
          <p className="text-[12.5px] text-foreground-700">{T.confirmCancelBody}</p>
        </Modal>
      )}
    </>
  );
}

export default function ReportEditorModal({ source, onClose, ...rest }: Props) {
  if (source.phase === "generating") {
    return (
      <Modal open title={kindLabel(source.kind)} description={T.generatingTitle} onClose={onClose} width="max-w-xl">
        <GeneratingSteps />
      </Modal>
    );
  }
  return <ReadyEditor key={source.report.id} report={source.report} onClose={onClose} {...rest} />;
}
