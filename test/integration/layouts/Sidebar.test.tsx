// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import Sidebar from "@/layouts/Sidebar";
import { useDemoStore } from "@/stores/DemoStore";
import { NAV_TEXT } from "@/shared/i18n/catalog/menu";
import { renderApp } from "@test/support/appHarness";

const AsRole = ({ children, admin }: { children: ReactNode; admin: boolean }) => {
  const { updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { systemRole: admin ? "admin" : "user" });
    setReady(true);
    // 처음 한 번만 바꾼다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const renderSidebarAt = (route: string, admin: boolean) =>
  renderApp({
    mode: "api",
    route,
    routes: [{ path: "*", element: <Sidebar mobileOpen={false} onClose={() => {}} collapsed={false} onToggleCollapse={() => {}} /> }],
    wrap: (tree) => <AsRole admin={admin}>{tree}</AsRole>,
  });

const isActive = (name: string) => screen.getByRole("link", { name }).className.includes("nav-item-active");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
});

describe("Sidebar 데모 환경 표시", () => {
  it("서버(api) 모드에서는 '데모 환경' 표시와 데모 설정 링크를 숨긴다", () => {
    renderApp({
      mode: "api",
      route: "/",
      routes: [
        {
          path: "/",
          element: <Sidebar mobileOpen={false} onClose={() => {}} collapsed={false} onToggleCollapse={() => {}} />,
        },
      ],
    });
    expect(screen.queryByText("데모 환경")).toBeNull();
    expect(screen.queryByRole("link", { name: "데모 설정" })).toBeNull();
  });

  it("데모(demo) 모드에서는 '데모 환경' 표시와 데모 설정 링크를 보여 준다", () => {
    renderApp({
      mode: "demo",
      route: "/",
      routes: [
        {
          path: "/",
          element: <Sidebar mobileOpen={false} onClose={() => {}} collapsed={false} onToggleCollapse={() => {}} />,
        },
      ],
    });
    expect(screen.getByText("데모 환경")).toBeTruthy();
    expect(screen.getByRole("link", { name: "데모 설정" })).toBeTruthy();
  });
});

describe("Sidebar 관리 메뉴 (SCRUM-192)", () => {
  it("시스템 관리자에게 시스템 관리와 프로젝트 관리를 따로 보인다", async () => {
    renderSidebarAt("/", true);
    expect((await screen.findByRole("link", { name: NAV_TEXT.admin })).getAttribute("href")).toBe("/admin");
    expect(screen.getByRole("link", { name: NAV_TEXT.projectAdmin }).getAttribute("href")).toBe("/admin/projects");
  });

  it("일반 사용자에게는 두 관리 메뉴 모두 보이지 않는다", async () => {
    renderSidebarAt("/", false);
    expect(await screen.findByRole("link", { name: NAV_TEXT.myWork })).toBeTruthy();
    expect(screen.queryByRole("link", { name: NAV_TEXT.admin })).toBeNull();
    expect(screen.queryByRole("link", { name: NAV_TEXT.projectAdmin })).toBeNull();
  });

  it.each([
    ["/admin", NAV_TEXT.admin],
    ["/admin/audit", NAV_TEXT.admin],
    ["/admin/projects", NAV_TEXT.projectAdmin],
    ["/admin/projects/risk", NAV_TEXT.projectAdmin],
    ["/admin/project-templates", NAV_TEXT.projectAdmin],
  ])("%s에서는 그 경로가 속한 묶음(%s)만 선택 표시한다", async (route, activeName) => {
    renderSidebarAt(route, true);
    await screen.findByRole("link", { name: NAV_TEXT.admin });
    expect(isActive(activeName)).toBe(true);
    expect(isActive(activeName === NAV_TEXT.admin ? NAV_TEXT.projectAdmin : NAV_TEXT.admin)).toBe(false);
  });
});

describe("Sidebar 메뉴 순서", () => {
  const mainNames: string[] = [NAV_TEXT.portfolio, NAV_TEXT.myWork, NAV_TEXT.projects, NAV_TEXT.notes];
  /** 로고·관리 메뉴를 뺀 주 메뉴 이름(화면 순서) */
  const mainLinks = () => screen.getAllByRole("link").map((link) => link.getAttribute("aria-label") ?? "").filter((label) => mainNames.includes(label));

  it("전체 현황을 볼 수 있으면 맨 위에 둔다", async () => {
    renderSidebarAt("/", false);
    await screen.findByRole("link", { name: NAV_TEXT.portfolio });
    expect(mainLinks().slice(0, 4)).toEqual([NAV_TEXT.portfolio, NAV_TEXT.myWork, NAV_TEXT.projects, NAV_TEXT.notes]);
  });

  it("전체 현황을 볼 수 없는 시스템 관리자는 내 업무가 맨 위다", async () => {
    renderSidebarAt("/", true);
    await screen.findByRole("link", { name: NAV_TEXT.myWork });
    expect(screen.queryByRole("link", { name: NAV_TEXT.portfolio })).toBeNull();
    expect(mainLinks()[0]).toBe(NAV_TEXT.myWork);
  });
});
