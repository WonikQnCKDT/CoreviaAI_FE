import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, vi } from "vitest";
import { AuthContext, type AuthContextValue, type AuthMode } from "@/features/auth/authContext";
import { DemoStoreProvider } from "@/stores/DemoStore";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";
import { permissionsDto } from "@test/support/actionPermissions";

/**
 * 화면 테스트용 껍데기. 실제 데모 저장소와 라우터를 쓰고, 인증 상태만 가짜로 넣는다.
 * (테스트에서만 쓴다. 앱 코드는 이 파일을 불러오지 않는다.)
 */

/** 데모 API의 테스트용 저장소(테스트마다 새로 시작) */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

/**
 * 앱(main.tsx)처럼 데모 모드에는 데모 API를 설치한다. 작업자는 데모 시스템 관리자(백준호, id 13), 시각은 고정값.
 * 테스트가 끝나면 해제해 다음 테스트의 fetch 흉내(stubFetch)에 영향을 주지 않는다.
 */
export const installTestDemoApi = () =>
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-30T03:00:00Z"), actor: () => ({ userId: 13, name: "백준호" }) }));

afterEach(() => installDemoTransport(null));

export const fakeAuth = function (mode: AuthMode, overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    mode,
    status: "signedIn",
    account: mode === "api" ? { userId: 5, loginId: "hong.gd", name: "홍길동", systemRole: "user", mustChangePassword: false } : null,
    mustChangePassword: false,
    signIn: vi.fn(),
    signOut: vi.fn(async () => undefined),
    changePassword: vi.fn(),
    resetPassword: vi.fn(),
    recheck: vi.fn(),
    ...overrides,
  };
};

export const renderApp = function ({
  mode,
  route,
  routes,
  wrap,
  auth,
}: {
  mode: AuthMode;
  route: string;
  /** children은 부모 element의 Outlet에 그려진다(예: 프로젝트 상단 메뉴 layout 안의 설정 화면) */
  routes: { path: string; element: ReactNode; children?: { path: string; element: ReactNode }[] }[];
  /** 저장소 안에서 화면을 감쌀 때(예: 서버 프로젝트를 미리 넣기) */
  wrap?: (children: ReactNode) => ReactNode;
  /** 로그인 상태를 바꿀 때(예: 시스템 관리자 계정) */
  auth?: Partial<AuthContextValue>;
}) {
  if (mode === "demo") installTestDemoApi();
  else installDemoTransport(null);
  const tree = (
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        {routes.map(({ path, element, children }) => (
          <Route key={path} path={path} element={element}>
            {children?.map((child) => <Route key={child.path} path={child.path} element={child.element} />)}
          </Route>
        ))}
      </Routes>
    </MemoryRouter>
  );
  return render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth(mode, auth)}>{wrap ? wrap(tree) : tree}</AuthContext.Provider>
    </DemoStoreProvider>,
  );
};

export const jsonOk = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });

export const jsonFail = (status: number, message: string, response: unknown = null) =>
  new Response(JSON.stringify({ success: false, response, error: { message, status } }), { status });

type Handler = (request: { url: URL; method: string; body: unknown }) => Response | Promise<Response>;

/**
 * "METHOD /api/path" 별 응답을 정한 fetch. 정하지 않은 요청은 실패로 기록해 테스트가 알아채게 한다.
 * 프로젝트 화면이 함께 읽는 역할별 권한 표만, 정하지 않으면 명세 기본값으로 답한다.
 * calls로 보낸 요청(메서드·경로·본문)을 확인한다.
 */
export const stubFetch = function (handlers: Record<string, Handler>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const unexpected: string[] = [];
  const fetchMock = vi.fn(async (...[input, init]: Parameters<typeof fetch>) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    // 파일 올리기(multipart)는 FormData 그대로 넘긴다
    const body = init?.body instanceof FormData ? init.body : init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: url.pathname + url.search, body });
    const handler = handlers[`${method} ${url.pathname}`];
    if (!handler && method === "GET" && /^\/api\/projects\/\d+\/action-permissions$/.test(url.pathname)) return jsonOk(permissionsDto());
    if (!handler) {
      unexpected.push(`${method} ${url.pathname}`);
      return jsonFail(500, "테스트에서 정하지 않은 요청");
    }
    return handler({ url, method, body });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, unexpected, fetchMock };
};
