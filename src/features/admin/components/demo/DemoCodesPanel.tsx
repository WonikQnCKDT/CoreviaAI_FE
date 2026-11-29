import { useState } from "react";
import InfoTip from "@/components/ui/InfoTip";
import SidePanel from "@/features/admin/components/demo/SidePanel";
import { DEMO_CODES_TEXT as T, DEMO_LABELS_TEXT } from "@/features/admin/i18n/demoLocale";
import { parseSortOrder } from "@/features/admin/utils/adminCodeRules";
import { FALLBACK_CODE_GROUPS, fallbackCodeEntries, resolveCodeGroupLabel, setFallbackSortOrders, type FallbackCodeEntry } from "@/shared/codes/codeStore";
import type { CommonCodeGroup } from "@/shared/codes/codeApi";
import { readDemoLabelState, setDemoCodeSortOrder, writeDemoLabelState } from "@/shared/i18n/demoLabels";
import { formatLabel, translate } from "@/shared/i18n/store";

/** 화면을 다시 그려도(언어 적용 때 전체를 다시 마운트한다) 고른 그룹과 안내를 이어 가도록 기억한다 */
const memory = { group: FALLBACK_CODE_GROUPS[0], notice: "" };

/**
 * 데모 '공통 코드'(FR-ADM-07, ERD 02. 관리 code_groups·codes). 그룹은 V8 시드 4개다.
 * 코드 값·라벨 키·사용 여부(active)는 읽기 전용이고 정렬 순서(sort_order, 0~9999)만 바꾼다(관리 API와 같음).
 * 표시 문구는 i18n_labels(코드 라벨 키)라 '다국어 라벨' 탭에서 바꾼다. 순서 변경은 CODE_CHANGED 이력으로 남긴다.
 */
