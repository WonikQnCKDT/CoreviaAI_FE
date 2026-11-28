import type { ApiFailure } from "@/shared/api/client";
import type { AccountRequestInput, ApprovalInput, ApprovalRole } from "@/features/account/api/accountRequestApi";
import { ACCOUNT_REQUEST_TEXT, ADMIN_ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import { adminErrorMessage, failureStatus } from "@/features/admin/utils/adminFormat";

/** 명세(02. 관리 FR-ADM-10) 입력 규칙. 서버도 같은 규칙으로 검증하며 최종 판정은 서버가 한다 */
export const LOGIN_ID_PATTERN = /^[A-Za-z0-9._-]+$/;
export const MAX_LOGIN_ID = 50;
export const MAX_NAME = 50;
export const MAX_PURPOSE = 500;
export const MAX_JOB_TITLE = 50;
export const MAX_REJECT_REASON = 500;

// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL = /[\u0000-\u001f\u007f]/;
// 사용 목적·반려 사유는 여러 줄을 허용한다(줄바꿈·탭 제외 제어 문자만 막는다)
// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL_MULTILINE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type RequestField = "loginId" | "name" | "purpose";
export type RequestErrors = Partial<Record<RequestField, string>>;

export const validateAccountRequest = function (input: AccountRequestInput): RequestErrors {
  const errors: RequestErrors = {};
  const loginId = input.loginId.trim();
  if (!loginId) errors.loginId = ACCOUNT_REQUEST_TEXT.loginIdRequired;
  else if (loginId.length > MAX_LOGIN_ID) errors.loginId = ACCOUNT_REQUEST_TEXT.loginIdTooLong;
  else if (!LOGIN_ID_PATTERN.test(loginId)) errors.loginId = ACCOUNT_REQUEST_TEXT.loginIdFormat;
  const name = input.name.trim();
  if (!name) errors.name = ACCOUNT_REQUEST_TEXT.nameRequired;
  else if (name.length > MAX_NAME) errors.name = ACCOUNT_REQUEST_TEXT.nameTooLong;
  else if (CONTROL.test(name)) errors.name = ACCOUNT_REQUEST_TEXT.controlCharacter;
  const purpose = input.purpose.trim();
  if (!purpose) errors.purpose = ACCOUNT_REQUEST_TEXT.purposeRequired;
  else if (purpose.length > MAX_PURPOSE) errors.purpose = ACCOUNT_REQUEST_TEXT.purposeTooLong;
  else if (CONTROL_MULTILINE.test(purpose)) errors.purpose = ACCOUNT_REQUEST_TEXT.controlCharacter;
  return errors;
};

/** 상태 조회 입력: 아이디·이름 둘 다(서버는 빠지면 400) */
export const validateStatusLookup = function ({ loginId, name }: { loginId: string; name: string }): RequestErrors {
  const errors: RequestErrors = {};
  if (!loginId.trim()) errors.loginId = ACCOUNT_REQUEST_TEXT.loginIdRequired;
  else if (loginId.trim().length > MAX_LOGIN_ID) errors.loginId = ACCOUNT_REQUEST_TEXT.loginIdTooLong;
  if (!name.trim()) errors.name = ACCOUNT_REQUEST_TEXT.nameRequired;
  else if (name.trim().length > MAX_NAME) errors.name = ACCOUNT_REQUEST_TEXT.nameTooLong;
  return errors;
};

const commonPublic = function (failure: ApiFailure): string {
  if (failure.kind === "network") return ACCOUNT_REQUEST_TEXT.network;
  if (failure.kind === "timeout") return ACCOUNT_REQUEST_TEXT.timeout;
  if (failure.kind === "http" && failure.status >= 500) return ACCOUNT_REQUEST_TEXT.serverError;
  return ACCOUNT_REQUEST_TEXT.unknown;
};

/**
 * 신청 실패. 409(DUPLICATE_LOGIN_ID·DUPLICATE_ACCOUNT_REQUEST)는 한 문구로 묶는다.
 * 400은 서버 메시지(부서 비활성 등), 404는 API 미배포로 본다(신청은 부서를 보내지 않아 DEPARTMENT_NOT_FOUND가 나지 않는다).
 */
export const interpretSubmitFailure = function (failure: ApiFailure): string {
  if (failure.kind !== "http") return commonPublic(failure);
  if (failure.status === 409) return ACCOUNT_REQUEST_TEXT.duplicate;
  if (failure.status === 400) return failure.message || ACCOUNT_REQUEST_TEXT.unknown;
  if (failure.status === 404) return ACCOUNT_REQUEST_TEXT.unavailable;
  return commonPublic(failure);
};

/** 상태 조회 실패. 404는 '일치하는 신청 없음' 한 문구(아이디만 맞았는지 알려 주지 않는다) */
export const interpretLookupFailure = function (failure: ApiFailure): string {
  if (failure.kind !== "http") return commonPublic(failure);
  if (failure.status === 404) return ACCOUNT_REQUEST_TEXT.notFound;
  if (failure.status === 400) return failure.message || ACCOUNT_REQUEST_TEXT.unknown;
  return commonPublic(failure);
};

/* ===== 관리자 승인·반려 ===== */

export type ApprovalErrors = Partial<Record<"department" | "jobTitle" | "adminConfirm", string>>;

export const validateApproval = function (
  input: ApprovalInput,
  { requestedDepartmentId, adminConfirmed }: { requestedDepartmentId: number | null; adminConfirmed: boolean },
): ApprovalErrors {
  const errors: ApprovalErrors = {};
  if (input.systemRole !== "SYSTEM_ADMIN" && input.departmentId === null && requestedDepartmentId === null) {
    errors.department = ADMIN_ACCOUNT_REQUEST_TEXT.departmentRequired;
  }
  if (input.jobTitle.trim().length > MAX_JOB_TITLE) errors.jobTitle = ADMIN_ACCOUNT_REQUEST_TEXT.jobTitleTooLong;
  // 시스템 관리자 부여는 한 번 더 확인받는다(최소 권한이 기본)
  if (input.systemRole === "SYSTEM_ADMIN" && !adminConfirmed) errors.adminConfirm = ADMIN_ACCOUNT_REQUEST_TEXT.adminConfirmRequired;
  return errors;
};

export const validateRejectReason = function (reason: string): string | null {
  const value = reason.trim();
  if (!value) return ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonRequired;
  if (value.length > MAX_REJECT_REASON) return ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonTooLong;
  if (CONTROL_MULTILINE.test(value)) return ACCOUNT_REQUEST_TEXT.controlCharacter;
  return null;
};

/**
 * 승인·반려 실패. 409는 이미 처리됨·동시 수정·아이디 중복이 같은 status라 목록을 다시 받고 서버 메시지를 보인다
 * (status 안의 구분은 메시지로만 알 수 있어 분기하지 않는다). 404는 신청·부서 없음 → 다시 받는다. 400은 서버 메시지.
 */
export const interpretReviewFailure = function (failure: ApiFailure): { message: string; stale: boolean } {
  const status = failureStatus(failure);
  if (status === 409) return { message: failure.kind === "http" && failure.message ? failure.message : ADMIN_ACCOUNT_REQUEST_TEXT.concurrent, stale: true };
  if (status === 404) return { message: ADMIN_ACCOUNT_REQUEST_TEXT.notFound, stale: true };
  return { message: adminErrorMessage(failure), stale: false };
};

export const APPROVAL_ROLES: readonly ApprovalRole[] = ["USER", "EXECUTIVE", "SYSTEM_ADMIN"];
