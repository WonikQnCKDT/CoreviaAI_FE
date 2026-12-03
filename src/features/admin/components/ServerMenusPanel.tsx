import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAdminLabels, type AdminLabel } from "@/features/admin/api/adminLabelApi";
import { fetchAdminMenus, updateAdminMenuText, type AdminMenu, type MenuRequiredRole } from "@/features/admin/api/adminMenuApi";
import LabelHistoryDialog from "@/features/admin/components/LabelHistoryDialog";
import RowEditActions from "@/features/admin/components/RowEditActions";
import RowTextCell from "@/features/admin/components/RowTextCell";
import { useRowTextEditor } from "@/features/admin/hooks/useRowTextEditor";
import { ADMIN_LABEL_TEXT, ADMIN_MENU_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage } from "@/features/admin/utils/adminFormat";
import { orderMenusAsTree } from "@/features/admin/utils/menuTree";
import { TEXT_COLUMNS } from "@/features/admin/utils/labelTextColumns";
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

/** 하위 메뉴 한 단계당 들여쓰기(rem). Tailwind pl-3과 같은 폭으로, 깊이만큼 늘린다 */
const MENU_INDENT_REM_PER_DEPTH = 0.75;

/**
 * api 모드 메뉴 관리(FR-ADM-08, SCRUM-177). 주 메뉴 문구를 언어별로 고친다.
 * 문구는 메뉴의 라벨에 저장돼 라벨 묶음으로 내려가므로 재배포 없이 반영된다. 이력은 그 라벨의 변경 이력으로 본다.
 * 문구는 [수정]이나 칸을 눌러 그 줄을 그 자리에서 고치고 Enter·[저장]으로 저장한다(검증·실패 해석은 다국어 라벨과 같은 규칙).
 * 하위 메뉴(시스템 관리·프로젝트 관리 아래, SCRUM-192)는 상위 메뉴 바로 아래에 들여 써서 보인다.
 */
export default function ServerMenusPanel() {
  const { reloadLabels } = useI18n();
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const errorId = useId();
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

  const editor = useRowTextEditor<AdminMenu>({
    update: (menu, texts, signal) => updateAdminMenuText({ menuId: menu.id, texts, version: menu.version, signal }),
    onSaved: (saved) => {
      setState((prev) => (prev.phase === "ready" ? { ...prev, menus: prev.menus.map((m) => (m.id === saved.id ? saved : m)) } : prev));
      setNotice({ text: formatLabel(ADMIN_MENU_TEXT.saved, { key: saved.menuKey }), canApply: true });
    },
    onStale: (message) => {
      setNotice({ text: message, canApply: false });
      load();
    },
  });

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
            {orderMenusAsTree(state.menus).map(({ menu, depth }) => {
              const editing = editor.editing?.id === menu.id ? editor.editing : null;
              const rowError = editing ? editor.error : null;
              return (
                <Fragment key={menu.id}>
                  <tr className={`align-top ${rowError ? "" : "border-b border-background-200 last:border-0"}`}>
                    <td className="td">
                      <div
                        className={depth > 0 ? "flex gap-1.5" : undefined}
                        style={depth > 0 ? { paddingLeft: `${depth * MENU_INDENT_REM_PER_DEPTH}rem` } : undefined}
                        data-depth={depth}
                      >
                        {depth > 0 && <i className="ri-corner-down-right-line text-xs text-foreground-400" aria-hidden="true" />}
                        <div className="min-w-0">
                          <p className="break-all font-mono text-xs text-foreground-950">{menu.menuKey}</p>
                          <p className="break-all font-mono text-[11px] text-foreground-500">{menu.urlPath || "-"}</p>
                          {depth > 0 && menu.parentMenuKey && (
                            <p className="text-[11px] text-foreground-500">
                              {formatLabel(ADMIN_MENU_TEXT.parentMenu, { key: menu.parentMenuKey })}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    {TEXT_COLUMNS.map(({ field, lang, name }) => {
                      const names = { key: menu.menuKey, language: name() };
                      return (
                        <td key={field} className="td">
                          <RowTextCell
                            value={menu[field]}
                            lang={lang}
                            cellName={formatLabel(ADMIN_LABEL_TEXT.cellAria, names)}
                            inputName={formatLabel(ADMIN_LABEL_TEXT.cellInputAria, names)}
                            editing={Boolean(editing)}
                            draft={editing ? editing.drafts[field] : ""}
                            autoFocus={editing?.focus === field}
                            invalid={Boolean(rowError?.fields.includes(field))}
                            readOnly={editor.saving}
                            disabled={editor.saving}
                            errorId={errorId}
                            onStart={() => editor.start(menu, field)}
                            onChange={(value) => editor.setDraft(field, value)}
                            onSubmit={() => void editor.save(menu)}
                            onCancel={editor.cancel}
                          />
                        </td>
                      );
                    })}
                    <td className="td text-xs text-foreground-700">{menu.requiredRole ? ROLE_TEXT[menu.requiredRole]() : ADMIN_MENU_TEXT.roleAll}</td>
                    <td className="td text-xs text-foreground-700">{menu.active ? ADMIN_MENU_TEXT.active : ADMIN_MENU_TEXT.inactive}</td>
                    <td className="td">
                      <RowEditActions
                        editing={Boolean(editing)}
                        saving={editor.saving}
                        editDisabled={editor.saving}
                        editAria={formatLabel(ADMIN_MENU_TEXT.editAria, { key: menu.menuKey })}
                        historyAria={formatLabel(ADMIN_MENU_TEXT.historyAria, { key: menu.menuKey })}
                        historyText={historyBusy === menu.id ? ADMIN_MENU_TEXT.historyLoading : ADMIN_TEXT.history}
                        historyDisabled={historyBusy !== null}
                        onEdit={() => editor.start(menu)}
                        onSave={() => void editor.save(menu)}
                        onCancel={editor.cancel}
                        onHistory={() => void openHistory(menu)}
                      />
                    </td>
                  </tr>
                  {rowError && (
                    <tr className="border-b border-background-200 last:border-0">
                      <td colSpan={7} className="px-4 pb-2.5 pt-0">
                        <p id={errorId} role="alert" className="text-xs leading-5 text-rose-600">
                          {rowError.message}
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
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
      <LabelHistoryDialog label={historyLabel} onClose={() => setHistoryLabel(null)} />
    </div>
  );
}
