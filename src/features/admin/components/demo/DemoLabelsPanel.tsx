import { useMemo, useState, type FormEvent } from "react";
import EmptyState from "@/components/ui/EmptyState";
import InfoTip from "@/components/ui/InfoTip";
import SidePanel from "@/features/admin/components/demo/SidePanel";
import { DEMO_LABELS_TEXT as T } from "@/features/admin/i18n/demoLocale";
import {
  checkLabelText,
  checkNewLabelKey,
  clampPage,
  countMissing,
  DEMO_LABEL_PAGE_SIZE,
  demoLabelRows,
  filterDemoLabelRows,
  type DemoLabelFilter,
  type DemoLabelRow,
} from "@/features/admin/utils/demoLabelRules";
import { LANGUAGE_NAME } from "@/shared/i18n/catalog/i18n";
import { registeredLabels } from "@/shared/i18n/defineLabels";
import { readDemoLabelState, setDemoText, writeDemoLabelState, type DemoLabelState } from "@/shared/i18n/demoLabels";
import { useI18n } from "@/shared/i18n/i18nContext";
import { LANGUAGES, type Language } from "@/shared/i18n/language";
import { formatLabel } from "@/shared/i18n/store";
import { validateLabel } from "@/features/admin/utils/adminLabelRules";

type Editing = { key: string; language: Language; draft: string; error: string } | null;
type Panel = { type: "create" } | { type: "history"; key: string } | null;

/**
 * 화면을 다시 그려도(언어 적용 때 I18nProvider가 전체를 다시 마운트한다) 검색·필터·쪽과 안내를 잃지 않게 기억한다.
 * 데모 화면 상태일 뿐이라 저장소에 남기지 않는다.
 */
const memory = { search: "", filter: "all" as DemoLabelFilter, page: 1, notice: "" };

const FILTERS: { key: DemoLabelFilter; readonly label: string }[] = [
  { key: "all", get label() { return T.filterAll; } },
  { key: "enMissing", get label() { return T.filterEnMissing; } },
  { key: "zhMissing", get label() { return T.filterZhMissing; } },
];

const nowIso = () => new Date().toISOString();

/**
 * 데모 '다국어 라벨'(FR-ADM-06, Figma). 앱의 실제 라벨 전체를 보여 주고, 고친 문구는 이 브라우저에 저장해 화면에 바로 적용한다.
 * 한국어는 비울 수 없고, 영어·번체 중국어를 비우면 미번역으로 돌아가 화면에 한국어가 보인다.
 */
