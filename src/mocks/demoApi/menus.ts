import type { AdminLabelDto } from "@/features/admin/api/adminLabelApi";
import { labelStore, updateLabelTexts } from "@/mocks/demoApi/labels";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, ok, parsePositiveInt, type DemoContext, type DemoHandler } from "@/mocks/demoApi/http";

/**
 * 데모 메뉴 API (Confluence 02. 관리 'FR-ADM-08 메뉴'). 메뉴 키·경로·노출 역할은 시드로 고정이고,
 * 문구와 version은 메뉴의 label_key가 가리키는 다국어 라벨 값이다(라벨 데모 저장소를 함께 쓴다).
 */
interface MenuSeed {
  id: number;
  menuKey: string;
  labelKey: string;
  urlPath: string;
  sortOrder: number;
  requiredRole: "SYSTEM_ADMIN" | "EXECUTIVE" | "USER" | null;
}

/** ERD 02 menus V24 시드 5행. 노출 역할은 admin만 SYSTEM_ADMIN이고 나머지는 NULL(로그인 전원). 메뉴 키는 대문자로 둔다(팀 결정) */
export const demoMenuSeed: MenuSeed[] = [
  { id: 1, menuKey: "MY_WORK", labelKey: "menu.nav.myWork", urlPath: "/", sortOrder: 1, requiredRole: null },
  { id: 2, menuKey: "PROJECTS", labelKey: "menu.nav.projects", urlPath: "/projects", sortOrder: 2, requiredRole: null },
  { id: 3, menuKey: "KNOWLEDGE", labelKey: "menu.nav.knowledge", urlPath: "/knowledge", sortOrder: 3, requiredRole: null },
  { id: 4, menuKey: "PORTFOLIO", labelKey: "menu.nav.portfolio", urlPath: "/portfolio", sortOrder: 4, requiredRole: null },
  { id: 5, menuKey: "ADMIN", labelKey: "menu.nav.admin", urlPath: "/admin", sortOrder: 5, requiredRole: "SYSTEM_ADMIN" },
];

const toMenuDto = (menu: MenuSeed, label: AdminLabelDto) => ({
  id: menu.id,
  menuKey: menu.menuKey,
  labelKey: menu.labelKey,
  urlPath: menu.urlPath,
  sortOrder: menu.sortOrder,
  parentId: null,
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
