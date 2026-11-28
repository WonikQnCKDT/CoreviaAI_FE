import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAdminAccountRequests, type AccountRequestStatus, type AdminAccountRequest } from "@/features/account/api/accountRequestApi";
import { ApproveRequestDialog, RejectRequestDialog } from "@/features/account/components/AccountReviewDialogs";
import { ACCOUNT_REQUEST_TEXT, ADMIN_ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import { fetchAllAdminDepartments, type AdminDepartment } from "@/features/admin/api/adminApi";
import PasswordResetDialog from "@/features/admin/components/PasswordResetDialog";
import { useCursorList } from "@/features/admin/hooks/useCursorList";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { formatDateTime } from "@/features/admin/utils/adminFormat";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";

const STATUS_TEXT: Record<AccountRequestStatus, () => string> = {
  pending: () => ACCOUNT_REQUEST_TEXT.statusPending,
  approved: () => ACCOUNT_REQUEST_TEXT.statusApproved,
  rejected: () => ACCOUNT_REQUEST_TEXT.statusRejected,
};
const STATUS_TONE: Record<AccountRequestStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-background-300 bg-background-100 text-foreground-700",
};

type Notice = { text: string; reset?: { name: string; serverUserId: number } } | null;

/**
 * 시스템 관리 > 계정 신청(FR-ADM-10, SCRUM-176). 상태별 목록(커서), 승인(역할·부서·직무), 반려(사유).
 * 승인하면 비밀번호 없는 활성 사용자가 만들어지므로, 바로 임시 비밀번호를 발급할 수 있게 안내한다.
 * 신청자 입력(이름·목적)은 텍스트로만 그린다.
 */
