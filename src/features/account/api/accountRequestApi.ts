import { apiRequest, type ApiResult } from "@/shared/api/client";
import type { CursorPage } from "@/features/admin/api/adminApi";

/**
 * 계정 신청·승인 API (Confluence 02. 관리 (API) v14 'FR-ADM-10 계정 신청·승인', SCRUM-176).
 * BE는 로컬 브랜치 feature/SCRUM-176-account-approval 구현(develop 미반영)이라 명세 계약으로 만든다.
 * - 신청·상태 조회: 로그인 없이(public). 세션 재발급·종료 처리를 하지 않는다.
 * - 목록·승인·반려: SYSTEM_ADMIN만(그 외 404). 승인은 활성 사용자를 만들지만 비밀번호는 없다
 *   (로그인은 POST /api/admin/users/{userId}/password-reset 이후).
 */

export type AccountRequestStatus = "pending" | "approved" | "rejected";
export type ApprovalRole = "SYSTEM_ADMIN" | "EXECUTIVE" | "USER";

type StatusDto = "PENDING" | "APPROVED" | "REJECTED";
const STATUS_FROM_DTO: Record<StatusDto, AccountRequestStatus> = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" };
const STATUS_TO_DTO: Record<AccountRequestStatus, StatusDto> = { pending: "PENDING", approved: "APPROVED", rejected: "REJECTED" };

interface SubmitResultDto {
  id: number;
  loginId: string;
  status: StatusDto;
  createdAt: string;
}

