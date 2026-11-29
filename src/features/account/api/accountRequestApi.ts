import { apiRequest, type ApiResult } from "@/shared/api/client";

export type AccountRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type AccountSystemRole = "SYSTEM_ADMIN" | "EXECUTIVE" | "USER";

export interface ApplyDepartment {
  id: number;
  parentId: number | null;
  name: string;
}

export interface SubmittedAccountRequest {
  id: number;
  loginId: string;
  status: AccountRequestStatus;
  createdAt: string;
}

export interface AccountRequestStatusView {
  status: AccountRequestStatus;
  rejectReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AccountRequestItem {
  id: number;
  loginId: string;
  name: string;
  departmentId: number | null;
  departmentName: string | null;
  purpose: string;
  status: AccountRequestStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  userId: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

/** GET /api/account-requests/departments — 로그인 전 신청 화면용 활성 부서 */
export const fetchApplyDepartments = function ({ signal }: { signal?: AbortSignal } = {}) {
  return apiRequest<ApplyDepartment[]>({
    method: "GET",
    path: "/account-requests/departments",
    signal,
    scope: "public",
  });
};

/** POST /api/account-requests */
export const submitAccountRequest = function ({
  loginId,
  name,
  departmentId,
  purpose,
  signal,
}: {
  loginId: string;
  name: string;
  departmentId: number | null;
  purpose: string;
  signal?: AbortSignal;
}) {
  return apiRequest<SubmittedAccountRequest>({
    method: "POST",
    path: "/account-requests",
    body: {
      loginId: loginId.trim(),
      name: name.trim(),
      departmentId,
      purpose: purpose.trim(),
    },
    signal,
    scope: "public",
  });
};

/** GET /api/account-requests/status */
export const fetchAccountRequestStatus = function ({
  loginId,
  name,
  signal,
}: {
  loginId: string;
  name: string;
  signal?: AbortSignal;
}) {
  const query = new URLSearchParams({ loginId: loginId.trim(), name: name.trim() });
  return apiRequest<AccountRequestStatusView>({
    method: "GET",
    path: `/account-requests/status?${query.toString()}`,
    signal,
    scope: "public",
  });
};

/** GET /api/admin/account-requests */
export const fetchAdminAccountRequests = function ({
  status,
  cursor,
  size = 20,
  signal,
}: {
  status?: AccountRequestStatus | null;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}) {
  const query = new URLSearchParams({ size: String(size) });
  if (status) query.set("status", status);
  if (cursor) query.set("cursor", cursor);
  return apiRequest<CursorPage<AccountRequestItem>>({
    path: `/admin/account-requests?${query.toString()}`,
    signal,
  });
};

/** POST /api/admin/account-requests/{id}/approve */
export const approveAccountRequest = function ({
  requestId,
  version,
  systemRole,
  departmentId,
  jobTitle,
  signal,
}: {
  requestId: number;
  version: number;
  systemRole: AccountSystemRole;
  departmentId: number | null;
  jobTitle: string;
  signal?: AbortSignal;
}): Promise<ApiResult<AccountRequestItem>> {
  return apiRequest<AccountRequestItem>({
    method: "POST",
    path: `/admin/account-requests/${encodeURIComponent(String(requestId))}/approve`,
    body: {
      version,
      systemRole,
      departmentId,
      jobTitle: jobTitle.trim() || null,
    },
    signal,
  });
};

/** POST /api/admin/account-requests/{id}/reject */
export const rejectAccountRequest = function ({
  requestId,
  version,
  rejectReason,
  signal,
}: {
  requestId: number;
  version: number;
  rejectReason: string;
  signal?: AbortSignal;
}) {
  return apiRequest<AccountRequestItem>({
    method: "POST",
    path: `/admin/account-requests/${encodeURIComponent(String(requestId))}/reject`,
    body: { version, rejectReason: rejectReason.trim() },
    signal,
  });
};
