import type { PointerEvent as ReactPointerEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import BrandLogo from "@/components/ui/BrandLogo";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import { canUseSystemAdmin, landingPathFor } from "@/utils/permission";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MENU_TEXT, NAV_TEXT } from "@/shared/i18n/catalog/menu";
import { ADMIN_SECTIONS, resolveAdminRoute } from "@/features/admin/adminSections";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onResizeStart?: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

interface NavEntry {
  label: string;
  path: string;
  icon: string;
}

export default function Sidebar({ mobileOpen, onClose, collapsed, onToggleCollapse, onResizeStart }: SidebarProps) {
  const location = useLocation();
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();

  const isAdmin = canUseSystemAdmin(currentUser);

  // 내 업무 → 프로젝트 → 노트 → 파일 → 캘린더. 전체 현황은 내 업무·프로젝트 목록의 현황 탭으로 옮겼다(2026-12-09)
  const mainNav: NavEntry[] = [
    { label: NAV_TEXT.myWork, path: "/", icon: "ri-todo-line" },
    // 시스템 관리자는 프로젝트 데이터를 볼 수 없다(03, 요구사항 3.1)
    ...(isAdmin ? [] : [{ label: NAV_TEXT.projects, path: "/projects", icon: "ri-folder-chart-line" }]),
    // 지식 허브는 노트 화면에 합쳤다(SCRUM-195)
    { label: NAV_TEXT.notes, path: "/notes", icon: "ri-sticky-note-line" },
    // 내 파일과 내가 멤버인 프로젝트의 파일(SCRUM-206). 시스템 관리자는 내 파일만 본다
    { label: NAV_TEXT.files, path: "/files", icon: "ri-folder-3-line" },
    { label: NAV_TEXT.calendar, path: "/calendar", icon: "ri-calendar-line" },
  ];

  // 시스템 관리와 프로젝트 관리는 따로 둔다(SCRUM-192). 둘 다 시스템 관리자에게만 보인다
  const adminNav: NavEntry[] = isAdmin
    ? ADMIN_SECTIONS.map((section) => ({ label: section.title, path: section.path, icon: section.icon }))
    : [];
  const adminSectionPath = resolveAdminRoute(location.pathname)?.section.path ?? null;

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    if (path === "/projects") return location.pathname.startsWith("/projects");
    // /admin/projects도 /admin으로 시작하므로 관리 메뉴는 경로가 속한 묶음으로 판정한다
    if (adminNav.some((entry) => entry.path === path)) return adminSectionPath === path;
    return location.pathname.startsWith(path);
  };

  const renderItem = (entry: NavEntry) => {
    const active = isActive(entry.path);
    return (
      <Link
        key={entry.path}
        to={entry.path}
        onClick={onClose}
        title={collapsed ? entry.label : undefined}
        aria-label={entry.label}
        className={`nav-item group relative ${active ? "nav-item-active" : ""} ${
          collapsed ? "lg:justify-center lg:gap-0 lg:px-0" : ""
        }`}
      >
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center ${collapsed ? "lg:size-[var(--size-nav-icon-collapsed)]" : ""}`}>
          <i className={`${entry.icon} text-[15px] ${collapsed ? "lg:text-[length:var(--size-nav-icon-collapsed)] lg:leading-none" : ""}`} aria-hidden="true" />
        </span>
        <span className={`flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{entry.label}</span>
        {collapsed && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground-950 px-2 py-1 text-[11.5px] font-medium text-background-50 opacity-0 shadow-panel transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 lg:block"
          >
            {entry.label}
          </span>
        )}
      </Link>
    );
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label={BUTTON_TEXT.closeMenu}
          onClick={onClose}
          className="fixed inset-0 z-40 cursor-pointer bg-foreground-950/30 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[220px] flex-col border-r border-background-300 bg-background-50 transition-transform duration-200 lg:translate-x-0 ${
          collapsed ? "lg:w-[64px]" : "lg:w-[var(--sidebar-w)]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className={`flex h-16 items-center gap-2 border-b border-background-200 px-3 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
          {/* 로고는 로그인 후 첫 화면과 같은 곳(전체 현황 또는 내 업무)으로 간다 */}
          <Link to={landingPathFor()} className="flex min-w-0 items-center gap-2.5" onClick={onClose} aria-label={MENU_TEXT.home}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-500 text-background-50">
              <BrandLogo className="h-[18px] w-auto" />
            </span>
            <span className={`truncate text-[15px] font-semibold tracking-tight text-foreground-950 ${collapsed ? "lg:hidden" : ""}`}>
              Corevia<span className="text-primary-600">AI</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={BUTTON_TEXT.closeMenu}
            className="ml-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 lg:hidden"
          >
            <i className="ri-close-line" aria-hidden="true" />
          </button>
        </div>

        {!collapsed && onResizeStart && (
          <div
            role="separator"
            aria-label={MENU_TEXT.resizeMenu}
            aria-orientation="vertical"
            title={MENU_TEXT.hintResizeMenu}
            onPointerDown={onResizeStart}
            className="group absolute inset-y-0 right-0 z-0 hidden w-1.5 cursor-col-resize items-center justify-center lg:flex"
          >
            <span className="h-full w-px bg-transparent transition-colors group-hover:bg-primary-300" />
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? BUTTON_TEXT.expandMenu : BUTTON_TEXT.collapseMenu}
          aria-expanded={!collapsed}
          title={collapsed ? BUTTON_TEXT.expandMenu : BUTTON_TEXT.collapseMenu}
          className="absolute right-0 top-[22px] z-20 hidden h-6 w-6 translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-background-300 bg-background-50 text-foreground-500 shadow-sm transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-600 lg:flex"
        >
          <i
            className={`${collapsed ? "ri-arrow-right-s-line" : "ri-arrow-left-s-line"} text-[15px]`}
            aria-hidden="true"
          />
        </button>

        <nav
          aria-label={MENU_TEXT.mainNav}
          className={`flex-1 space-y-0.5 px-2 py-3 ${
            collapsed ? "overflow-y-auto lg:overflow-visible" : "overflow-y-auto"
          }`}
        >
          {mainNav.map(renderItem)}
          {adminNav.length > 0 && (
            <>
              <span aria-hidden="true" className="my-2 block h-px bg-background-200" />
              {adminNav.map(renderItem)}
            </>
          )}
        </nav>

        {mode === "demo" && (
          <div className="border-t border-background-200 px-2 py-2">
            <div className={`flex items-center gap-1.5 px-1 pt-1 ${collapsed ? "lg:flex-col lg:gap-1 lg:px-0" : ""}`}>
              <span
                className={`flex items-center gap-1.5 whitespace-nowrap text-[11px] text-foreground-500 ${
                  collapsed ? "lg:hidden" : ""
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {MENU_TEXT.demoEnvironment}
              </span>
              <Link
                to="/demo-settings"
                onClick={onClose}
                title={MENU_TEXT.demoSettings}
                aria-label={MENU_TEXT.demoSettings}
                className={`group relative ml-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 hover:text-foreground-900 ${
                  collapsed ? "lg:mx-auto" : ""
                }`}
              >
                <i className="ri-settings-3-line text-[14px]" aria-hidden="true" />
                {collapsed && (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground-950 px-2 py-1 text-[11.5px] font-medium text-background-50 opacity-0 shadow-panel transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 lg:block"
                  >
                    {MENU_TEXT.demoSettings}
                  </span>
                )}
              </Link>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}