import { useState } from "react";
import InfoTip from "@/components/ui/InfoTip";
import SidePanel from "@/features/admin/components/demo/SidePanel";
import { DEMO_CODES_TEXT as T, DEMO_LABELS_TEXT } from "@/features/admin/i18n/demoLocale";
import { FALLBACK_CODE_GROUPS, fallbackCodeEntries, resolveCodeGroupLabel, setFallbackCodeOrder } from "@/shared/codes/codeStore";
import type { CommonCodeGroup } from "@/shared/codes/codeApi";
import { LANGUAGE_NAME } from "@/shared/i18n/catalog/i18n";
import { registeredLabels } from "@/shared/i18n/defineLabels";
import { readDemoLabelState, setDemoText, writeDemoLabelState, type DemoLabelHistoryEntry } from "@/shared/i18n/demoLabels";
import { useI18n } from "@/shared/i18n/i18nContext";
import { formatLabel, translate } from "@/shared/i18n/store";

/** 메뉴 이름 그룹: 사이드바 주 메뉴 라벨(menu.nav.*)을 코드처럼 다룬다. 순서는 바꿀 수 없다 */
const MENU_GROUP = "MENU";
type GroupKey = CommonCodeGroup | typeof MENU_GROUP;

interface CodeRow {
  code: string;
  labelKey: string;
  /** 한국어 기본 문구 */
  defaultText: string;
}

const menuRows = (): CodeRow[] =>
  registeredLabels()
    .filter(({ key }) => key.startsWith("menu.nav."))
    .map(({ key, ko }) => ({ code: key.slice("menu.nav.".length), labelKey: key, defaultText: ko }));

const codeRows = (group: GroupKey): CodeRow[] =>
  group === MENU_GROUP ? menuRows() : fallbackCodeEntries(group).map(({ code, labelKey, fallback }) => ({ code, labelKey, defaultText: fallback() }));

const groupLabel = (group: GroupKey) => (group === MENU_GROUP ? T.groupMenu : resolveCodeGroupLabel(group));

/** 화면을 다시 그려도(문구 적용 때 전체를 다시 마운트한다) 고른 그룹과 안내를 이어 가도록 기억한다 */
const memory = { group: FALLBACK_CODE_GROUPS[0] as GroupKey, notice: "" };

type Editing = { code: string; draft: string; error: string } | null;
type Panel = { type: "order" } | { type: "history"; row: CodeRow } | null;

/**
 * 데모 '공통 코드'(FR-ADM-07, Figma). 코드 값·사용 여부는 읽기 전용이고, 표시 이름(다국어 라벨)과 표시 순서만 바꾼다.
 * 표시 이름은 지금 화면 언어의 라벨로 저장되어 그 코드를 쓰는 화면과 메뉴에 바로 반영된다.
 */