export default function DemoLabelsPanel() {
  const { language: displayLanguage, changeLanguage, reloadLabels } = useI18n();
  const [state, setState] = useState<DemoLabelState>(readDemoLabelState);
  const [search, setSearch] = useState(memory.search);
  const [filter, setFilter] = useState<DemoLabelFilter>(memory.filter);
  const [page, setPage] = useState(memory.page);
  const [editing, setEditing] = useState<Editing>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState(memory.notice);

  const rows = useMemo(() => demoLabelRows(registeredLabels(), state), [state]);
  const counts = useMemo(() => countMissing(rows), [rows]);
  const filtered = useMemo(() => filterDemoLabelRows(rows, { search, filter }), [rows, search, filter]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / DEMO_LABEL_PAGE_SIZE));
  const currentPage = clampPage(page, filtered.length);
  const visible = filtered.slice((currentPage - 1) * DEMO_LABEL_PAGE_SIZE, currentPage * DEMO_LABEL_PAGE_SIZE);

  const remember = (patch: Partial<typeof memory>) => Object.assign(memory, patch);

  const persist = async (next: DemoLabelState, message: string) => {
    writeDemoLabelState(next);
    setState(next);
    remember({ notice: message });
    setNotice(message);
    // 화면 전체에 새 문구를 적용한다(다시 마운트되어도 위 memory로 화면 상태를 이어 간다)
    await reloadLabels();
  };

  const handleLanguage = async (next: Language) => {
    const message = formatLabel(T.languageChanged, { language: LANGUAGE_NAME[next] });
    remember({ notice: message });
    setNotice(message);
    await changeLanguage(next);
  };

  const commitEdit = async () => {
    if (!editing) return;
    const row = rows.find((item) => item.key === editing.key);
    if (!row) return;
    const problem = checkLabelText(row, editing.language, editing.draft);
    if (problem) {
      setEditing({ ...editing, error: problem });
      return;
    }
    const before = row.texts[editing.language];
    const next = setDemoText(readDemoLabelState(), { key: row.key, language: editing.language, text: editing.draft, before, actorName: T.actorDemo, at: nowIso() });
    setEditing(null);
    if (next === state) return;
    await persist(next, formatLabel(T.saved, { key: row.key, language: LANGUAGE_NAME[editing.language] }));
  };

  const cell = (row: DemoLabelRow, language: Language) => {
    const isEditing = editing?.key === row.key && editing.language === language;
    if (isEditing && editing) {
      return (
        <div>
          <input
            className={`field text-[12.5px] ${editing.error ? "border-rose-400" : ""}`}
            value={editing.draft}
            autoFocus
            aria-label={formatLabel(T.editAria, { key: row.key, language: LANGUAGE_NAME[language] })}
            aria-invalid={Boolean(editing.error)}
            onChange={(event) => setEditing({ ...editing, draft: event.target.value, error: "" })}
            onKeyDown={(event) => {
              if (event.key === "Enter") void commitEdit();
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
      );
    }
    const text = row.texts[language];
    return (
      <button
        type="button"
        title={T.editHint}
        aria-label={formatLabel(T.editAria, { key: row.key, language: LANGUAGE_NAME[language] })}
        onDoubleClick={() => setEditing({ key: row.key, language, draft: text, error: "" })}
        onKeyDown={(event) => {
          if (event.key === "Enter") setEditing({ key: row.key, language, draft: text, error: "" });
        }}
        className="block w-full cursor-text rounded px-1 py-0.5 text-left text-[12.5px] text-foreground-800 hover:bg-background-100"
      >
        {text ? (
          <span className="break-words">{text}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-px text-[10.5px] text-amber-700">
            <i className="ri-error-warning-line" aria-hidden="true" />
            {T.untranslated}
          </span>
        )}
      </button>
    );
  };

  const historyRow = panel?.type === "history" ? panel.key : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13.5px] font-semibold text-foreground-950">{T.title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={T.displayLanguage} className="flex items-center gap-0.5 rounded-full border border-background-300 bg-background-100 p-1">
            {LANGUAGES.map((language) => (
              <button
                key={language}
                type="button"
                aria-pressed={displayLanguage === language}
                onClick={() => void handleLanguage(language)}
                className={`cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] transition ${
                  displayLanguage === language ? "bg-background-50 font-semibold text-primary-700 shadow-sm" : "text-foreground-600 hover:text-foreground-950"
                }`}
              >
                {LANGUAGE_NAME[language]}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => setPanel({ type: "create" })}>
            <i className="ri-add-line" aria-hidden="true" /> {T.register}
          </button>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-foreground-400" aria-hidden="true" />
            <input
              className="field pl-8 text-[12.5px]"
              placeholder={T.search}
              aria-label={T.search}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
                remember({ search: event.target.value, page: 1 });
              }}
            />
          </div>
          <div role="group" aria-label={T.filterAria} className="flex items-center gap-0.5 rounded-full border border-background-300 bg-background-100 p-1">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={filter === item.key}
                onClick={() => {
                  setFilter(item.key);
                  setPage(1);
                  remember({ filter: item.key, page: 1 });
                }}
                className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] transition ${
                  filter === item.key ? "bg-background-50 font-semibold text-primary-700 shadow-sm" : "text-foreground-600 hover:text-foreground-950"
                }`}
              >
                {item.label}
                <span className={`tabular-nums ${filter === item.key ? "text-primary-600" : "text-foreground-400"}`}>{counts[item.key]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon="ri-translate-2"
            title={T.emptyTitle}
            description={T.emptyDescription}
            action={
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                  setPage(1);
                  remember({ search: "", filter: "all", page: 1 });
                }}
              >
                {T.resetFilter}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] table-fixed border-collapse">
              <thead>
                <tr>
                  <th className="th w-[20%]">
                    <span className="inline-flex items-center gap-1">
                      {T.columnKey}
                      <InfoTip text={T.columnKeyInfo} />
                    </span>
                  </th>
                  {LANGUAGES.map((language) => (
                    <th key={language} className={`th ${language === "ko" ? "w-[27%]" : "w-[22%]"}`}>
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          aria-pressed={displayLanguage === language}
                          onClick={() => void handleLanguage(language)}
                          className={`cursor-pointer rounded px-1.5 py-0.5 ${displayLanguage === language ? "border border-primary-300 bg-primary-50 text-primary-700" : "hover:text-foreground-950"}`}
                        >
                          {LANGUAGE_NAME[language]}
                          {displayLanguage === language && <i className="ri-eye-line ml-1" aria-hidden="true" />}
                        </button>
                        {language === "ko" && <InfoTip text={T.columnKoInfo} />}
                      </span>
                    </th>
                  ))}
                  <th className="th w-[9%]">{T.columnActions}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.key} className="border-b border-background-200 last:border-0">
                    <td className="td">
                      <span className="block break-all font-mono text-[11.5px] text-foreground-900">{row.key}</span>
                    </td>
                    {LANGUAGES.map((language) => (
                      <td key={language} className="td">
                        {cell(row, language)}
                      </td>
                    ))}
                    <td className="td">
                      <button type="button" className="btn-ghost px-2 py-1 text-[11px]" onClick={() => setPanel({ type: "history", key: row.key })}>
                        <i className="ri-history-line" aria-hidden="true" /> {T.history}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] text-foreground-500">
          <span>{formatLabel(T.footerTotal, { count: rows.length })}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{formatLabel(T.footerMissing, { en: counts.enMissing, zh: counts.zhMissing })}</span>
            <span aria-hidden="true" className="text-foreground-300">
              ·
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <i className="ri-eye-line" aria-hidden="true" /> {formatLabel(T.footerLanguage, { language: LANGUAGE_NAME[displayLanguage] })}
            </span>
          </span>
        </div>
        {totalPages > 1 && (
          <nav className="flex items-center justify-end gap-2 border-t border-background-200 px-4 py-2 text-[11.5px]" aria-label={T.pageInfo}>
            <button
              type="button"
              className="btn-outline px-2 py-1"
              disabled={currentPage <= 1}
              onClick={() => {
                setPage(currentPage - 1);
                remember({ page: currentPage - 1 });
              }}
            >
              {T.prevPage}
            </button>
            <span className="tabular-nums text-foreground-600">{formatLabel(T.pageInfo, { page: currentPage, total: totalPages })}</span>
            <button
              type="button"
              className="btn-outline px-2 py-1"
              disabled={currentPage >= totalPages}
              onClick={() => {
                setPage(currentPage + 1);
                remember({ page: currentPage + 1 });
              }}
            >
              {T.nextPage}
            </button>
          </nav>
        )}
      </section>

      {panel?.type === "create" && (
        <CreateLabelPanel
          rows={rows}
          onClose={() => setPanel(null)}
          onSubmit={async (values) => {
            const base = readDemoLabelState();
            const at = nowIso();
            let next: DemoLabelState = { ...base, custom: { ...base.custom, [values.key]: values.ko } };
            next = { ...next, history: { ...next.history, [values.key]: [{ at, actorName: T.actorDemo, language: "ko", before: "", after: values.ko }] } };
            LANGUAGES.filter((language) => language !== "ko").forEach((language) => {
              if (values[language].trim()) next = { ...next, texts: { ...next.texts, [language]: { ...next.texts[language], [values.key]: values[language].trim() } } };
            });
            setPanel(null);
            await persist(next, formatLabel(T.created, { key: values.key }));
          }}
        />
      )}

      <SidePanel open={historyRow !== null} title={formatLabel(T.historyTitle, { key: historyRow ?? "" })} onClose={() => setPanel(null)}>
        {historyRow && (state.history[historyRow] ?? []).length === 0 && <p className="text-[12px] text-foreground-500">{T.historyEmpty}</p>}
        <ul className="space-y-2">
          {(historyRow ? state.history[historyRow] ?? [] : []).map((entry, index) => (
            <li key={`${entry.at}-${index}`} className="rounded-lg border border-background-200 px-3 py-2 text-[12px]">
              <p className="text-[11px] text-foreground-500">
                {new Date(entry.at).toLocaleString()} · {entry.actorName} {entry.language && `· ${LANGUAGE_NAME[entry.language]}`}
              </p>
              <p className="mt-1 break-words text-foreground-800">{formatLabel(T.historyChange, { before: entry.before || "—", after: entry.after || "—" })}</p>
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

type CreateValues = Record<Language, string> & { key: string };

/** 라벨 등록 패널: 키는 규칙·중복을 확인하고, 한국어는 필수다 */
function CreateLabelPanel({ rows, onClose, onSubmit }: { rows: DemoLabelRow[]; onClose: () => void; onSubmit: (values: CreateValues & { ko: string }) => void }) {
  const [values, setValues] = useState<CreateValues>({ key: "", ko: "", en: "", "zh-TW": "" });
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const check = checkNewLabelKey(values.key, rows);
    if (check !== "ok") {
      setError(check === "duplicate" ? T.keyDuplicate : T.keyInvalid);
      return;
    }
    const problems = validateLabel({ labelKey: values.key, texts: { textKo: values.ko, textEn: values.en, textZhTw: values["zh-TW"] }, creating: true });
    const first = problems.labelKey ?? problems.textKo ?? problems.textEn ?? problems.textZhTw;
    if (first) {
      setError(first);
      return;
    }
    onSubmit({ ...values, key: values.key.trim(), ko: values.ko.trim() });
  };

  return (
    <SidePanel
      open
      title={T.createTitle}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>
            {T.cancel}
          </button>
          <button type="submit" form="demo-label-create" className="btn-primary">
            {T.save}
          </button>
        </div>
      }
    >
      <form id="demo-label-create" className="space-y-3" onSubmit={submit} noValidate>
        <label className="block text-[12px] font-medium text-foreground-800">
          {T.keyLabel}
          <input className="field mt-1 font-mono text-[12.5px]" value={values.key} maxLength={100} onChange={(event) => setValues({ ...values, key: event.target.value })} />
          <span className="mt-1 block text-[11px] font-normal text-foreground-500">{T.keyHint}</span>
        </label>
        {LANGUAGES.map((language) => (
          <label key={language} className="block text-[12px] font-medium text-foreground-800">
            {LANGUAGE_NAME[language]}
            <input className="field mt-1 text-[12.5px]" value={values[language]} maxLength={500} onChange={(event) => setValues({ ...values, [language]: event.target.value })} />
          </label>
        ))}
        {error && (
          <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
            {error}
          </p>
        )}
      </form>
    </SidePanel>
  );
}
