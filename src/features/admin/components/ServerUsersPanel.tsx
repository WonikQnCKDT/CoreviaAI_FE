import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import RowMenu, { type RowMenuItem } from "@/components/ui/RowMenu";
import { useAuth } from "@/features/auth/authContext";
import {
  changeAdminUserAdditionalRoles,
  changeAdminUserRole,
  changeAdminUserStatus,
  fetchAdminUser,
  fetchAdminUsers,
  isKnowledgeHubAdmin,
  withKnowledgeHubAdmin,
  type AdminUser,
  type RecordStatus,
} from "@/features/admin/api/adminApi";
import { useCursorList } from "@/features/admin/hooks/useCursorList";
import { useDepartments } from "@/features/admin/hooks/useDepartments";
import ConfirmDialog, { type ConfirmPhase } from "@/features/admin/components/ConfirmDialog";
import UserFormDialog, { type UserFormMode } from "@/features/admin/components/UserFormDialog";
import UserHistoryDialog from "@/features/admin/components/UserHistoryDialog";
import ExternalAccountDialog from "@/features/admin/components/ExternalAccountDialog";
import PasswordResetDialog from "@/features/admin/components/PasswordResetDialog";
import { ADMIN_NOTICE_TEXT, ADMIN_TEXT, STATUS_TEXT, SYSTEM_ROLE_TEXT } from "@/features/admin/i18n/ko";
import { formatDateTime } from "@/features/admin/utils/adminFormat";
import { interpretAccountChangeFailure, interpretAdditionalRolesFailure } from "@/features/admin/utils/adminUserFailure";
import type { SystemRole } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";

const ROLES: SystemRole[] = ["user", "exec", "admin"];
const SEARCH_DELAY_MS = 300;

type PendingChange =
  | { kind: "role"; user: AdminUser; systemRole: SystemRole }
  | { kind: "status"; user: AdminUser; status: RecordStatus };

/** 변경 성공 안내. 실패는 각 확인 창·입력 창 안에서 보여 준다. */
type Notice = { text: string } | null;

interface ResetTarget {
  name: string;
  serverUserId: number;
  initialTemporaryPassword?: string | null;
}

