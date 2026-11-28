// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider } from "@/stores/DemoStore";
import ServerAccountRequestsPanel from "@/features/account/components/ServerAccountRequestsPanel";
import { ACCOUNT_REQUEST_TEXT, ADMIN_ACCOUNT_REQUEST_TEXT } from "@/features/account/i18n/ko";
import AccountRequestPage from "@/pages/account-request/page";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import LoginPage from "@/pages/login/page";
import { formatLabel } from "@/shared/i18n/store";
import { fakeAuth, jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const renderPage = (mode: "api" | "demo" = "api") =>
  renderApp({ mode, route: "/account-request", routes: [{ path: "/account-request", element: <AccountRequestPage /> }, { path: "/login", element: <p>로그인 화면</p> }] });

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("계정 신청 화면(로그인 없음, FR-ADM-10)", () => {
  it("신청하면 다듬은 값으로 보내고, 안내 뒤 상태 조회로 넘어가면 아이디·이름이 채워져 있다. 입력은 저장소에 남기지 않는다", async () => {
    const { calls } = stubFetch({
      "POST /api/account-requests": () => jsonOk({ id: 4, loginId: "hong.gd", status: "PENDING", createdAt: "2026-11-28T00:00:00Z" }),
    });
    renderPage();
    fill(ACCOUNT_REQUEST_TEXT.loginId, " hong.gd ");
    fill(ACCOUNT_REQUEST_TEXT.name, "홍길동");
    fill(ACCOUNT_REQUEST_TEXT.purpose, "구매 프로젝트 관리");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.submit }));
    expect(await screen.findByText(formatLabel(ACCOUNT_REQUEST_TEXT.submitted, { loginId: "hong.gd" }))).toBeTruthy();
    expect(calls[0].body).toEqual({ loginId: "hong.gd", name: "홍길동", purpose: "구매 프로젝트 관리" });
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("구매 프로젝트");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.tabStatus }));
    expect((screen.getByLabelText(ACCOUNT_REQUEST_TEXT.loginId) as HTMLInputElement).value).toBe("hong.gd");
    expect((screen.getByLabelText(ACCOUNT_REQUEST_TEXT.name) as HTMLInputElement).value).toBe("홍길동");
  });

  it("잘못된 아이디·빈 목적은 보내지 않고 칸마다 알린다", async () => {
    const { calls } = stubFetch({});
    renderPage();
    fill(ACCOUNT_REQUEST_TEXT.loginId, "홍길동");
    fill(ACCOUNT_REQUEST_TEXT.name, "홍길동");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.submit }));
    expect(screen.getByText(ACCOUNT_REQUEST_TEXT.loginIdFormat)).toBeTruthy();
    expect(screen.getByText(ACCOUNT_REQUEST_TEXT.purposeRequired)).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("이미 쓰는·검토 중인 아이디(409)는 한 문구로 알린다, 서버에 기능이 없으면(404) 관리자에게 요청하라고 안내", async () => {
    let status = 409;
    stubFetch({ "POST /api/account-requests": () => jsonFail(status, "DUPLICATE_ACCOUNT_REQUEST") });
    renderPage();
    fill(ACCOUNT_REQUEST_TEXT.loginId, "hong.gd");
    fill(ACCOUNT_REQUEST_TEXT.name, "홍길동");
    fill(ACCOUNT_REQUEST_TEXT.purpose, "목적");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.submit }));
    expect(await screen.findByText(ACCOUNT_REQUEST_TEXT.duplicate)).toBeTruthy();
    status = 404;
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.submit }));
    expect(await screen.findByText(ACCOUNT_REQUEST_TEXT.unavailable)).toBeTruthy();
  });

  it("상태 조회: 반려면 사유를 글자 그대로, 승인이면 임시 비밀번호 안내, 일치하지 않으면 한 문구", async () => {
    let response: () => Response = () => jsonOk({ status: "REJECTED", rejectReason: "<b>소속 확인 불가</b>", createdAt: "2026-11-27T00:00:00Z", reviewedAt: "2026-11-28T00:00:00Z" });
    stubFetch({ "GET /api/account-requests/status": () => response() });
    const { container } = renderPage();
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.tabStatus }));
    fill(ACCOUNT_REQUEST_TEXT.loginId, "hong.gd");
    fill(ACCOUNT_REQUEST_TEXT.name, "홍길동");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.lookup }));
    const result = await screen.findByRole("region", { name: ACCOUNT_REQUEST_TEXT.statusLabel });
    expect(within(result).getByText(ACCOUNT_REQUEST_TEXT.statusRejected)).toBeTruthy();
    expect(within(result).getByText("<b>소속 확인 불가</b>")).toBeTruthy();
    expect(container.querySelector("b")).toBeNull();
    response = () => jsonOk({ status: "APPROVED", rejectReason: null, createdAt: "2026-11-27T00:00:00Z", reviewedAt: "2026-11-28T00:00:00Z" });
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.lookup }));
    expect(await screen.findByText(ACCOUNT_REQUEST_TEXT.approvedHint)).toBeTruthy();
    response = () => jsonFail(404, "ACCOUNT_REQUEST_NOT_FOUND");
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_REQUEST_TEXT.lookup }));
    expect(await screen.findByText(ACCOUNT_REQUEST_TEXT.notFound)).toBeTruthy();
    expect(screen.queryByRole("region", { name: ACCOUNT_REQUEST_TEXT.statusLabel })).toBeNull();
  });

  it("로그인 화면: api 모드에서만 '계정 신청' 링크를 보인다", () => {
    stubFetch({});
    // 로그인한 상태면 로그인 화면이 바로 넘어가므로 로그아웃 상태로 그린다
    const renderLogin = (mode: "api" | "demo") =>
      render(
        <DemoStoreProvider>
          <AuthContext.Provider value={fakeAuth(mode, { status: "signedOut", account: null })}>
            <MemoryRouter initialEntries={["/login"]}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
              </Routes>
            </MemoryRouter>
          </AuthContext.Provider>
        </DemoStoreProvider>,
      );
    renderLogin("api");
    expect(screen.getByRole("link", { name: AUTH_TEXT.requestAccount }).getAttribute("href")).toBe("/account-request");
    cleanup();
    renderLogin("demo");
    expect(screen.queryByRole("link", { name: AUTH_TEXT.requestAccount })).toBeNull();
  });

  it("데모 모드는 서버 연결 환경에서만 된다고 안내하고 서버를 부르지 않는다", () => {
    const { calls } = stubFetch({});
    renderPage("demo");
    expect(screen.getByText(ACCOUNT_REQUEST_TEXT.serverOnly)).toBeTruthy();
    expect(screen.queryByRole("button", { name: ACCOUNT_REQUEST_TEXT.submit })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("시스템 관리 > 계정 신청 (FR-ADM-10)", () => {
  const requestDto = (overrides: Record<string, unknown> = {}) => ({
    id: 4, loginId: "hong.gd", name: "홍길동", departmentId: null, departmentName: null, purpose: "<script>x</script> 구매 업무", status: "PENDING", rejectReason: null,
    reviewedBy: null, reviewerName: null, reviewedAt: null, userId: null, version: 2, createdAt: "2026-11-28T00:00:00Z", updatedAt: "2026-11-28T00:00:00Z", ...overrides,
  });
  const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
  const departments = { "GET /api/admin/departments": () => jsonOk({ items: [{ id: 3, parentId: null, name: "개발팀", status: "ACTIVE", activeMemberCount: 4 }, { id: 9, parentId: null, name: "폐지팀", status: "INACTIVE", activeMemberCount: 0 }], nextCursor: null, hasNext: false }) };
  const renderPanel = () => renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerAccountRequestsPanel /> }] });
  const openApprove = async () => {
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.approveAria, { loginId: "hong.gd" }) }));
    return screen.getByRole("dialog");
  };

  it("대기 신청을 기본으로 묻고, 신청자 목적은 글자 그대로 보인다", async () => {
    const { calls, unexpected } = stubFetch({ ...departments, "GET /api/admin/account-requests": () => jsonOk(page([requestDto()])) });
    const { container } = renderPanel();
    expect(await screen.findByText("<script>x</script> 구매 업무")).toBeTruthy();
    expect(container.querySelector("script")).toBeNull();
    expect(new URL(calls.find((c) => c.path.startsWith("/api/admin/account-requests"))!.path, "http://x").searchParams.get("status")).toBe("PENDING");
    expect(unexpected).toEqual([]);
  });

  it("승인: 기본 역할은 일반 사용자, 부서를 고르지 않으면(신청 때도 없음) 막고, 고르면 보낸 뒤 임시 비밀번호 발급으로 이어진다", async () => {
    let lists = 0;
    const { calls } = stubFetch({
      ...departments,
      "GET /api/admin/account-requests": () => {
        lists += 1;
        return jsonOk(page(lists > 1 ? [] : [requestDto()]));
      },
      "POST /api/admin/account-requests/4/approve": () => jsonOk(requestDto({ status: "APPROVED", userId: 31, version: 3 })),
    });
    renderPanel();
    const dialog = await openApprove();
    expect((within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.systemRole) as HTMLSelectElement).value).toBe("USER");
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.approve }));
    expect(within(dialog).getByText(ADMIN_ACCOUNT_REQUEST_TEXT.departmentRequired)).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    // 비활성 부서는 고를 수 없다
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "개발팀" })).toBeTruthy());
    expect(within(dialog).queryByRole("option", { name: "폐지팀" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.department), { target: { value: "3" } });
    fireEvent.change(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.jobTitle), { target: { value: "개발자" } });
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.approve }));
    expect(await screen.findByText(formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.approved, { loginId: "hong.gd" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ version: 2, systemRole: "USER", departmentId: 3, jobTitle: "개발자" });
    await waitFor(() => expect(lists).toBe(2));
    fireEvent.click(screen.getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.issuePassword }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("시스템 관리자로 승인하려면 경고를 보고 확인해야 보낸다", async () => {
    const { calls } = stubFetch({
      ...departments,
      "GET /api/admin/account-requests": () => jsonOk(page([requestDto()])),
      "POST /api/admin/account-requests/4/approve": () => jsonOk(requestDto({ status: "APPROVED", userId: 31 })),
    });
    renderPanel();
    const dialog = await openApprove();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.systemRole), { target: { value: "SYSTEM_ADMIN" } });
    expect(within(dialog).getByText(ADMIN_ACCOUNT_REQUEST_TEXT.adminWarning)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.approve }));
    expect(within(dialog).getByText(ADMIN_ACCOUNT_REQUEST_TEXT.adminConfirmRequired)).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    fireEvent.click(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.adminConfirm));
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.approve }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ systemRole: "SYSTEM_ADMIN", departmentId: null }));
  });

  it("반려: 사유가 비면 막고, 보내면 대기 목록에서 빠진다", async () => {
    let lists = 0;
    const { calls } = stubFetch({
      ...departments,
      "GET /api/admin/account-requests": () => {
        lists += 1;
        return jsonOk(page(lists > 1 ? [] : [requestDto()]));
      },
      "POST /api/admin/account-requests/4/reject": () => jsonOk(requestDto({ status: "REJECTED", rejectReason: "소속 확인 불가" })),
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.rejectAria, { loginId: "hong.gd" }) }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.reject }));
    expect(within(dialog).getByText(ADMIN_ACCOUNT_REQUEST_TEXT.rejectReasonRequired)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.rejectReason), { target: { value: " 소속 확인 불가 " } });
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.reject }));
    expect(await screen.findByText(formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.rejected, { loginId: "hong.gd" }))).toBeTruthy();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ version: 2, rejectReason: "소속 확인 불가" });
    expect(await screen.findByText(ADMIN_ACCOUNT_REQUEST_TEXT.empty)).toBeTruthy();
  });

  it("다른 관리자가 먼저 처리했으면(409) 서버 메시지를 보이고 목록을 다시 받는다", async () => {
    let lists = 0;
    stubFetch({
      ...departments,
      "GET /api/admin/account-requests": () => {
        lists += 1;
        return jsonOk(page([requestDto()]));
      },
      "POST /api/admin/account-requests/4/reject": () => jsonFail(409, "이미 처리된 계정 신청입니다"),
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.rejectAria, { loginId: "hong.gd" }) }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.rejectReason), { target: { value: "중복" } });
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_ACCOUNT_REQUEST_TEXT.reject }));
    expect(await within(dialog).findByText("이미 처리된 계정 신청입니다")).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
  });

  it("상태 필터를 바꾸면 그 상태로 다시 묻고, 처리된 신청은 처리자·일시를 보인다", async () => {
    const { calls } = stubFetch({
      ...departments,
      "GET /api/admin/account-requests": ({ url }) =>
        jsonOk(page(url.searchParams.get("status") === "APPROVED" ? [requestDto({ status: "APPROVED", reviewerName: "관리자", reviewedAt: "2026-11-28T01:00:00Z", userId: 31 })] : [])),
    });
    renderPanel();
    await screen.findByText(ADMIN_ACCOUNT_REQUEST_TEXT.empty);
    fireEvent.change(screen.getByLabelText(ADMIN_ACCOUNT_REQUEST_TEXT.filter), { target: { value: "approved" } });
    expect(await screen.findByText(/관리자 ·/)).toBeTruthy();
    expect(calls.some((c) => c.path.includes("status=APPROVED"))).toBe(true);
    expect(screen.queryByRole("button", { name: formatLabel(ADMIN_ACCOUNT_REQUEST_TEXT.approveAria, { loginId: "hong.gd" }) })).toBeNull();
  });
});
