import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";

const LOGIN_ID_PATTERN = /^[A-Za-z0-9._-]+$/;

export interface ApplyInput {
  loginId: string;
  name: string;
  purpose: string;
}

export interface StatusInput {
  loginId: string;
  name: string;
}

export interface ApproveInput {
  systemRole: "SYSTEM_ADMIN" | "EXECUTIVE" | "USER";
  departmentId: number | null;
  jobTitle: string;
}

/** 신청 입력 검증. 통과하면 null. 서버 검증과 같은 길이·문자 제한을 화면에서 먼저 걸러 낸다. */
export const validateApply = function ({ loginId, name, purpose }: ApplyInput): string | null {
  const id = loginId.trim();
  const person = name.trim();
  const reason = purpose.trim();
  if (!id) return ACCOUNT_TEXT.loginIdRequired;
  if (id.length > 50) return ACCOUNT_TEXT.loginIdTooLong;
  if (!LOGIN_ID_PATTERN.test(id)) return ACCOUNT_TEXT.loginIdInvalid;
  if (!person) return ACCOUNT_TEXT.nameRequired;
  if (person.length > 50) return ACCOUNT_TEXT.nameTooLong;
  if (!reason) return ACCOUNT_TEXT.purposeRequired;
  if (reason.length > 500) return ACCOUNT_TEXT.purposeTooLong;
  return null;
};

export const validateStatusLookup = function ({ loginId, name }: StatusInput): string | null {
  const id = loginId.trim();
  const person = name.trim();
  if (!id) return ACCOUNT_TEXT.loginIdRequired;
  if (id.length > 50) return ACCOUNT_TEXT.loginIdTooLong;
  if (!person) return ACCOUNT_TEXT.nameRequired;
  if (person.length > 50) return ACCOUNT_TEXT.nameTooLong;
  return null;
};

export const validateRejectReason = function (reason: string): string | null {
  const value = reason.trim();
  if (!value) return ACCOUNT_TEXT.rejectReasonRequired;
  if (value.length > 500) return ACCOUNT_TEXT.rejectReasonTooLong;
  return null;
};

/** 시스템 관리자가 아니면 부서가 필요하다. 직무는 비워도 된다. */
export const validateApprove = function ({ systemRole, departmentId, jobTitle }: ApproveInput): string | null {
  if (jobTitle.trim().length > 50) return ACCOUNT_TEXT.jobTitleHint;
  if (systemRole !== "SYSTEM_ADMIN" && departmentId === null) return ACCOUNT_TEXT.departmentRequired;
  return null;
};

export const interpretAccountFailure = function (failure: ApiFailure): string {
  if (failure.kind === "network" || failure.kind === "timeout") return ACCOUNT_TEXT.network;
  if (failure.kind === "aborted") return ACCOUNT_TEXT.failed;
  switch (failure.code) {
    case "ACCOUNT_REQUEST_NOT_FOUND":
      return ACCOUNT_TEXT.notFound;
    case "DUPLICATE_ACCOUNT_REQUEST":
      return ACCOUNT_TEXT.duplicate;
    case "DUPLICATE_LOGIN_ID":
      return ACCOUNT_TEXT.duplicateLoginId;
    case "CONCURRENT_MODIFICATION":
      return ACCOUNT_TEXT.versionConflict;
    case "ACCOUNT_REQUEST_ALREADY_REVIEWED":
      return ACCOUNT_TEXT.alreadyReviewed;
    case "DEPARTMENT_REQUIRED":
      return ACCOUNT_TEXT.departmentRequired;
    default:
      return failure.message || ACCOUNT_TEXT.failed;
  }
};