export default function DemoCodesPanel() {
  const [group, setGroup] = useState<CommonCodeGroup>(memory.group);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historyOf, setHistoryOf] = useState<FallbackCodeEntry | null>(null);
  const [notice, setNotice] = useState(memory.notice);
  // 순서를 저장하면 같은 화면에서 새 순서로 다시 그린다
  const [, setRevision] = useState(0);

  const rows = fallbackCodeEntries(group);
  const draftOf = (row: FallbackCodeEntry) => drafts[row.code] ?? String(row.sortOrder);

  const selectGroup = (next: CommonCodeGroup) => {
    memory.group = next;
    setGroup(next);
    setDrafts({});
    setErrors({});
  };

  const save = (row: FallbackCodeEntry) => {
    const checked = parseSortOrder(draftOf(row));
    if (checked.ok === false) {
      setErrors((prev) => ({ ...prev, [row.code]: checked.message }));
      return;
    }
    const next = setDemoCodeSortOrder(readDemoLabelState(), {
      group,
      code: row.code,
      before: row.sortOrder,
      after: checked.value,
      actorName: DEMO_LABELS_TEXT.actorDemo,
      at: new Date().toISOString(),
    });
    writeDemoLabelState(next);
    setFallbackSortOrders(next.codeSortOrder);
    setDrafts((prev) => {
      const rest = { ...prev };
      delete rest[row.code];
      return rest;
    });
    const message = formatLabel(T.sortOrderSaved, { code: row.code, sortOrder: checked.value });
    memory.notice = message;
    setNotice(message);
    setRevision((value) => value + 1);
  };

  const history = historyOf ? readDemoLabelState().codeHistory[`${group}.${historyOf.code}`] ?? [] : [];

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
          {FALLBACK_CODE_GROUPS.map((item) => {
            const active = item === group;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectGroup(item)}
                className={`relative px-3 py-2 text-[13px] transition ${active ? "font-semibold text-primary-700" : "text-foreground-600 hover:text-foreground-950"}`}
              >
                {resolveCodeGroupLabel(item)}
                <span className="ml-1.5 text-[11px] tabular-nums text-foreground-400">{fallbackCodeEntries(item).length}</span>
                {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-500" />}
              </button>
            );
          })}
        </div>
        <span className="pb-2 text-[11px] text-foreground-500">
          <span className="font-mono">{group}</span> · {formatLabel(T.total, { count: rows.length })}
        </span>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] table-fixed border-collapse">
            <thead>
              <tr>
                <th className="th w-[16%]">
                  <span className="inline-flex items-center gap-1">
                    {T.columnCode}
                    <InfoTip text={T.columnCodeInfo} />
                  </span>
                </th>
                <th className="th w-[26%]">{T.columnLabelKey}</th>
                <th className="th w-[18%]">
                  <span className="inline-flex items-center gap-1">
                    {T.columnName}
                    <InfoTip text={T.columnNameInfo} />
                  </span>
                </th>
                <th className="th w-[10%]">{T.columnEnabled}</th>
                <th className="th w-[20%]">
                  <span className="inline-flex items-center gap-1">
                    {T.columnOrder}
                    <InfoTip text={T.columnOrderInfo} />
                  </span>
                </th>
                <th className="th w-[10%]">{T.columnActions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const inputId = `demo-code-sort-${row.code}`;
                const changed = draftOf(row).trim() !== String(row.sortOrder);
                return (
                  <tr key={row.code} className="border-b border-background-200 last:border-0">
                    <td className="td">
                      <span className="block font-mono text-[12px] font-semibold text-foreground-950">{row.code}</span>
                    </td>
                    <td className="td">
                      <span className="block break-all font-mono text-[11px] text-foreground-600">{row.labelKey}</span>
                    </td>
                    <td className="td text-[13px] text-foreground-900">{translate(row.labelKey, row.fallback())}</td>
                    <td className="td">
                      {/* V8 시드는 모두 사용(active=true). 사용 여부는 마이그레이션으로만 바뀐다 */}
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[11px] text-emerald-700">{T.enabled}</span>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={inputId} className="sr-only">
                          {formatLabel(T.sortOrderAria, { code: row.code })}
                        </label>
                        <input
                          id={inputId}
                          inputMode="numeric"
                          className={`field w-20 text-[12.5px] tabular-nums ${errors[row.code] ? "border-rose-400" : ""}`}
                          value={draftOf(row)}
                          aria-invalid={Boolean(errors[row.code])}
                          aria-describedby={errors[row.code] ? `${inputId}-error` : undefined}
                          onChange={(event) => {
                            const { value } = event.target;
                            setDrafts((prev) => ({ ...prev, [row.code]: value }));
                            setErrors((prev) => ({ ...prev, [row.code]: "" }));
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") save(row);
                          }}
                        />
                        <button type="button" className="btn-outline px-2 py-1 text-[11.5px]" disabled={!changed} onClick={() => save(row)}>
                          {T.saveOrder}
                        </button>
                      </div>
                      {errors[row.code] && (
                        <p id={`${inputId}-error`} role="alert" className="mt-1 text-[11px] text-rose-600">
                          {errors[row.code]}
                        </p>
                      )}
                    </td>
                    <td className="td">
                      <button type="button" className="btn-ghost px-2 py-1 text-[11.5px]" aria-label={formatLabel(T.historyAria, { code: row.code })} onClick={() => setHistoryOf(row)}>
                        <i className="ri-history-line" aria-hidden="true" /> {T.history}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] text-foreground-500">{T.footer}</p>
      </section>

      <SidePanel open={historyOf !== null} title={formatLabel(T.historyTitle, { code: historyOf?.code ?? "" })} onClose={() => setHistoryOf(null)}>
        {history.length === 0 && <p className="text-[12px] text-foreground-500">{DEMO_LABELS_TEXT.historyEmpty}</p>}
        <ul className="space-y-2">
          {history.map((entry, index) => (
            <li key={`${entry.at}-${index}`} className="rounded-lg border border-background-200 px-3 py-2 text-[12px]">
              <p className="text-[11px] text-foreground-500">
                {new Date(entry.at).toLocaleString()} · {entry.actorName}
              </p>
              <p className="mt-1 text-foreground-800">{formatLabel(DEMO_LABELS_TEXT.historyOrder, { before: entry.before, after: entry.after })}</p>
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
