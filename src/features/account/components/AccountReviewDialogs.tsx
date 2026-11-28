import { useEffect, useRef, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import {
  approveAccountRequest,
  rejectAccountRequest,
  type AdminAccountRequest,
  type ApprovalRole,
} from "@/features/account/api/accountRequestApi";
import { ADMIN_ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import {
  APPROVAL_ROLES,
  interpretReviewFailure,
  MAX_JOB_TITLE,
  MAX_REJECT_REASON,
  validateApproval,
  validateRejectReason,
  type ApprovalErrors,
} from "@/features/account/utils/accountRequestRules";
import type { AdminDepartment } from "@/features/admin/api/adminApi";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";

const ROLE_KEY: Record<ApprovalRole, keyof typeof SYSTEM_ROLE_LABEL> = { USER: "user", EXECUTIVE: "exec", SYSTEM_ADMIN: "admin" };

type SubmitState = { phase: "idle" } | { phase: "submitting" } | { phase: "failed"; message: string };

interface ApproveProps {
  request: AdminAccountRequest | null;
  /** 활성 부서(받지 못했으면 null) */
  departments: AdminDepartment[] | null;
  onClose: () => void;
  onDone: (request: AdminAccountRequest) => void;
  onStale: () => void;
}

/**
 * 승인: 역할·부서·직무를 정해 활성 사용자를 만든다. 역할 기본값은 일반 사용자(최소 권한)이고,
 * 시스템 관리자를 고르면 경고와 확인을 한 번 더 받는다. 부서는 SYSTEM_ADMIN이 아니면 필수(신청 때 부서가 있으면 그대로).
 */
export function ApproveRequestDialog({ request, departments, onClose, onDone, onStale }: ApproveProps) {
  const [role, setRole] = useState<ApprovalRole>("USER");
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [adminConfirmed, setAdminConfirmed] = useState(false);
  const [errors, setErrors] = useState<ApprovalErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const submitting = submit.phase === "submitting";

  useEffect(() => {
    controllerRef.current?.abort();
    setRole("USER");
    setDepartmentId(null);
    setJobTitle("");
    setAdminConfirmed(false);
    setErrors({});
    setSubmit({ phase: "idle" });
  }, [request]);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!request || submitting) return;
    const input = { systemRole: role, departmentId, jobTitle };
    const found = validateApproval(input, { requestedDepartmentId: request.departmentId, adminConfirmed });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSubmit({ phase: "submitting" });
    const result = await approveAccountRequest({ requestId: request.id, version: request.version, input, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) {
      setSubmit({ phase: "idle" });
      onDone(result.data);
      return;
    }
    const { message, stale } = interpretReviewFailure(result.failure);
    if (stale) onStale();
    setSubmit({ phase: "failed", message });
  };

  const keepLabel = request?.departmentName
    ? formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.departmentKeep, { name: request.departmentName })
    : ADMIN_ACCOUNT_REQUEST_TEXT.departmentChoose;

  return (
    <Modal
      open={Boolean(request)}
      title={ADMIN_ACCOUNT_REQUEST_TEXT.approveTitle}
      description={request ? formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.applicant, { name: request.name, loginId: request.loginId }) : undefined}
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="submit" form="approve-request-form" className="btn-primary" disabled={submitting}>
            {submitting ? ADMIN_TEXT.saving : ADMIN_ACCOUNT_REQUEST_TEXT.approve}
          </button>
        </>
      }
    >
      <form id="approve-request-form" className="space-y-3" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <label className="block text-xs font-medium text-foreground-800">
          {ADMIN_ACCOUNT_REQUEST_TEXT.systemRole}
          <select className="field mt-1 text-sm" value={role} disabled={submitting}
            onChange={(e) => {
              setRole(e.target.value as ApprovalRole);
              setAdminConfirmed(false);
              setErrors({});
            }}>
            {APPROVAL_ROLES.map((r) => (
              <option key={r} value={r}>
                {SYSTEM_ROLE_LABEL[ROLE_KEY[r]]}
              </option>
            ))}
          </select>
        </label>
        {role === "SYSTEM_ADMIN" && (
          <div role="alert" className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p>{ADMIN_ACCOUNT_REQUEST_TEXT.adminWarning}</p>
            <label className="flex min-h-[24px] items-center gap-1.5 font-medium">
              <input type="checkbox" checked={adminConfirmed} disabled={submitting} onChange={(e) => setAdminConfirmed(e.target.checked)} />
              {ADMIN_ACCOUNT_REQUEST_TEXT.adminConfirm}
            </label>
            {errors.adminConfirm && <p className="text-rose-700">{errors.adminConfirm}</p>}
          </div>
        )}
        <label className="block text-xs font-medium text-foreground-800">
          {ADMIN_ACCOUNT_REQUEST_TEXT.department}
          <select className={`field mt-1 text-sm ${errors.department ? "border-rose-300" : ""}`} value={departmentId ?? ""} disabled={submitting || departments === null}
            onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : null)} aria-invalid={Boolean(errors.department)}>
            <option value="">{keepLabel}</option>
            {(departments ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        {departments === null && <p className="text-xs text-amber-700">{ADMIN_ACCOUNT_REQUEST_TEXT.departmentsUnavailable}</p>}
        {errors.department && <p role="alert" className="text-xs text-rose-600">{errors.department}</p>}
        <label className="block text-xs font-medium text-foreground-800">
          {ADMIN_ACCOUNT_REQUEST_TEXT.jobTitle}
          <input className={`field mt-1 text-sm ${errors.jobTitle ? "border-rose-300" : ""}`} value={jobTitle} maxLength={MAX_JOB_TITLE} disabled={submitting}
            onChange={(e) => setJobTitle(e.target.value)} aria-invalid={Boolean(errors.jobTitle)} />
        </label>
        {errors.jobTitle && <p role="alert" className="text-xs text-rose-600">{errors.jobTitle}</p>}
        {submit.phase === "failed" && (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
            {submit.message}
          </p>
        )}
      </form>
    </Modal>
  );
}

