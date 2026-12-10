import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LoginPage from "@/pages/login/page";
import { AuthContext, type AuthContextValue } from "@/features/auth/authContext";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { markSessionExpiredNotice, peekSessionNotice } from "@/features/auth/utils/session";
import { DemoStoreProvider } from "@/stores/DemoStore";
import AuthProvider from "@/features/auth/AuthProvider";
import { ACCOUNT_TEXT } from "@/features/account/i18n/ko";
import { DEMO_LOGIN_PASSWORD } from "@/mocks/demoApi/auth";
import { fakeAuth, installTestDemoApi } from "@test/support/appHarness";

const renderLogin = (overrides: Partial<AuthContextValue> = {}) =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth("api", { status: "signedOut", account: null, ...overrides })}>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>홈 화면</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </DemoStoreProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LoginPage 통합 테스트 (API 모드)", () => {
  it("아이디·비밀번호가 비어 있으면 제출을 막고 필드 오류를 보여준다", async () => {
    const signIn = vi.fn();
    renderLogin({ signIn });

    fireEvent.click(screen.getByRole("button", { name: "로그인" }));

    expect(await screen.findByText(AUTH_TEXT.loginIdRequired)).toBeTruthy();
    expect(screen.getByText(AUTH_TEXT.passwordRequired)).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("유효한 자격증명으로 제출하면 signIn을 호출하고 실패 시 오류 메시지를 표시한다", async () => {
    const signIn = vi.fn(async () => ({ kind: "rejected" as const, field: "form" as const, message: "아이디 또는 비밀번호가 올바르지 않습니다." }));
    renderLogin({ signIn });

    fireEvent.change(screen.getByLabelText("아이디"), { target: { value: "hong.gd" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "Wrong1!pass" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));

    await waitFor(() => expect(signIn).toHaveBeenCalledWith(expect.objectContaining({ loginId: "hong.gd", password: "Wrong1!pass" })));
    expect(await screen.findByText("아이디 또는 비밀번호가 올바르지 않습니다.")).toBeTruthy();
  });

  it("계정 잠금 응답(locked)을 받으면 잠금 안내를 표시한다", async () => {
    const signIn = vi.fn(async () => ({ kind: "locked" as const, message: "5회 연속 실패로 계정이 잠겼습니다." }));
    renderLogin({ signIn });

    fireEvent.change(screen.getByLabelText("아이디"), { target: { value: "hong.gd" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "Wrong1!pass" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));

    expect(await screen.findByText("5회 연속 실패로 계정이 잠겼습니다.")).toBeTruthy();
    expect(screen.getByText("계정이 잠겨 있습니다.")).toBeTruthy();
  });

  it("세션 만료 안내를 화면에 한 번 표시하고 sessionStorage에서는 즉시 지운다", async () => {
    markSessionExpiredNotice();
    renderLogin();

    expect(await screen.findByText("로그인이 만료되었습니다. 다시 로그인해주세요.")).toBeTruthy();
    expect(peekSessionNotice()).toBeNull();
  });

  it("비밀번호 표시 토글 버튼이 input type을 password와 text 사이에서 전환한다", () => {
    renderLogin();
    const input = screen.getByLabelText("비밀번호") as HTMLInputElement;
    expect(input.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.showPassword }));
    expect(input.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.hidePassword }));
    expect(input.type).toBe("password");
  });
});

/** 데모 모드: 실제 AuthProvider + 데모 API(01 인증 명세). api 모드와 같은 로그인 화면이다(2026-12-01 결정) */
const renderDemoLogin = (from?: string) => {
  installTestDemoApi();
  return render(
    <DemoStoreProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[{ pathname: "/login", state: from ? { from } : null }]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>홈 화면</div>} />
            <Route path="/portfolio" element={<div>대시보드 화면</div>} />
            <Route path="/calendar" element={<div>캘린더 화면</div>} />
            <Route path="/projects" element={<div>프로젝트 화면</div>} />
            <Route path="/admin/*" element={<div>관리 화면</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </DemoStoreProvider>,
  );
};

const submit = (loginId: string, password: string) => {
  fireEvent.change(screen.getByLabelText("아이디"), { target: { value: loginId } });
  fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "로그인" }));
};

describe("LoginPage 데모 모드 (데모 API, api 화면과 같음)", () => {
  it("계정 선택 목록·데모 비밀번호 안내·잠금 해제 버튼 없이 아이디·비밀번호 칸과 계정 신청만 보인다", async () => {
    renderDemoLogin();
    expect(await screen.findByLabelText("아이디")).toBeTruthy();
    expect((screen.getByLabelText("아이디") as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(new RegExp(DEMO_LOGIN_PASSWORD))).toBeNull();
    expect(screen.getByRole("button", { name: ACCOUNT_TEXT.openApply })).toBeTruthy();
  });

  it("로그인하면 역할과 관계없이 첫 화면으로 내 업무(/)가 열린다(전체 현황 메뉴 제거)", async () => {
    renderDemoLogin();
    await screen.findByLabelText("아이디");
    submit("seoyeon.kim", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("홈 화면")).toBeTruthy();
    cleanup();
    localStorage.clear();
    sessionStorage.clear();

    renderDemoLogin();
    await screen.findByLabelText("아이디");
    submit("junho.baek", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("홈 화면")).toBeTruthy();
  });

  it("예전 전체 현황(/portfolio)으로 돌아가려던 사용자는 내 업무로, 캘린더(/calendar)는 그대로 간다", async () => {
    renderDemoLogin("/portfolio");
    await screen.findByLabelText("아이디");
    submit("seoyeon.kim", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("홈 화면")).toBeTruthy();
    expect(screen.queryByText("대시보드 화면")).toBeNull();
    cleanup();
    localStorage.clear();
    sessionStorage.clear();

    renderDemoLogin("/calendar");
    await screen.findByLabelText("아이디");
    submit("seoyeon.kim", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("캘린더 화면")).toBeTruthy();
  });

  it("다른 화면으로 돌아가려던 경우에는 그 화면으로 간다", async () => {
    renderDemoLogin("/projects");
    await screen.findByLabelText("아이디");
    submit("seoyeon.kim", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("프로젝트 화면")).toBeTruthy();
  });

  it("관리 하위 경로(/admin/projects/pm)로 돌아가려던 시스템 관리자는 그 경로로, 일반 사용자는 홈으로 간다(SCRUM-192)", async () => {
    renderDemoLogin("/admin/projects/pm");
    await screen.findByLabelText("아이디");
    submit("junho.baek", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("관리 화면")).toBeTruthy();
    cleanup();
    localStorage.clear();
    sessionStorage.clear();

    renderDemoLogin("/admin/projects/pm");
    await screen.findByLabelText("아이디");
    submit("seoyeon.kim", DEMO_LOGIN_PASSWORD);
    expect(await screen.findByText("홈 화면")).toBeTruthy();
  });

  it("틀리면 같은 문구를 보이고, 5회째에는 잠금 안내만 보인다(데모 잠금 해제 버튼 없음)", async () => {
    renderDemoLogin();
    await screen.findByLabelText("아이디");
    for (let i = 0; i < 4; i += 1) {
      submit("seoyeon.kim", "Wrong1!pass");
      expect(await screen.findByText(AUTH_TEXT.invalidCredentials)).toBeTruthy();
    }
    submit("seoyeon.kim", "Wrong1!pass");
    expect(await screen.findByText(AUTH_TEXT.accountLocked)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(BUTTON_TEXT.unlockDemoAccount) })).toBeNull();
  });
});