export default function DemoCodesPanel() {
  const { language, reloadLabels } = useI18n();
  const [group, setGroup] = useState<GroupKey>(memory.group);
  const [editing, setEditing] = useState<Editing>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState(memory.notice);
  // 순서를 저장한 뒤 같은 화면에서 새 순서로 다시 그리게 한다
  const [, setRevision] = useState(0);

  const groups: GroupKey[] = [...FALLBACK_CODE_GROUPS, MENU_GROUP];
  const rows = codeRows(group);
  const history = readDemoLabelState().history;

  const announce = (message: string) => {
    memory.notice = message;
    setNotice(message);
  };

  const saveName = async (row: CodeRow, draft: string) => {
    if (!draft.trim()) {
      setEditing({ code: row.code, draft, error: T.nameRequired });
      return;
    }
    const before = translate(row.labelKey, row.defaultText);
    const next = setDemoText(readDemoLabelState(), { key: row.labelKey, language, text: draft, before, actorName: DEMO_LABELS_TEXT.actorDemo, at: new Date().toISOString() });
    setEditing(null);
    writeDemoLabelState(next);
    announce(formatLabel(T.nameSaved, { code: row.code }));
    await reloadLabels();
  };

  const saveOrder = async (codes: string[]) => {
    if (group === MENU_GROUP) return;
    const state = readDemoLabelState();
    const at = new Date().toISOString();
    const historyNext: Record<string, DemoLabelHistoryEntry[]> = { ...state.history };
    rows.forEach((row, index) => {
      const after = codes.indexOf(row.code);
      if (after !== index) {
        historyNext[row.labelKey] = [
          { at, actorName: DEMO_LABELS_TEXT.actorDemo, language: null, before: String((index + 1) * 10), after: String((after + 1) * 10) },
          ...(historyNext[row.labelKey] ?? []),
        ];
      }
    });
    const next = { ...state, codeOrder: { ...state.codeOrder, [group]: codes }, history: historyNext };
    writeDemoLabelState(next);
    setFallbackCodeOrder(next.codeOrder);
    setPanel(null);
    setRevision((value) => value + 1);
    announce(formatLabel(T.orderSaved, { group: groupLabel(group) }));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13.5px] font-semibold text-foreground-950">{T.title}</h3>
        <span className="inline-flex items-center gap-1 rounded-md border border-background-300 bg-background-50 px-2 py-1 text-[11px] text-foreground-600">
          <i className="ri-lock-line" aria-hidden="true" /> {T.readOnlyBadge}
        </span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-background-200">
        <div role="tablist" aria-label={T.title} className="flex flex-wrap gap-1">
          {groups.map((item) => {
            const active = item === group;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  memory.group = item;
                  setGroup(item);
                  setEditing(null);
                }}
                className={`relative px-3 py-2 text-[13px] transition ${active ? "font-semibold text-primary-700" : "text-foreground-600 hover:text-foreground-950"}`}
              >
                {groupLabel(item)}
                <span className="ml-1.5 text-[11px] tabular-nums text-foreground-400">{codeRows(item).length}</span>
                {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-500" />}
              </button>
            );
          })}
        </div>
        <span className="pb-2 text-[11px] text-foreground-500">{formatLabel(T.total, { count: rows.length })}</span>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed border-collapse">
            <thead>
              <tr>
                <th className="th w-[24%]">
                  <span className="inline-flex items-center gap-1">
                    {T.columnCode}
                    <InfoTip text={T.columnCodeInfo} />
                  </span>
                </th>
                <th className="th w-[35%]">{T.columnName}</th>
                <th className="th w-[10%]">
                  <span className="inline-flex items-center gap-1">
                    {T.columnOrder}
                    <InfoTip text={T.columnOrderInfo} />
                  </span>
                </th>
                <th className="th w-[9%]">{T.columnEnabled}</th>
                <th className="th w-[22%]">{T.columnActions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const name = translate(row.labelKey, row.defaultText);
                const isEditing = editing?.code === row.code;
                return (
                  <tr key={row.code} className="border-b border-background-200 last:border-0">
                    <td className="td">
                      <span className="block font-mono text-[12px] font-semibold text-foreground-950">{row.code}</span>
                      <span className="block break-all font-mono text-[10.5px] text-foreground-500">{row.labelKey}</span>
                    </td>
                    <td className="td">
                      {isEditing && editing ? (
                        <div>
                          <input
                            className={`field text-[12.5px] ${editing.error ? "border-rose-400" : ""}`}
                            autoFocus
                            value={editing.draft}
                            aria-label={formatLabel(T.nameAria, { code: row.code })}
                            aria-invalid={Boolean(editing.error)}
                            onChange={(event) => setEditing({ ...editing, draft: event.target.value, error: "" })}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") void saveName(row, editing.draft);
                              if (event.key === "Escape") setEditing(null);
                            }}
                            onBlur={() => setEditing(null)}
                          />
                          {editing.error && (
                            <p role="alert" className="mt-1 text-[11px] text-rose-600">
                              {editing.error}
                            </p>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="block w-full cursor-text rounded px-1 py-0.5 text-left text-[13px] text-foreground-900 hover:bg-background-100"
                          aria-label={formatLabel(T.nameAria, { code: row.code })}
                          onDoubleClick={() => setEditing({ code: row.code, draft: name, error: "" })}
                        >
                          {name}
                        </button>
                      )}
                    </td>
                    <td className="td tabular-nums text-[12.5px] text-foreground-800">{(index + 1) * 10}</td>
                    <td className="td">
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[11px] text-emerald-700">{T.enabled}</span>
                    </td>
                    <td className="td">
                      <div className="flex flex-wrap items-center gap-1">
                        <button type="button" className="btn-outline px-2 py-1 text-[11.5px]" onClick={() => setEditing({ code: row.code, draft: name, error: "" })}>
                          <i className="ri-translate-2" aria-hidden="true" /> {T.editName}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-[11.5px]"
                          disabled={group === MENU_GROUP}
                          title={group === MENU_GROUP ? T.menuOrderFixed : undefined}
                          onClick={() => setPanel({ type: "order" })}
                        >
                          <i className="ri-sort-asc" aria-hidden="true" /> {T.editOrder}
                        </button>
                        <button type="button" className="btn-ghost px-2 py-1 text-[11.5px]" onClick={() => setPanel({ type: "history", row })}>
                          <i className="ri-history-line" aria-hidden="true" /> {T.history}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] text-foreground-500">{T.footer}</p>
      </section>

      {panel?.type === "order" && <OrderPanel title={formatLabel(T.orderTitle, { group: groupLabel(group) })} rows={rows} onClose={() => setPanel(null)} onSave={saveOrder} />}

      <SidePanel
        open={panel?.type === "history"}
        title={panel?.type === "history" ? formatLabel(DEMO_LABELS_TEXT.historyTitle, { key: panel.row.code }) : ""}
        onClose={() => setPanel(null)}
      >
        {panel?.type === "history" && (history[panel.row.labelKey] ?? []).length === 0 && <p className="text-[12px] text-foreground-500">{DEMO_LABELS_TEXT.historyEmpty}</p>}
        <ul className="space-y-2">
          {(panel?.type === "history" ? history[panel.row.labelKey] ?? [] : []).map((entry, index) => (
            <li key={`${entry.at}-${index}`} className="rounded-lg border border-background-200 px-3 py-2 text-[12px]">
              <p className="text-[11px] text-foreground-500">
                {new Date(entry.at).toLocaleString()} · {entry.actorName} {entry.language && `· ${LANGUAGE_NAME[entry.language]}`}
              </p>
              <p className="mt-1 break-words text-foreground-800">
                {formatLabel(entry.language ? DEMO_LABELS_TEXT.historyChange : DEMO_LABELS_TEXT.historyOrder, { before: entry.before || "—", after: entry.after || "—" })}
              </p>
            </li>
          ))}
        </ul>
      </SidePanel>

      {notice && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-foreground-900 px-4 py-2 text-[12px] text-background-50 shadow-lg">
          <i className="ri-checkbox-circle-fill mr-1.5 text-emerald-400" aria-hidden="true" />
          {notice}
        </div>
      )}
    </div>
  );
}

