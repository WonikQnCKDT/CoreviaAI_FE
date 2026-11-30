import { useState } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import NoAccess from "@/components/ui/NoAccess";
import AdminRiskSettings from "@/features/admin/components/AdminRiskSettings";
import AdminAudit from "@/features/admin/components/AdminAudit";
import ServerUsersPanel from "@/features/admin/components/ServerUsersPanel";
import ServerDepartmentsPanel from "@/features/admin/components/ServerDepartmentsPanel";
import ServerCodesPanel from "@/features/admin/components/ServerCodesPanel";
import ServerMenusPanel from "@/features/admin/components/ServerMenusPanel";
import ServerTemplatesPanel from "@/features/admin/components/ServerTemplatesPanel";
import ServerLabelsPanel from "@/features/admin/components/ServerLabelsPanel";
import ServerErrorLogsPanel from "@/features/admin/components/ServerErrorLogsPanel";
import ServerPmReassignPanel from "@/features/admin/components/ServerPmReassignPanel";
import ServerAccountRequestsPanel from "@/features/account/components/ServerAccountRequestsPanel";
import { useAuth } from "@/features/auth/authContext";
import { canUseSystemAdmin } from "@/utils/permission";
import { ADMIN_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";

type TabKey = "users" | "departments" | "codes" | "labels" | "menus" | "templates" | "errorLogs" | "pmReassign" | "accountRequests" | "risk" | "audit";

interface TabItem {
  key: TabKey;
  readonly label: string;
  icon: string;
  readonly hint: string;
}

type AdminTabName = keyof typeof ADMIN_TAB_TEXT;

/** 탭 항목. 문구는 읽을 때마다 현재 언어로 바꾼다(모듈을 불러올 때 고정하지 않는다). */
const tabItem = (key: TabKey, label: AdminTabName, icon: string, hint: AdminTabName): TabItem => ({
  key,
  icon,
  get label() {
    return ADMIN_TAB_TEXT[label];
  },
  get hint() {
    return ADMIN_TAB_TEXT[hint];
  },
});

/**
 * 시스템 관리 탭(Confluence 02. 관리 API 명세의 기능 단위). 데모·api 모드가 같은 화면을 쓴다.
 * 데모 모드는 같은 API 요청을 데모 API(main.tsx에서 설치, src/mocks/demoApi)가 받아 명세·ERD 형식으로 답한다.
 * AI·리스크 설정과 보안·접속 로그는 아직 API가 없어 두 모드 모두 데모 데이터 화면이다.
 */
const TABS: TabItem[] = [
  tabItem("users", "users", "ri-team-line", "hintUsers"),
  tabItem("departments", "departments", "ri-organization-chart", "hintDepartments"),
  tabItem("codes", "codes", "ri-list-settings-line", "hintCodes"),
  tabItem("labels", "labels", "ri-translate-2", "hintLabels"),
  tabItem("menus", "menus", "ri-menu-line", "hintMenus"),
  tabItem("templates", "templates", "ri-layout-2-line", "hintTemplates"),
  tabItem("errorLogs", "errorLogs", "ri-bug-line", "hintErrorLogs"),
  tabItem("pmReassign", "pmReassign", "ri-user-star-line", "hintPmReassign"),
  tabItem("accountRequests", "accountRequests", "ri-user-add-line", "hintAccountRequests"),
  tabItem("risk", "risk", "ri-equalizer-line", "hintDemoData"),
  tabItem("audit", "audit", "ri-file-shield-2-line", "hintDemoData"),
];

export default function AdminPage() {
  const { currentUser } = useDemoStore();
  const { mode } = useAuth();
  const isApi = mode === "api";
  const [tab, setTab] = useState<TabKey>("users");

  if (!canUseSystemAdmin(currentUser)) {
    return (
      <NoAccess
        title={ADMIN_TEXT.noAccessTitle}
        description={ADMIN_TEXT.noAccessDescription}
        requiredRole={ADMIN_TAB_TEXT.adminOnly}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] text-foreground-500">
            {isApi ? ADMIN_TEXT.apiHeaderNote : ADMIN_TEXT.demoHeaderNote}
          </p>
        </div>
        <span className="rounded border border-primary-200 bg-primary-50 px-2.5 py-1 text-[11px] font-medium text-primary-700">
          <i className="ri-shield-check-line mr-1" aria-hidden="true" />
          {ADMIN_TAB_TEXT.adminOnly}
        </span>
      </div>

      <div role="tablist" aria-label={ADMIN_TAB_TEXT.nav} className="flex flex-wrap items-center gap-1 border-b border-background-300">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`relative flex cursor-pointer items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
              tab === item.key ? "text-primary-700" : "text-foreground-600 hover:text-foreground-900"
            }`}
          >
            <i className={`${item.icon} text-[15px]`} aria-hidden="true" />
            {item.label}
            <span className="hidden text-[11px] font-normal text-foreground-400 sm:inline">{item.hint}</span>
            {tab === item.key && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-500" />}
          </button>
        ))}
      </div>

      {tab === "users" && <ServerUsersPanel />}
      {tab === "departments" && <ServerDepartmentsPanel />}
      {tab === "codes" && <ServerCodesPanel />}
      {tab === "labels" && <ServerLabelsPanel />}
      {tab === "menus" && <ServerMenusPanel />}
      {tab === "templates" && <ServerTemplatesPanel />}
      {tab === "errorLogs" && <ServerErrorLogsPanel />}
      {tab === "pmReassign" && <ServerPmReassignPanel />}
      {tab === "accountRequests" && <ServerAccountRequestsPanel />}
      {tab === "risk" && <AdminRiskSettings />}
      {tab === "audit" && <AdminAudit />}
    </div>
  );
}
