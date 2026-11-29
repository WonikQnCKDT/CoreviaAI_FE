import { useMemo, useState } from "react";
import { useDemoStore, type NewUserInput } from "@/stores/DemoStore";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import PasswordResetDialog from "@/features/admin/components/PasswordResetDialog";
import { SYSTEM_ROLE_LABEL } from "@/utils/permission";
import type { SystemRole, User } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ADMIN_ADMINUSERS_TEXT } from "@/features/admin/i18n/literal/adminUsers";
import { formatLabel } from "@/shared/i18n/store";


const SYSTEM_ROLES: SystemRole[] = ["user", "exec", "admin"];

interface FormState {
  name: string;
  dept: string;
  job: string;
  email: string;
  systemRole: SystemRole;
}

const EMPTY_FORM: FormState = {
  name: "",
  dept: "",
  job: "",
  email: "",
  systemRole: "user",
};

export default function AdminUsers() {
  const { users, updateUser, addUser, resetUserPassword, currentUser } = useDemoStore();
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState<"all" | SystemRole>("all");
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [message, setMessage] = useState("");

  const depts = Array.from(new Set(users.map((u) => u.dept)));

  const rows = useMemo(
    () =>
      users.filter((user) => {
        const keyword = search.trim().toLowerCase();
        const matchesKeyword =
          !keyword || user.name.toLowerCase().includes(keyword) || user.email.toLowerCase().includes(keyword);
        const matchesDept = deptFilter === "all" || user.dept === deptFilter;
        const matchesRole = roleFilter === "all" || user.systemRole === roleFilter;
        const matchesActive = activeFilter === "all" || (activeFilter === "active" ? user.active : !user.active);
        return matchesKeyword && matchesDept && matchesRole && matchesActive;
      }),
    [users, search, deptFilter, roleFilter, activeFilter],
  );

  const submitNewUser = () => {
    setFormError("");
    if (!form.name.trim()) return setFormError(ADMIN_ADMINUSERS_TEXT.ireumeulIpryeokhaeJuseyo);
    if (!form.dept.trim()) return setFormError(ADMIN_ADMINUSERS_TEXT.buseoreulIpryeokhaeJuseyo);
    if (!form.job.trim()) return setFormError(ADMIN_ADMINUSERS_TEXT.jikmureulIpryeokhaeJuseyo);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setFormError(ADMIN_ADMINUSERS_TEXT.olbareunImeilHyeongsikeulIpryeokhaeJusey);
    if (users.some((u) => u.email.toLowerCase() === form.email.trim().toLowerCase())) {
      return setFormError(ADMIN_ADMINUSERS_TEXT.imiDeungrokdoenImeilipnidaJungbokGyejeon);
    }
    const input: NewUserInput = { ...form, email: form.email.trim() };
    addUser(input);
    setAddOpen(false);
    setForm(EMPTY_FORM);
    setMessage(formatLabel(ADMIN_ADMINUSERS_TEXT.p1SayongjareulChugahaessseupnidaChogiBim, { p1: input.name }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-semibold text-foreground-950">{ADMIN_ADMINUSERS_TEXT.sayongjaJojik}</h3>
        </div>
        <button type="button" className="btn-primary" onClick={() => setAddOpen(true)}>
          <i className="ri-user-add-line" /> {BUTTON_TEXT.addUser}
        </button>
      </div>

      {message && (
        <div className="rounded-lg border border-primary-200 bg-primary-50 px-3.5 py-2.5 text-[11.5px] text-primary-800">
          <i className="ri-information-line mr-1" /> {message}
        </div>
      )}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-foreground-400" />
            <input
              className="field pl-8 text-[12.5px]"
              placeholder={ADMIN_ADMINUSERS_TEXT.ireumTtoneunImeilGeomsaek}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="field w-auto min-w-[112px] text-[12.5px]" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="all">{ADMIN_ADMINUSERS_TEXT.buseoJeonche}</option>
            {depts.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          <select
            className="field w-auto min-w-[124px] text-[12.5px]"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "all" | SystemRole)}
          >
            <option value="all">{ADMIN_ADMINUSERS_TEXT.siseutemYeokhalJeonche}</option>
            {SYSTEM_ROLES.map((role) => (
              <option key={role} value={role}>
                {SYSTEM_ROLE_LABEL[role]}
              </option>
            ))}
          </select>
          <select
            className="field w-auto min-w-[104px] text-[12.5px]"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as "all" | "active" | "inactive")}
          >
            <option value="all">{ADMIN_ADMINUSERS_TEXT.sangtaeJeonche}</option>
            <option value="active">{ADMIN_ADMINUSERS_TEXT.hwalseong}</option>
            <option value="inactive">{ADMIN_ADMINUSERS_TEXT.bihwalseong}</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon="ri-user-search-line"
            title={ADMIN_ADMINUSERS_TEXT.jogeoneMatneunSayongjagaEopsseupnida}
            description={ADMIN_ADMINUSERS_TEXT.geomsaekeonaPilteoreulByeongyeonghaeDasi}
            action={
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setSearch("");
                  setDeptFilter("all");
                  setRoleFilter("all");
                  setActiveFilter("all");
                }}
              >
                {BUTTON_TEXT.resetFilters}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] table-fixed border-collapse">
              <thead>
                <tr>
                  <th className="th w-[26%]">{ADMIN_ADMINUSERS_TEXT.sayongja}</th>
                  <th className="th w-[12%]">{ADMIN_ADMINUSERS_TEXT.buseo}</th>
                  <th className="th w-[12%]">{ADMIN_ADMINUSERS_TEXT.jikmu}</th>
                  <th className="th w-[16%]">{ADMIN_ADMINUSERS_TEXT.siseutemYeokhal}</th>
                  <th className="th w-[10%]">{ADMIN_ADMINUSERS_TEXT.sangtae}</th>
                  <th className="th w-[24%]">{ADMIN_ADMINUSERS_TEXT.gwanri}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((user) => {
                  const isSelf = user.id === currentUser.id;
                  return (
                    <tr key={user.id} className="border-b border-background-200 last:border-0">
                      <td className="td">
                        <span className="flex items-center gap-2">
                          <Avatar name={user.name} size="xs" />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="block text-[12.5px] font-medium text-foreground-950">{user.name}</span>
                              {isSelf && (
                                <span className="rounded border border-primary-200 bg-primary-50 px-1 text-[9.5px] text-primary-700">{ADMIN_ADMINUSERS_TEXT.na}</span>
                              )}
                            </span>
                            <span className="block text-[10.5px] text-foreground-500">{user.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="td text-[12px]">{user.dept}</td>
                      <td className="td text-[12px] text-foreground-600">{user.job}</td>
                      <td className="td">
                        <select
                          className="field text-[11.5px]"
                          value={user.systemRole}
                          onChange={(event) => updateUser(user.id, { systemRole: event.target.value as SystemRole })}
                        >
                          {SYSTEM_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {SYSTEM_ROLE_LABEL[role]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="td">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-[1px] text-[10.5px] ${
                            user.active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {user.active ? ADMIN_ADMINUSERS_TEXT.hwalseong : ADMIN_ADMINUSERS_TEXT.bihwalseong}
                        </span>
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            className="btn-ghost px-2 py-1 text-[11px]"
                            onClick={() => setResetTarget(user)}
                          >
                            {BUTTON_TEXT.resetPassword}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            className="btn-outline px-2 py-1 text-[11px]"
                            onClick={() => {
                              updateUser(user.id, { active: !user.active });
                              setMessage(formatLabel(ADMIN_ADMINUSERS_TEXT.p1GyejeongeulP2Haessseupnida, { p1: user.name, p2: user.active ? BUTTON_TEXT.deactivate : BUTTON_TEXT.activate }));
                            }}
                          >
                            {user.active ? BUTTON_TEXT.deactivate : BUTTON_TEXT.activate}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] leading-4 text-foreground-500">
          {ADMIN_ADMINUSERS_TEXT.bihwalseonghwahanGyejeongeunRogeuinhalSu}</div>
      </section>

      <Modal
        open={addOpen}
        title={ADMIN_ADMINUSERS_TEXT.sayongjaChuga}
        description={ADMIN_ADMINUSERS_TEXT.demoeseoneunGyejeongiBeuraujeoJeojangsoe}
        onClose={() => {
          setAddOpen(false);
          setFormError("");
        }}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setAddOpen(false)}>
              {BUTTON_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary" onClick={submitNewUser}>
              {BUTTON_TEXT.add}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINUSERS_TEXT.ireum}</label>
            <input className="field text-[12.5px]" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINUSERS_TEXT.imeil}</label>
            <input className="field text-[12.5px]" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINUSERS_TEXT.buseo}</label>
            <input className="field text-[12.5px]" value={form.dept} onChange={(e) => setForm({ ...form, dept: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINUSERS_TEXT.jikmu}</label>
            <input className="field text-[12.5px]" value={form.job} onChange={(e) => setForm({ ...form, job: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINUSERS_TEXT.siseutemYeokhal}</label>
            <select
              className="field text-[12.5px]"
              value={form.systemRole}
              onChange={(e) => setForm({ ...form, systemRole: e.target.value as SystemRole })}
            >
              {SYSTEM_ROLES.map((role) => (
                <option key={role} value={role}>
                  {SYSTEM_ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 items-end">
            <p className="flex items-center gap-1.5 rounded-md bg-background-100 px-2.5 py-2 text-[11.5px] leading-4 text-foreground-600">
              <i className="ri-information-line text-[13px] text-foreground-400" aria-hidden="true" />
              {ADMIN_ADMINUSERS_TEXT.createOpenNote}
            </p>
          </div>
        </div>
        {formError && (
          <p className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11.5px] text-rose-700">{formError}</p>
        )}
      </Modal>

      <PasswordResetDialog
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onDemoReset={(target) => {
          resetUserPassword(target.id);
          setMessage(formatLabel(ADMIN_ADMINUSERS_TEXT.p1SayongjauiBimilbeonhoChogihwareulYoche, { p1: target.name }));
        }}
      />
    </div>
  );
}