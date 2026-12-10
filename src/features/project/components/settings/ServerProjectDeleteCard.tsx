import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import { deleteProject } from "@/features/project/api/projectApi";
import { PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

interface Props {
  projectId: number;
  /** 이 사용자가 PM이고 경영진이 아니면 삭제할 수 있다(최종 판정은 서버) */
  canDelete: boolean;
}

type Notice = { text: string } | null;

/**
 * 프로젝트 삭제(FR-PRJ-18). PM만 보인다. 완료되지 않은 업무가 있으면 서버가 409(PROJECT_HAS_ACTIVE_TASKS)로 막고 그 사유를 알린다.
 * 삭제에 성공하면 프로젝트 목록으로 이동한다.
 */
export default function ServerProjectDeleteCard({ projectId, canDelete }: Props) {
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  if (!canDelete) return null;

  const remove = async () => {
    if (busy) return;
    setConfirmOpen(false);
    setBusy(true);
    const result = await deleteProject({ projectId });
    setBusy(false);
    if (result.ok === false) {
      const blocked = result.failure.kind === "http" && result.failure.code === "PROJECT_HAS_ACTIVE_TASKS";
      setNotice({ text: blocked ? PROJECT_SETTINGS_TEXT.deleteBlocked : PROJECT_SETTINGS_TEXT.deleteFailed });
      return;
    }
    navigate("/projects");
  };

  return (
    <section className="card px-4 py-4" aria-label={PROJECT_SETTINGS_TEXT.deleteSectionTitle}>
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-rose-700">
        <i className="ri-delete-bin-6-line" aria-hidden="true" />
        {PROJECT_SETTINGS_TEXT.deleteSectionTitle}
      </h4>
      <p className="mt-2 text-[11px] leading-5 text-foreground-600">{PROJECT_SETTINGS_TEXT.deleteGuide}</p>
      <button
        type="button"
        className="btn-outline mt-3 whitespace-nowrap border-rose-300 text-rose-700"
        onClick={() => {
          setNotice(null);
          setConfirmOpen(true);
        }}
        disabled={busy}
      >
        <i className="ri-delete-bin-6-line" aria-hidden="true" /> {PROJECT_SETTINGS_TEXT.deleteButton}
      </button>
      {notice && (
        <p role="alert" className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[10.5px] leading-4 text-rose-700">
          {notice.text}
        </p>
      )}

      <Modal
        open={confirmOpen}
        title={PROJECT_SETTINGS_TEXT.deleteModalTitle}
        onClose={() => setConfirmOpen(false)}
        width="max-w-md"
        footer={
          <>
            <button type="button" className="btn-outline whitespace-nowrap" onClick={() => setConfirmOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void remove()}>{PROJECT_SETTINGS_TEXT.deleteConfirm}</button>
          </>
        }
      >
        <p className="text-[12px] leading-5 text-foreground-700">{PROJECT_SETTINGS_TEXT.deleteModalDescription}</p>
      </Modal>
    </section>
  );
}
