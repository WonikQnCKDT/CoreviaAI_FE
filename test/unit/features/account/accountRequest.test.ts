import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import {
  approveAccountRequest,
  fetchAccountRequestStatus,
  fetchAdminAccountRequests,
  rejectAccountRequest,
  submitAccountRequest,
} from "@/features/account/api/accountRequestApi";
import { ACCOUNT_REQUEST_TEXT, ADMIN_ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import {
  interpretLookupFailure,
  interpretReviewFailure,
  interpretSubmitFailure,
  validateAccountRequest,
  validateApproval,
  validateRejectReason,
  validateStatusLookup,
} from "@/features/account/utils/accountRequestRules";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });
const valid = { loginId: "hong.gd", name: "홍길동", purpose: "구매 프로젝트 관리" };

describe("계정 신청 입력 검증 (FR-ADM-10 명세 규칙)", () => {
  it("정상 입력은 오류가 없다(앞뒤 공백은 지우고 본다)", () => {
    expect(validateAccountRequest({ loginId: " hong.gd ", name: " 홍길동 ", purpose: " 목적 " })).toEqual({});
  });

  it("아이디: 비었으면·51자·허용 문자 밖(한글·공백·@)이면 거부, 50자와 . _ -는 허용", () => {
    expect(validateAccountRequest({ ...valid, loginId: "" }).loginId).toBe(ACCOUNT_REQUEST_TEXT.loginIdRequired);
    expect(validateAccountRequest({ ...valid, loginId: "a".repeat(51) }).loginId).toBe(ACCOUNT_REQUEST_TEXT.loginIdTooLong);
    expect(validateAccountRequest({ ...valid, loginId: "a".repeat(50) }).loginId).toBeUndefined();
    for (const bad of ["홍길동", "hong gd", "hong@corp"]) expect(validateAccountRequest({ ...valid, loginId: bad }).loginId).toBe(ACCOUNT_REQUEST_TEXT.loginIdFormat);
    expect(validateAccountRequest({ ...valid, loginId: "a.b_c-1" }).loginId).toBeUndefined();
  });

  it("이름 50/51자, 사용 목적 500/501자, 목적의 줄바꿈은 허용하고 다른 제어 문자는 거부", () => {
    expect(validateAccountRequest({ ...valid, name: "가".repeat(50) }).name).toBeUndefined();
    expect(validateAccountRequest({ ...valid, name: "가".repeat(51) }).name).toBe(ACCOUNT_REQUEST_TEXT.nameTooLong);
    expect(validateAccountRequest({ ...valid, name: "홍\t길동" }).name).toBe(ACCOUNT_REQUEST_TEXT.controlCharacter);
    expect(validateAccountRequest({ ...valid, purpose: "가".repeat(500) }).purpose).toBeUndefined();
    expect(validateAccountRequest({ ...valid, purpose: "가".repeat(501) }).purpose).toBe(ACCOUNT_REQUEST_TEXT.purposeTooLong);
    expect(validateAccountRequest({ ...valid, purpose: "첫 줄\n둘째 줄" }).purpose).toBeUndefined();
    expect(validateAccountRequest({ ...valid, purpose: `목적${String.fromCharCode(7)}` }).purpose).toBe(ACCOUNT_REQUEST_TEXT.controlCharacter);
    expect(validateAccountRequest({ ...valid, purpose: "  " }).purpose).toBe(ACCOUNT_REQUEST_TEXT.purposeRequired);
  });

  it("상태 조회는 아이디·이름 둘 다 필요", () => {
    expect(validateStatusLookup({ loginId: "hong", name: "" })).toEqual({ name: ACCOUNT_REQUEST_TEXT.nameRequired });
    expect(validateStatusLookup({ loginId: " ", name: "홍" })).toEqual({ loginId: ACCOUNT_REQUEST_TEXT.loginIdRequired });
  });
});

