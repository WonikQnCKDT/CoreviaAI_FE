import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAllAdminLabels, updateAdminLabel, type AdminLabel, type MissingLanguage } from "@/features/admin/api/adminLabelApi";
import LabelFormDialog, { type LabelFormMode } from "@/features/admin/components/LabelFormDialog";
import LabelHistoryDialog from "@/features/admin/components/LabelHistoryDialog";
import RowEditActions from "@/features/admin/components/RowEditActions";
import RowTextCell from "@/features/admin/components/RowTextCell";
import LabelPager from "@/features/admin/components/LabelPager";
import { useRowTextEditor } from "@/features/admin/hooks/useRowTextEditor";
import { ADMIN_LABEL_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage, formatDateTime } from "@/features/admin/utils/adminFormat";
import { clampPage, groupLabels, LABEL_PAGE_SIZE, labelGroupName, labelGroupOf, pageCountOf, pageItems, type LabelGroupId } from "@/features/admin/utils/labelGroups";
import { TEXT_COLUMNS } from "@/features/admin/utils/labelTextColumns";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useI18n } from "@/shared/i18n/i18nContext";
import { formatLabel } from "@/shared/i18n/store";

const SEARCH_DELAY_MS = 300;

type Notice = { text: string; canApply: boolean } | null;

type ListState = { phase: "loading"; count: number } | { phase: "error"; message: string } | { phase: "ready"; items: AdminLabel[] };

/**
 * 다국어 라벨 관리(02-4). 검색·번역 누락 필터·등록·문구 수정.
 * 조건에 맞는 라벨을 모두 받아 라벨 키 앞부분으로 화면별로 묶고, 묶음마다 20개씩 쪽으로 나눠 보인다(SCRUM-169).
 * 문구는 [수정]이나 칸을 눌러 그 줄을 그 자리에서 고치고 Enter·[저장]으로 저장한다(세 언어 문구와 version을 한 번에 보낸다).
 */