/** api 모드 사용자 관리. 데이터는 모두 서버(GET /api/admin/users)에서 온다. */
const ServerUsersPanel = function () {
  const { account } = useAuth();
  const { tree: departments } = useDepartments();
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [systemRole, setSystemRole] = useState<"" | SystemRole>("");
  const [status, setStatus] = useState<"" | RecordStatus>("");
  const [formMode, setFormMode] = useState<UserFormMode | null>(null);
  const [historyUser, setHistoryUser] = useState<AdminUser | null>(null);
  const [externalAccountUser, setExternalAccountUser] = useState<AdminUser | null>(null);
  const [resetTarget, setResetTarget] = useState<ResetTarget | null>(null);
  const [resetDescription, setResetDescription] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmPhase>({ phase: "idle" });
  const [notice, setNotice] = useState<Notice>(null);
  const controllerRef = useRef<AbortController | null>(null);
  // 지식 허브 관리자 켜기·끄기(FR-ADM-13)는 확인 창 없이 줄마다 따로 저장한다. 저장 중인 줄은 다시 누를 수 없다
  const [hubSaving, setHubSaving] = useState<ReadonlySet<number>>(() => new Set());
  const [hubErrors, setHubErrors] = useState<Readonly<Record<number, string>>>({});
  const hubControllersRef = useRef(new Map<number, AbortController>());

  // 입력이 멈춘 뒤에만 검색 요청을 보낸다.
  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(keywordInput.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    const hubControllers = hubControllersRef.current;
    return () => {
      controllerRef.current?.abort();
      hubControllers.forEach((controller) => controller.abort());
      hubControllers.clear();
    };
  }, []);

  const query = useMemo(
    () => ({
      keyword,
      departmentId: departmentId ? Number(departmentId) : null,
      systemRole: systemRole || null,
      status: status || null,
    }),
    [keyword, departmentId, systemRole, status],
  );
  const fetchPage = useCallback(
    ({ cursor, signal }: { cursor: string | null; signal: AbortSignal }) => fetchAdminUsers({ ...query, cursor, signal }),
    [query],
  );
  // 조건이 바뀌어 목록을 새로 받으면 이전 목록 줄에 붙였던 지식 허브 관리자 오류는 지운다
  const [hubErrorQuery, setHubErrorQuery] = useState(query);
  if (hubErrorQuery !== query) {
    setHubErrorQuery(query);
    setHubErrors({});
  }
  const { state, reload, loadMore, replaceItem, prependItem } = useCursorList({
    queryKey: JSON.stringify(query),
    fetchPage,
  });

  const filtered = Boolean(keyword || departmentId || systemRole || status);
  const resetFilters = () => {
    setKeywordInput("");
    setKeyword("");
    setDepartmentId("");
    setSystemRole("");
    setStatus("");
  };

  /** 409·404처럼 화면 값이 낡았을 때 그 사용자만 다시 받아 바꾼다. */
  const refreshUser = useCallback(
    async (userId: number) => {
      const result = await fetchAdminUser({ userId });
      if (result.ok === true) replaceItem((item) => item.id === userId, result.data);
    },
    [replaceItem],
  );

  const sameUser = (userId: number) => (item: AdminUser) => item.id === userId;

  /* ===== 역할·상태 변경 (확인 후 실행, 503이면 같은 요청을 다시 보낼 수 있다) ===== */

  const openChange = (change: PendingChange) => {
    setPending(change);
    setConfirmState({ phase: "idle" });
  };

  const confirmChange = async () => {
    if (!pending || confirmState.phase === "submitting") return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setConfirmState({ phase: "submitting" });
    const { user } = pending;
    const result =
      pending.kind === "role"
        ? await changeAdminUserRole({ userId: user.id, systemRole: pending.systemRole, signal: controller.signal })
        : await changeAdminUserStatus({ userId: user.id, status: pending.status, signal: controller.signal });
    if (controller.signal.aborted) return;

    if (result.ok === true) {
      replaceItem(sameUser(user.id), result.data);
      setPending(null);
      setConfirmState({ phase: "idle" });
      setNotice({
        text:
          pending.kind === "role"
            ? formatLabel(ADMIN_NOTICE_TEXT.userRoleChanged, { name: user.name, role: SYSTEM_ROLE_TEXT[result.data.systemRole] })
            : formatLabel(ADMIN_NOTICE_TEXT.userStatusChanged, { name: user.name, status: STATUS_TEXT[result.data.status] }),
      });
      return;
    }
    const { message, stale } = interpretAccountChangeFailure(result.failure);
    if (stale) refreshUser(user.id);
    setConfirmState({ phase: "failed", message });
  };

  /* ===== 지식 허브 관리자 (바로 저장, 다른 추가 역할은 그대로 둔다) ===== */

  const markHubSaving = (userId: number, saving: boolean) =>
    setHubSaving((current) => {
      const next = new Set(current);
      if (saving) next.add(userId);
      else next.delete(userId);
      return next;
    });
  const setHubError = (userId: number, message: string | null) =>
    setHubErrors((current) => {
      const { [userId]: _removed, ...rest } = current;
      return message === null ? rest : { ...rest, [userId]: message };
    });

  const toggleHubAdmin = async (user: AdminUser) => {
    if (hubControllersRef.current.has(user.id)) return;
    const enabled = !isKnowledgeHubAdmin(user);
    const controller = new AbortController();
    hubControllersRef.current.set(user.id, controller);
    markHubSaving(user.id, true);
    setHubError(user.id, null);
    const result = await changeAdminUserAdditionalRoles({
      userId: user.id,
      roles: withKnowledgeHubAdmin(user.additionalRoles, enabled),
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    hubControllersRef.current.delete(user.id);
    markHubSaving(user.id, false);

    if (result.ok === true) {
      replaceItem(sameUser(user.id), result.data);
      setNotice({
        text: formatLabel(isKnowledgeHubAdmin(result.data) ? ADMIN_NOTICE_TEXT.hubAdminGranted : ADMIN_NOTICE_TEXT.hubAdminRevoked, {
          name: result.data.name,
        }),
      });
      return;
    }
    const { message, stale } = interpretAdditionalRolesFailure(result.failure);
    setHubError(user.id, message);
    if (stale) refreshUser(user.id);
  };

  const handleSaved = ({
    user,
    created,
    temporaryPassword,
  }: {
    user: AdminUser;
    created: boolean;
    temporaryPassword?: string | null;
  }) => {
    setFormMode(null);
    if (created) {
      prependItem(user);
      if (temporaryPassword) {
        // 생성 응답에 포함된 임시 비밀번호를 한 번만 표시하고 닫으면 메모리에서 지운다.
        setResetDescription(undefined);
        setResetTarget({ name: user.name, serverUserId: user.id, initialTemporaryPassword: temporaryPassword });
      } else {
        setResetDescription(ADMIN_TEXT.createdThenReset);
        setResetTarget({ name: user.name, serverUserId: user.id });
      }
      return;
    }
    replaceItem(sameUser(user.id), user);
    setNotice({ text: formatLabel(ADMIN_NOTICE_TEXT.userSaved, { name: user.name }) });
  };

  /* ===== 화면 ===== */

  const renderBody = () => {
    if (state.phase === "loading") {
      return (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {ADMIN_TEXT.loading}
        </p>
      );
    }
    if (state.phase === "error") {
      return (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{ADMIN_TEXT.loadUsersFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={reload}>
            {ADMIN_TEXT.retry}
          </button>
        </div>
      );
    }
    const { items, hasNext, more } = state;
    if (items.length === 0) {
      return (
        <EmptyState
          icon="ri-user-search-line"
          title={ADMIN_TEXT.emptyUsers}
          description={filtered ? ADMIN_TEXT.emptyUsersHint : undefined}
          action={
            filtered ? (
              <button type="button" className="btn-outline" onClick={resetFilters}>
                {ADMIN_TEXT.resetFilters}
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={() => setFormMode({ kind: "create" })}>
                {ADMIN_TEXT.addUser}
              </button>
            )
          }
        />
      );
    }
    return (
      <>
        <div className="users-table-container overflow-x-auto">
          <table className="users-table w-full border-collapse">
            <thead>
              <tr>
                <th className="th">{ADMIN_TEXT.colUser}</th>
                <th className="th w-36">{ADMIN_TEXT.colAccountType}</th>
                <th className="th users-col-expiry w-28">{ADMIN_TEXT.colExternalExpiry}</th>
                <th className="th users-col-dept w-40">{ADMIN_TEXT.colDepartment}</th>
                <th className="th users-col-job w-32">{ADMIN_TEXT.colJobTitle}</th>
                <th className="th w-40">{ADMIN_TEXT.colSystemRole}</th>
                <th className="th users-col-hub w-32">{ADMIN_TEXT.colHubAdmin}</th>
                <th className="th w-20">{ADMIN_TEXT.colStatus}</th>
                <th className="th users-col-login w-36">{ADMIN_TEXT.colLastLogin}</th>
                <th className="th users-th-manage">{ADMIN_TEXT.colManage}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((user) => {
                const { id, loginId, name, systemRole: role, status: userStatus, departmentName, jobTitle, lastLoginAt, accountType, externalExpiresOn } = user;
                const isSelf = account?.userId === id;
                const active = userStatus === "active";
                const assignableRoles = accountType === "EXTERNAL" ? ROLES.filter((item) => item === "user") : ROLES;
                const hubAdmin = isKnowledgeHubAdmin(user);
                const hubBusy = hubSaving.has(id);
                const hubError = hubErrors[id];
                const openReset = () => {
                  setResetDescription(undefined);
                  setResetTarget({ name, serverUserId: id });
                };
                const toggleStatus = () => openChange({ kind: "status", user, status: active ? "inactive" : "active" });
                // 좁은 폭에서 [수정] 말고는 ⋯ 메뉴로 접는다. 지식 허브 열을 숨긴 폭에서도 지정·해제할 수 있게 메뉴에 둔다
                const menuItems: RowMenuItem[] = [
                  { key: "external", label: ADMIN_TEXT.externalAccountButton, icon: "ri-building-line", onClick: () => setExternalAccountUser(user) },
                  { key: "history", label: BUTTON_TEXT.history, icon: "ri-history-line", onClick: () => setHistoryUser(user) },
                  { key: "reset", label: BUTTON_TEXT.resetPassword, icon: "ri-key-2-line", onClick: openReset },
                  {
                    key: "hub",
                    label: hubAdmin ? ADMIN_TEXT.hubAdminRevokeMenu : ADMIN_TEXT.hubAdminGrantMenu,
                    icon: "ri-book-shelf-line",
                    disabled: hubBusy,
                    onClick: () => void toggleHubAdmin(user),
                  },
                  {
                    key: "status",
                    label: active ? BUTTON_TEXT.deactivate : BUTTON_TEXT.activate,
                    icon: active ? "ri-user-unfollow-line" : "ri-user-follow-line",
                    disabled: isSelf,
                    danger: active,
                    onClick: toggleStatus,
                  },
                ];
                return (
                  <tr key={id} className="users-row border-b border-background-200 last:border-0">
                    <td className="td users-cell-user">
                      <span className="flex items-center gap-2">
                        <Avatar name={name} size="xs" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="block truncate text-sm font-medium text-foreground-950">{name}</span>
                            {isSelf && (
                              <span className="rounded border border-background-300 px-1 text-xs text-foreground-600">{ADMIN_TEXT.self}</span>
                            )}
                            {/* 지식 허브 열을 숨긴 폭에서는 이름 옆 배지로 보인다 */}
                            {hubAdmin && (
                              <span className="users-hub-badge whitespace-nowrap rounded border border-primary-200 bg-primary-50 px-1 text-xs text-primary-700">{ADMIN_TEXT.hubAdminBadge}</span>
                            )}
                          </span>
                          <span className="block font-mono text-xs text-foreground-500">{loginId}</span>
                          {/* 부서·직무·마지막 로그인 열을 숨긴 폭에서는 이름 아래에 보인다 */}
                          {departmentName && <span className="users-dept-line text-xs text-foreground-600">{departmentName}</span>}
                          {jobTitle && <span className="users-job-line text-xs text-foreground-600">{jobTitle}</span>}
                          <span className="users-login-line whitespace-nowrap text-xs tabular-nums text-foreground-500">
                            {lastLoginAt ? formatLabel(ADMIN_TEXT.lastLoginInline, { time: formatDateTime({ iso: lastLoginAt }) }) : ADMIN_TEXT.neverLoggedIn}
                          </span>
                          {hubError && (
                            <span role="alert" className="users-hub-line text-xs text-rose-600">
                              {hubError}
                            </span>
                          )}
                        </span>
                      </span>
                    </td>
                    <td className="td users-cell-type text-xs">
                      <span>{accountType === "EXTERNAL" ? ADMIN_TEXT.accountTypeExternal : ADMIN_TEXT.accountTypeInternal}</span>
                      {/* 만료일 열을 숨긴 폭에서는 계정 유형 아래에 보인다 */}
                      {accountType === "EXTERNAL" && externalExpiresOn && (
                        <span className="users-expiry-line whitespace-nowrap tabular-nums text-foreground-600">{formatLabel(ADMIN_TEXT.expiryInline, { date: externalExpiresOn })}</span>
                      )}
                    </td>
                    <td className="td users-col-expiry text-xs tabular-nums text-foreground-600">
                      {accountType === "EXTERNAL" && externalExpiresOn ? <time dateTime={externalExpiresOn}>{externalExpiresOn}</time> : <span className="text-foreground-400">{ADMIN_TEXT.none}</span>}
                    </td>
                    <td className="td users-col-dept text-xs">{departmentName || <span className="text-foreground-400">{ADMIN_TEXT.none}</span>}</td>
                    <td className="td users-col-job text-xs text-foreground-600">{jobTitle || <span className="text-foreground-400">{ADMIN_TEXT.none}</span>}</td>
                    <td className="td users-cell-role">
                      <label className="sr-only" htmlFor={`role-${id}`}>
                        {formatLabel(ADMIN_TEXT.userRoleAria, { name })}
                      </label>
                      <select
                        id={`role-${id}`}
                        className="field min-w-[8.5rem] text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        value={role}
                        disabled={isSelf}
                        title={isSelf ? ADMIN_TEXT.ownAccountLocked : undefined}
                        onChange={(event) => openChange({ kind: "role", user, systemRole: event.target.value as SystemRole })}
                      >
                        {assignableRoles.map((item) => (
                          <option key={item} value={item}>
                            {SYSTEM_ROLE_TEXT[item]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="td users-col-hub">
                      {/* BE와 같이 모든 사용자(비활성·경영진·시스템 관리자·본인 포함)에게 켜고 끌 수 있다(2026-12-02 결정) */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={hubAdmin}
                        aria-label={formatLabel(ADMIN_TEXT.hubAdminAria, { name })}
                        aria-busy={hubBusy}
                        aria-describedby={hubError ? `hub-error-${id}` : undefined}
                        disabled={hubBusy}
                        onClick={() => toggleHubAdmin(user)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none ${
                          hubAdmin ? "bg-primary-500" : "bg-background-300"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-5 w-5 rounded-full bg-background-50 shadow transition-transform motion-reduce:transition-none ${
                            hubAdmin ? "translate-x-5" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                      {hubError && (
                        <p id={`hub-error-${id}`} role="alert" className="mt-1 text-xs text-rose-600">
                          {hubError}
                        </p>
                      )}
                    </td>
                    <td className="td users-cell-status">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-foreground-700">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "border border-foreground-400"}`}
                          aria-hidden="true"
                        />
                        {STATUS_TEXT[userStatus]}
                      </span>
                    </td>
                    <td className="td users-col-login text-xs tabular-nums text-foreground-600">
                      {lastLoginAt ? (
                        <time dateTime={lastLoginAt}>{formatDateTime({ iso: lastLoginAt })}</time>
                      ) : (
                        <span className="text-foreground-400">{ADMIN_TEXT.neverLoggedIn}</span>
                      )}
                    </td>
                    <td className="td users-cell-manage">
                      <div className="users-actions-compact items-center gap-1">
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setFormMode({ kind: "edit", user })}>
                          {BUTTON_TEXT.edit}
                        </button>
                        <RowMenu label={ADMIN_TEXT.userMenu} name={name} items={menuItems} />
                      </div>
                      <div className="users-actions-full flex-wrap items-center gap-1">
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setExternalAccountUser(user)}>
                          {ADMIN_TEXT.externalAccountButton}
                        </button>
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setFormMode({ kind: "edit", user })}>
                          {BUTTON_TEXT.edit}
                        </button>
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setHistoryUser(user)}>
                          {BUTTON_TEXT.history}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={openReset}
                        >
                          {BUTTON_TEXT.resetPassword}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          title={isSelf ? ADMIN_TEXT.ownAccountLocked : undefined}
                          className="btn-outline px-2 py-1 text-xs"
                          onClick={toggleStatus}
                        >
                          {active ? BUTTON_TEXT.deactivate : BUTTON_TEXT.activate}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {hasNext && (
          <div className="border-t border-background-200 px-4 py-3 text-center">
            <button type="button" className="btn-outline" onClick={loadMore} disabled={more.phase === "loading"}>
              {more.phase === "loading" ? ADMIN_TEXT.loadingMore : more.phase === "error" ? ADMIN_TEXT.retry : ADMIN_TEXT.loadMore}
            </button>
            {more.phase === "error" && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {more.message}
              </p>
            )}
          </div>
        )}
      </>
    );
  };

  const pendingIsDanger = pending?.kind === "status" && pending.status === "inactive";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground-950">{ADMIN_TEXT.usersTitle}</h3>
          <p className="mt-0.5 text-xs text-foreground-500">{ADMIN_TEXT.usersDescription}</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setFormMode({ kind: "create" })}>
          <i className="ri-user-add-line" aria-hidden="true" /> {ADMIN_TEXT.addUser}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-foreground-700"
        >
          <span>{notice.text}</span>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={() => setNotice(null)}>
            {ADMIN_TEXT.close}
          </button>
        </div>
      )}

      <section className="card overflow-hidden" aria-label={ADMIN_TEXT.usersListAria}>
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-sm text-foreground-400" aria-hidden="true" />
            <input
              type="search"
              aria-label={ADMIN_TEXT.searchPlaceholder}
              className="field pl-8 text-sm"
              placeholder={ADMIN_TEXT.searchPlaceholder}
              maxLength={50}
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
            />
          </div>
          <select
            aria-label={ADMIN_TEXT.colDepartment}
            className="field w-auto min-w-[140px] text-sm"
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
          >
            <option value="">{ADMIN_TEXT.allDepartments}</option>
            {departments.map(({ department, path }) => (
              <option key={department.id} value={department.id}>
                {path}
                {department.status === "inactive" ? ADMIN_TEXT.inactiveSuffix : ""}
              </option>
            ))}
          </select>
          <select
            aria-label={ADMIN_TEXT.colSystemRole}
            className="field w-auto min-w-[130px] text-sm"
            value={systemRole}
            onChange={(event) => setSystemRole(event.target.value as "" | SystemRole)}
          >
            <option value="">{ADMIN_TEXT.allRoles}</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {SYSTEM_ROLE_TEXT[role]}
              </option>
            ))}
          </select>
          <select
            aria-label={ADMIN_TEXT.colStatus}
            className="field w-auto min-w-[110px] text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value as "" | RecordStatus)}
          >
            <option value="">{ADMIN_TEXT.allStatuses}</option>
            <option value="active">{STATUS_TEXT.active}</option>
            <option value="inactive">{STATUS_TEXT.inactive}</option>
          </select>
        </div>
        {renderBody()}
        <div className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-xs leading-5 text-foreground-500">
          {ADMIN_TEXT.serverAppliedNote} {ADMIN_TEXT.deptFilterExcludesChildren} {ADMIN_TEXT.hubAdminNote}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pending)}
        title={
          pending?.kind === "role"
            ? ADMIN_TEXT.roleChangeConfirmTitle
            : pending?.status === "inactive"
              ? ADMIN_TEXT.deactivateConfirmTitle
              : ADMIN_TEXT.activateConfirmTitle
        }
        confirmLabel={pendingIsDanger ? BUTTON_TEXT.deactivate : BUTTON_TEXT.change}
        tone={pendingIsDanger ? "danger" : "default"}
        state={confirmState}
        onConfirm={confirmChange}
        onClose={() => {
          controllerRef.current?.abort();
          setPending(null);
        }}
      >
        {pending?.kind === "role" && (
          <>
            <p>
              {formatLabel(ADMIN_TEXT.roleChangeConfirmLead, {
                name: pending.user.name,
                from: SYSTEM_ROLE_TEXT[pending.user.systemRole],
                to: SYSTEM_ROLE_TEXT[pending.systemRole],
              })}
            </p>
            <p>{ADMIN_TEXT.roleChangeConfirmBody}</p>
          </>
        )}
        {pending?.kind === "status" && (
          <>
            <p>
              {formatLabel(ADMIN_TEXT.statusChangeConfirmLead, {
                name: pending.user.name,
                status: STATUS_TEXT[pending.status],
              })}
            </p>
            <p>{pending.status === "inactive" ? ADMIN_TEXT.deactivateConfirmBody : ADMIN_TEXT.activateConfirmBody}</p>
          </>
        )}
      </ConfirmDialog>

      <UserFormDialog
        mode={formMode}
        departments={departments}
        onClose={() => setFormMode(null)}
        onSaved={handleSaved}
        onStale={refreshUser}
      />
      <UserHistoryDialog user={historyUser} departments={departments} onClose={() => setHistoryUser(null)} />
      <ExternalAccountDialog
        user={externalAccountUser}
        onClose={() => setExternalAccountUser(null)}
        onSaved={(user) => {
          replaceItem(sameUser(user.id), user);
          setNotice({ text: ADMIN_TEXT.externalAccountSaved });
        }}
        onStale={refreshUser}
      />
      <PasswordResetDialog
        target={resetTarget}
        description={resetDescription}
        onClose={() => {
          setResetTarget(null);
          setResetDescription(undefined);
        }}
      />
    </div>
  );
};

export default ServerUsersPanel;
