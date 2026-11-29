import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAdminLabels, type AdminLabel } from "@/features/admin/api/adminLabelApi";
import { fetchAdminMenus, type AdminMenu, type MenuRequiredRole } from "@/features/admin/api/adminMenuApi";
import LabelHistoryDialog from "@/features/admin/components/LabelHistoryDialog";
import MenuTextDialog from "@/features/admin/components/MenuTextDialog";
import { ADMIN_LABEL_TEXT, ADMIN_MENU_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage } from "@/features/admin/utils/adminFormat";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useI18n } from "@/shared/i18n/i18nContext";
import { formatLabel } from "@/shared/i18n/store";

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; menus: AdminMenu[] };
type Notice = { text: string; canApply: boolean } | null;

const ROLE_TEXT: Record<MenuRequiredRole, () => string> = {
  SYSTEM_ADMIN: () => ADMIN_MENU_TEXT.roleSystemAdmin,
  EXECUTIVE: () => ADMIN_MENU_TEXT.roleExecutive,
  USER: () => ADMIN_MENU_TEXT.roleUser,
};

/** 번역 누락은 색만으로 구분하지 않고 글자로 표시한다. 문구는 텍스트로만 출력한다 */
const TextCell = function ({ text, lang }: { text: string | null; lang: string }) {
  if (text === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 text-xs text-amber-800">
        <i className="ri-error-warning-line" aria-hidden="true" />
        {ADMIN_LABEL_TEXT.missing}
      </span>
    );
  }
  return (
    <span lang={lang} className="break-words text-xs text-foreground-800">
      {text}
    </span>
  );
};

/**
 * api 모드 메뉴 관리(FR-ADM-08, SCRUM-177). 주 메뉴 문구를 언어별로 고친다.
 * 문구는 메뉴의 라벨에 저장돼 라벨 묶음으로 내려가므로 재배포 없이 반영된다. 이력은 그 라벨의 변경 이력으로 본다.
 */
export default function ServerMenusPanel() {
  const { reloadLabels } = useI18n();
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [editing, setEditing] = useState<AdminMenu | null>(null);
  const [historyLabel, setHistoryLabel] = useState<AdminLabel | null>(null);
  const [historyBusy, setHistoryBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [applying, setApplying] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    fetchAdminMenus({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", menus: result.data } : { phase: "error", message: adminErrorMessage(result.failure) });
    });
  }, []);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const handleSaved = (menu: AdminMenu) => {
    setEditing(null);
    setState((prev) => (prev.phase === "ready" ? { ...prev, menus: prev.menus.map((m) => (m.id === menu.id ? menu : m)) } : prev));
    setNotice({ text: formatLabel(ADMIN_MENU_TEXT.saved, { key: menu.menuKey }), canApply: true });
  };

  // 메뉴 응답에는 라벨 ID가 없어 라벨 키로 라벨을 찾아 그 이력을 연다(키가 정확히 같은 것만)
  const openHistory = async (menu: AdminMenu) => {
    if (historyBusy !== null) return;
    setHistoryBusy(menu.id);
    const result = await fetchAdminLabels({ keyword: menu.labelKey, size: 100 });
    setHistoryBusy(null);
    const label = result.ok === true ? result.data.items.find((item) => item.labelKey === menu.labelKey) : undefined;
    if (label) setHistoryLabel(label);
    else setNotice({ text: formatLabel(ADMIN_MENU_TEXT.historyNotFound, { key: menu.labelKey }), canApply: false });
  };

  const applyNow = async () => {
    setApplying(true);
    await reloadLabels();
    setApplying(false);
  };

  const renderBody = () => {
    if (state.phase === "loading") {
      return (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {ADMIN_TEXT.loading}
        </p>
      );
    }
    if (state.phase === "error") {
      return (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{ADMIN_MENU_TEXT.loadFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={load}>
            {BUTTON_TEXT.retry}
          </button>
        </div>
      );
    }
    if (state.menus.length === 0) return <EmptyState icon="ri-menu-line" title={ADMIN_MENU_TEXT.empty} />;
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse">
          <thead>
            <tr>
              <th className="th w-44">{ADMIN_MENU_TEXT.colMenu}</th>
              <th className="th">{ADMIN_LABEL_TEXT.textKo}</th>
              <th className="th">{ADMIN_LABEL_TEXT.textEn}</th>
              <th className="th">{ADMIN_LABEL_TEXT.textZhTw}</th>
              <th className="th w-28">{ADMIN_MENU_TEXT.colRole}</th>
              <th className="th w-20">{ADMIN_MENU_TEXT.colStatus}</th>
              <th className="th w-36">
                <span className="sr-only">{ADMIN_TEXT.colManage}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {state.menus.map((menu) => (
              <tr key={menu.id} className="border-b border-background-200 align-top last:border-0">
                <td className="td">
                  <p className="break-all font-mono text-xs text-foreground-950">{menu.menuKey}</p>
                  <p className="break-all font-mono text-[11px] text-foreground-500">{menu.urlPath || "-"}</p>
                </td>
                <td className="td">
                  <TextCell text={menu.textKo} lang="ko" />
                </td>
                <td className="td">
                  <TextCell text={menu.textEn} lang="en" />
                </td>
                <td className="td">
                  <TextCell text={menu.textZhTw} lang="zh-TW" />
                </td>
                <td className="td text-xs text-foreground-700">{menu.requiredRole ? ROLE_TEXT[menu.requiredRole]() : ADMIN_MENU_TEXT.roleAll}</td>
                <td className="td text-xs text-foreground-700">{menu.active ? ADMIN_MENU_TEXT.active : ADMIN_MENU_TEXT.inactive}</td>
                <td className="td">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-ghost min-h-8 px-2 py-1 text-xs"
                      aria-label={formatLabel(ADMIN_MENU_TEXT.editAria, { key: menu.menuKey })}
                      onClick={() => setEditing(menu)}
                    >
                      {BUTTON_TEXT.edit}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost min-h-8 px-2 py-1 text-xs"
                      aria-label={formatLabel(ADMIN_MENU_TEXT.historyAria, { key: menu.menuKey })}
                      disabled={historyBusy !== null}
                      onClick={() => void openHistory(menu)}
                    >
                      {historyBusy === menu.id ? ADMIN_MENU_TEXT.historyLoading : ADMIN_TEXT.history}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground-950">{ADMIN_MENU_TEXT.title}</h3>
        <p className="mt-0.5 text-xs text-foreground-500">{ADMIN_MENU_TEXT.description}</p>
      </div>
      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-foreground-700"
        >
          <span>{notice.text}</span>
          <span className="flex shrink-0 items-center gap-3">
            {notice.canApply && (
              <button type="button" className="font-medium underline underline-offset-2" onClick={applyNow} disabled={applying}>
                {applying ? ADMIN_TEXT.loading : ADMIN_LABEL_TEXT.applyNow}
              </button>
            )}
            <button type="button" className="underline underline-offset-2" onClick={() => setNotice(null)}>
              {BUTTON_TEXT.close}
            </button>
          </span>
        </div>
      )}
      <section className="card overflow-hidden" aria-label={ADMIN_MENU_TEXT.title}>
        {renderBody()}
      </section>
      <MenuTextDialog menu={editing} onClose={() => setEditing(null)} onSaved={handleSaved} onStale={load} />
      <LabelHistoryDialog label={historyLabel} onClose={() => setHistoryLabel(null)} />
    </div>
  );
}