interface RejectProps {
  request: AdminAccountRequest | null;
  onClose: () => void;
  onDone: (request: AdminAccountRequest) => void;
  onStale: () => void;
}

/** 반려: 사유 필수(신청자가 상태 조회에서 본다). 사용자는 만들지 않는다 */
export function RejectRequestDialog({ request, onClose, onDone, onStale }: RejectProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submit, setSubmit] = useState<SubmitState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const submitting = submit.phase === "submitting";

  useEffect(() => {
    controllerRef.current?.abort();
    setReason("");
    setError("");
    setSubmit({ phase: "idle" });
  }, [request]);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!request || submitting) return;
    const invalid = validateRejectReason(reason);
    setError(invalid ?? "");
    if (invalid) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSubmit({ phase: "submitting" });
    const result = await rejectAccountRequest({ requestId: request.id, version: request.version, rejectReason: reason, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) {
      setSubmit({ phase: "idle" });
      onDone(result.data);
      return;
    }
    const failure = interpretReviewFailure(result.failure);
    if (failure.stale) onStale();
    setSubmit({ phase: "failed", message: failure.message });
  };

  return (
    <Modal
      open={Boolean(request)}
      title={ADMIN_ACCOUNT_REQUEST_TEXT.rejectTitle}
      description={request ? formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.applicant, { name: request.name, loginId: request.loginId }) : undefined}
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="submit" form="reject-request-form" className="btn-primary" disabled={submitting}>
            {submitting ? ADMIN_TEXT.saving : ADMIN_ACCOUNT_REQUEST_TEXT.reject}
          </button>
        </>
      }
    >
      <form id="reject-request-form" className="space-y-2" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <label htmlFor="reject-reason" className="block text-xs font-medium text-foreground-800">
          {ADMIN_ACCOUNT_REQUEST_TEXT.rejectReason}
        </label>
        <textarea id="reject-reason" className={`field text-sm ${error ? "border-rose-300" : ""}`} rows={4} value={reason} maxLength={MAX_REJECT_REASON} disabled={submitting}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError("");
          }}
          aria-invalid={Boolean(error)} aria-describedby={error ? "reject-reason-error" : "reject-reason-hint"} />
        {error ? (
          <p id="reject-reason-error" role="alert" className="text-xs text-rose-600">{error}</p>
        ) : (
          <p id="reject-reason-hint" className="text-[11px] text-foreground-500">{ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonHint}</p>
        )}
        {submit.phase === "failed" && (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
            {submit.message}
          </p>
        )}
      </form>
    </Modal>
  );
}