describe("계정 신청 실패 해석", () => {
  it("신청: 409는 중복 한 문구, 404는 기능 미배포, 400은 서버 메시지, 5xx·네트워크", () => {
    expect(interpretSubmitFailure(http(409, "DUPLICATE_LOGIN_ID"))).toBe(ACCOUNT_REQUEST_TEXT.duplicate);
    expect(interpretSubmitFailure(http(404))).toBe(ACCOUNT_REQUEST_TEXT.unavailable);
    expect(interpretSubmitFailure(http(400, "아이디 형식을 확인해 주세요"))).toBe("아이디 형식을 확인해 주세요");
    expect(interpretSubmitFailure(http(503))).toBe(ACCOUNT_REQUEST_TEXT.serverError);
    expect(interpretSubmitFailure({ kind: "network" })).toBe(ACCOUNT_REQUEST_TEXT.network);
  });

  it("상태 조회: 404는 '일치하는 신청 없음' 한 문구(아이디만 맞았는지 알리지 않는다)", () => {
    expect(interpretLookupFailure(http(404, "ACCOUNT_REQUEST_NOT_FOUND"))).toBe(ACCOUNT_REQUEST_TEXT.notFound);
    expect(interpretLookupFailure({ kind: "timeout" })).toBe(ACCOUNT_REQUEST_TEXT.timeout);
  });

  it("승인·반려: 409는 서버 메시지와 함께 다시 받기, 404는 다시 받기", () => {
    expect(interpretReviewFailure(http(409, "이미 처리된 신청입니다"))).toEqual({ message: "이미 처리된 신청입니다", stale: true });
    expect(interpretReviewFailure(http(409))).toEqual({ message: ADMIN_ACCOUNT_REQUEST_TEXT.concurrent, stale: true });
    expect(interpretReviewFailure(http(404))).toEqual({ message: ADMIN_ACCOUNT_REQUEST_TEXT.notFound, stale: true });
    expect(interpretReviewFailure(http(400, "부서를 지정해 주세요")).stale).toBe(false);
  });
});

describe("승인·반려 검증 (최소 권한 기본)", () => {
  const input = (overrides = {}) => ({ systemRole: "USER" as const, departmentId: null, jobTitle: "", ...overrides });

  it("SYSTEM_ADMIN이 아니면 부서가 필요하다(지정하거나 신청 때 부서가 있으면 통과)", () => {
    expect(validateApproval(input(), { requestedDepartmentId: null, adminConfirmed: false }).department).toBe(ADMIN_ACCOUNT_REQUEST_TEXT.departmentRequired);
    expect(validateApproval(input({ departmentId: 3 }), { requestedDepartmentId: null, adminConfirmed: false })).toEqual({});
    expect(validateApproval(input(), { requestedDepartmentId: 2, adminConfirmed: false })).toEqual({});
    expect(validateApproval(input({ systemRole: "EXECUTIVE" }), { requestedDepartmentId: null, adminConfirmed: false }).department).toBeTruthy();
  });

  it("SYSTEM_ADMIN은 부서 없이 되지만 확인을 받아야 한다, 직무 50/51자", () => {
    expect(validateApproval(input({ systemRole: "SYSTEM_ADMIN" }), { requestedDepartmentId: null, adminConfirmed: false })).toEqual({ adminConfirm: ADMIN_ACCOUNT_REQUEST_TEXT.adminConfirmRequired });
    expect(validateApproval(input({ systemRole: "SYSTEM_ADMIN" }), { requestedDepartmentId: null, adminConfirmed: true })).toEqual({});
    expect(validateApproval(input({ departmentId: 1, jobTitle: "가".repeat(50) }), { requestedDepartmentId: null, adminConfirmed: false })).toEqual({});
    expect(validateApproval(input({ departmentId: 1, jobTitle: "가".repeat(51) }), { requestedDepartmentId: null, adminConfirmed: false }).jobTitle).toBe(ADMIN_ACCOUNT_REQUEST_TEXT.jobTitleTooLong);
  });

  it("반려 사유: 비었거나(공백만) 501자는 거부, 500자는 허용", () => {
    expect(validateRejectReason("  ")).toBe(ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonRequired);
    expect(validateRejectReason("가".repeat(501))).toBe(ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonTooLong);
    expect(validateRejectReason("가".repeat(500))).toBeNull();
  });
});

