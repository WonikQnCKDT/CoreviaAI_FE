import { useCallback, useEffect, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import {
  approveRegistration,
  getRegistrationSourceNote,
  listRegistrations,
  REJECT_REASON_MAX,
  rejectRegistration,
  revokeRegistration,
  type HubRegistration,
  type HubSourceNote,
} from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT as T } from "@/features/knowledge/i18n/serverHub";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

interface HubAdminDialogProps {
  open: boolean;
  onClose: () => void;
  /** 승인·해제 뒤 노트 화면의 지식 허브 목록을 다시 받는다 */
  onChanged: () => void;
  notify: (message: string) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

type ListState<T> = { status: "loading" } | { status: "failed" } | { status: "ready"; items: T[] };

const STATUS_LABEL: Record<HubRegistration["status"], () => string> = {
  PENDING: () => T.pending,
  APPROVED: () => T.approved,
  REJECTED: () => T.rejected,
  REVOKED: () => T.revoked,
};

/**
 * 지식허브 관리(FR-KB-05): 지식 허브 관리자(추가 역할 KNOWLEDGE_HUB_ADMIN)만 버튼이 보인다. 권한은 서버가 다시 판정한다(아니면 403).
 * - 승인 관리: 원본 검토, 승인(대기·원본 변경), 반려(대기만, 사유 선택 500자), 공개 해제(공개 중만)
 */
export default function HubAdminDialog({ open, onClose, onChanged, notify, notifyFailure }: HubAdminDialogProps) {
  const [reviews, setReviews] = useState<ListState<HubRegistration>>({ status: "loading" });
  const [sources, setSources] = useState<Record<number, HubSourceNote>>({});
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const loadReviews = useCallback((signal?: AbortSignal) => {
    setReviews({ status: "loading" });
    void listRegistrations(undefined, signal).then((result) => {
      if (signal?.aborted) return;
      setReviews(result.ok === true ? { status: "ready", items: result.data ?? [] } : { status: "failed" });
    });
  }, []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    loadReviews(controller.signal);
    return () => controller.abort();
  }, [open, loadReviews]);

  const run = async (work: () => Promise<{ ok: true } | { ok: false; failure: ApiFailure }>, success: string, after: () => void) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await work();
      if (result.ok === false) {
        notifyFailure(result.failure);
        return false;
      }
      notify(success);
      after();
      onChanged();
      return true;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const viewSource = async (id: number) => {
    const result = await getRegistrationSourceNote(id);
    if (result.ok === false) return notifyFailure(result.failure);
    setSources((prev) => ({ ...prev, [id]: result.data }));
  };

  return (
    <Modal open={open} title={T.manageTitle} onClose={onClose} width="max-w-3xl">
        <section aria-label={T.review} className="max-h-[60vh] overflow-y-auto">
          {reviews.status === "loading" && (
            <p role="status" className="py-6 text-center text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          )}
          {reviews.status === "failed" && (
            <p role="alert" className="py-6 text-center text-[12px] text-danger">
              {T.failed}
            </p>
          )}
          {reviews.status === "ready" && reviews.items.length === 0 && <p className="py-6 text-center text-[12px] text-fg-subtle">{T.empty}</p>}
          {reviews.status === "ready" && (
            <ul className="divide-y divide-line-subtle">
              {reviews.items.map((item) => {
                const awaiting = item.status === "PENDING" || (item.status === "APPROVED" && item.changedAfterApproval);
                const reason = reasons[item.id] ?? "";
                return (
                  <li key={item.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                      <span className="text-fg">
                        {formatLabel(T.noteId, { id: item.noteId })} · {formatLabel(T.requester, { id: item.requesterUserId })}
                      </span>
                      <span className="flex items-center gap-2">
                        <strong className="text-fg-strong">{STATUS_LABEL[item.status]?.() ?? item.status}</strong>
                        {item.changedAfterApproval && <span className="text-[11px] text-warning">{T.changed}</span>}
                      </span>
                    </div>
                    {item.rejectReason && <p className="text-[11.5px] text-danger">{formatLabel(T.reasonShown, { reason: item.rejectReason })}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" className="btn-outline h-8 text-[12px]" onClick={() => void viewSource(item.id)}>
                        {T.viewSource}
                      </button>
                      {awaiting && (
                        <button type="button" className="btn-primary h-8 text-[12px]" disabled={busy} onClick={() => void run(() => approveRegistration(item.id), T.approvedNotice, () => loadReviews())}>
                          {T.approve}
                        </button>
                      )}
                      {item.status === "APPROVED" && (
                        <button type="button" className="btn-outline h-8 text-[12px]" disabled={busy} onClick={() => void run(() => revokeRegistration(item.id), T.revokedNotice, () => loadReviews())}>
                          {T.revoke}
                        </button>
                      )}
                    </div>
                    {item.status === "PENDING" && (
                      <div className="flex flex-wrap gap-1.5">
                        <input
                          className="field min-w-52 flex-1 text-[12px]"
                          aria-label={formatLabel(T.reasonFor, { id: item.noteId })}
                          placeholder={T.reasonOptional}
                          maxLength={REJECT_REASON_MAX}
                          value={reason}
                          onChange={(event) => setReasons((prev) => ({ ...prev, [item.id]: event.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn-outline h-8 text-[12px]"
                          disabled={busy}
                          onClick={() =>
                            void run(() => rejectRegistration(item.id, reason), T.rejectedNotice, () => {
                              setReasons((prev) => ({ ...prev, [item.id]: "" }));
                              loadReviews();
                            })
                          }
                        >
                          {T.reject}
                        </button>
                      </div>
                    )}
                    {sources[item.id] && (
                      <article className="rounded-lg border border-line bg-surface-subtle px-3 py-2">
                        <h3 className="mb-1 text-[12.5px] font-semibold text-fg-strong">{sources[item.id].title}</h3>
                        <MarkdownPreview source={sources[item.id].content} />
                      </article>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
    </Modal>
  );
}