const ServerLabelsPanel = function () {
  const { reloadLabels } = useI18n();
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [missing, setMissing] = useState<"" | MissingLanguage>("");
  const [formMode, setFormMode] = useState<LabelFormMode | null>(null);
  const [historyLabel, setHistoryLabel] = useState<AdminLabel | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [applying, setApplying] = useState(false);
  const errorId = useId();

  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(keywordInput.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const query = useMemo(() => ({ keyword, missing: missing || null }), [keyword, missing]);
  const [state, setState] = useState<ListState>({ phase: "loading", count: 0 });
  const [groupId, setGroupId] = useState<LabelGroupId | null>(null);
  const [page, setPage] = useState(1);
  const controllerRef = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: "loading", count: 0 });
    void fetchAllAdminLabels({
      ...query,
      signal: controller.signal,
      onProgress: (count) => {
        if (!controller.signal.aborted) setState({ phase: "loading", count });
      },
    }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", items: result.data } : { phase: "error", message: adminErrorMessage(result.failure) });
    });
  }, [query]);

  useEffect(() => {
    reload();
    return () => controllerRef.current?.abort();
  }, [reload]);

  const replaceItem = (next: AdminLabel) =>
    setState((prev) => (prev.phase === "ready" ? { ...prev, items: prev.items.map((item) => (item.id === next.id ? next : item)) } : prev));

  const groups = useMemo(() => (state.phase === "ready" ? groupLabels(state.items) : []), [state]);
  // 고른 묶음이 검색 결과에 없으면 첫 묶음을 보인다
  const group = groups.find(({ id }) => id === groupId) ?? groups[0] ?? null;
  const currentPage = group ? clampPage(page, group.labels.length) : 1;

  const filtered = Boolean(keyword || missing);

  const editor = useRowTextEditor<AdminLabel>({
    update: (label, texts, signal) => updateAdminLabel({ labelId: label.id, texts, version: label.version, signal }),
    onSaved: (saved) => {
      replaceItem(saved);
      setNotice({ text: formatLabel(ADMIN_LABEL_TEXT.saved, { key: saved.labelKey }), canApply: true });
    },
    onStale: (message) => {
      setNotice({ text: message, canApply: false });
      reload();
    },
  });

  /** 다른 묶음·쪽으로 옮기면 고치던 줄은 닫는다(보이지 않는 줄을 고친 채로 두지 않는다) */
  const showPage = (nextGroup: LabelGroupId, nextPage: number) => {
    editor.cancel();
    setGroupId(nextGroup);
    setPage(nextPage);
  };

  const handleSaved = ({ label, created }: { label: AdminLabel; created: boolean }) => {
    setFormMode(null);
    if (created && state.phase === "ready") {
      // 새 라벨이 들어간 묶음과 쪽을 연다. 검색 조건과 맞지 않아도 등록한 것을 바로 확인할 수 있게 목록에 넣는다
      const items = [...state.items, label];
      setState({ phase: "ready", items });
      const target = labelGroupOf(label.labelKey);
      const index = groupLabels(items).find(({ id }) => id === target)?.labels.findIndex(({ id }) => id === label.id) ?? 0;
      showPage(target, Math.floor(Math.max(index, 0) / LABEL_PAGE_SIZE) + 1);
    } else if (!created) {
      replaceItem(label);
    }
    setNotice({
      text: formatLabel(created ? ADMIN_LABEL_TEXT.created : ADMIN_LABEL_TEXT.saved, { key: label.labelKey }),
      canApply: true,
    });
  };

  // 지금 화면에 다시 적용하면 화면 전체가 새 문구로 다시 그려진다(이 안내도 사라진다).
  const applyNow = async () => {
    setApplying(true);
    await reloadLabels();
    setApplying(false);
  };

  const renderBody = () => {
    if (state.phase === "loading") {
      return (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {state.count > 0 ? formatLabel(ADMIN_LABEL_TEXT.loadingAll, { count: state.count }) : ADMIN_TEXT.loading}
        </p>
      );
    }
    if (state.phase === "error") {
      return (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{ADMIN_LABEL_TEXT.loadFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={reload}>
            {BUTTON_TEXT.retry}
          </button>
        </div>
      );
    }
    if (!group) {
      return (
        <EmptyState
          icon="ri-translate-2"
          title={ADMIN_LABEL_TEXT.empty}
          description={filtered ? ADMIN_LABEL_TEXT.emptyHint : undefined}
          action={
            filtered ? (
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setKeywordInput("");
                  setKeyword("");
                  setMissing("");
                }}
              >
                {BUTTON_TEXT.resetFilters}
              </button>
            ) : undefined
          }
        />
      );
    }
    const items = pageItems(group.labels, currentPage);
    const groupName = labelGroupName(group.id);
    return (
      <>
        <div role="group" aria-label={ADMIN_LABEL_TEXT.groupNav} className="flex flex-wrap gap-1.5 border-b border-background-200 px-4 py-2.5">
          {groups.map(({ id, labels }) => {
            const selected = id === group.id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                className={`min-h-7 cursor-pointer rounded-md border px-2.5 py-1 text-xs ${
                  selected ? "border-primary-500 bg-primary-50 font-semibold text-primary-700" : "border-background-300 text-foreground-700 hover:bg-background-100"
                }`}
                onClick={() => showPage(id, 1)}
              >
                {formatLabel(ADMIN_LABEL_TEXT.groupOption, { name: labelGroupName(id), count: labels.length })}
              </button>
            );
          })}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse">
            <thead>
              <tr>
                <th className="th w-64">{ADMIN_LABEL_TEXT.key}</th>
                <th className="th">{ADMIN_LABEL_TEXT.textKo}</th>
                <th className="th">{ADMIN_LABEL_TEXT.textEn}</th>
                <th className="th">{ADMIN_LABEL_TEXT.textZhTw}</th>
                <th className="th w-32">{ADMIN_LABEL_TEXT.updatedAt}</th>
                <th className="th w-36">
                  <span className="sr-only">{ADMIN_TEXT.colManage}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((label) => {
                const editing = editor.editing?.id === label.id ? editor.editing : null;
                const rowError = editing ? editor.error : null;
                return (
                  <Fragment key={label.id}>
                    <tr className={`align-top ${rowError ? "" : "border-b border-background-200 last:border-0"}`}>
                      <td className="td break-all font-mono text-xs text-foreground-950">{label.labelKey}</td>
                      {TEXT_COLUMNS.map(({ field, lang, name }) => {
                        const names = { key: label.labelKey, language: name() };
                        return (
                          <td key={field} className="td">
                            <RowTextCell
                              value={label[field]}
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
                              onStart={() => editor.start(label, field)}
                              onChange={(value) => editor.setDraft(field, value)}
                              onSubmit={() => void editor.save(label)}
                              onCancel={editor.cancel}
                            />
                          </td>
                        );
                      })}
                      <td className="td text-xs tabular-nums text-foreground-600">
                        <time dateTime={label.updatedAt}>{formatDateTime({ iso: label.updatedAt })}</time>
                      </td>
                      <td className="td">
                        <RowEditActions
                          editing={Boolean(editing)}
                          saving={editor.saving}
                          editDisabled={editor.saving}
                          editAria={formatLabel(ADMIN_LABEL_TEXT.editAria, { key: label.labelKey })}
                          historyAria={formatLabel(ADMIN_LABEL_TEXT.historyButtonAria, { key: label.labelKey })}
                          historyText={ADMIN_TEXT.history}
                          onEdit={() => editor.start(label)}
                          onSave={() => void editor.save(label)}
                          onCancel={editor.cancel}
                          onHistory={() => setHistoryLabel(label)}
                        />
                      </td>
                    </tr>
                    {rowError && (
                      <tr className="border-b border-background-200 last:border-0">
                        <td colSpan={6} className="px-4 pb-2.5 pt-0">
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
        <LabelPager
          label={formatLabel(ADMIN_LABEL_TEXT.pageNav, { name: groupName })}
          page={currentPage}
          total={pageCountOf(group.labels.length)}
          count={group.labels.length}
          onChange={(next) => showPage(group.id, next)}
        />
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground-950">{ADMIN_LABEL_TEXT.title}</h3>
          <p className="mt-0.5 text-xs text-foreground-500">{ADMIN_LABEL_TEXT.description}</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setFormMode({ kind: "create" })}>
          <i className="ri-add-line" aria-hidden="true" /> {ADMIN_LABEL_TEXT.add}
        </button>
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

      <section className="card overflow-hidden" aria-label={ADMIN_LABEL_TEXT.title}>
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
          <div className="relative min-w-[220px] flex-1">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-sm text-foreground-400" aria-hidden="true" />
            <input
              type="search"
              aria-label={ADMIN_LABEL_TEXT.searchPlaceholder}
              className="field pl-8 text-sm"
              placeholder={ADMIN_LABEL_TEXT.searchPlaceholder}
              maxLength={100}
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
            />
          </div>
          <select
            aria-label={ADMIN_LABEL_TEXT.missingFilter}
            className="field w-auto min-w-[170px] text-sm"
            value={missing}
            onChange={(event) => setMissing(event.target.value as "" | MissingLanguage)}
          >
            <option value="">{ADMIN_LABEL_TEXT.missingAll}</option>
            <option value="en">{ADMIN_LABEL_TEXT.missingEn}</option>
            <option value="zh-TW">{ADMIN_LABEL_TEXT.missingZhTw}</option>
          </select>
        </div>
        {renderBody()}
        <div className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-xs leading-5 text-foreground-500">
          {ADMIN_LABEL_TEXT.textOnlyNote}
        </div>
      </section>

      <LabelFormDialog mode={formMode} onClose={() => setFormMode(null)} onSaved={handleSaved} onStale={reload} />
      <LabelHistoryDialog label={historyLabel} onClose={() => setHistoryLabel(null)} />
    </div>
  );
};

export default ServerLabelsPanel;
