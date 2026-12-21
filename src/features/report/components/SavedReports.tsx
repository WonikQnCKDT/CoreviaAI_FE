import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { NOTE_TAG_LABEL } from "@/features/note/i18n/ko";
import { fetchProjectNoteFolders, type ProjectNoteFolder } from "@/features/note/api/projectNoteApi";
import { saveBlob } from "@/features/file/utils/saveBlob";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";
import {
  copyReportToNote,
  deleteReport,
  downloadReportFile,
  fetchReport,
  fetchReports,
  REPORT_PAGE_SIZES,
  REPORT_SEARCH_MAX,
  resyncReportNote,
  type NoteReport,
  type ReportKind,
  type ReportPage,
  type ReportSort,
} from "@/features/report/api/noteReportApi";
import ReportEditorModal from "@/features/report/components/ReportEditorModal";
import ReportViewModal from "@/features/report/components/ReportViewModal";
import { REPORT_LIST_TEXT as L } from "@/features/report/i18n/ko";
import { commonFailureText, formatDay, formatInstant, isHttp, KIND_ICON, KIND_ORDER, KIND_TAG, kindLabel, reportFileName } from "@/features/report/utils/reportRules";
import { TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 저장된(발행한) 보고서 목록(명세 11 GET note-reports + BE 확장: size·sort·total).
 * 검색·유형은 [검색]을 눌렀을 때 적용하고, 정렬·쪽 크기는 바로 적용한다. 바꾸면 1쪽으로 돌아간다.
 * 노트 반영: 작성자만 노트에 반영·다시 반영한다(복사본은 원본과 따로 남고, 보고서를 지워도 노트는 남는다).
 */

type List = { status: "loading" } | { status: "error"; failure: ApiFailure } | { status: "ready"; data: ReportPage };
type Confirm = { type: "delete" | "resync"; report: NoteReport } | null;
type Notice = { tone: "success" | "danger"; text: string } | null;

export interface KindFilterRequest {
  kind: ReportKind;
  /** 같은 유형을 다시 눌러도 적용되게 매번 바뀌는 값 */
  nonce: number;
}

interface Props {
  projectId: number;
  me: number | undefined;
  /** 보관되지 않아 고칠 수 있는지 */
  writable: boolean;
  noteOn: boolean;
  projectName: string;
  refreshKey: number;
  kindRequest: KindFilterRequest | null;
  authorName: (id: number | null) => string;
}

/** 반영할 폴더: 종류 이름과 같은 하위 폴더 → 첫 하위 폴더 → 루트 */
const pickFolder = (folders: ProjectNoteFolder[], report: NoteReport) => {
  const children = folders.filter((folder) => folder.parentId !== null).sort((a, b) => a.sortOrder - b.sortOrder);
  const label = report.kind === "RISK" ? null : NOTE_TAG_LABEL[KIND_TAG[report.kind]];
  return children.find((folder) => folder.name === label) ?? children[0] ?? folders.find((folder) => folder.parentId === null) ?? null;
};

/** 인쇄할 보고서를 화면 밖에 그려 두고 브라우저 인쇄 창을 연다(인쇄 CSS가 이 영역만 보이게 한다) */
function PrintArea({ report, onDone }: { report: NoteReport; onDone: () => void }) {
  useEffect(() => {
    const done = () => onDone();
    window.addEventListener("afterprint", done);
    const timer = window.setTimeout(() => window.print(), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [onDone]);
  return createPortal(
    <div className="report-print-root" aria-hidden="true">
      <h1>{report.title}</h1>
      <p>
        {formatDay(report.start)} ~ {formatDay(report.end)}
      </p>
      <MarkdownPreview source={report.body ?? ""} />
    </div>,
    document.body,
  );
}

function RowMenu({ report, canDelete, onOpen, onDownload, onPrint, onDelete }: { report: NoteReport; canDelete: boolean; onOpen: () => void; onDownload: () => void; onPrint: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const item = "flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] text-foreground-800 hover:bg-background-200";
  return (
    <div ref={box} className="relative">
      <button type="button" className="btn-outline h-8 w-8 justify-center p-0" aria-label={formatLabel(L.more, { title: report.title })} aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((v) => !v)}>
        <i className="ri-more-fill" aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-lg border border-background-300 bg-background-50 py-1 shadow-panel">
          <button type="button" role="menuitem" className={item} onClick={run(onOpen)}>
            <i className="ri-eye-line" aria-hidden="true" /> {L.open}
          </button>
          {report.kind === "RISK" ? (
            <button type="button" role="menuitem" className={item} onClick={run(onDownload)}>
              <i className="ri-download-2-line" aria-hidden="true" /> {L.downloadPdf}
            </button>
          ) : (
            <>
              <button type="button" role="menuitem" className={item} onClick={run(onDownload)}>
                <i className="ri-markdown-line" aria-hidden="true" /> {L.downloadMarkdown}
              </button>
              <button type="button" role="menuitem" className={item} onClick={run(onPrint)}>
                <i className="ri-printer-line" aria-hidden="true" /> {L.print}
              </button>
            </>
          )}
          {canDelete && (
            <button type="button" role="menuitem" className={`${item} text-danger`} onClick={run(onDelete)}>
              <i className="ri-delete-bin-line" aria-hidden="true" /> {L.delete}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function SavedReports({ projectId, me, writable, noteOn, projectName, refreshKey, kindRequest, authorName }: Props) {
  const ids = { search: useId(), kind: useId(), sort: useId(), size: useId() };
  const [searchInput, setSearchInput] = useState("");
  const [kindInput, setKindInput] = useState<ReportKind | "">("");
  const [applied, setApplied] = useState<{ search: string; kind: ReportKind | "" }>({ search: "", kind: "" });
  const [sort, setSort] = useState<ReportSort>("latest");
  const [size, setSize] = useState<number>(REPORT_PAGE_SIZES[0]);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<List>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [viewing, setViewing] = useState<NoteReport | null>(null);
  const [editing, setEditing] = useState<NoteReport | null>(null);
  const [printing, setPrinting] = useState<NoteReport | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const endPrint = useCallback(() => setPrinting(null), []);

  // 다른 곳(리스크 [기존 분석 보고서 보기])에서 유형을 골라 달라고 하면 그 유형으로 바로 찾는다
  useEffect(() => {
    if (!kindRequest) return;
    setKindInput(kindRequest.kind);
    setApplied((current) => ({ ...current, kind: kindRequest.kind }));
    setPage(1);
    section.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [kindRequest]);

  useEffect(() => {
    const controller = new AbortController();
    setList((current) => (current.status === "ready" ? current : { status: "loading" }));
    fetchReports({ projectId, kind: applied.kind || undefined, search: applied.search, page, size, sort, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setList(result.ok === true ? { status: "ready", data: result.data } : { status: "error", failure: result.failure });
    });
    return () => controller.abort();
  }, [projectId, applied, page, size, sort, attempt, refreshKey]);

  const fail = (failure: ApiFailure, fallback: string) => {
    if (isHttp(failure, 409, "REQUEST_ID_CONFLICT")) {
      reload();
      return setNotice({ tone: "danger", text: L.conflict });
    }
    setNotice({ tone: "danger", text: failure.kind === "http" && failure.status < 500 && failure.code !== "PROJECT_ARCHIVED_READ_ONLY" ? fallback : commonFailureText(failure) });
  };

  const download = async (report: NoteReport, type: "markdown" | "pdf") => {
    const result = await downloadReportFile({ projectId, id: report.id, type });
    if (result.ok === false) return fail(result.failure, isHttp(result.failure, 403) ? L.pdfForbidden : L.downloadFailed);
    saveBlob(result.data, reportFileName(report.id, type, report.kind));
  };

  const print = async (report: NoteReport) => {
    if (report.body !== null) return setPrinting(report);
    const detail = await fetchReport({ projectId, id: report.id });
    if (detail.ok === false) return fail(detail.failure, L.printFailed);
    setPrinting(detail.data);
  };

  const copyToNote = async (report: NoteReport) => {
    if (busyId) return;
    setBusyId(report.id);
    const folders = await fetchProjectNoteFolders(projectId);
    const folder = folders.ok === true && Array.isArray(folders.data) ? pickFolder(folders.data, report) : null;
    if (!folder) {
      setBusyId(null);
      return folders.ok === false ? fail(folders.failure, L.noteFailed) : setNotice({ tone: "danger", text: L.noFolder });
    }
    const result = await copyReportToNote({ projectId, id: report.id, folderId: folder.id });
    setBusyId(null);
    if (result.ok === false) return fail(result.failure, isHttp(result.failure, 403) ? L.noteForbidden : isHttp(result.failure, 404, "NOTE_FOLDER_NOT_FOUND") ? L.noFolder : L.noteFailed);
    setNotice({ tone: "success", text: L.copied });
    reload();
  };

  const runConfirm = async () => {
    if (!confirm || busyId) return;
    const { type, report } = confirm;
    setBusyId(report.id);
    const result = type === "delete" ? await deleteReport({ projectId, id: report.id, revision: report.revision }) : await resyncReportNote({ projectId, id: report.id });
    setBusyId(null);
    setConfirm(null);
    if (result.ok === false) return fail(result.failure, type === "delete" ? L.deleteFailed : isHttp(result.failure, 403) ? L.noteForbidden : L.noteFailed);
    setNotice({ tone: "success", text: type === "delete" ? L.deleted : L.resynced });
    // 마지막 쪽의 마지막 한 건을 지웠으면 앞 쪽으로
    if (type === "delete" && list.status === "ready" && list.data.items.length === 1 && page > 1) setPage(page - 1);
    else reload();
  };

  const isMine = (report: NoteReport) => me !== undefined && report.authorId === me;
  const canNote = (report: NoteReport) => isMine(report) && writable && noteOn;

  const data = list.status === "ready" ? list.data : null;
  const total = data?.total ?? null;
  const pageCount = total === null ? null : Math.max(1, Math.ceil(total / size));
  const hasNext = pageCount === null ? (data?.items.length ?? 0) === size : page < pageCount;
  const from = data && data.items.length > 0 ? (page - 1) * size + 1 : 0;
  const to = data ? (page - 1) * size + data.items.length : 0;
  const pages = pageCount === null ? [page] : Array.from({ length: pageCount }, (_, i) => i + 1).filter((n) => Math.abs(n - page) <= 2 || n === 1 || n === pageCount);
  const filtered = applied.search !== "" || applied.kind !== "";

  const noteCell = (report: NoteReport) => {
    if (report.noteId === null) return <span className={`rounded border px-1.5 py-0.5 text-[11px] ${TONE.neutral}`}>{L.noteNone}</span>;
    if (report.noteOutdated) return <span className={`rounded border px-1.5 py-0.5 text-[11px] ${TONE.warning}`}>{L.noteOutdated}</span>;
    return <span className={`rounded border px-1.5 py-0.5 text-[11px] ${TONE.success}`}>{L.noteDone}</span>;
  };

  const noteAction = (report: NoteReport) => {
    const busy = busyId === report.id;
    if (report.noteId !== null && report.noteOutdated && canNote(report)) {
      return (
        <button type="button" className="btn-outline py-1 text-[11.5px]" disabled={busy} onClick={() => setConfirm({ type: "resync", report })}>
          {L.resyncNote}
        </button>
      );
    }
    if (report.noteId !== null) {
      return (
        <Link className="btn-outline py-1 text-[11.5px]" to={`${PROJECT_NOTES_PATH}?note=${report.noteId}`}>
          {L.viewNote}
        </Link>
      );
    }
    if (canNote(report)) {
      return (
        <button type="button" className="btn-outline py-1 text-[11.5px]" disabled={busy} aria-busy={busy} onClick={() => void copyToNote(report)}>
          {L.copyToNote}
        </button>
      );
    }
    return null;
  };

  return (
    <section ref={section} className="card overflow-visible" aria-labelledby={`${ids.search}-title`}>
      <header className="flex items-baseline gap-2 border-b border-background-200 px-5 py-4">
        <h3 id={`${ids.search}-title`} className="text-[15px] font-semibold text-foreground-950">
          {L.title}
        </h3>
        {total !== null && <span className="text-[12px] text-foreground-500">{formatLabel(L.count, { count: total.toLocaleString("ko-KR") })}</span>}
      </header>

      <form
        className="m-3 flex flex-wrap items-end gap-2 rounded-lg border border-background-200 bg-background-100 px-3 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({ search: searchInput.trim(), kind: kindInput });
          setPage(1);
        }}
      >
        <label htmlFor={ids.search} className="min-w-[200px] flex-1">
          <span className="mb-1 block text-[11px] font-medium text-foreground-700">{L.searchLabel}</span>
          <input id={ids.search} className="field text-[12.5px]" value={searchInput} maxLength={REPORT_SEARCH_MAX} placeholder={L.searchPlaceholder} onChange={(e) => setSearchInput(e.target.value)} />
        </label>
        <label htmlFor={ids.kind}>
          <span className="mb-1 block text-[11px] font-medium text-foreground-700">{L.kindLabel}</span>
          <select id={ids.kind} className="field w-44 text-[12.5px]" value={kindInput} onChange={(e) => setKindInput(e.target.value as ReportKind | "")}>
            <option value="">{L.allKinds}</option>
            {KIND_ORDER.map((kind) => (
              <option key={kind} value={kind}>
                {kindLabel(kind)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            setSearchInput("");
            setKindInput("");
            setApplied({ search: "", kind: "" });
            setPage(1);
          }}
        >
          {L.reset}
        </button>
        <button type="submit" className="btn-primary">
          {L.search}
        </button>
      </form>

      <div className="flex justify-end px-3 pb-2">
        <label htmlFor={ids.sort} className="sr-only">
          {L.sortLabel}
        </label>
        <select
          id={ids.sort}
          className="field w-36 text-[12px]"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as ReportSort);
            setPage(1);
          }}
        >
          <option value="latest">{L.latest}</option>
          <option value="oldest">{L.oldest}</option>
        </select>
      </div>

      {notice && (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={`mx-3 mb-2 rounded-lg border px-3 py-2 text-[12px] ${TONE[notice.tone]}`}>
          {notice.text}
        </p>
      )}

      {list.status === "loading" && (
        <p role="status" className="py-12 text-center text-[12px] text-foreground-500">
          {L.loading}
        </p>
      )}
      {list.status === "error" && (
        <div className="space-y-2 px-5 py-6 text-center">
          <p role="alert" className="text-[12.5px] text-danger">
            {L.loadFailed} {commonFailureText(list.failure)}
          </p>
          <button type="button" className="btn-outline py-1 text-[12px]" onClick={reload}>
            {L.retry}
          </button>
        </div>
      )}
      {data && data.items.length === 0 && <p className="py-12 text-center text-[12.5px] text-foreground-500">{filtered ? L.emptySearch : L.empty}</p>}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead className="border-y border-background-200 bg-background-100 text-[11.5px] text-foreground-600">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">{L.colReport}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{L.colPeriod}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{L.colAuthor}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{L.colSaved}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{L.colNote}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">{L.colManage}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-background-200">
              {data.items.map((report) => (
                <tr key={report.id} className="hover:bg-background-100/70">
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-foreground-600">
                      <i className={KIND_ICON[report.kind]} aria-hidden="true" /> {kindLabel(report.kind)}
                    </span>
                    <button type="button" className="mt-0.5 block text-left text-[13px] font-semibold text-foreground-950 hover:text-primary-700 hover:underline" onClick={() => setViewing(report)}>
                      {report.title}
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-foreground-700">
                    {formatDay(report.start)} ~ {formatDay(report.end)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-foreground-700">{authorName(report.authorId)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-foreground-700">{formatInstant(report.publishedAt)}</td>
                  <td className="px-3 py-3">{noteCell(report)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {noteAction(report)}
                      <RowMenu
                        report={report}
                        canDelete={isMine(report) && writable}
                        onOpen={() => setViewing(report)}
                        onDownload={() => void download(report, report.kind === "RISK" ? "pdf" : "markdown")}
                        onPrint={() => void print(report)}
                        onDelete={() => setConfirm({ type: "delete", report })}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && (data.items.length > 0 || page > 1) && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-background-200 px-5 py-3 text-[11.5px] text-foreground-600">
          <span>{total !== null ? formatLabel(L.footer, { total: total.toLocaleString("ko-KR"), from, to }) : formatLabel(L.footerUnknown, { from, to })}</span>
          <nav aria-label={L.pagination} className="flex items-center gap-1">
            <button type="button" className="btn-outline h-8 w-8 justify-center p-0" aria-label={L.prevPage} disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <i className="ri-arrow-left-s-line" aria-hidden="true" />
            </button>
            {pages.map((n, index) => (
              <span key={n} className="flex items-center gap-1">
                {index > 0 && n - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
                <button
                  type="button"
                  className={`h-8 min-w-8 rounded-md border px-2 text-[12px] ${n === page ? "border-primary-600 bg-primary-600 font-semibold text-white" : "border-background-300 bg-background-50 text-foreground-700 hover:bg-background-200"}`}
                  aria-label={formatLabel(L.pageLabel, { page: n })}
                  aria-current={n === page ? "page" : undefined}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              </span>
            ))}
            <button type="button" className="btn-outline h-8 w-8 justify-center p-0" aria-label={L.nextPage} disabled={!hasNext} onClick={() => setPage(page + 1)}>
              <i className="ri-arrow-right-s-line" aria-hidden="true" />
            </button>
          </nav>
          <label htmlFor={ids.size} className="sr-only">
            {formatLabel(L.pageSize, { size })}
          </label>
          <select
            id={ids.size}
            className="field w-32 text-[12px]"
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {REPORT_PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {formatLabel(L.pageSize, { size: n })}
              </option>
            ))}
          </select>
        </footer>
      )}

      {viewing && (
        <ReportViewModal
          projectId={projectId}
          summary={viewing}
          canEdit={isMine(viewing) && writable}
          onEdit={(report) => {
            setViewing(null);
            setEditing(report);
          }}
          onDownload={(report, type) => void download(report, type)}
          onPrint={(report) => setPrinting(report)}
          onClose={() => setViewing(null)}
        />
      )}
      {editing && (
        <ReportEditorModal
          projectId={projectId}
          projectName={projectName}
          source={{ phase: "ready", report: editing }}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice(null);
            reload();
          }}
        />
      )}
      {confirm && (
        <Modal
          open
          title={confirm.type === "delete" ? L.deleteTitle : L.resyncTitle}
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button type="button" className="btn-outline" onClick={() => setConfirm(null)}>
                {L.close}
              </button>
              <button type="button" className={confirm.type === "delete" ? "btn-outline text-rose-600" : "btn-primary"} disabled={busyId !== null} onClick={() => void runConfirm()}>
                {confirm.type === "delete" ? L.deleteConfirm : L.resyncNote}
              </button>
            </>
          }
        >
          <p className="text-[12.5px] text-foreground-700">{confirm.type === "delete" ? L.deleteBody : L.resyncBody}</p>
        </Modal>
      )}
      {printing && <PrintArea report={printing} onDone={endPrint} />}
    </section>
  );
}
