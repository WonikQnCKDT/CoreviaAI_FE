// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AccountApplyForm, AccountStatusForm } from "@/features/account/components/AccountRequestForms";
import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";
import { AuthContext } from "@/features/auth/authContext";
import LoginPage from "@/pages/login/page";
import { DemoStoreProvider } from "@/stores/DemoStore";
import { fakeAuth, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderSignedOutLogin = () =>
  renderApp({
    mode: "api",
    route: "/login",
    routes: [{ path: "/login", element: <LoginPage /> }],
    wrap: (tree) => (
      <AuthContext.Provider value={fakeAuth("api", { status: "signedOut", account: null })}>{tree}</AuthContext.Provider>
    ),
  });

describe("계정 신청 화면 (FR-ADM-10)", () => {
  it("api 로그인 화면에서 신청 폼으로 들어가 소속과 함께 신청한다", async () => {
    const stub = stubFetch({
      "GET /api/account-requests/departments": () => jsonOk([{ id: 3, parentId: null, name: "개발팀" }]),
      "POST /api/account-requests": () => jsonOk({ id: 9, loginId: "hong.gd", status: "PENDING", createdAt: "2026-11-29T00:00:00Z" }),
    });
    renderSignedOutLogin();

    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_TEXT.openApply }));
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.loginId, { exact: false }), { target: { value: "hong.gd" } });
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.name), { target: { value: "홍길동" } });
    fireEvent.change(await screen.findByLabelText(ACCOUNT_TEXT.departmentOptional), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.purpose), { target: { value: "프로젝트 협업" } });
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_TEXT.submit }));

    expect(await screen.findByText(ACCOUNT_TEXT.submitted)).toBeTruthy();
    const posted = stub.calls.find((call) => call.method === "POST");
    expect(posted?.body).toMatchObject({ loginId: "hong.gd", name: "홍길동", departmentId: 3, purpose: "프로젝트 협업" });
  });

  it("사용 목적이 비어 있으면 서버를 호출하지 않는다", async () => {
    const stub = stubFetch({
      "GET /api/account-requests/departments": () => jsonOk([]),
    });
    render(
      <MemoryRouter>
        <AccountApplyForm onBack={() => undefined} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.loginId, { exact: false }), { target: { value: "hong.gd" } });
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.name), { target: { value: "홍길동" } });
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_TEXT.submit }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(ACCOUNT_TEXT.purposeRequired);
    expect(stub.calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("아이디와 이름이 맞으면 반려 사유를 보여 준다", async () => {
    stubFetch({
      "GET /api/account-requests/status": () =>
        jsonOk({ status: "REJECTED", rejectReason: "소속 확인 불가", createdAt: "2026-11-29T00:00:00Z", reviewedAt: "2026-11-29T01:00:00Z" }),
    });
    render(
      <MemoryRouter>
        <AccountStatusForm onBack={() => undefined} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.loginId), { target: { value: "hong.gd" } });
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.name), { target: { value: "홍길동" } });
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_TEXT.lookup }));

    expect(await screen.findByText(/소속 확인 불가/)).toBeTruthy();
    expect(screen.getByText(ACCOUNT_TEXT.statusRejected)).toBeTruthy();
  });

  it("없는 신청은 안내만 보여 주고 로그인 화면으로 보내지 않는다", async () => {
    stubFetch({
      "GET /api/account-requests/status": () =>
        new Response(
          JSON.stringify({
            success: false,
            response: null,
            error: { code: "ACCOUNT_REQUEST_NOT_FOUND", message: "없음", status: 404 },
          }),
          { status: 404 },
        ),
    });
    render(
      <MemoryRouter>
        <AccountStatusForm onBack={() => undefined} />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.loginId), { target: { value: "none" } });
    fireEvent.change(screen.getByLabelText(ACCOUNT_TEXT.name), { target: { value: "없음" } });
    fireEvent.click(screen.getByRole("button", { name: ACCOUNT_TEXT.lookup }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(ACCOUNT_TEXT.notFound);
  });
});
