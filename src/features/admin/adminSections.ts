import { ADMIN_TAB_TEXT, NAV_TEXT } from "@/shared/i18n/catalog/menu";

/**
 * 관리 메뉴를 시스템 관리와 프로젝트 관리 두 묶음으로 나눈다(FR-ADM-08 보완, SCRUM-192).
 * 경로는 BE 메뉴 시드(V36 menus.url_path)와 같다. BE 메뉴에 없는 보안·접속 로그(/admin/audit)와
 * AI·리스크 설정(/admin/projects/risk)은 팀 결정으로 각각 시스템 관리·프로젝트 관리에 둔다.
 * 순서는 BE sort_order를 따르고, BE에 없는 탭은 묶음 끝에 둔다.
 */
export type AdminSectionKey = "system" | "project";

export type AdminTabKey =
  | "users"
  | "departments"
  | "codes"
  | "labels"
  | "menus"
  | "accountRequests"
  | "errorLogs"
  | "audit"
  | "templates"
  | "pmReassign"
  | "risk";

export interface AdminTab {
  key: AdminTabKey;
  path: string;
  icon: string;
  readonly label: string;
}

export interface AdminSection {
  key: AdminSectionKey;
  /** 묶음 첫 화면(사이드바 링크). 들어오면 첫 탭을 보인다 */
  path: string;
  icon: string;
  readonly title: string;
  tabs: AdminTab[];
}

/** 탭 항목. 문구는 읽을 때마다 현재 언어로 바꾼다(모듈을 불러올 때 고정하지 않는다) */
const tab = (key: AdminTabKey, path: string, icon: string): AdminTab => ({
  key,
  path,
  icon,
  get label() {
    return ADMIN_TAB_TEXT[key];
  },
});

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    key: "system",
    path: "/admin",
    icon: "ri-settings-3-line",
    get title() {
      return NAV_TEXT.admin;
    },
    tabs: [
      tab("users", "/admin/users", "ri-team-line"),
      tab("departments", "/admin/departments", "ri-organization-chart"),
      tab("codes", "/admin/codes", "ri-list-settings-line"),
      tab("labels", "/admin/labels", "ri-translate-2"),
      tab("menus", "/admin/menus", "ri-menu-line"),
      tab("accountRequests", "/admin/account-requests", "ri-user-add-line"),
      tab("errorLogs", "/admin/error-logs", "ri-bug-line"),
      tab("audit", "/admin/audit", "ri-file-shield-2-line"),
    ],
  },
  {
    key: "project",
    path: "/admin/projects",
    icon: "ri-folder-settings-line",
    get title() {
      return NAV_TEXT.projectAdmin;
    },
    tabs: [
      tab("templates", "/admin/project-templates", "ri-layout-2-line"),
      tab("pmReassign", "/admin/projects/pm", "ri-user-star-line"),
      tab("risk", "/admin/projects/risk", "ri-equalizer-line"),
    ],
  },
];

const normalize = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

/** 경로가 가리키는 관리 묶음과 탭. 묶음 첫 화면이면 첫 탭이고, 관리 경로가 아니면 null */
export const resolveAdminRoute = function (pathname: string): { section: AdminSection; tab: AdminTab } | null {
  const path = normalize(pathname);
  for (const section of ADMIN_SECTIONS) {
    if (path === section.path) return { section, tab: section.tabs[0] };
    const found = section.tabs.find((item) => item.path === path);
    if (found) return { section, tab: found };
  }
  return null;
};

/** 라우터에 등록할 관리 경로 전체(묶음 첫 화면 + 탭) */
export const ADMIN_PATHS: readonly string[] = ADMIN_SECTIONS.flatMap((section) => [
  section.path,
  ...section.tabs.map((item) => item.path),
]);