/** 표시 순서 수정 패널: 위·아래로 옮긴 뒤 저장한다 */
function OrderPanel({ title, rows, onClose, onSave }: { title: string; rows: CodeRow[]; onClose: () => void; onSave: (codes: string[]) => void }) {
  const [codes, setCodes] = useState(() => rows.map((row) => row.code));
  const nameOf = (code: string) => {
    const row = rows.find((item) => item.code === code);
    return row ? translate(row.labelKey, row.defaultText) : code;
  };
  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= codes.length) return;
    const next = [...codes];
    [next[index], next[target]] = [next[target], next[index]];
    setCodes(next);
  };
  return (
    <SidePanel
      open
      title={title}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>
            {DEMO_LABELS_TEXT.cancel}
          </button>
          <button type="button" className="btn-primary" onClick={() => onSave(codes)}>
            {DEMO_LABELS_TEXT.save}
          </button>
        </div>
      }
    >
      <ol className="space-y-1.5">
        {codes.map((code, index) => (
          <li key={code} className="flex items-center gap-2 rounded-lg border border-background-200 px-3 py-2">
            <span className="w-8 text-[11px] tabular-nums text-foreground-500">{(index + 1) * 10}</span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground-900">{nameOf(code)}</span>
            <button type="button" className="btn-ghost px-1.5 py-1" disabled={index === 0} aria-label={formatLabel(T.moveUp, { name: nameOf(code) })} onClick={() => move(index, -1)}>
              <i className="ri-arrow-up-line" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-ghost px-1.5 py-1"
              disabled={index === codes.length - 1}
              aria-label={formatLabel(T.moveDown, { name: nameOf(code) })}
              onClick={() => move(index, 1)}
            >
              <i className="ri-arrow-down-line" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    </SidePanel>
  );
}
