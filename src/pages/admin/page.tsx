import type { ReactElement } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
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
import ServerSecurityLogsPanel from "@/features/admin/components/ServerSecurityLogsPanel";
import ServerPmReassignPanel from "@/features/admin/components/ServerPmReassignPanel";
import ServerAccountRequestsPanel from "@/features/account/components/ServerAccountRequestsPanel";
import { resolveAdminRoute, type AdminTabKey } from "@/features/admin/adminSections";
import { useAuth } from "@/features/auth/authContext";
import { canUseSystemAdmin } from "@/utils/permission";
import { ADMIN_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";

const PANELS: Record<AdminTabKey, () => ReactElement> = {
  users: () => <ServerUsersPanel />,
  departments: () => <ServerDepartmentsPanel />,
  codes: () => <ServerCodesPanel />,
  labels: () => <ServerLabelsPanel />,
  menus: () => <ServerMenusPanel />,
  accountRequests: () => <ServerAccountRequestsPanel />,
  errorLogs: () => <ServerErrorLogsPanel />,
  audit: () => <AdminAudit />,
  templates: () => <ServerTemplatesPanel />,
  pmReassign: () => <ServerPmReassignPanel />,
  risk: () => <AdminRiskSettings />,
};

/**
 * 시스템 관리(/admin/…)와 프로젝트 관리(/admin/projects/…) 화면(SCRUM-192). 묶음과 탭은 경로로 정해지며(adminSections),
 * 탭을 누르면 그 탭 경로로 이동해 주소로 바로 들어올 수 있다. 데모·api 모드가 같은 화면을 쓴다.
 * 데모 모드는 같은 API 요청을 데모 API(main.tsx에서 설치, src/mocks/demoApi)가 받아 명세·ERD 형식으로 답한다.
 * AI·리스크 설정과 보안·접속 로그는 아직 API가 없어 두 모드 모두 데모 데이터 화면이다.
 */
export default function AdminPage() {
  const { currentUser } = useDemoStore();
  const { mode } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isApi = mode === "api";
  const route = resolveAdminRoute(location.pathname);

  if (!canUseSystemAdmin(currentUser)) {
    return (
      <NoAccess
        title={ADMIN_TEXT.noAccessTitle}
        description={ADMIN_TEXT.noAccessDescription}
        requiredRole={ADMIN_TAB_TEXT.adminOnly}
      />
    );
  }
  // 라우터에 등록된 경로만 이 화면으로 오지만, 다른 경로로 붙여도 시스템 관리 첫 화면으로 보낸다
  if (!route) return <Navigate to="/admin" replace />;

  const { section, tab } = route;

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

      <div role="tablist" aria-label={section.title} className="flex flex-wrap items-center gap-1 border-b border-background-300">
        {section.tabs.map((item) => {
          const selected = tab.key === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                if (!selected) navigate(item.path);
              }}
              className={`relative flex cursor-pointer items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                selected ? "text-primary-700" : "text-foreground-600 hover:text-foreground-900"
              }`}
            >
              <i className={`${item.icon} text-[15px]`} aria-hidden="true" />
              {item.label}
              {selected && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-500" />}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={tab.label}>
        {tab.key === "audit" && isApi ? <ServerSecurityLogsPanel /> : PANELS[tab.key]()}
      </div>
    </div>
  );
}
