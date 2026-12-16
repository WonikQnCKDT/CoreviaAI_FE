import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import EmptyState from "@/components/ui/EmptyState";
import type { FileEntry, FileFolder, FileSpace } from "@/features/file/api/fileSpace";
import UploadList from "@/features/file/components/UploadList";
import { useFileUploads } from "@/features/file/hooks/useFileUploads";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage, formatFileSize, interpretListFailure, MAX_FILE_BYTES, type ListFailure } from "@/features/file/utils/projectFileRules";
import { saveBlob } from "@/features/file/utils/saveBlob";
import { kstDateOf, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import MemberConfirmDialog from "@/features/project/components/members/MemberConfirmDialog";
import type { ApiFailure, ApiResult } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { useRequestKey } from "@/hooks/useRequestKey";

/** 이 공간에서 내가 할 수 있는 일. 버튼을 보일지만 정하고, 최종 판정은 서버가 한다 */
export interface FileAccess {
  canUpload: boolean;
  canDelete: (file: FileEntry) => boolean;
  /** 올린 사람 이름. 없으면 올린 사람 열을 그리지 않는다(개인 파일) */
  uploaderOf?: (file: FileEntry) => string;
}

/** 공간마다 다르게 보일 문구 */
export type FileBrowserText = Partial<Record<"title" | "description" | "empty" | "emptyHint" | "listAria" | "deleteBody", string>>;

type ListState = { phase: "loading" } | ListFailure | { phase: "ready"; items: FileEntry[]; nextCursor: string | null; access: FileAccess };
type Notice = { tone: "success" | "error"; text: string } | null;
/** 목록을 어느 폴더로 좁혀 볼지. none은 폴더에 넣지 않은 파일 */
type FolderFilter = "all" | "none" | number;

const matchesFolder = (file: FileEntry, filter: FolderFilter) =>
  filter === "all" || (filter === "none" ? file.folderId === null : file.folderId === filter);
/** 서버는 만든 순서로 주므로 화면에서 이름순으로 맞춘다 */
const byFolderName = (folders: FileFolder[]) => [...folders].sort((left, right) => left.name.localeCompare(right.name, "ko") || left.id - right.id);

interface FileBrowserProps {
  /** 요청할 공간. 바뀌면 처음부터 다시 받으므로 렌더마다 새로 만들지 않는다 */
  space: FileSpace;
  /** 목록과 함께 받을 내 권한(프로젝트는 멤버·행위 권한을 받는다) */
  loadAccess: (signal: AbortSignal) => Promise<ApiResult<FileAccess>>;
  /** 목록을 열지 못한 이유. 기본은 프로젝트 기준(403 멤버 아님, 404 기능 꺼짐) */
  listFailureOf?: (failure: ApiFailure) => ListFailure;
  text?: FileBrowserText;
}

/**
 * 파일 목록(최근순, 커서 더 보기)·올리기·내려받기·삭제·폴더 만들기·옮기기 화면.
 * 프로젝트 파일(FR-DOC-09)과 개인 파일(SCRUM-206)이 같이 쓰고, 요청은 space가 정한다.
 * 목록은 서버가 성공을 응답한 뒤에만 바뀐다. 파일 이름은 다른 사람이 정한 값일 수 있어 텍스트로만 그린다.
 */
export default function FileBrowser({ space, loadAccess, listFailureOf = interpretListFailure, text = {} }: FileBrowserProps) {
  // 폴더 이름 기준 request_id. 화면은 공간(프로젝트·사용자)마다 key로 새로 그려지므로 지문에 공간을 넣지 않는다
  const folderKey = useRequestKey();
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [folders, setFolders] = useState<FileFolder[]>([]);
  const [folderName, setFolderName] = useState("");
  const [folderFormOpen, setFolderFormOpen] = useState(false);
  const [filter, setFilter] = useState<FolderFilter>("all");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [downloading, setDownloading] = useState<ReadonlySet<number>>(() => new Set());
  const [target, setTarget] = useState<FileEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderMenuRef = useRef<HTMLDivElement>(null);
  const folderButtonRef = useRef<HTMLButtonElement>(null);
  const listController = useRef<AbortController | null>(null);
  const downloadsRef = useRef(new Map<number, AbortController>());
  // 권한 요청과 실패 해석은 부모가 렌더마다 새로 만들어도 다시 받지 않게 최신 값만 읽는다
  const loadAccessRef = useRef(loadAccess);
  const listFailureRef = useRef(listFailureOf);
  loadAccessRef.current = loadAccess;
  listFailureRef.current = listFailureOf;

  const load = useCallback(() => {
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    const { signal } = controller;
    setLoadingMore(false);
    // 이미 보이는 목록은 새로 받는 동안 그대로 둔다
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([space.list(null, signal), loadAccessRef.current(signal), space.folders(signal)]).then(([page, access, folderPage]) => {
      if (signal.aborted) return;
      if (folderPage.ok === true) {
        setFolders(byFolderName(folderPage.data));
        // 보던 폴더가 사라졌으면 전체로 돌아간다
        setFilter((prev) => (typeof prev === "number" && !folderPage.data.some((folder) => folder.id === prev) ? "all" : prev));
      }
      if (page.ok === false) setList(listFailureRef.current(page.failure));
      else if (access.ok === false) setList({ phase: "error", message: fileFailureMessage(access.failure) });
      else setList({ phase: "ready", ...page.data, access: access.data });
    });
  }, [space]);

  useEffect(() => {
    const downloads = downloadsRef.current;
    load();
    return () => {
      listController.current?.abort();
      downloads.forEach((controller) => controller.abort());
      downloads.clear();
    };
  }, [load]);

  const addFile = (file: FileEntry) =>
    setList((prev) => (prev.phase === "ready" ? { ...prev, items: [file, ...prev.items.filter((item) => item.id !== file.id)] } : prev));
  const uploads = useFileUploads({ upload: space.upload, onUploaded: addFile, onStale: load });

  const replaceFile = (file: FileEntry) =>
    setList((prev) =>
      prev.phase === "ready" ? { ...prev, items: prev.items.map((item) => (item.id === file.id ? file : item)) } : prev,
    );

  const closeFolderForm = useCallback(() => {
    setFolderFormOpen(false);
    setFolderName("");
  }, []);

  // 이름 창은 표 위에 떠 있으므로 바깥을 누르면 닫는다
  useEffect(() => {
    if (!folderFormOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!folderMenuRef.current?.contains(event.target as Node)) closeFolderForm();
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [folderFormOpen, closeFolderForm]);

  const createFolder = async (event: FormEvent) => {
    event.preventDefault();
    const name = folderName.trim();
    if (name === "" || creatingFolder) return;
    setCreatingFolder(true);
    setNotice(null);
    const result = await space.createFolder(name, folderKey.keyFor(name));
    setCreatingFolder(false);
    if (result.ok === false) {
      setNotice({ tone: "error", text: fileFailureMessage(result.failure) });
      return;
    }
    folderKey.done();
    closeFolderForm();
    setFolders((prev) => byFolderName([...prev, result.data]));
    // 만든 폴더를 바로 열어 보여 준다
    setFilter(result.data.id);
    setNotice({ tone: "success", text: formatLabel(PROJECT_FILE_TEXT.folderCreated, { name: result.data.name }) });
  };

  const moveFile = async (file: FileEntry, folderId: number | null) => {
    if (file.folderId === folderId) return;
    setNotice(null);
    const result = await space.move(file.id, folderId);
    if (result.ok === false) {
      setNotice({ tone: "error", text: fileFailureMessage(result.failure) });
      return;
    }
    replaceFile(result.data);
    setNotice({ tone: "success", text: PROJECT_FILE_TEXT.folderMoved });
  };

  const pickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // 같은 파일을 다시 골라도 change가 나도록 비운다
    event.target.value = "";
    if (files.length === 0) return;
    setNotice(null);
    // 올린 파일은 폴더 밖에 들어가므로, 폴더를 보고 있었으면 전체로 돌려 새 파일이 보이게 한다
    setFilter((prev) => (typeof prev === "number" ? "all" : prev));
    void uploads.start(files);
  };

  const loadMore = async () => {
    const signal = listController.current?.signal;
    if (list.phase !== "ready" || !list.nextCursor || loadingMore || !signal) return;
    setLoadingMore(true);
    const result = await space.list(list.nextCursor, signal);
    if (signal.aborted) return;
    setLoadingMore(false);
    if (result.ok === false) {
      setNotice({ tone: "error", text: fileFailureMessage(result.failure) });
      return;
    }
    const { items, nextCursor } = result.data;
    setList((prev) => {
      if (prev.phase !== "ready") return prev;
      const known = new Set(prev.items.map((item) => item.id));
      return { ...prev, items: [...prev.items, ...items.filter((item) => !known.has(item.id))], nextCursor };
    });
  };

  /** 404는 파일이 지워졌거나 기능이 꺼진 경우, 403은 권한이 바뀐 경우, 응답 없음은 이미 처리됐을 수 있는 경우라 목록을 다시 받는다 */
  const showFileFailure = (file: FileEntry, failure: ApiFailure) => {
    const status = failure.kind === "http" ? failure.status : null;
    setNotice({ tone: "error", text: status === 404 ? formatLabel(PROJECT_FILE_TEXT.notFound, { name: file.name }) : fileFailureMessage(failure) });
    if (status === 404 || status === 403 || status === null) load();
  };

  const download = async (file: FileEntry) => {
    if (downloadsRef.current.has(file.id)) return;
    const controller = new AbortController();
    downloadsRef.current.set(file.id, controller);
    setDownloading((prev) => new Set(prev).add(file.id));
    setNotice(null);
    const result = await space.download(file.id, controller.signal);
    if (controller.signal.aborted) return;
    downloadsRef.current.delete(file.id);
    setDownloading((prev) => new Set([...prev].filter((id) => id !== file.id)));
    if (result.ok === true) saveBlob(result.data, file.name);
    else showFileFailure(file, result.failure);
  };

  const confirmDelete = async () => {
    if (!target || deleting) return;
    setDeleting(true);
    const result = await space.remove(target.id);
    setDeleting(false);
    setTarget(null);
    if (result.ok === false) {
      showFileFailure(target, result.failure);
      return;
    }
    setList((prev) => (prev.phase === "ready" ? { ...prev, items: prev.items.filter((item) => item.id !== target.id) } : prev));
    setNotice({ tone: "success", text: formatLabel(PROJECT_FILE_TEXT.deleted, { name: target.name }) });
  };

  if (list.phase === "loading") {
    return (
      <p role="status" className="py-10 text-center text-[13px] text-foreground-500">
        {PROJECT_FILE_TEXT.loading}
      </p>
    );
  }
  if (list.phase === "memberOnly") return <EmptyState icon="ri-lock-line" title={PROJECT_FILE_TEXT.memberOnly} description={PROJECT_FILE_TEXT.memberOnlyHint} />;
  if (list.phase === "unavailable") return <EmptyState icon="ri-folder-3-line" title={PROJECT_FILE_TEXT.unavailable} description={PROJECT_FILE_TEXT.unavailableHint} />;
  if (list.phase === "error") {
    return (
      <EmptyState
        tone="danger"
        icon="ri-error-warning-line"
        title={PROJECT_FILE_TEXT.loadFailed}
        description={list.message}
        action={
          <button type="button" className="btn-outline" onClick={load}>
            {PROJECT_FILE_TEXT.retry}
          </button>
        }
      />
    );
  }

  const { items, nextCursor, access } = list;
  const uploadable = access.canUpload;
  const showUploader = access.uploaderOf !== undefined;
  const columnCount = showUploader ? 6 : 5;
  const visible = items.filter((file) => matchesFolder(file, filter));
  const filters: { key: string; value: FolderFilter; label: string }[] = [
    { key: "all", value: "all", label: PROJECT_FILE_TEXT.folderAll },
    { key: "none", value: "none", label: PROJECT_FILE_TEXT.folderNone },
    ...folders.map((folder) => ({ key: `folder-${folder.id}`, value: folder.id, label: folder.name })),
  ];
  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    closeFolderForm();
    folderButtonRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground-950">{text.title ?? PROJECT_FILE_TEXT.title}</h3>
          <p className="mt-0.5 text-xs text-foreground-500">
            {formatLabel(text.description ?? PROJECT_FILE_TEXT.description, { size: formatFileSize(MAX_FILE_BYTES) })}
          </p>
        </div>
        {uploadable && (
          // 이름 창은 이 묶음 너비에 맞춰 띄워 화면 밖으로 나가지 않게 한다
          <div className="relative flex flex-wrap items-center gap-2">
            <div ref={folderMenuRef}>
              <button
                ref={folderButtonRef}
                type="button"
                className="btn-outline"
                aria-expanded={folderFormOpen}
                onClick={() => (folderFormOpen ? closeFolderForm() : setFolderFormOpen(true))}
              >
                <i className="ri-folder-add-line" aria-hidden="true" /> {PROJECT_FILE_TEXT.createFolder}
              </button>
              {folderFormOpen && (
                // 표를 밀지 않게 버튼 묶음 바로 아래 같은 너비의 한 줄 창으로 띄운다. 닫기는 Esc·바깥 클릭·버튼 다시 누르기
                <form
                  className="card absolute inset-x-0 top-full z-20 mt-1.5 flex items-center gap-1.5 p-2"
                  onSubmit={(event) => void createFolder(event)}
                >
                  <input
                    className="field min-w-0 flex-1"
                    aria-label={PROJECT_FILE_TEXT.folderName}
                    placeholder={PROJECT_FILE_TEXT.folderNamePlaceholder}
                    value={folderName}
                    maxLength={100}
                    autoFocus
                    onChange={(event) => setFolderName(event.target.value)}
                    onKeyDown={cancelOnEscape}
                  />
                  <button type="submit" className="btn-primary shrink-0" disabled={creatingFolder || folderName.trim() === ""}>
                    {PROJECT_FILE_TEXT.folderCreateSubmit}
                  </button>
                </form>
              )}
            </div>
            <input ref={inputRef} type="file" multiple className="hidden" aria-label={PROJECT_FILE_TEXT.uploadInput} onChange={pickFiles} />
            <button type="button" className="btn-primary" disabled={uploads.running} onClick={() => inputRef.current?.click()}>
              <i className="ri-upload-2-line" aria-hidden="true" /> {PROJECT_FILE_TEXT.upload}
            </button>
          </div>
        )}
      </div>

      {folders.length > 0 && (
        <div role="group" aria-label={PROJECT_FILE_TEXT.folderFilterAria} className="flex flex-wrap gap-1.5">
          {filters.map(({ key, value, label }) => {
            const selected = filter === value;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(value)}
                className={`inline-flex min-h-[28px] max-w-[12rem] items-center gap-1 rounded-full border px-3 text-xs ${
                  selected ? "border-primary-500 bg-primary-50 font-semibold text-primary-700" : "border-background-300 bg-surface text-foreground-700 hover:bg-background-100"
                }`}
              >
                {typeof value === "number" && <i className="ri-folder-3-line" aria-hidden="true" />}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={`flex items-start justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 ${
            notice.tone === "error" ? "text-rose-700" : "text-foreground-700"
          }`}
        >
          <span className="min-w-0 break-all">{notice.text}</span>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={() => setNotice(null)}>
            {PROJECT_FILE_TEXT.close}
          </button>
        </div>
      )}

      <UploadList items={uploads.items} running={uploads.running} onCancel={uploads.cancel} onClose={uploads.clear} />

      {items.length === 0 && !nextCursor && filter === "all" ? (
        <EmptyState icon="ri-folder-3-line" title={text.empty ?? PROJECT_FILE_TEXT.empty} description={uploadable ? (text.emptyHint ?? PROJECT_FILE_TEXT.emptyHint) : undefined} />
      ) : (
        <section className="card overflow-hidden" aria-label={text.listAria ?? PROJECT_FILE_TEXT.listAria}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse sm:min-w-[680px]">
              <thead>
                <tr>
                  <th className="th">{PROJECT_FILE_TEXT.colName}</th>
                  <th className="th hidden w-24 sm:table-cell">{PROJECT_FILE_TEXT.colSize}</th>
                  {showUploader && <th className="th hidden w-36 sm:table-cell">{PROJECT_FILE_TEXT.colUploader}</th>}
                  <th className="th hidden w-36 sm:table-cell">{PROJECT_FILE_TEXT.colCreatedAt}</th>
                  <th className="th w-36">{PROJECT_FILE_TEXT.colFolder}</th>
                  <th className="th w-40">{PROJECT_FILE_TEXT.colManage}</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr>
                    <td className="td py-8 text-center" colSpan={columnCount}>
                      <p className="text-sm font-medium text-foreground-800">{PROJECT_FILE_TEXT.folderEmpty}</p>
                      {/* 목록은 커서로 나눠 받으므로 남은 쪽에 이 폴더 파일이 있을 수 있다 */}
                      {nextCursor ? (
                        <p className="mt-1 text-xs text-foreground-500">{PROJECT_FILE_TEXT.folderEmptyMore}</p>
                      ) : (
                        uploadable && <p className="mt-1 text-xs text-foreground-500">{PROJECT_FILE_TEXT.folderEmptyHint}</p>
                      )}
                    </td>
                  </tr>
                )}
                {visible.map((file) => {
                  const busy = downloading.has(file.id);
                  const size = formatFileSize(file.sizeBytes);
                  const uploader = access.uploaderOf?.(file);
                  return (
                    <tr key={file.id} className="border-b border-background-200 last:border-0">
                      <td className="td">
                        <p className="break-all text-sm font-medium text-foreground-950">{file.name}</p>
                        {/* 좁은 화면에서는 열을 줄여 내려받기·삭제가 옆으로 밀지 않아도 보이게 한다 */}
                        <p className="mt-0.5 text-xs text-foreground-600 sm:hidden">{uploader === undefined ? size : `${size} · ${uploader}`}</p>
                      </td>
                      <td className="td hidden text-xs tabular-nums text-foreground-600 sm:table-cell">{size}</td>
                      {showUploader && <td className="td hidden text-xs sm:table-cell">{uploader}</td>}
                      <td className="td hidden text-xs tabular-nums text-foreground-600 sm:table-cell">
                        <time dateTime={file.createdAt}>
                          {kstDateOf(file.createdAt)} {kstTimeOf(file.createdAt)}
                        </time>
                      </td>
                      <td className="td">
                        <select
                          className="field py-1 text-xs"
                          aria-label={PROJECT_FILE_TEXT.colFolder}
                          value={file.folderId ?? ""}
                          disabled={!uploadable}
                          onChange={(event) => void moveFile(file, event.target.value === "" ? null : Number(event.target.value))}
                        >
                          <option value="">{PROJECT_FILE_TEXT.folderNone}</option>
                          {folders.map((folder) => (
                            <option key={folder.id} value={folder.id}>
                              {folder.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            className="btn-outline whitespace-nowrap px-2 py-1 text-xs"
                            aria-label={formatLabel(PROJECT_FILE_TEXT.downloadAria, { name: file.name })}
                            aria-busy={busy}
                            disabled={busy}
                            onClick={() => void download(file)}
                          >
                            {busy ? PROJECT_FILE_TEXT.downloading : PROJECT_FILE_TEXT.download}
                          </button>
                          {access.canDelete(file) && (
                            <button
                              type="button"
                              className="btn-ghost whitespace-nowrap px-2 py-1 text-xs text-rose-600"
                              aria-label={formatLabel(PROJECT_FILE_TEXT.deleteAria, { name: file.name })}
                              onClick={() => setTarget(file)}
                            >
                              {PROJECT_FILE_TEXT.delete}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {nextCursor && (
            <div className="border-t border-background-200 px-4 py-3 text-center">
              <button type="button" className="btn-outline" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? PROJECT_FILE_TEXT.loadingMore : PROJECT_FILE_TEXT.more}
              </button>
            </div>
          )}
        </section>
      )}

      <MemberConfirmDialog
        open={target !== null}
        title={PROJECT_FILE_TEXT.deleteTitle}
        confirmLabel={PROJECT_FILE_TEXT.delete}
        tone="danger"
        submitting={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setTarget(null)}
      >
        <p className="break-all">{target && formatLabel(PROJECT_FILE_TEXT.deleteLead, { name: target.name })}</p>
        <p>{text.deleteBody ?? PROJECT_FILE_TEXT.deleteBody}</p>
      </MemberConfirmDialog>
    </div>
  );
}
