import { useEffect, useState } from "react";
import { fetchAllAdminDepartments, type AdminDepartment } from "@/features/admin/api/adminApi";
import {
  approveAccountRequest,
  fetchAdminAccountRequests,
  rejectAccountRequest,
  type AccountRequestItem,
  type AccountSystemRole,
} from "@/features/account/api/accountRequestApi";
import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";
import { interpretAccountFailure, validateApprove, validateRejectReason } from "@/features/account/utils/accountRequestRules";
import EmptyState from "@/components/ui/EmptyState";
import { SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";

type Notice = { tone: "success" | "error"; text: string } | null;

const ROLES: AccountSystemRole[] = ["USER", "EXECUTIVE", "SYSTEM_ADMIN"];

/** api 모드 계정 신청 승인. 반려 사유는 비울 수 없고, 승인 뒤에는 비밀번호 초기화가 따로 필요하다. */
export default function ServerAccountRequestsPanel() {
  const [items, setItems] = useState<AccountRequestItem[]>([]);
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState<Notice>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = async () => {
    setPhase("loading");
    const [requests, departmentResult] = await Promise.all([
      fetchAdminAccountRequests({ status: "PENDING", size: 20 }),
      fetchAllAdminDepartments(),
    ]);
    if (requests.ok !== true) {
      setPhase("error");
      return;
    }
    setItems(requests.data.items);
    setDepartments(departmentResult.ok === true ? departmentResult.data.filter((department) => department.status === "active") : []);
    setPhase("ready");
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetchAdminAccountRequests({ status: "PENDING", size: 20 }),
      fetchAllAdminDepartments(),
    ]).then(([requests, departmentResult]) => {
      if (ignore) return;
      if (requests.ok !== true) {
        setPhase("error");
        return;
      }
      setItems(requests.data.items);
      setDepartments(departmentResult.ok === true ? departmentResult.data.filter((department) => department.status === "active") : []);
      setPhase("ready");
    });
    return () => {
      ignore = true;
    };
  }, []);

  if (phase === "loading") return <p className="py-8 text-center text-[13px] text-foreground-500">{ACCOUNT_TEXT.loading}</p>;
  if (phase === "error") {
    return (
      <EmptyState
        tone="danger"
        icon="ri-error-warning-line"
        title={ACCOUNT_TEXT.loadFailed}
        action={<button type="button" className="btn-outline" onClick={load}>{ACCOUNT_TEXT.retry}</button>}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-foreground-950">{ACCOUNT_TEXT.adminTitle}</h2>
        <p className="mt-0.5 text-[12px] text-foreground-600">{ACCOUNT_TEXT.adminDescription}</p>
        <p className="mt-0.5 text-[11px] text-foreground-500">{ACCOUNT_TEXT.historyNote}</p>
      </div>
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
      {items.length === 0 && <EmptyState icon="ri-user-add-line" title={ACCOUNT_TEXT.empty} />}
      {items.map((item) => (
        <RequestCard
          key={item.id}
          item={item}
          departments={departments}
          busy={busyId === item.id}
          onApprove={async (input) => {
            const message = validateApprove(input);
            if (message) {
              setNotice({ tone: "error", text: message });
              return;
            }
            setBusyId(item.id);
            const result = await approveAccountRequest({ requestId: item.id, version: item.version, ...input });
            setBusyId(null);
            if (result.ok !== true) {
              setNotice({ tone: "error", text: interpretAccountFailure(result.failure) });
              return;
            }
            setItems((prev) => prev.filter((row) => row.id !== item.id));
            setNotice({ tone: "success", text: ACCOUNT_TEXT.approved });
          }}
          onReject={async (rejectReason) => {
            const message = validateRejectReason(rejectReason);
            if (message) {
              setNotice({ tone: "error", text: message });
              return;
            }
            setBusyId(item.id);
            const result = await rejectAccountRequest({ requestId: item.id, version: item.version, rejectReason });
            setBusyId(null);
            if (result.ok !== true) {
              setNotice({ tone: "error", text: interpretAccountFailure(result.failure) });
              return;
            }
            setItems((prev) => prev.filter((row) => row.id !== item.id));
            setNotice({ tone: "success", text: ACCOUNT_TEXT.rejected });
          }}
        />
      ))}
    </div>
  );
}

function RequestCard({
  item,
  departments,
  busy,
  onApprove,
  onReject,
}: {
  item: AccountRequestItem;
  departments: AdminDepartment[];
  busy: boolean;
  onApprove: (input: { systemRole: AccountSystemRole; departmentId: number | null; jobTitle: string }) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
}) {
  const [systemRole, setSystemRole] = useState<AccountSystemRole>("USER");
  const [departmentId, setDepartmentId] = useState<number | null>(item.departmentId);
  const [jobTitle, setJobTitle] = useState("");
  const [rejectReason, setRejectReason] = useState("");

  return (
    <article className="card space-y-3 p-4">
      <div>
        <p className="text-[13px] font-semibold text-foreground-950">{item.name} · {item.loginId}</p>
        <p className="text-[12px] text-foreground-600">{ACCOUNT_TEXT.department}: {item.departmentName || ACCOUNT_TEXT.departmentEmpty}</p>
        <p className="mt-1 text-[12px] leading-5 text-foreground-800">{ACCOUNT_TEXT.purposeLabel}: {item.purpose}</p>
        <p className="mt-1 text-[11px] text-foreground-500">{ACCOUNT_TEXT.statusAppliedAt}: {item.createdAt}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-[12px] font-medium text-foreground-800">
          {ACCOUNT_TEXT.role}
          <select className="field mt-1 text-[12.5px]" value={systemRole} onChange={(event) => setSystemRole(event.target.value as AccountSystemRole)}>
            {ROLES.map((role) => (
              <option key={role} value={role}>{SYSTEM_ROLE_LABEL[role === "SYSTEM_ADMIN" ? "admin" : role === "EXECUTIVE" ? "exec" : "user"]}</option>
            ))}
          </select>
        </label>
        <label className="text-[12px] font-medium text-foreground-800">
          {ACCOUNT_TEXT.department}
          <select className="field mt-1 text-[12.5px]" value={departmentId ?? ""} onChange={(event) => setDepartmentId(event.target.value ? Number(event.target.value) : null)}>
            <option value="">{ACCOUNT_TEXT.departmentEmpty}</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </select>
        </label>
        <label className="text-[12px] font-medium text-foreground-800">
          {ACCOUNT_TEXT.jobTitle}
          <input className="field mt-1 text-[12.5px]" maxLength={50} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
        </label>
      </div>
      <label className="block text-[12px] font-medium text-foreground-800">
        {ACCOUNT_TEXT.rejectReason}
        <textarea className="field mt-1 text-[12.5px]" rows={2} maxLength={500} value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary px-3 py-1.5 text-[12.5px]" disabled={busy} onClick={() => onApprove({ systemRole, departmentId, jobTitle })}>
          {busy ? ACCOUNT_TEXT.approving : ACCOUNT_TEXT.approve}
        </button>
        <button type="button" className="btn-outline px-3 py-1.5 text-[12.5px]" disabled={busy} onClick={() => onReject(rejectReason)}>
          {busy ? ACCOUNT_TEXT.rejecting : ACCOUNT_TEXT.reject}
        </button>
      </div>
    </article>
  );
}
