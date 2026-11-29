import { useEffect, useState, type FormEvent } from "react";
import {
  fetchAccountRequestStatus,
  fetchApplyDepartments,
  submitAccountRequest,
  type AccountRequestStatusView,
  type ApplyDepartment,
} from "@/features/account/api/accountRequestApi";
import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";
import { interpretAccountFailure, validateApply, validateStatusLookup } from "@/features/account/utils/accountRequestRules";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

/** 로그인 화면에서 여는 계정 신청. 승인 전에는 로그인되지 않는다. */
export function AccountApplyForm({ onBack }: { onBack: () => void }) {
  const [loginId, setLoginId] = useState("");
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [departments, setDepartments] = useState<ApplyDepartment[]>([]);
  const [departmentNote, setDepartmentNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchApplyDepartments({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) {
        setDepartments(result.data);
        return;
      }
      if (result.failure.kind !== "aborted") setDepartmentNote(ACCOUNT_TEXT.departmentFailed);
    });
    return () => controller.abort();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const message = validateApply({ loginId, name, purpose });
    if (message) {
      setError(message);
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await submitAccountRequest({ loginId, name, departmentId, purpose });
    setSubmitting(false);
    if (result.ok === true) {
      setDone(true);
      return;
    }
    setError(interpretAccountFailure(result.failure));
  };

  return (
    <form className="card space-y-3.5 p-5 md:p-6" onSubmit={submit} noValidate>
      <div>
        <h2 className="text-[16px] font-semibold text-foreground-950">{ACCOUNT_TEXT.applyTitle}</h2>
        <p className="mt-1 text-[12px] leading-5 text-foreground-600">{ACCOUNT_TEXT.applyDescription}</p>
      </div>
      <Field id="apply-login-id" label={ACCOUNT_TEXT.loginId} hint={ACCOUNT_TEXT.loginIdHint} value={loginId} maxLength={50} onChange={setLoginId} />
      <Field id="apply-name" label={ACCOUNT_TEXT.name} value={name} maxLength={50} onChange={setName} />
      <label className="block text-[12px] font-medium text-foreground-800" htmlFor="apply-department">
        {ACCOUNT_TEXT.departmentOptional}
        <select
          id="apply-department"
          className="field mt-1.5 text-[13px]"
          value={departmentId ?? ""}
          onChange={(event) => setDepartmentId(event.target.value ? Number(event.target.value) : null)}
        >
          <option value="">{ACCOUNT_TEXT.departmentEmpty}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
      </label>
      {departmentNote && <p className="text-[11px] text-foreground-500">{departmentNote}</p>}
      <label className="block text-[12px] font-medium text-foreground-800" htmlFor="apply-purpose">
        {ACCOUNT_TEXT.purpose}
        <textarea id="apply-purpose" className="field mt-1.5 text-[13px]" rows={4} maxLength={500} value={purpose} onChange={(event) => setPurpose(event.target.value)} />
      </label>
      {error && <Alert text={error} />}
      {done && <p role="status" className="text-[12px] leading-5 text-emerald-700">{ACCOUNT_TEXT.submitted}</p>}
      <button type="submit" className="btn-primary w-full py-2.5 text-[13.5px]" disabled={submitting || done}>
        {submitting ? ACCOUNT_TEXT.submitting : ACCOUNT_TEXT.submit}
      </button>
      <button type="button" className="btn-outline w-full py-2 text-[12.5px]" onClick={onBack}>
        {BUTTON_TEXT.cancel} · {ACCOUNT_TEXT.backToLogin}
      </button>
    </form>
  );
}

/** 신청자 본인 상태 조회. 아이디와 이름이 모두 맞아야 한다. */
export function AccountStatusForm({ onBack }: { onBack: () => void }) {
  const [loginId, setLoginId] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<AccountRequestStatusView | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const message = validateStatusLookup({ loginId, name });
    if (message) {
      setError(message);
      setView(null);
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await fetchAccountRequestStatus({ loginId, name });
    setSubmitting(false);
    if (result.ok === true) {
      setView(result.data);
      return;
    }
    setView(null);
    setError(interpretAccountFailure(result.failure));
  };

  return (
    <form className="card space-y-3.5 p-5 md:p-6" onSubmit={submit} noValidate>
      <div>
        <h2 className="text-[16px] font-semibold text-foreground-950">{ACCOUNT_TEXT.statusTitle}</h2>
        <p className="mt-1 text-[12px] leading-5 text-foreground-600">{ACCOUNT_TEXT.statusDescription}</p>
      </div>
      <Field id="status-login-id" label={ACCOUNT_TEXT.loginId} value={loginId} maxLength={50} onChange={setLoginId} />
      <Field id="status-name" label={ACCOUNT_TEXT.name} value={name} maxLength={50} onChange={setName} />
      {error && <Alert text={error} />}
      {view && (
        <div role="status" className="rounded-md border border-background-300 bg-background-100 px-3 py-2.5 text-[12px] leading-5 text-foreground-800">
          <p className="font-medium">
            {view.status === "PENDING" ? ACCOUNT_TEXT.statusPending : view.status === "APPROVED" ? ACCOUNT_TEXT.statusApproved : ACCOUNT_TEXT.statusRejected}
          </p>
          <p>{ACCOUNT_TEXT.statusAppliedAt}: {view.createdAt}</p>
          {view.reviewedAt && <p>{ACCOUNT_TEXT.statusReviewedAt}: {view.reviewedAt}</p>}
          {view.status === "PENDING" && <p>{ACCOUNT_TEXT.pendingCannotLogin}</p>}
          {view.status === "APPROVED" && <p>{ACCOUNT_TEXT.approvedNeedsPassword}</p>}
          {view.status === "REJECTED" && view.rejectReason && (
            <p>{ACCOUNT_TEXT.rejectReason}: {view.rejectReason}</p>
          )}
        </div>
      )}
      <button type="submit" className="btn-primary w-full py-2.5 text-[13.5px]" disabled={submitting}>
        {submitting ? ACCOUNT_TEXT.lookingUp : ACCOUNT_TEXT.lookup}
      </button>
      <button type="button" className="btn-outline w-full py-2 text-[12.5px]" onClick={onBack}>
        {ACCOUNT_TEXT.backToLogin}
      </button>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  value,
  maxLength,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-[12px] font-medium text-foreground-800" htmlFor={id}>
      {label}
      <input id={id} className="field mt-1.5 text-[13px]" maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />
      {hint && <span className="mt-1 block text-[11px] font-normal text-foreground-500">{hint}</span>}
    </label>
  );
}

function Alert({ text }: { text: string }) {
  return (
    <p role="alert" className="text-[12px] leading-5 text-rose-700">
      {text}
    </p>
  );
}
