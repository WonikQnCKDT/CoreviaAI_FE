import { useCallback } from "react";
import Modal from "@/components/ui/Modal";
import { fetchUserHistories, type AdminUser, type HistoryChange } from "@/features/admin/api/adminApi";
import { useCursorList } from "@/features/admin/hooks/useCursorList";
import type { DepartmentNode } from "@/features/admin/hooks/useDepartments";
import {
  ADDITIONAL_ROLE_TEXT,
  ADMIN_TEXT,
  HISTORY_ACTION_TEXT,
  HISTORY_FIELD_TEXT,
  STATUS_TEXT,
  SYSTEM_ROLE_TEXT,
} from "@/features/admin/i18n/ko";
import { formatDateTime } from "@/features/admin/utils/adminFormat";

interface UserHistoryDialogProps {
  user: AdminUser | null;
  departments: DepartmentNode[];
  onClose: () => void;
}

// 서버 값 → 문구. 읽을 때마다 현재 언어 문구를 쓰도록 getter로 둔다.
const ROLE_VALUE_TEXT: Record<string, string> = {
  get SYSTEM_ADMIN() {
    return SYSTEM_ROLE_TEXT.admin;
  },
  get EXECUTIVE() {
    return SYSTEM_ROLE_TEXT.exec;
  },
  get USER() {
    return SYSTEM_ROLE_TEXT.user;
  },
};
const STATUS_VALUE_TEXT: Record<string, string> = {
  get ACTIVE() {
    return STATUS_TEXT.active;
  },
  get INACTIVE() {
    return STATUS_TEXT.inactive;
  },
};

/** 변경 전후 값을 사람이 읽을 수 있는 글자로 바꾼다. */
const describeValue = function ({
  field,
  value,
  departments,
}: {
  field: string;
  value: unknown;
  departments: DepartmentNode[];
}): string {
  if (value === null || value === undefined || value === "") return ADMIN_TEXT.none;
  if (field === "systemRole") return ROLE_VALUE_TEXT[String(value)] ?? String(value);
  if (field === "status") return STATUS_VALUE_TEXT[String(value)] ?? String(value);
  // 추가 역할은 정렬된 역할 이름 목록이다(빈 목록 = 없음)
  if (field === "additionalRoles" && Array.isArray(value)) {
    return value.length === 0 ? ADMIN_TEXT.none : value.map((role) => ADDITIONAL_ROLE_TEXT[String(role)] ?? String(role)).join(", ");
  }
  if (field === "departmentId") {
    const found = departments.find(({ department }) => department.id === Number(value));
    return found ? found.path : `#${String(value)}`;
  }
  if (typeof value === "boolean") return value ? ADMIN_TEXT.booleanTrue : ADMIN_TEXT.booleanFalse;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const HistoryList = function ({ user, departments }: { user: AdminUser; departments: DepartmentNode[] }) {
  const { id: userId } = user;
  const fetchPage = useCallback(
    ({ cursor, signal }: { cursor: string | null; signal: AbortSignal }) => fetchUserHistories({ userId, cursor, signal }),
    [userId],
  );
  const { state, reload, loadMore } = useCursorList({ queryKey: String(userId), fetchPage });

  if (state.phase === "loading") {
    return (
      <p role="status" className="py-8 text-center text-sm text-foreground-500">
        {ADMIN_TEXT.loading}
      </p>
    );
  }
  if (state.phase === "error") {
    return (
      <div role="alert" className="py-8 text-center">
        <p className="text-sm font-medium text-foreground-900">{ADMIN_TEXT.loadHistoryFailed}</p>
        <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
        <button type="button" className="btn-outline mt-3" onClick={reload}>
          {ADMIN_TEXT.retry}
        </button>
      </div>
    );
  }
  const { items, hasNext, more } = state;
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-foreground-500">{ADMIN_TEXT.emptyHistory}</p>;
  }

  const renderChange = ({ field, before, after }: HistoryChange) => (
    <li key={field} className="text-xs leading-5 text-foreground-700">
      <span className="text-foreground-500">{HISTORY_FIELD_TEXT[field] ?? field}</span>{" "}
      {describeValue({ field, value: before, departments })}
      <span className="mx-1 text-foreground-400" aria-label={ADMIN_TEXT.historyArrowAria}>
        →
      </span>
      {describeValue({ field, value: after, departments })}
    </li>
  );

  return (
    <div>
      <ol className="divide-y divide-background-200">
        {items.map(({ id, action, actorName, changes, ipAddress, occurredAt }) => (
          <li key={id} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm font-medium text-foreground-950">{HISTORY_ACTION_TEXT[action] ?? action}</p>
              <time dateTime={occurredAt} className="text-xs tabular-nums text-foreground-500">
                {formatDateTime({ iso: occurredAt })}
              </time>
            </div>
            <p className="mt-0.5 text-xs text-foreground-500">
              {actorName} · <span className="font-mono">{ipAddress}</span>
            </p>
            {changes.length > 0 && <ul className="mt-1.5 space-y-0.5">{changes.map(renderChange)}</ul>}
          </li>
        ))}
      </ol>
      {hasNext && (
        <div className="pt-2 text-center">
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
    </div>
  );
};

const UserHistoryDialog = function ({ user, departments, onClose }: UserHistoryDialogProps) {
  return (
    <Modal
      open={Boolean(user)}
      title={`${ADMIN_TEXT.history}${user ? ` · ${user.name}` : ""}`}
      description={ADMIN_TEXT.historyDescription}
      onClose={onClose}
      width="max-w-xl"
    >
      {user && <HistoryList user={user} departments={departments} />}
    </Modal>
  );
};

export default UserHistoryDialog;
