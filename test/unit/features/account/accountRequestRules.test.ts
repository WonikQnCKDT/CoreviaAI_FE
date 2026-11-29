import { describe, expect, it } from "vitest";
import {
  interpretAccountFailure,
  validateApply,
  validateApprove,
  validateRejectReason,
  validateStatusLookup,
} from "@/features/account/utils/accountRequestRules";
import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";

describe("계정 신청 입력 규칙 (FR-ADM-10)", () => {
  it("이름·아이디·사용 목적이 있으면 신청할 수 있다", () => {
    expect(validateApply({ loginId: "hong.gd", name: "홍길동", purpose: "프로젝트 협업" })).toBeNull();
  });

  it("빈 사용 목적, 긴 이름, 허용되지 않은 아이디는 거절한다", () => {
    expect(validateApply({ loginId: "hong.gd", name: "홍길동", purpose: "  " })).toBe(ACCOUNT_TEXT.purposeRequired);
    expect(validateApply({ loginId: "hong.gd", name: "가".repeat(51), purpose: "협업" })).toBe(ACCOUNT_TEXT.nameTooLong);
    expect(validateApply({ loginId: "홍길동", name: "홍길동", purpose: "협업" })).toBe(ACCOUNT_TEXT.loginIdInvalid);
    expect(validateApply({ loginId: "a".repeat(51), name: "홍길동", purpose: "협업" })).toBe(ACCOUNT_TEXT.loginIdTooLong);
  });

  it("상태 조회는 아이디와 이름이 모두 있어야 한다", () => {
    expect(validateStatusLookup({ loginId: "hong.gd", name: "홍길동" })).toBeNull();
    expect(validateStatusLookup({ loginId: "", name: "홍길동" })).toBe(ACCOUNT_TEXT.loginIdRequired);
    expect(validateStatusLookup({ loginId: "hong.gd", name: " " })).toBe(ACCOUNT_TEXT.nameRequired);
  });

  it("반려 사유는 비울 수 없고 500자를 넘길 수 없다", () => {
    expect(validateRejectReason("  ")).toBe(ACCOUNT_TEXT.rejectReasonRequired);
    expect(validateRejectReason("소속 확인 불가")).toBeNull();
    expect(validateRejectReason("가".repeat(501))).toBe(ACCOUNT_TEXT.rejectReasonTooLong);
  });

  it("시스템 관리자가 아니면 부서가 필요하고, 관리자는 부서 없이 승인할 수 있다", () => {
    expect(validateApprove({ systemRole: "USER", departmentId: null, jobTitle: "" })).toBe(ACCOUNT_TEXT.departmentRequired);
    expect(validateApprove({ systemRole: "USER", departmentId: 3, jobTitle: "백엔드" })).toBeNull();
    expect(validateApprove({ systemRole: "SYSTEM_ADMIN", departmentId: null, jobTitle: "" })).toBeNull();
    expect(validateApprove({ systemRole: "USER", departmentId: 3, jobTitle: "가".repeat(51) })).toBe(ACCOUNT_TEXT.jobTitleHint);
  });

  it("없는 신청과 중복 신청은 구분되는 안내를 준다", () => {
    expect(interpretAccountFailure({ kind: "http", status: 404, code: "ACCOUNT_REQUEST_NOT_FOUND", message: "없음" })).toBe(
      ACCOUNT_TEXT.notFound,
    );
    expect(interpretAccountFailure({ kind: "http", status: 409, code: "DUPLICATE_ACCOUNT_REQUEST", message: "중복" })).toBe(
      ACCOUNT_TEXT.duplicate,
    );
    expect(interpretAccountFailure({ kind: "network" })).toBe(ACCOUNT_TEXT.network);
  });
});
