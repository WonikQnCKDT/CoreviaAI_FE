import { apiRequest, type ApiResult } from "@/shared/api/client";
import { normalizeTexts, type LabelTexts } from "@/features/admin/api/adminLabelApi";

/**
 * 메뉴 관리 API (Confluence 02. 관리 (API) 'FR-ADM-08 메뉴', BE develop f9e8553 이후). SYSTEM_ADMIN만 호출할 수 있다(그 외 404).
 * 메뉴 키·경로·노출 역할은 시드로 고정이고 문구만 고친다. 문구는 메뉴의 label_key가 가리키는 다국어 라벨에 저장되고
 * version도 그 라벨의 version이다. 변경 이력은 라벨 변경 감사 로그(I18N_LABEL_CHANGED)에 남는다.
 */

interface AdminMenuDto {
  id: number;
  menuKey: string;
  labelKey: string;
  urlPath: string | null;
  sortOrder: number;
  parentId: number | null;
  /**
   * 상위 메뉴 키(SCRUM-192). BE 명세(02. 관리 API) 기준 admin = 시스템 관리, project-admin = 프로젝트 관리, 최상위는 null.
   * 데모 시드는 팀 결정으로 대문자 키(ADMIN, PROJECT_ADMIN)를 쓴다. FE는 이 값을 표시에만 쓰고 판정에 쓰지 않는다.
   */
  parentMenuKey?: string | null;
  requiredRole: string | null;
  active: boolean;
  textKo: string;
  textEn: string | null;
  textZhTw: string | null;
  version: number;
}

export type MenuRequiredRole = "SYSTEM_ADMIN" | "EXECUTIVE" | "USER";

export interface AdminMenu {
  id: number;
  menuKey: string;
  labelKey: string;
  urlPath: string;
  sortOrder: number;
  parentId: number | null;
  /** 상위 메뉴 키. 최상위이거나 상위를 찾지 못하면 null */
  parentMenuKey: string | null;
  /** null이면 로그인한 전원 */
  requiredRole: MenuRequiredRole | null;
  active: boolean;
  textKo: string;
  /** null = 번역 누락 */
  textEn: string | null;
  textZhTw: string | null;
  /** 연결 라벨의 낙관적 잠금 값 */
  version: number;
}

const ROLES: readonly MenuRequiredRole[] = ["SYSTEM_ADMIN", "EXECUTIVE", "USER"];
const text = (value: unknown) => (typeof value === "string" ? value : "");
const nullableText = (value: unknown) => (typeof value === "string" ? value : null);

export const toAdminMenu = (dto: AdminMenuDto): AdminMenu | null =>
  dto && typeof dto.id === "number" && dto.id > 0 && typeof dto.menuKey === "string" && typeof dto.labelKey === "string"
    ? {
        id: dto.id,
        menuKey: dto.menuKey,
        labelKey: dto.labelKey,
        urlPath: text(dto.urlPath),
        sortOrder: Number.isInteger(dto.sortOrder) ? dto.sortOrder : 0,
        parentId: typeof dto.parentId === "number" ? dto.parentId : null,
        parentMenuKey: typeof dto.parentMenuKey === "string" && dto.parentMenuKey !== "" ? dto.parentMenuKey : null,
        requiredRole: ROLES.includes(dto.requiredRole as MenuRequiredRole) ? (dto.requiredRole as MenuRequiredRole) : null,
        active: dto.active === true,
        textKo: text(dto.textKo),
        textEn: nullableText(dto.textEn),
        textZhTw: nullableText(dto.textZhTw),
        version: typeof dto.version === "number" ? dto.version : 0,
      }
    : null;

/** GET /api/admin/menus — 전체 메뉴(비활성 포함), sortOrder·id 오름차순. 페이지 없음. 상위·하위 관계는 parentId·parentMenuKey */
export const fetchAdminMenus = async function ({ signal }: { signal?: AbortSignal } = {}): Promise<ApiResult<AdminMenu[]>> {
  const result = await apiRequest<AdminMenuDto[]>({ path: "/admin/menus", signal });
  if (result.ok === false) return result;
  return { ok: true, data: (Array.isArray(result.data) ? result.data : []).map(toAdminMenu).filter((m): m is AdminMenu => m !== null) };
};

/**
 * PATCH /api/admin/menus/{menuId} — 세 언어를 덮어쓴다(영어·번체 중국어는 비우면 null = 번역 누락).
 * version이 다르면 409 CONCURRENT_MODIFICATION. 같은 문구 재전송은 version과 무관하게 성공하고 이력을 남기지 않는다.
 */
export const updateAdminMenuText = async function ({
  menuId,
  texts,
  version,
  signal,
}: {
  menuId: number;
  texts: LabelTexts;
  version: number;
  signal?: AbortSignal;
}): Promise<ApiResult<AdminMenu>> {
  const result = await apiRequest<AdminMenuDto>({
    method: "PATCH",
    path: `/admin/menus/${encodeURIComponent(String(menuId))}`,
    body: { ...normalizeTexts(texts), version },
    signal,
  });
  if (result.ok === false) return result;
  const menu = toAdminMenu(result.data);
  // 성공 응답이 깨졌으면 저장은 됐을 수 있으니 목록을 다시 받게 한다(가짜 성공을 만들지 않는다)
  return menu ? { ok: true, data: menu } : { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
};