interface StatusResultDto {
  status: StatusDto;
  rejectReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

interface AdminRequestDto {
  id: number;
  loginId: string;
  name: string;
  departmentId: number | null;
  departmentName: string | null;
  purpose: string;
  status: StatusDto;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  userId: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface CursorPageDto<T> {
  items: T[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

export interface AccountRequestInput {
  loginId: string;
  name: string;
  purpose: string;
}

export interface SubmittedRequest {
  id: number;
  loginId: string;
  status: AccountRequestStatus;
  createdAt: string;
}

export interface RequestStatusView {
  status: AccountRequestStatus;
  /** 반려일 때만 */
  rejectReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminAccountRequest {
  id: number;
  loginId: string;
  name: string;
  departmentId: number | null;
  departmentName: string | null;
  purpose: string;
  status: AccountRequestStatus;
  rejectReason: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  /** 승인으로 만든 사용자 ID */
  userId: number | null;
  version: number;
  createdAt: string;
}

const has = <K extends string>(map: Record<K, unknown>, key: unknown): key is K => typeof key === "string" && Object.hasOwn(map, key);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const nullableText = (value: unknown) => (typeof value === "string" ? value : null);
const brokenResponse = { ok: false as const, failure: { kind: "http" as const, status: 500, code: null, message: null } };

export const toAdminRequest = (dto: AdminRequestDto): AdminAccountRequest | null =>
  dto && typeof dto.id === "number" && dto.id > 0 && has(STATUS_FROM_DTO, dto.status)
    ? {
        id: dto.id,
        loginId: text(dto.loginId),
        name: text(dto.name),
        departmentId: typeof dto.departmentId === "number" ? dto.departmentId : null,
        departmentName: nullableText(dto.departmentName),
        purpose: text(dto.purpose),
        status: STATUS_FROM_DTO[dto.status],
        rejectReason: nullableText(dto.rejectReason),
        reviewerName: nullableText(dto.reviewerName),
        reviewedAt: nullableText(dto.reviewedAt),
        userId: typeof dto.userId === "number" && dto.userId > 0 ? dto.userId : null,
        version: typeof dto.version === "number" ? dto.version : 0,
        createdAt: text(dto.createdAt),
      }
    : null;

/* ===== 공개(로그인 없음) ===== */

/** POST /api/account-requests — 신청. 부서는 보내지 않는다(로그인 전에는 부서 목록을 받을 수 없다. 관리자가 승인 때 지정) */
export const submitAccountRequest = async function ({ input, signal }: { input: AccountRequestInput; signal?: AbortSignal }): Promise<ApiResult<SubmittedRequest>> {
  const result = await apiRequest<SubmitResultDto>(
    {
      method: "POST",
      path: "/account-requests",
      body: { loginId: input.loginId.trim(), name: input.name.trim(), purpose: input.purpose.trim() },
      signal,
      scope: "public",
    },
  );
  if (result.ok === false) return result;
  const dto = result.data;
  if (!dto || typeof dto.id !== "number" || !has(STATUS_FROM_DTO, dto.status)) return brokenResponse;
  return { ok: true, data: { id: dto.id, loginId: text(dto.loginId), status: STATUS_FROM_DTO[dto.status], createdAt: text(dto.createdAt) } };
};

/** GET /api/account-requests/status?loginId&name — 둘 다 맞아야 한다. 틀리면 존재 여부와 무관하게 같은 404 */
export const fetchAccountRequestStatus = async function ({
  loginId,
  name,
  signal,
}: {
  loginId: string;
  name: string;
  signal?: AbortSignal;
}): Promise<ApiResult<RequestStatusView>> {
  const query = new URLSearchParams({ loginId: loginId.trim(), name: name.trim() }).toString();
  const result = await apiRequest<StatusResultDto>({ path: `/account-requests/status?${query}`, signal, scope: "public" });
  if (result.ok === false) return result;
  const dto = result.data;
  if (!dto || !has(STATUS_FROM_DTO, dto.status)) return brokenResponse;
  return {
    ok: true,
    data: { status: STATUS_FROM_DTO[dto.status], rejectReason: nullableText(dto.rejectReason), createdAt: text(dto.createdAt), reviewedAt: nullableText(dto.reviewedAt) },
  };
};

/* ===== 시스템 관리자 ===== */

/** GET /api/admin/account-requests?status&cursor&size — id 오름차순 커서 */
export const fetchAdminAccountRequests = async function ({
  status,
  cursor,
  size = 20,
  signal,
}: {
  status: AccountRequestStatus | null;
  cursor: string | null;
  size?: number;
  signal?: AbortSignal;
}): Promise<ApiResult<CursorPage<AdminAccountRequest>>> {
  const search = new URLSearchParams({ size: String(size) });
  if (status) search.set("status", STATUS_TO_DTO[status]);
  if (cursor) search.set("cursor", cursor);
  const result = await apiRequest<CursorPageDto<AdminRequestDto>>({ path: `/admin/account-requests?${search.toString()}`, signal });
  if (result.ok === false) return result;
  const page = result.data;
  return {
    ok: true,
    data: {
      items: (Array.isArray(page?.items) ? page.items : []).map(toAdminRequest).filter((r): r is AdminAccountRequest => r !== null),
      nextCursor: typeof page?.nextCursor === "string" ? page.nextCursor : null,
      hasNext: page?.hasNext === true,
    },
  };
};

const review = async function (path: string, body: unknown, signal?: AbortSignal): Promise<ApiResult<AdminAccountRequest>> {
  const result = await apiRequest<AdminRequestDto>({ method: "POST", path, body, signal });
  if (result.ok === false) return result;
  const request = toAdminRequest(result.data);
  return request ? { ok: true, data: request } : brokenResponse;
};

export interface ApprovalInput {
  systemRole: ApprovalRole;
  /** null이면 신청 때 부서(없으면 SYSTEM_ADMIN이 아닌 역할은 400 DEPARTMENT_REQUIRED) */
  departmentId: number | null;
  jobTitle: string;
}

/** POST /api/admin/account-requests/{id}/approve — 대기 신청만. version이 다르면 409 */
export const approveAccountRequest = function ({ requestId, version, input, signal }: { requestId: number; version: number; input: ApprovalInput; signal?: AbortSignal }) {
  return review(
    `/admin/account-requests/${encodeURIComponent(String(requestId))}/approve`,
    { version, systemRole: input.systemRole, departmentId: input.departmentId, jobTitle: input.jobTitle.trim() || null },
    signal,
  );
};

/** POST /api/admin/account-requests/{id}/reject — 사유 필수(500자 이하) */
export const rejectAccountRequest = function ({ requestId, version, rejectReason, signal }: { requestId: number; version: number; rejectReason: string; signal?: AbortSignal }) {
  return review(`/admin/account-requests/${encodeURIComponent(String(requestId))}/reject`, { version, rejectReason: rejectReason.trim() }, signal);
};
