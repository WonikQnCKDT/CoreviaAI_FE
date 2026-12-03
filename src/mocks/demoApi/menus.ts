import type { AdminLabelDto } from "@/features/admin/api/adminLabelApi";
import { labelStore, updateLabelTexts } from "@/mocks/demoApi/labels";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, ok, parsePositiveInt, type DemoContext, type DemoHandler } from "@/mocks/demoApi/http";
// 하위 메뉴 문구(menu.admin.*, menu.nav.*)는 이 카탈로그가 등록하는 라벨이다. 라벨 시드보다 먼저 등록되도록 직접 불러온다
import "@/shared/i18n/catalog/menu";

/**
 * 데모 메뉴 API (Confluence 02. 관리 'FR-ADM-08 메뉴'). 메뉴 키·경로·노출 역할은 시드로 고정이고,
 * 문구와 version은 메뉴의 label_key가 가리키는 다국어 라벨 값이다(라벨 데모 저장소를 함께 쓴다).
 */
interface MenuSeed {
  id: number;
  parentId: number | null;
  menuKey: string;
  labelKey: string;
  urlPath: string;
  sortOrder: number;
  requiredRole: "SYSTEM_ADMIN" | "EXECUTIVE" | "USER" | null;
}

type Role = MenuSeed["requiredRole"];
const seedRow = (id: number, parentId: number | null, menuKey: string, labelKey: string, urlPath: string, sortOrder: number, requiredRole: Role): MenuSeed => ({
  id,
  parentId,
  menuKey,
  labelKey,
  urlPath,
  sortOrder,
  requiredRole,
});

/**
 * ERD 02 menus 시드. V24 주 메뉴 5행(admin만 SYSTEM_ADMIN, 나머지는 NULL = 로그인 전원) +
 * V36(SCRUM-192) 프로젝트 관리 상위 1행과 시스템 관리·프로젝트 관리 하위 9행(모두 SYSTEM_ADMIN).
 * 메뉴 키는 대문자로 둔다(팀 결정). BE는 소문자 kebab(admin, project-admin, admin-users)이라 parentMenuKey 값도 다르다. 정렬 값은 V24가 1부터라 V36 값에 1을 더해 같은 순서를 유지한다.
 */
export const demoMenuSeed: MenuSeed[] = [
  seedRow(1, null, "MY_WORK", "menu.nav.myWork", "/", 1, null),
  seedRow(2, null, "PROJECTS", "menu.nav.projects", "/projects", 2, null),
  seedRow(3, null, "KNOWLEDGE", "menu.nav.knowledge", "/knowledge", 3, null),
  seedRow(4, null, "PORTFOLIO", "menu.nav.portfolio", "/portfolio", 4, null),
  seedRow(5, null, "ADMIN", "menu.nav.admin", "/admin", 5, "SYSTEM_ADMIN"),
  seedRow(6, null, "PROJECT_ADMIN", "menu.nav.projectAdmin", "/admin/projects", 13, "SYSTEM_ADMIN"),
  seedRow(7, 5, "ADMIN_USERS", "menu.admin.users", "/admin/users", 6, "SYSTEM_ADMIN"),
  seedRow(8, 5, "ADMIN_DEPARTMENTS", "menu.admin.departments", "/admin/departments", 7, "SYSTEM_ADMIN"),
  seedRow(9, 5, "ADMIN_CODES", "menu.admin.codes", "/admin/codes", 8, "SYSTEM_ADMIN"),
  seedRow(10, 5, "ADMIN_LABELS", "menu.admin.labels", "/admin/labels", 9, "SYSTEM_ADMIN"),
  seedRow(11, 5, "ADMIN_MENUS", "menu.admin.menus", "/admin/menus", 10, "SYSTEM_ADMIN"),
  seedRow(12, 5, "ADMIN_ACCOUNT_REQUESTS", "menu.admin.accountRequests", "/admin/account-requests", 11, "SYSTEM_ADMIN"),
  seedRow(13, 5, "ADMIN_ERROR_LOGS", "menu.admin.errorLogs", "/admin/error-logs", 12, "SYSTEM_ADMIN"),
  seedRow(14, 6, "PROJECT_TEMPLATES", "menu.admin.templates", "/admin/project-templates", 14, "SYSTEM_ADMIN"),
  seedRow(15, 6, "PROJECT_PM", "menu.admin.pmReassign", "/admin/projects/pm", 15, "SYSTEM_ADMIN"),
];

const toMenuDto = (menu: MenuSeed, label: AdminLabelDto) => ({
  id: menu.id,
  menuKey: menu.menuKey,
  labelKey: menu.labelKey,
  urlPath: menu.urlPath,
  sortOrder: menu.sortOrder,
  parentId: menu.parentId,
  parentMenuKey: demoMenuSeed.find((item) => item.id === menu.parentId)?.menuKey ?? null,
  requiredRole: menu.requiredRole,
  active: true,
  textKo: label.textKo,
  textEn: label.textEn,
  textZhTw: label.textZhTw,
  version: label.version,
});

export const createMenuHandler = function (context: DemoContext): DemoHandler {
  const store = labelStore(context);
  const labelOf = (labels: AdminLabelDto[], menu: MenuSeed) => labels.find((label) => label.labelKey === menu.labelKey);

  return ({ method, url, body }) => {
    if (url.pathname === "/admin/menus") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const { labels } = store.read();
      const items = demoMenuSeed
        .map((menu) => {
          const label = labelOf(labels, menu);
          return label ? toMenuDto(menu, label) : null;
        })
        .filter((item) => item !== null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
      return ok(items);
    }
    const match = /^\/admin\/menus\/([^/]+)$/.exec(url.pathname);
    if (!match) return null;
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const menuId = parsePositiveInt(match[1]);
    if (menuId === null || !body) return fail(400, DEMO_TEXT.invalidRequest);
    const menu = demoMenuSeed.find((item) => item.id === menuId);
    const data = store.read();
    const label = menu ? labelOf(data.labels, menu) : undefined;
    if (!menu) return fail(404, DEMO_TEXT.menuNotFound);
    if (!label) return fail(404, DEMO_TEXT.labelNotFound);
    const { result, changed } = updateLabelTexts(data, context, label.id, body);
    if (result.ok === false) return result;
    if (changed && !store.write(data)) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toMenuDto(menu, result.data as AdminLabelDto));
  };
};
