import { useMemo, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import EmptyState from "@/components/ui/EmptyState";
import { TODAY } from "@/utils/date";
import type { AuditType } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { AUDIT_TYPE_LABEL } from "@/shared/i18n/catalog/status";
import { ADMIN_ADMINAUDIT_TEXT } from "@/features/admin/i18n/literal/adminAudit";
import ServerSecurityLogsPanel from "@/features/admin/components/ServerSecurityLogsPanel";


const TYPE_LABEL: Record<AuditType, string> = AUDIT_TYPE_LABEL;

const TYPE_CLASS: Record<AuditType, string> = {
  login_success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  login_fail: "border-rose-200 bg-rose-50 text-rose-700",
  permission: "border-primary-200 bg-primary-50 text-primary-700",
  download: "border-background-300 bg-background-100 text-foreground-600",
  ai: "border-accent-200 bg-accent-50 text-accent-800",
  approval: "border-amber-200 bg-amber-50 text-amber-800",
};

export default function AdminAudit() {
  const { mode } = useAuth();
  return mode === "api" ? <ServerSecurityLogsPanel /> : <DemoAdminAudit />;
}

function DemoAdminAudit() {
  const { auditLogs, users } = useDemoStore();
  const [from, setFrom] = useState("2026-11-01");
  const [to, setTo] = useState(TODAY);
  const [userId, setUserId] = useState("all");
  const [type, setType] = useState<"all" | AuditType>("all");

  const logs = useMemo(
    () =>
      auditLogs
        .filter((log) => {
          const day = log.at.slice(0, 10);
          const matchesDate = day >= from && day <= to;
          const matchesUser = userId === "all" || log.userId === userId;
          const matchesType = type === "all" || log.type === type;
          return matchesDate && matchesUser && matchesType;
        })
        .sort((a, b) => (a.at < b.at ? 1 : -1)),
    [auditLogs, from, to, userId, type],
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    auditLogs.forEach((log) => {
      map[log.type] = (map[log.type] || 0) + 1;
    });
    return map;
  }, [auditLogs]);

  const reset = () => {
    setFrom("2026-11-01");
    setTo(TODAY);
    setUserId("all");
    setType("all");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-semibold text-foreground-950">{ADMIN_ADMINAUDIT_TEXT.boanJeopsokRogeu}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-medium text-amber-800">
            {ADMIN_ADMINAUDIT_TEXT.gasangRogeuSiljeUnyeongRogeuAnim}</span>
          <span className="rounded border border-background-300 bg-background-50 px-2 py-1 text-[10.5px] text-foreground-600">
            <i className="ri-eye-line mr-1" /> {ADMIN_ADMINAUDIT_TEXT.ilkgiJeonyong}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card px-3.5 py-3">
          <p className="text-[11px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.rogeuinSilpae}</p>
          <p className="mt-0.5 text-[20px] font-semibold text-rose-600">{counts.login_fail || 0}<span className="ml-1 text-[11px] font-normal text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.geon}</span></p>
        </div>
        <div className="card px-3.5 py-3">
          <p className="text-[11px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.gwonhanSeoljeongByeongyeong}</p>
          <p className="mt-0.5 text-[20px] font-semibold text-primary-700">{counts.permission || 0}<span className="ml-1 text-[11px] font-normal text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.geon}</span></p>
        </div>
        <div className="card px-3.5 py-3">
          <p className="text-[11px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.seunginGirok}</p>
          <p className="mt-0.5 text-[20px] font-semibold text-amber-600">{counts.approval || 0}<span className="ml-1 text-[11px] font-normal text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.geon}</span></p>
        </div>
        <div className="card px-3.5 py-3">
          <p className="text-[11px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.aiYocheong}</p>
          <p className="mt-0.5 text-[20px] font-semibold text-accent-700">{counts.ai || 0}<span className="ml-1 text-[11px] font-normal text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.geon}</span></p>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-end gap-2 border-b border-background-200 px-4 py-3">
          <div>
            <label className="mb-1 block text-[10.5px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.sijakil}</label>
            <input type="date" className="field w-[142px] text-[12px]" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10.5px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.jongryoil}</label>
            <input type="date" className="field w-[142px] text-[12px]" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[10.5px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.sayongja}</label>
            <select className="field w-[140px] text-[12px]" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="all">{ADMIN_ADMINAUDIT_TEXT.jeonche}</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10.5px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.yuhyeong}</label>
            <select className="field w-[142px] text-[12px]" value={type} onChange={(e) => setType(e.target.value as "all" | AuditType)}>
              <option value="all">{ADMIN_ADMINAUDIT_TEXT.jeonche}</option>
              {(Object.keys(TYPE_LABEL) as AuditType[]).map((key) => (
                <option key={key} value={key}>
                  {TYPE_LABEL[key]}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn-outline" onClick={reset}>
            <i className="ri-refresh-line" /> {BUTTON_TEXT.reset}
          </button>
          <span className="ml-auto text-[11.5px] text-foreground-500">{ADMIN_ADMINAUDIT_TEXT.chong}{logs.length}{ADMIN_ADMINAUDIT_TEXT.geon}</span>
        </div>

        {logs.length === 0 ? (
          <EmptyState
            icon="ri-file-shield-2-line"
            title={ADMIN_ADMINAUDIT_TEXT.jogeoneMatneunRogeugaEopsseupnida}
            description={ADMIN_ADMINAUDIT_TEXT.giganSayongjaYuhyeongPilteoreulByeongyeo}
            action={
              <button type="button" className="btn-outline" onClick={reset}>
                {BUTTON_TEXT.resetFilters}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] table-fixed border-collapse">
              <thead>
                <tr>
                  <th className="th w-[16%]">{ADMIN_ADMINAUDIT_TEXT.ilsi}</th>
                  <th className="th w-[12%]">{ADMIN_ADMINAUDIT_TEXT.sayongja}</th>
                  <th className="th w-[14%]">{ADMIN_ADMINAUDIT_TEXT.yuhyeong}</th>
                  <th className="th w-[13%]">IP</th>
                  <th className="th w-[45%]">{ADMIN_ADMINAUDIT_TEXT.sangse}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-background-200 last:border-0">
                    <td className="td whitespace-nowrap text-[11.5px] tabular-nums text-foreground-600">{log.at.replace("T", " ")}</td>
                    <td className="td text-[12px] text-foreground-900">{log.userName}</td>
                    <td className="td">
                      <span className={`inline-flex rounded border px-1.5 py-[1px] text-[10.5px] font-medium ${TYPE_CLASS[log.type]}`}>
                        {TYPE_LABEL[log.type]}
                      </span>
                    </td>
                    <td className="td font-mono text-[11px] text-foreground-600">{log.ip}</td>
                    <td className="td text-[11.5px] text-foreground-700">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] leading-4 text-foreground-500">
          {ADMIN_ADMINAUDIT_TEXT.bonHwamyeoneunGasangRogeuipnidaSiljeUnye}</div>
      </section>
    </div>
  );
}