export default function ServerAccountRequestsPanel() {
  const [status, setStatus] = useState<AccountRequestStatus | "">("pending");
  const [approving, setApproving] = useState<AdminAccountRequest | null>(null);
  const [rejecting, setRejecting] = useState<AdminAccountRequest | null>(null);
  const [departments, setDepartments] = useState<AdminDepartment[] | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [resetTarget, setResetTarget] = useState<{ name: string; serverUserId: number } | null>(null);

  const fetchPage = useCallback(
    ({ cursor, signal }: { cursor: string | null; signal: AbortSignal }) => fetchAdminAccountRequests({ status: status || null, cursor, signal }),
    [status],
  );
  const { state, reload, loadMore, replaceItem } = useCursorList<AdminAccountRequest>({ queryKey: status || "all", fetchPage });

  // 승인 때 고를 활성 부서
  useEffect(() => {
    const controller = new AbortController();
    fetchAllAdminDepartments({ signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setDepartments(result.ok === true ? result.data.filter((d) => d.status === "active") : null);
    });
    return () => controller.abort();
  }, []);

  const handleDone = (request: AdminAccountRequest, approved: boolean) => {
    setApproving(null);
    setRejecting(null);
    // 대기 목록을 보고 있었다면 처리한 신청은 목록에서 빠진다
    if (status === "pending") reload();
    else replaceItem((item) => item.id === request.id, request);
    setNotice(
      approved
        ? {
            text: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.approved, { loginId: request.loginId }),
            reset: request.userId ? { name: request.name, serverUserId: request.userId } : undefined,
          }
        : { text: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.rejected, { loginId: request.loginId }) },
    );
  };

  const renderBody = () => {
    if (state.phase === "loading") return <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">{ADMIN_TEXT.loading}</p>;
    if (state.phase === "error") {
      return (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{ADMIN_ACCOUNT_REQUEST_TEXT.loadFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={reload}>
            {BUTTON_TEXT.retry}
          </button>
        </div>
      );
    }
    const { items, hasNext, more } = state;
    if (items.length === 0) return <EmptyState icon="ri-user-add-line" title={ADMIN_ACCOUNT_REQUEST_TEXT.empty} />;
    return (
      <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse">
            <thead>
              <tr>
                <th className="th w-48">{ADMIN_ACCOUNT_REQUEST_TEXT.colApplicant}</th>
                <th className="th w-32">{ADMIN_ACCOUNT_REQUEST_TEXT.colDepartment}</th>
                <th className="th">{ADMIN_ACCOUNT_REQUEST_TEXT.colPurpose}</th>
                <th className="th w-24">{ADMIN_ACCOUNT_REQUEST_TEXT.colStatus}</th>
                <th className="th w-32">{ADMIN_ACCOUNT_REQUEST_TEXT.colRequestedAt}</th>
                <th className="th w-40">{ADMIN_ACCOUNT_REQUEST_TEXT.colReviewed}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((request) => (
                <tr key={request.id} className="border-b border-background-200 align-top last:border-0">
                  <td className="td">
                    <p className="break-words text-xs font-medium text-foreground-950">{request.name}</p>
                    <p className="break-all font-mono text-[11px] text-foreground-500">{request.loginId}</p>
                  </td>
                  <td className="td text-xs text-foreground-700">{request.departmentName ?? ADMIN_ACCOUNT_REQUEST_TEXT.noDepartment}</td>
                  <td className="td whitespace-pre-wrap break-words text-xs text-foreground-800">{request.purpose}</td>
                  <td className="td">
                    <span className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] ${STATUS_TONE[request.status]}`}>{STATUS_TEXT[request.status]()}</span>
                    {request.status === "rejected" && request.rejectReason && (
                      <p className="mt-1 whitespace-pre-wrap break-words text-[11px] text-foreground-500">{request.rejectReason}</p>
                    )}
                  </td>
                  <td className="td text-xs tabular-nums text-foreground-600">{formatDateTime({ iso: request.createdAt })}</td>
                  <td className="td">
                    {request.status === "pending" ? (
                      <div className="flex items-center gap-1">
                        <button type="button" className="btn-primary min-h-8 px-2 py-1 text-xs" aria-label={formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.approveAria, { loginId: request.loginId })}
                          onClick={() => setApproving(request)}>
                          {ADMIN_ACCOUNT_REQUEST_TEXT.approve}
                        </button>
                        <button type="button" className="btn-outline min-h-8 px-2 py-1 text-xs" aria-label={formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.rejectAria, { loginId: request.loginId })}
                          onClick={() => setRejecting(request)}>
                          {ADMIN_ACCOUNT_REQUEST_TEXT.reject}
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-foreground-600">
                        {formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.reviewedBy, { name: request.reviewerName ?? "-", date: formatDateTime({ iso: request.reviewedAt }) })}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hasNext && (
          <div className="border-t border-background-200 px-4 py-3 text-center">
            <button type="button" className="btn-outline" onClick={loadMore} disabled={more.phase === "loading"}>
              {more.phase === "loading" ? ADMIN_TEXT.loadingMore : more.phase === "error" ? BUTTON_TEXT.retry : ADMIN_TEXT.loadMore}
            </button>
            {more.phase === "error" && <p role="alert" className="mt-1 text-xs text-rose-600">{more.message}</p>}
          </div>
        )}
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground-950">{ADMIN_ACCOUNT_REQUEST_TEXT.title}</h3>
          <p className="mt-0.5 text-xs text-foreground-500">{ADMIN_ACCOUNT_REQUEST_TEXT.description}</p>
        </div>
        <label className="text-xs font-medium text-foreground-700">
          {ADMIN_ACCOUNT_REQUEST_TEXT.filter}
          <select className="field mt-1 block w-auto text-sm" value={status} onChange={(e) => setStatus(e.target.value as AccountRequestStatus | "")}>
            <option value="pending">{ACCOUNT_REQUEST_TEXT.statusPending}</option>
            <option value="approved">{ACCOUNT_REQUEST_TEXT.statusApproved}</option>
            <option value="rejected">{ACCOUNT_REQUEST_TEXT.statusRejected}</option>
            <option value="">{ADMIN_ACCOUNT_REQUEST_TEXT.filterAll}</option>
          </select>
        </label>
      </div>
      {notice && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-foreground-700">
          <span>{notice.text}</span>
          <span className="flex shrink-0 items-center gap-3">
            {notice.reset && (
              <button type="button" className="font-medium underline underline-offset-2" onClick={() => setResetTarget(notice.reset ?? null)}>
                {ADMIN_ACCOUNT_REQUEST_TEXT.issuePassword}
              </button>
            )}
            <button type="button" className="underline underline-offset-2" onClick={() => setNotice(null)}>
              {BUTTON_TEXT.close}
            </button>
          </span>
        </div>
      )}
      <section className="card overflow-hidden" aria-label={ADMIN_ACCOUNT_REQUEST_TEXT.title}>
        {renderBody()}
      </section>
      <ApproveRequestDialog request={approving} departments={departments} onClose={() => setApproving(null)} onDone={(r) => handleDone(r, true)} onStale={reload} />
      <RejectRequestDialog request={rejecting} onClose={() => setRejecting(null)} onDone={(r) => handleDone(r, false)} onStale={reload} />
      <PasswordResetDialog target={resetTarget} onClose={() => setResetTarget(null)} />
    </div>
  );
}
