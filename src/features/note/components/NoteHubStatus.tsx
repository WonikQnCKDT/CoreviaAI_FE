import { useState } from "react";
import Modal from "@/components/ui/Modal";
import type { HubRegistration } from "@/features/knowledge/api/knowledgeHubApi";
import { NOTE_HUB_TEXT as H } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

interface NoteHubStatusProps {
  /** 이 노트의 등록. null이면 요청한 적 없음, undefined면 아직 모름(불러오는 중·실패) */
  registration: HubRegistration | null | undefined;
  busy: boolean;
  onRequest: () => void;
}

/** 등록 요청을 할 수 있는 상태: 요청한 적 없음, 반려, 공개 해제(서버: 그 밖은 409) */
const canRequestHub = (registration: HubRegistration | null | undefined) =>
  registration === null || registration?.status === "REJECTED" || registration?.status === "REVOKED";

const CHIP = "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium";

/**
 * 노트의 지식 허브 등록 상태(FR-KB-05, Figma '노트 추가적으로 필요한 기능').
 * - 요청 전·반려·해제: "지식허브 등록 신청"(확인 창). 분류·공개 범위·대상 부서는 서버 API에 없어 묻지 않는다(전사 공용).
 * - 대기: 승인 대기 표시. 공개 중: 공개 표시, 공개 뒤 원본을 고쳤으면 재승인 대기 안내(서버가 자동으로 재승인 대기로 둔다).
 */
export default function NoteHubStatus({ registration, busy, onRequest }: NoteHubStatusProps) {
  const [confirming, setConfirming] = useState(false);
  if (registration === undefined) return null;
  const changed = registration?.status === "APPROVED" && registration.changedAfterApproval;
  const requestable = canRequestHub(registration);

  const chip = !registration ? null : registration.status === "PENDING" ? (
    <span className={`${CHIP} bg-warning-soft text-warning`}>
      <i className="ri-time-line" aria-hidden="true" /> {H.statusPending}
    </span>
  ) : registration.status === "APPROVED" ? (
    <span className={`${CHIP} bg-success-soft text-success`}>
      <i className="ri-book-read-line" aria-hidden="true" /> {changed ? H.statusChanged : H.statusApproved}
    </span>
  ) : registration.status === "REJECTED" ? (
    <span className={`${CHIP} bg-danger-soft text-danger`}>
      <i className="ri-close-circle-line" aria-hidden="true" /> {H.statusRejected}
    </span>
  ) : (
    <span className={`${CHIP} bg-surface-strong text-fg-muted`}>
      <i className="ri-eye-off-line" aria-hidden="true" /> {H.statusRevoked}
    </span>
  );

  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {chip}
        {requestable && (
          <button type="button" className="btn-outline h-7 px-2.5 text-[11.5px]" disabled={busy} onClick={() => setConfirming(true)}>
            <i className="ri-upload-cloud-2-line" aria-hidden="true" /> {registration ? H.requestAgain : H.request}
          </button>
        )}
      </div>
      {registration?.status === "REJECTED" && (
        <div role="note" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[12px] leading-5 text-danger">
          <p className="font-medium">{H.rejectedBanner}</p>
          {registration.rejectReason && <p>{formatLabel(H.rejectedReason, { reason: registration.rejectReason })}</p>}
        </div>
      )}
      {registration?.status === "REVOKED" && (
        <p role="note" className="rounded-lg border border-line bg-surface-subtle px-3 py-2 text-[12px] leading-5 text-fg-muted">
          {H.revokedBanner}
        </p>
      )}
      {changed && (
        <p role="note" className="rounded-lg border border-info-line bg-info-soft px-3 py-2 text-[12px] leading-5 text-info">
          <i className="ri-information-line mr-1" aria-hidden="true" />
          {H.changedBanner}
        </p>
      )}

      <Modal
        open={confirming}
        title={H.requestTitle}
        description={H.requestBody}
        onClose={() => setConfirming(false)}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setConfirming(false)}>
              {H.cancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                onRequest();
              }}
            >
              {H.requestConfirm}
            </button>
          </>
        }
      >
        <p className="text-[12px] text-fg-subtle">{H.projectShared}</p>
      </Modal>
    </div>
  );
}
