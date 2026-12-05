import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import {
  changeMyPasswordRequest,
  fetchMyAccount,
  loginRequest,
  logoutRequest,
  resetUserPasswordRequest,
  type AuthAccount,
} from "@/features/auth/api/authApi";
import { AUTH_MODE, AuthContext, type AuthContextValue } from "@/features/auth/authContext";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import { toChangePasswordOutcome, toResetOutcome, toSignInOutcome } from "@/features/auth/utils/authFailure";
import { markPasswordChangedNotice, markSessionExpiredNotice } from "@/features/auth/utils/session";
import { subscribeAuthEvents } from "@/shared/api/authEvents";
import { resetCodeCache } from "@/shared/codes/codeStore";

type AuthState =
  | { status: "checking" }
  | { status: "signedOut" }
  | { status: "unreachable" }
  | { status: "signedIn"; account: AuthAccount };

/**
 * 인증 상태의 단일 소유자. 인증 API(01) 응답만 믿고, 로그인 여부는 새로고침 때마다 GET /auth/me로 확인한다.
 * 데모 모드도 같은 흐름이다(2026-12-01 결정): 데모 API가 01 명세 형식으로 로그인·잠금·비밀번호 변경·로그아웃을 답한다.
 */
const AuthProvider = function ({ children }: { children: ReactNode }) {
  const { signInWithAccount, logout: clearLocalSession } = useDemoStore();
  const [state, setState] = useState<AuthState>({ status: "checking" });
  const statusRef = useRef<AuthState["status"]>(state.status);
  const checkControllerRef = useRef<AbortController | null>(null);

  statusRef.current = state.status;

  const endLocalSession = useCallback(() => {
    resetCodeCache();
    setState({ status: "signedOut" });
    clearLocalSession();
  }, [clearLocalSession]);

  const applyAccount = useCallback(
    (account: AuthAccount) => {
      signInWithAccount(account);
      setState({ status: "signedIn", account });
    },
    [signInWithAccount],
  );

  const recheck = useCallback(() => {
    checkControllerRef.current?.abort();
    const controller = new AbortController();
    checkControllerRef.current = controller;
    setState({ status: "checking" });

    fetchMyAccount({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) {
        applyAccount(result.data);
        return;
      }
      const { failure } = result;
      if (failure.kind === "http" && (failure.status === 401 || failure.status === 404)) {
        endLocalSession();
        return;
      }
      setState({ status: "unreachable" });
    });
  }, [applyAccount, endLocalSession]);

  // 새로고침 직후 로그인 상태 확인
  useEffect(() => {
    recheck();
    return () => checkControllerRef.current?.abort();
    // 최초 1회만 확인한다. recheck는 사용자가 '다시 시도'를 누를 때 다시 호출된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 네트워크 계층이 알려주는 세션 종료·비밀번호 변경 강제(서버 연결일 때. 데모 API는 응답으로 바로 알린다)
  useEffect(() => {
    return subscribeAuthEvents((event) => {
      if (event.type === "passwordChangeRequired") {
        setState((prev) => (prev.status === "signedIn" ? { status: "signedIn", account: { ...prev.account, mustChangePassword: true } } : prev));
        return;
      }
      const wasSignedIn = statusRef.current === "signedIn";
      if (wasSignedIn && event.reason === "expired") markSessionExpiredNotice();
      if (wasSignedIn || statusRef.current === "checking") endLocalSession();
    });
  }, [endLocalSession]);

  const signIn = useCallback<AuthContextValue["signIn"]>(
    async ({ loginId, password, signal }) => {
      const result = await loginRequest({ loginId: loginId.trim(), password, signal });
      if (result.ok === false) return toSignInOutcome(result.failure);
      // 로그인 응답은 인증만 처리한다. 역할별 UI는 서버의 로그인 사용자 조회 계약을 사용한다.
      const accountResult = AUTH_MODE === "api" ? await fetchMyAccount({ signal }) : null;
      const account = accountResult?.ok === true ? accountResult.data : result.data;
      applyAccount(account);
      return { kind: "success", mustChangePassword: account.mustChangePassword };
    },
    [applyAccount],
  );

  const signOut = useCallback(async () => {
    // 멱등 API라 실패해도 화면은 로그아웃 상태로 만든다. 쿠키는 서버가 만료시킨다.
    await logoutRequest();
    endLocalSession();
  }, [endLocalSession]);

  const changePassword = useCallback<AuthContextValue["changePassword"]>(
    async ({ currentPassword, newPassword, signal }) => {
      const result = await changeMyPasswordRequest({ currentPassword, newPassword, signal });
      if (result.ok === false) return toChangePasswordOutcome(result.failure);
      // 서버가 모든 기기의 세션을 끝냈으므로 새 비밀번호로 다시 로그인해야 한다.
      markPasswordChangedNotice({ title: AUTH_TEXT.passwordChangedTitle, note: AUTH_TEXT.passwordChangedNote });
      endLocalSession();
      return { kind: "success" };
    },
    [endLocalSession],
  );

  const resetPassword = useCallback<AuthContextValue["resetPassword"]>(async ({ userId, signal }) => {
    if (!Number.isInteger(userId) || userId < 1) return { kind: "failed", message: AUTH_TEXT.resetUserIdInvalid };
    const result = await resetUserPasswordRequest({ userId, signal });
    if (result.ok === false) return toResetOutcome(result.failure);
    return { kind: "success", temporaryPassword: result.data.temporaryPassword };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: AUTH_MODE,
      status: state.status,
      account: state.status === "signedIn" ? state.account : null,
      mustChangePassword: state.status === "signedIn" && state.account.mustChangePassword,
      signIn,
      signOut,
      changePassword,
      resetPassword,
      recheck,
    }),
    [state, signIn, signOut, changePassword, resetPassword, recheck],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
