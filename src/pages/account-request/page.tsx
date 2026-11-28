import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/ui/BrandLogo";
import { useAuth } from "@/features/auth/authContext";
import {
  fetchAccountRequestStatus,
  submitAccountRequest,
  type AccountRequestStatus,
  type RequestStatusView,
} from "@/features/account/api/accountRequestApi";
import { ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import {
  interpretLookupFailure,
  interpretSubmitFailure,
  MAX_LOGIN_ID,
  MAX_NAME,
  MAX_PURPOSE,
  validateAccountRequest,
  validateStatusLookup,
  type RequestErrors,
  type RequestField,
} from "@/features/account/utils/accountRequestRules";
import { formatLabel } from "@/shared/i18n/store";

type Tab = "submit" | "status";
type Result = { tone: "success" | "error"; text: string } | null;

const STATUS_TEXT: Record<AccountRequestStatus, () => string> = {
  pending: () => ACCOUNT_REQUEST_TEXT.statusPending,
  approved: () => ACCOUNT_REQUEST_TEXT.statusApproved,
  rejected: () => ACCOUNT_REQUEST_TEXT.statusRejected,
};

/** UTC 시각 → 화면 언어 날짜·시각(locale API) */
const formatInstant = (iso: string | null) => {
  if (!iso || Number.isNaN(Date.parse(iso))) return "-";
  return new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
};

const Field = function ({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[12px] font-medium text-foreground-800">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-[11px] text-foreground-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-[11.5px] text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
};

/**
 * 계정 신청·상태 조회(FR-ADM-10, SCRUM-176). 로그인 없이 쓰는 공개 화면이다.
 * 비밀번호는 받지 않는다(승인 뒤 관리자가 임시 비밀번호를 발급). 입력값은 브라우저 저장소에 남기지 않는다.
 * 상태 조회는 아이디·이름이 함께 맞아야 하고, 틀리면 존재 여부와 상관없이 같은 안내를 보인다.
 */
export default function AccountRequestPage() {
  const { mode } = useAuth();
  const [tab, setTab] = useState<Tab>("submit");
  const [form, setForm] = useState({ loginId: "", name: "", purpose: "" });
  const [lookup, setLookup] = useState({ loginId: "", name: "" });
  const [errors, setErrors] = useState<RequestErrors>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [status, setStatus] = useState<RequestStatusView | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const switchTab = (next: Tab) => {
    controllerRef.current?.abort();
    busyRef.current = false;
    setBusy(false);
    setTab(next);
    setErrors({});
    setResult(null);
    setStatus(null);
  };

  const begin = () => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    setResult(null);
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateAccountRequest(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const controller = begin();
    if (!controller) return;
    const response = await submitAccountRequest({ input: form, signal: controller.signal });
    if (controller.signal.aborted) return;
    end();
    if (response.ok === true) {
      setResult({ tone: "success", text: formatLabel(ACCOUNT_REQUEST_TEXT.submitted, { loginId: response.data.loginId || form.loginId.trim() }) });
      // 상태 조회로 바로 넘어갈 수 있게 아이디·이름을 넘긴다(목적은 지운다)
      setLookup({ loginId: form.loginId.trim(), name: form.name.trim() });
      setForm({ loginId: "", name: "", purpose: "" });
      return;
    }
    setResult({ tone: "error", text: interpretSubmitFailure(response.failure) });
  };

  const findStatus = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateStatusLookup(lookup);
    setErrors(found);
    setStatus(null);
    if (Object.keys(found).length > 0) return;
    const controller = begin();
    if (!controller) return;
    const response = await fetchAccountRequestStatus({ ...lookup, signal: controller.signal });
    if (controller.signal.aborted) return;
    end();
    if (response.ok === true) {
      setStatus(response.data);
      return;
    }
    setResult({ tone: "error", text: interpretLookupFailure(response.failure) });
  };

  const setFormField = (field: RequestField, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };
  const setLookupField = (field: "loginId" | "name", value: string) => {
    setLookup((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };
  const describedBy = (id: string, field: RequestField, hint: boolean) => (errors[field] ? `${id}-error` : hint ? `${id}-hint` : undefined);
  const inputClass = (field: RequestField) => `field w-full text-[13px] ${errors[field] ? "border-rose-300" : ""}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-5 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-background-300 bg-background-50">
            <BrandLogo className="h-[24px] w-auto" />
          </span>
          <h1 className="mt-4 text-[20px] font-semibold text-foreground-950">{ACCOUNT_REQUEST_TEXT.title}</h1>
          <p className="mt-1 text-[12.5px] text-foreground-600">{ACCOUNT_REQUEST_TEXT.description}</p>
        </div>

        {mode !== "api" ? (
          <p role="status" className="card p-5 text-center text-[13px] text-foreground-700">
            {ACCOUNT_REQUEST_TEXT.serverOnly}
          </p>
        ) : (
          <div className="card p-5 md:p-6">
            <div role="group" aria-label={ACCOUNT_REQUEST_TEXT.tabs} className="mb-4 flex rounded-md border border-background-300 p-0.5">
              {(["submit", "status"] as const).map((key) => (
                <button key={key} type="button" aria-pressed={tab === key} onClick={() => switchTab(key)}
                  className={`min-h-[28px] flex-1 rounded px-2 text-[12.5px] ${tab === key ? "bg-primary-500 text-background-50" : "text-foreground-700 hover:bg-background-100"}`}>
                  {key === "submit" ? ACCOUNT_REQUEST_TEXT.tabSubmit : ACCOUNT_REQUEST_TEXT.tabStatus}
                </button>
              ))}
            </div>

            {tab === "submit" ? (
              <form className="space-y-3.5" onSubmit={submit} noValidate aria-busy={busy}>
                <Field id="req-loginId" label={ACCOUNT_REQUEST_TEXT.loginId} hint={ACCOUNT_REQUEST_TEXT.loginIdHint} error={errors.loginId}>
                  <input id="req-loginId" className={inputClass("loginId")} value={form.loginId} maxLength={MAX_LOGIN_ID} autoComplete="username" spellCheck={false}
                    disabled={busy} onChange={(e) => setFormField("loginId", e.target.value)} aria-invalid={Boolean(errors.loginId)} aria-describedby={describedBy("req-loginId", "loginId", true)} />
                </Field>
                <Field id="req-name" label={ACCOUNT_REQUEST_TEXT.name} error={errors.name}>
                  <input id="req-name" className={inputClass("name")} value={form.name} maxLength={MAX_NAME} autoComplete="name"
                    disabled={busy} onChange={(e) => setFormField("name", e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy("req-name", "name", false)} />
                </Field>
                <Field id="req-purpose" label={ACCOUNT_REQUEST_TEXT.purpose} hint={ACCOUNT_REQUEST_TEXT.purposeHint} error={errors.purpose}>
                  <textarea id="req-purpose" className={inputClass("purpose")} rows={4} value={form.purpose} maxLength={MAX_PURPOSE}
                    disabled={busy} onChange={(e) => setFormField("purpose", e.target.value)} aria-invalid={Boolean(errors.purpose)} aria-describedby={describedBy("req-purpose", "purpose", true)} />
                </Field>
                <p className="text-[11.5px] text-foreground-500">{ACCOUNT_REQUEST_TEXT.departmentNote}</p>
                <button type="submit" className="btn-primary w-full py-2.5 text-[13.5px]" disabled={busy}>
                  {busy ? ACCOUNT_REQUEST_TEXT.submitting : ACCOUNT_REQUEST_TEXT.submit}
                </button>
              </form>
            ) : (
              <form className="space-y-3.5" onSubmit={findStatus} noValidate aria-busy={busy}>
                <p className="text-[11.5px] text-foreground-500">{ACCOUNT_REQUEST_TEXT.lookupHint}</p>
                <Field id="status-loginId" label={ACCOUNT_REQUEST_TEXT.loginId} error={errors.loginId}>
                  <input id="status-loginId" className={inputClass("loginId")} value={lookup.loginId} maxLength={MAX_LOGIN_ID} autoComplete="username" spellCheck={false}
                    disabled={busy} onChange={(e) => setLookupField("loginId", e.target.value)} aria-invalid={Boolean(errors.loginId)} aria-describedby={describedBy("status-loginId", "loginId", false)} />
                </Field>
                <Field id="status-name" label={ACCOUNT_REQUEST_TEXT.name} error={errors.name}>
                  <input id="status-name" className={inputClass("name")} value={lookup.name} maxLength={MAX_NAME} autoComplete="name"
                    disabled={busy} onChange={(e) => setLookupField("name", e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy("status-name", "name", false)} />
                </Field>
                <button type="submit" className="btn-primary w-full py-2.5 text-[13.5px]" disabled={busy}>
                  {busy ? ACCOUNT_REQUEST_TEXT.lookingUp : ACCOUNT_REQUEST_TEXT.lookup}
                </button>
                {status && (
                  <section aria-label={ACCOUNT_REQUEST_TEXT.statusLabel} className="rounded-md border border-background-300 bg-background-50 p-3 text-[12.5px]">
                    <dl className="space-y-1">
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-foreground-500">{ACCOUNT_REQUEST_TEXT.statusLabel}</dt>
                        <dd className="font-semibold text-foreground-950">{STATUS_TEXT[status.status]()}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-foreground-500">{ACCOUNT_REQUEST_TEXT.requestedAt}</dt>
                        <dd>{formatInstant(status.createdAt)}</dd>
                      </div>
                      {status.reviewedAt && (
                        <div className="flex gap-2">
                          <dt className="w-16 shrink-0 text-foreground-500">{ACCOUNT_REQUEST_TEXT.reviewedAt}</dt>
                          <dd>{formatInstant(status.reviewedAt)}</dd>
                        </div>
                      )}
                      {status.status === "rejected" && status.rejectReason && (
                        <div className="flex gap-2">
                          <dt className="w-16 shrink-0 text-foreground-500">{ACCOUNT_REQUEST_TEXT.rejectReason}</dt>
                          <dd className="whitespace-pre-wrap break-words">{status.rejectReason}</dd>
                        </div>
                      )}
                    </dl>
                    {status.status === "approved" && <p className="mt-2 text-[11.5px] text-emerald-700">{ACCOUNT_REQUEST_TEXT.approvedHint}</p>}
                    {status.status === "rejected" && <p className="mt-2 text-[11.5px] text-foreground-600">{ACCOUNT_REQUEST_TEXT.rejectedHint}</p>}
                  </section>
                )}
              </form>
            )}

            {result && (
              <p role={result.tone === "error" ? "alert" : "status"}
                className={`mt-3 rounded-md px-3 py-2 text-[12px] leading-5 ${result.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
                {result.text}
              </p>
            )}
          </div>
        )}

        <p className="mt-4 text-center text-[12.5px]">
          <Link to="/login" className="text-primary-700 underline underline-offset-2">
            {ACCOUNT_REQUEST_TEXT.backToLogin}
          </Link>
        </p>
      </div>
    </main>
  );
}
