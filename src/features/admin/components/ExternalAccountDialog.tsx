import { useEffect, useRef, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import {
  changeAdminUserExternalAccount,
  fetchAllAdminProjectOptions,
  type AccountTypeDto,
  type AdminProjectOption,
  type AdminUser,
} from "@/features/admin/api/adminApi";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage, failureStatus } from "@/features/admin/utils/adminFormat";

interface ExternalAccountDialogProps {
  user: AdminUser | null;
  onClose: () => void;
  onSaved: (user: AdminUser) => void;
  onStale: (userId: number) => void;
}

const todayLocal = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const ExternalAccountDialog = function ({ user, onClose, onSaved, onStale }: ExternalAccountDialogProps) {
  const [accountType, setAccountType] = useState<AccountTypeDto>("INTERNAL");
  const [expiresOn, setExpiresOn] = useState("");
  const [projectIds, setProjectIds] = useState<number[]>([]);
  const [projects, setProjects] = useState<AdminProjectOption[]>([]);
  const [projectsState, setProjectsState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [reloadProjects, setReloadProjects] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  // 창을 열 때(대상 사용자가 바뀔 때)만 저장된 값으로 채운다.
  // 계정 유형을 바꿀 때마다 다시 채우면 고른 값이 저장된 값으로 되돌아가 선택이 안 된다(SCRUM-183)
  useEffect(() => {
    controllerRef.current?.abort();
    setAccountType(user?.accountType ?? "INTERNAL");
    setExpiresOn(user?.externalExpiresOn ?? "");
    setProjectIds(user?.externalProjectIds ?? []);
    setError(null);
    setSubmitting(false);
  }, [user]);

  // 외부 협력사가 선택돼 있을 때만 허용 프로젝트 목록을 불러온다. 고른 값은 건드리지 않는다
  useEffect(() => {
    if (!user || accountType !== "EXTERNAL") {
      setProjectsState("idle");
      return;
    }
    const controller = new AbortController();
    setProjectsState("loading");
    fetchAllAdminProjectOptions({ signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok === true) {
          setProjects(result.data);
          setProjectsState("ready");
        } else {
          setProjectsState("error");
        }
      })
      // 예상 못 한 예외도 '불러오지 못함 + 다시 시도'로 보여 로딩에 멈추지 않게 한다
      .catch(() => {
        if (!controller.signal.aborted) setProjectsState("error");
      });
    return () => controller.abort();
  }, [user, accountType, reloadProjects]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const toggleProject = (id: number) => {
    setProjectIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || submitting) return;
    if (accountType === "EXTERNAL") {
      if (!expiresOn) {
        setError(ADMIN_TEXT.externalExpiryRequired);
        return;
      }
      if (projectIds.length === 0) {
        setError(ADMIN_TEXT.externalProjectRequired);
        return;
      }
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSubmitting(true);
    setError(null);
    const result = await changeAdminUserExternalAccount({
      userId: user.id,
      accountType,
      externalExpiresOn: accountType === "EXTERNAL" ? expiresOn : null,
      externalProjectIds: accountType === "EXTERNAL" ? projectIds : [],
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    setSubmitting(false);
    if (result.ok === true) {
      onSaved(result.data);
      onClose();
      return;
    }
    const status = failureStatus(result.failure);
    if (status === 404 || status === 409) onStale(user.id);
    setError(adminErrorMessage(result.failure) || ADMIN_TEXT.externalAccountSaveFailed);
  };

  const externalAllowed = user?.systemRole === "user";
  const disabled = submitting || (accountType === "EXTERNAL" && projectsState !== "ready");

  return (
    <Modal
      open={Boolean(user)}
      title={ADMIN_TEXT.externalAccountTitle}
      description={ADMIN_TEXT.externalAccountDescription}
      onClose={() => { if (!submitting) onClose(); }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>{ADMIN_TEXT.cancel}</button>
          <button type="submit" form="external-account-form" className="btn-primary" disabled={submitting || (accountType === "EXTERNAL" && projectsState !== "ready")}>
            {submitting ? ADMIN_TEXT.saving : ADMIN_TEXT.save}
          </button>
        </>
      }
    >
      {user && (
        <form id="external-account-form" className="space-y-4" onSubmit={submit} aria-busy={submitting}>
          <div>
            <label htmlFor="external-account-type" className="mb-1 block text-xs font-medium text-foreground-800">{ADMIN_TEXT.fieldAccountType}</label>
            <select
              id="external-account-type"
              className="field text-sm"
              value={accountType}
              disabled={submitting}
              onChange={(event) => {
                const next = event.target.value as AccountTypeDto;
                setAccountType(next);
                setError(null);
              }}
            >
              <option value="INTERNAL">{ADMIN_TEXT.accountTypeInternal}</option>
              <option value="EXTERNAL" disabled={!externalAllowed}>{ADMIN_TEXT.accountTypeExternal}</option>
            </select>
          </div>

          {accountType === "EXTERNAL" && (
            <>
              <div>
                <label htmlFor="external-account-expiry" className="mb-1 block text-xs font-medium text-foreground-800">{ADMIN_TEXT.fieldExternalExpiresOn}</label>
                <input
                  id="external-account-expiry"
                  type="date"
                  min={todayLocal()}
                  className="field text-sm"
                  value={expiresOn}
                  disabled={submitting}
                  onChange={(event) => { setExpiresOn(event.target.value); setError(null); }}
                  required
                />
              </div>
              {projectsState === "error" && (
                <div role="alert" className="py-3 text-xs text-rose-600">
                  {ADMIN_TEXT.externalProjectsLoadFailed}
                  <button type="button" className="ml-2 underline" onClick={() => setReloadProjects((value) => value + 1)}>{ADMIN_TEXT.retry}</button>
                </div>
              )}
              <fieldset disabled={disabled}>
                <legend className="text-xs font-medium text-foreground-800">{ADMIN_TEXT.fieldExternalProjects}</legend>
                <p className="mt-1 text-xs text-foreground-500">{ADMIN_TEXT.externalProjectsHint}</p>
                {projectsState === "loading" && <p role="status" className="py-3 text-xs text-foreground-500">{ADMIN_TEXT.externalProjectsLoading}</p>}
                {projectsState === "ready" && projects.length === 0 && <p className="py-3 text-xs text-foreground-500">{ADMIN_TEXT.externalProjectsEmpty}</p>}
                {projectsState === "ready" && projects.length > 0 && (
                  <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-md border border-background-300 p-2">
                    {projects.map((project) => (
                      <label key={project.id} className="flex items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-background-100">
                        <input type="checkbox" className="mt-0.5" checked={projectIds.includes(project.id)} onChange={() => toggleProject(project.id)} />
                        <span><span className="font-mono text-xs text-foreground-500">{project.code}</span> {project.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            </>
          )}
          {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">{error}</p>}
        </form>
      )}
    </Modal>
  );
};

export default ExternalAccountDialog;