describe("계정 신청 API", () => {
  const ok = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });
  const fail = (status: number) => new Response(JSON.stringify({ success: false, response: null, error: { message: "x", status } }), { status });
  const fetchMock = vi.fn<typeof fetch>();
  const request = (index = -1) => {
    const [url, init] = fetchMock.mock.calls.at(index) ?? [];
    return { url: new URL(String(url), "http://localhost"), method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
  };
  const adminDto = (overrides = {}) => ({
    id: 4, loginId: "hong.gd", name: "홍길동", departmentId: null, departmentName: null, purpose: "목적", status: "PENDING", rejectReason: null,
    reviewedBy: null, reviewerName: null, reviewedAt: null, userId: null, version: 0, createdAt: "2026-11-28T00:00:00Z", updatedAt: "2026-11-28T00:00:00Z", ...overrides,
  });

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", globalThis);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("신청: 다듬은 값만 보내고 부서·비밀번호는 보내지 않는다. 401이 와도 세션 재발급을 하지 않는다(공개 API)", async () => {
    fetchMock.mockResolvedValueOnce(ok({ id: 4, loginId: "hong.gd", status: "PENDING", createdAt: "2026-11-28T00:00:00Z" }));
    const result = await submitAccountRequest({ input: { loginId: " hong.gd ", name: " 홍길동 ", purpose: " 목적 " } });
    expect(request()).toMatchObject({ method: "POST", body: { loginId: "hong.gd", name: "홍길동", purpose: "목적" } });
    expect(request().url.pathname).toBe("/api/account-requests");
    expect(Object.keys(request().body)).toEqual(["loginId", "name", "purpose"]);
    expect(result.ok === true && result.data.status).toBe("pending");
    fetchMock.mockResolvedValueOnce(fail(401));
    await submitAccountRequest({ input: valid });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("상태 조회: 아이디·이름을 쿼리로, 반려 사유를 받는다", async () => {
    fetchMock.mockResolvedValueOnce(ok({ status: "REJECTED", rejectReason: "소속 확인 불가", createdAt: "2026-11-27T00:00:00Z", reviewedAt: "2026-11-28T00:00:00Z" }));
    const result = await fetchAccountRequestStatus({ loginId: " hong.gd ", name: "홍 길동" });
    expect(request().url.pathname).toBe("/api/account-requests/status");
    expect(request().url.searchParams.get("loginId")).toBe("hong.gd");
    expect(request().url.searchParams.get("name")).toBe("홍 길동");
    expect(result.ok === true && result.data).toMatchObject({ status: "rejected", rejectReason: "소속 확인 불가" });
  });

  it("관리자 목록: 상태·커서 쿼리, 깨진 항목은 버린다", async () => {
    fetchMock.mockResolvedValueOnce(ok({ items: [adminDto(), adminDto({ id: 0 }), adminDto({ id: 5, status: "UNKNOWN" })], nextCursor: "c2", hasNext: true }));
    const result = await fetchAdminAccountRequests({ status: "pending", cursor: "c1" });
    expect(request().url.searchParams.get("status")).toBe("PENDING");
    expect(request().url.searchParams.get("cursor")).toBe("c1");
    expect(result.ok === true && result.data.items.map((r) => r.id)).toEqual([4]);
  });

  it("승인·반려 본문: version과 값(빈 직무는 null, 사유는 다듬어서), 성공 응답이 깨지면 실패", async () => {
    fetchMock.mockResolvedValueOnce(ok(adminDto({ status: "APPROVED", userId: 31, version: 1 })));
    const approved = await approveAccountRequest({ requestId: 4, version: 0, input: { systemRole: "USER", departmentId: 3, jobTitle: "  " } });
    expect(request()).toMatchObject({ method: "POST", body: { version: 0, systemRole: "USER", departmentId: 3, jobTitle: null } });
    expect(request().url.pathname).toBe("/api/admin/account-requests/4/approve");
    expect(approved.ok === true && approved.data.userId).toBe(31);
    fetchMock.mockResolvedValueOnce(ok(adminDto({ status: "REJECTED", rejectReason: "중복" })));
    await rejectAccountRequest({ requestId: 4, version: 0, rejectReason: " 중복 " });
    expect(request()).toMatchObject({ body: { version: 0, rejectReason: "중복" } });
    expect(request().url.pathname).toBe("/api/admin/account-requests/4/reject");
    fetchMock.mockResolvedValueOnce(ok({}));
    expect((await rejectAccountRequest({ requestId: 4, version: 0, rejectReason: "x" })).ok).toBe(false);
  });
});
