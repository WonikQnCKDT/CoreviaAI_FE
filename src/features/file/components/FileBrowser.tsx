import { useCallback, useContext, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import EmptyState from "@/components/ui/EmptyState";
import {
  DEFAULT_FILE_QUERY,
  isDefaultFileQuery,
  sameSpace,
  type FileEntry,
  type FileFolder,
  type FileQuery,
  type FileSpace,
  type FileSpaceRef,
} from "@/features/file/api/fileSpace";
import FileCopyDialog from "@/features/file/components/FileCopyDialog";
import { FileDropContext } from "@/features/file/components/fileDropContext";
import FileKindIcon from "@/features/file/components/FileKindIcon";
import FileSearchBox, { SUGGEST_SIZE } from "@/features/file/components/FileSearchBox";
import FileSnackbar, { type Snack } from "@/features/file/components/FileSnackbar";
import UploadList from "@/features/file/components/UploadList";
import { useFileUploads } from "@/features/file/hooks/useFileUploads";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage, formatFileSize, interpretListFailure, MAX_FILE_BYTES, type ListFailure } from "@/features/file/utils/projectFileRules";
import { FILE_KINDS, fileKindOf, isFileKind } from "@/features/file/utils/fileKinds";
import { FILE_KIND_VIEW } from "@/features/file/utils/fileKindView";
import { saveBlob } from "@/features/file/utils/saveBlob";
import { hasFileDrag, readFileDrag, setFileDragImage, writeFileDrag, type FileDrag } from "@/features/file/utils/fileDrag";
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
/** 오류 안내. 놓치지 않게 닫을 때까지 남긴다. 성공 알림은 아래 스낵바로 잠깐 보인다 */
type Notice = string | null;
/** 목록을 어느 폴더로 좁혀 볼지. none은 폴더에 넣지 않은 파일 */
type FolderFilter = "all" | "none" | number;
/** 이름을 바꾸는 중인 폴더와 입력값. 보던 폴더가 바뀌면 이 폴더의 입력창은 숨는다 */
type FolderRename = { folderId: number; text: string } | null;
/** 복사 창에 띄운 파일과 처음 고를 곳(파일 메뉴 왼쪽에 놓아 연 경우) */
type CopyRequest = { file: FileEntry; target: FileSpaceRef | null } | null;

const matchesFolder = (file: FileEntry, filter: FolderFilter) =>
  filter === "all" || (filter === "none" ? file.folderId === null : file.folderId === filter);
/** 서버 조건과 같은 판정. 방금 올린 파일을 지금 보는 목록에 넣을지 정할 때만 쓴다 */
const matchesQuery = (file: FileEntry, query: FileQuery) =>
  file.name.toLowerCase().includes(query.q.trim().toLowerCase()) &&
  (query.type === null || fileKindOf(file.name) === query.type) &&
  (!query.favorite || file.favorite);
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
 * 파일 목록(커서 더 보기)·올리기·내려받기·삭제·폴더 만들기·이름 바꾸기·삭제(SCRUM-208)·옮기기 화면.
 * 프로젝트 파일(FR-DOC-09)과 개인 파일(SCRUM-206)이 같이 쓰고, 요청은 space가 정한다.
 * 검색어·정렬·종류·즐겨찾기(SCRUM-207)는 서버가 거르고, 폴더 보기는 받아 둔 목록을 화면에서 거른다.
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
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackIdRef = useRef(0);
  const [downloading, setDownloading] = useState<ReadonlySet<number>>(() => new Set());
  const [target, setTarget] = useState<FileEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [renaming, setRenaming] = useState<FolderRename>(null);
  const [folderTarget, setFolderTarget] = useState<FileFolder | null>(null);
  /** 폴더 이름 바꾸기·삭제 요청 중. 응답 전에는 같은 요청을 다시 보내지 않는다 */
  const [folderSaving, setFolderSaving] = useState(false);
  const [query, setQuery] = useState<FileQuery>(DEFAULT_FILE_QUERY);
  const [searchText, setSearchText] = useState("");
  /** 목록이 보이는 채로 조건이나 새로고침으로 다시 받는 중 */
  const [refreshing, setRefreshing] = useState(false);
  const [favoriting, setFavoriting] = useState<ReadonlySet<number>>(() => new Set());
  const [copying, setCopying] = useState<CopyRequest>(null);
  /** 끌고 있는 파일이 올라가 있는 폴더 칩 */
  const [dropChip, setDropChip] = useState<string | null>(null);
  const copyDrop = useContext(FileDropContext);
  // 커서는 받을 때의 조건에서만 쓸 수 있어, 요청은 항상 지금 조건을 이 ref에서 읽는다
  const queryRef = useRef<FileQuery>(DEFAULT_FILE_QUERY);
  const favoritingRef = useRef(new Set<number>());
  const inputRef = useRef<HTMLInputElement>(null);
  const folderMenuRef = useRef<HTMLDivElement>(null);
  // 이름 바꾸기 창을 Esc·취소로 닫으면 사라진 입력창 대신 이름 바꾸기 버튼으로 초점을 돌린다
  const restoreRenameFocusRef = useRef(false);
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
    setRefreshing(true);
    // 이미 보이는 목록은 새로 받는 동안 그대로 둔다
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([space.list(queryRef.current, null, signal), loadAccessRef.current(signal), space.folders(signal)]).then(([page, access, folderPage]) => {
      if (signal.aborted) return;
      setRefreshing(false);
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

  // 파일 메뉴 왼쪽 공간에 놓으면 이 화면의 파일인지 확인하고 복사 창을 연다. 목록은 렌더마다 바뀌어 최신 함수만 부른다
  const openCopyFromDropRef = useRef<(drag: FileDrag, target: FileSpaceRef) => void>(() => undefined);
  openCopyFromDropRef.current = (drag, target) => {
    if (list.phase !== "ready" || !sameSpace(drag.source, space.ref) || sameSpace(target, space.ref)) return;
    const file = list.items.find((item) => item.id === drag.fileId);
    if (file) setCopying({ file, target });
  };
  useEffect(() => {
    if (!copyDrop) return;
    const handler = (drag: FileDrag, target: FileSpaceRef) => openCopyFromDropRef.current(drag, target);
    copyDrop.current = handler;
    return () => {
      if (copyDrop.current === handler) copyDrop.current = null;
    };
  }, [copyDrop]);

  /** 조건이 바뀌면 목록만 처음 쪽부터 다시 받는다. 권한·폴더는 조건과 상관없어 다시 받지 않는다 */
  const applyQuery = (next: FileQuery) => {
    queryRef.current = next;
    setQuery(next);
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    const { signal } = controller;
    setLoadingMore(false);
    setRefreshing(true);
    setNotice(null);
    void space.list(next, null, signal).then((page) => {
      if (signal.aborted) return;
      setRefreshing(false);
      if (page.ok === false) setList(listFailureRef.current(page.failure));
      else setList((prev) => (prev.phase === "ready" ? { ...prev, ...page.data } : prev));
    });
  };

  const searchFor = (q: string) => {
    if (q !== queryRef.current.q) applyQuery({ ...queryRef.current, q });
  };

  /** 검색 추천(SCRUM-210). 종류·즐겨찾기 조건은 지금 것을 따라 추천한 파일이 검색 결과에도 나오게 한다 */
  const suggestFiles = async (q: string, signal: AbortSignal): Promise<ApiResult<FileEntry[]>> => {
    const result = await space.list({ ...queryRef.current, q, sort: "latest" }, null, signal, SUGGEST_SIZE);
    return result.ok === true ? { ok: true, data: result.data.items } : result;
  };

  /** 정렬·종류·즐겨찾기를 바꿀 때는 입력해 둔 검색어도 같이 적용해 검색창과 목록이 어긋나지 않게 한다 */
  const changeQuery = (patch: Partial<FileQuery>) => applyQuery({ ...queryRef.current, q: searchText.trim(), ...patch });

  const resetQuery = () => {
    setSearchText("");
    applyQuery(DEFAULT_FILE_QUERY);
  };

  /** 방금 올린 파일. 지금 조건에 맞을 때만 정렬 자리에 넣는다(오래된순은 마지막 쪽까지 받은 뒤에만 끝에 붙인다) */
  const addFile = (file: FileEntry) => {
    const current = queryRef.current;
    if (!matchesQuery(file, current)) return;
    setList((prev) => {
      if (prev.phase !== "ready") return prev;
      const rest = prev.items.filter((item) => item.id !== file.id);
      if (current.sort === "latest") return { ...prev, items: [file, ...rest] };
      return { ...prev, items: prev.nextCursor ? rest : [...rest, file] };
    });
  };
  const uploads = useFileUploads({ upload: space.upload, onUploaded: addFile, onStale: load });

  /** 성공 알림을 아래 스낵바로 잠깐 보인다. 되돌릴 수 있는 일(옮기기·즐겨찾기)만 undo를 준다 */
  const showSnack = (text: string, undo?: () => Promise<void>) => {
    snackIdRef.current += 1;
    setSnack({ id: snackIdRef.current, text, undo });
  };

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
      setNotice(fileFailureMessage(result.failure));
      return;
    }
    folderKey.done();
    closeFolderForm();
    const created = result.data;
    setFolders((prev) => byFolderName([...prev, created]));
    // 만든 폴더를 바로 열어 보여 준다
    setFilter(created.id);
    // 되돌리기는 만든 폴더를 지운다. 그 사이 옮겨 넣은 파일은 삭제와 같이 폴더 없음으로 나온다
    showSnack(formatLabel(PROJECT_FILE_TEXT.folderCreated, { name: created.name }), async () => {
      const undone = await space.deleteFolder(created.id);
      if (undone.ok === false) {
        showFolderFailure(created, undone.failure);
        return;
      }
      dropFolder(created.id);
      showSnack(PROJECT_FILE_TEXT.undone);
    });
  };

  /** 지운 폴더를 화면에서 뺀다. 서버가 안의 파일을 폴더 없음으로 옮기므로 받아 둔 목록도 같이 옮긴다 */
  const dropFolder = (folderId: number) => {
    setFolders((prev) => prev.filter((folder) => folder.id !== folderId));
    setFilter((prev) => (prev === folderId ? "all" : prev));
    setList((prev) =>
      prev.phase === "ready" ? { ...prev, items: prev.items.map((item) => (item.folderId === folderId ? { ...item, folderId: null } : item)) } : prev,
    );
  };

  /** 404는 이미 지워진 폴더, 403은 권한이 바뀐 경우, 응답 없음은 이미 처리됐을 수 있는 경우라 목록을 다시 받는다 */
  const showFolderFailure = (folder: FileFolder, failure: ApiFailure) => {
    const status = failure.kind === "http" ? failure.status : null;
    setNotice(status === 404 ? formatLabel(PROJECT_FILE_TEXT.folderNotFound, { name: folder.name }) : fileFailureMessage(failure));
    if (status === 404 || status === 403 || status === null) {
      setRenaming(null);
      load();
    }
  };

  const cancelRename = () => {
    restoreRenameFocusRef.current = true;
    setRenaming(null);
  };

  const renameFolder = async (event: FormEvent, folder: FileFolder) => {
    event.preventDefault();
    const name = renaming?.text.trim() ?? "";
    if (name === "" || folderSaving) return;
    if (name === folder.name) {
      cancelRename();
      return;
    }
    setFolderSaving(true);
    setNotice(null);
    const result = await space.renameFolder(folder.id, name);
    setFolderSaving(false);
    // 이름 규칙 위반(400)은 입력창을 남겨 고쳐 다시 보낼 수 있게 한다
    if (result.ok === false) {
      showFolderFailure(folder, result.failure);
      return;
    }
    restoreRenameFocusRef.current = true;
    setRenaming(null);
    setFolders((prev) => byFolderName(prev.map((item) => (item.id === folder.id ? result.data : item))));
    showSnack(formatLabel(PROJECT_FILE_TEXT.folderRenamed, { name: result.data.name }));
  };

  const confirmFolderDelete = async () => {
    if (!folderTarget || folderSaving) return;
    const folder = folderTarget;
    setFolderSaving(true);
    setNotice(null);
    const result = await space.deleteFolder(folder.id);
    setFolderSaving(false);
    setFolderTarget(null);
    if (result.ok === false) {
      showFolderFailure(folder, result.failure);
      return;
    }
    dropFolder(folder.id);
    showSnack(formatLabel(PROJECT_FILE_TEXT.folderDeleted, { name: folder.name }));
  };

  const moveFile = async (file: FileEntry, folderId: number | null) => {
    if (file.folderId === folderId) return;
    setNotice(null);
    const result = await space.move(file.id, folderId);
    if (result.ok === false) {
      setNotice(fileFailureMessage(result.failure));
      return;
    }
    replaceFile(result.data);
    const previous = file.folderId;
    showSnack(PROJECT_FILE_TEXT.folderMoved, async () => {
      const undone = await space.move(file.id, previous);
      if (undone.ok === false) {
        showFileFailure(file, undone.failure);
        return;
      }
      replaceFile(undone.data);
      showSnack(PROJECT_FILE_TEXT.undone);
    });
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
    const result = await space.list(queryRef.current, list.nextCursor, signal);
    if (signal.aborted) return;
    setLoadingMore(false);
    if (result.ok === false) {
      setNotice(fileFailureMessage(result.failure));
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
    setNotice(status === 404 ? formatLabel(PROJECT_FILE_TEXT.notFound, { name: file.name }) : fileFailureMessage(failure));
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

  /** 즐겨찾기를 서버에 저장한다. 같은 파일은 응답 전에 다시 보내지 않는다. 실패는 알리고 false */
  const saveFavorite = async (file: FileEntry, favorite: boolean): Promise<boolean> => {
    if (favoritingRef.current.has(file.id)) return false;
    favoritingRef.current.add(file.id);
    setFavoriting(new Set(favoritingRef.current));
    setNotice(null);
    const result = await space.setFavorite(file.id, favorite);
    favoritingRef.current.delete(file.id);
    setFavoriting(new Set(favoritingRef.current));
    if (result.ok === false) showFileFailure(file, result.failure);
    return result.ok;
  };

  /** 목록에 반영한다. 즐겨찾기만 보는 중에 빼면 목록에서도 빼고 true */
  const applyFavorite = (file: FileEntry, favorite: boolean): boolean => {
    if (!favorite && queryRef.current.favorite) {
      setList((prev) => (prev.phase === "ready" ? { ...prev, items: prev.items.filter((item) => item.id !== file.id) } : prev));
      return true;
    }
    setList((prev) =>
      prev.phase === "ready" ? { ...prev, items: prev.items.map((item) => (item.id === file.id ? { ...item, favorite } : item)) } : prev,
    );
    return false;
  };

  const toggleFavorite = async (file: FileEntry) => {
    const next = !file.favorite;
    if (!(await saveFavorite(file, next))) return;
    const removed = applyFavorite(file, next);
    showSnack(formatLabel(next ? PROJECT_FILE_TEXT.favoriteAdded : PROJECT_FILE_TEXT.favoriteRemoved, { name: file.name }), async () => {
      if (!(await saveFavorite(file, !next))) return;
      // 목록에서 뺀 파일은 원래 자리를 알 수 없어 지금 조건으로 다시 받는다
      if (removed) applyQuery(queryRef.current);
      else applyFavorite(file, !next);
      showSnack(PROJECT_FILE_TEXT.undone);
    });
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
    showSnack(formatLabel(PROJECT_FILE_TEXT.deleted, { name: target.name }));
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
  const selectedFolder = typeof filter === "number" ? (folders.find((folder) => folder.id === filter) ?? null) : null;
  const renameText = selectedFolder && renaming?.folderId === selectedFolder.id ? renaming.text : null;
  const queryIsDefault = isDefaultFileQuery(query);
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
  /** 폴더 칩에 파일을 놓으면 그 폴더로 옮긴다(전체 칩은 폴더가 아니라 받지 않는다). 다른 공간의 파일은 옮길 수 없다 */
  const chipDropProps = (key: string, value: FolderFilter) =>
    uploadable && value !== "all"
      ? {
          onDragOver: (event: DragEvent) => {
            if (!hasFileDrag(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setDropChip(key);
          },
          onDragLeave: () => setDropChip((prev) => (prev === key ? null : prev)),
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            setDropChip(null);
            const drag = readFileDrag(event);
            if (!drag || !sameSpace(drag.source, space.ref)) return;
            const file = items.find((item) => item.id === drag.fileId);
            if (file) void moveFile(file, value === "none" ? null : value);
          },
        }
      : {};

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

      {!(items.length === 0 && !nextCursor && filter === "all" && queryIsDefault) && (
        <div role="search" aria-label={PROJECT_FILE_TEXT.searchAria} className="flex flex-wrap items-center gap-2">
          <FileSearchBox value={searchText} onChange={setSearchText} onSearch={searchFor} suggest={suggestFiles} />
          <select
            className="field w-auto"
            aria-label={PROJECT_FILE_TEXT.typeLabel}
            value={query.type ?? ""}
            onChange={(event) => changeQuery({ type: isFileKind(event.target.value) ? event.target.value : null })}
          >
            <option value="">{PROJECT_FILE_TEXT.typeAll}</option>
            {FILE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {FILE_KIND_VIEW[kind].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={query.favorite}
            onClick={() => changeQuery({ favorite: !queryRef.current.favorite })}
            className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 text-xs ${
              query.favorite ? "border-primary-500 bg-primary-50 font-semibold text-primary-700" : "border-background-300 bg-surface text-foreground-700 hover:bg-background-100"
            }`}
          >
            <i className={query.favorite ? "ri-star-fill text-amber-500" : "ri-star-line"} aria-hidden="true" /> {PROJECT_FILE_TEXT.favoriteOnly}
          </button>
          {/* 정렬은 두 가지뿐이라 펼침 선택 대신 누를 때마다 바뀌는 버튼으로 둔다 */}
          <button
            type="button"
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-background-300 bg-surface px-3 text-xs text-foreground-700 hover:bg-background-100"
            aria-label={formatLabel(PROJECT_FILE_TEXT.sortToggleAria, {
              current: query.sort === "latest" ? PROJECT_FILE_TEXT.sortLatest : PROJECT_FILE_TEXT.sortOldest,
              next: query.sort === "latest" ? PROJECT_FILE_TEXT.sortOldest : PROJECT_FILE_TEXT.sortLatest,
            })}
            onClick={() => changeQuery({ sort: queryRef.current.sort === "latest" ? "oldest" : "latest" })}
          >
            {/* 줄이 아래로 짧아지면 최신순, 뒤집어 아래로 길어지면 오래된순: 기호만 봐도 방향을 안다 */}
            <i
              className={`ri-filter-3-line inline-block ${query.sort === "oldest" ? "-scale-y-100" : ""}`}
              aria-hidden="true"
            />{" "}
            {query.sort === "latest" ? PROJECT_FILE_TEXT.sortLatest : PROJECT_FILE_TEXT.sortOldest}
          </button>
        </div>
      )}

      {folders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label={PROJECT_FILE_TEXT.folderFilterAria} className="flex flex-wrap gap-1.5">
            {filters.map(({ key, value, label }) => {
              const selected = filter === value;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(value)}
                  {...chipDropProps(key, value)}
                  className={`inline-flex min-h-[28px] max-w-[12rem] items-center gap-1 rounded-full border px-3 text-xs ${
                    selected ? "border-primary-500 bg-primary-50 font-semibold text-primary-700" : "border-background-300 bg-surface text-foreground-700 hover:bg-background-100"
                  } ${dropChip === key ? "ring-2 ring-primary-400 ring-offset-1" : ""}`}
                >
                  {typeof value === "number" && <i className="ri-folder-3-line" aria-hidden="true" />}
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
          {/* 고른 폴더의 이름 바꾸기·삭제. 버튼을 보일지만 정하고 최종 판정(FILE_UPLOAD·본인 폴더)은 서버가 한다 */}
          {uploadable && selectedFolder && (
            <div role="group" aria-label={formatLabel(PROJECT_FILE_TEXT.folderManageAria, { name: selectedFolder.name })}>
              {renameText !== null ? (
                <form className="flex items-center gap-1.5" onSubmit={(event) => void renameFolder(event, selectedFolder)}>
                  <input
                    className="field w-56 py-1 text-xs"
                    aria-label={formatLabel(PROJECT_FILE_TEXT.folderRenameAria, { name: selectedFolder.name })}
                    value={renameText}
                    maxLength={100}
                    autoFocus
                    onChange={(event) => setRenaming({ folderId: selectedFolder.id, text: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") cancelRename();
                    }}
                  />
                  <button type="submit" className="btn-primary shrink-0 px-2 py-1 text-xs" disabled={folderSaving || renameText.trim() === ""}>
                    {PROJECT_FILE_TEXT.folderRenameSubmit}
                  </button>
                  <button type="button" className="btn-ghost shrink-0 px-2 py-1 text-xs" onClick={cancelRename}>
                    {PROJECT_FILE_TEXT.folderRenameCancel}
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    ref={(element) => {
                      if (!element || !restoreRenameFocusRef.current) return;
                      restoreRenameFocusRef.current = false;
                      element.focus();
                    }}
                    type="button"
                    className="btn-ghost whitespace-nowrap px-2 py-1 text-xs"
                    aria-label={formatLabel(PROJECT_FILE_TEXT.folderRenameAria, { name: selectedFolder.name })}
                    onClick={() => setRenaming({ folderId: selectedFolder.id, text: selectedFolder.name })}
                  >
                    <i className="ri-edit-line" aria-hidden="true" /> {PROJECT_FILE_TEXT.folderRename}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost whitespace-nowrap px-2 py-1 text-xs text-rose-600"
                    aria-label={formatLabel(PROJECT_FILE_TEXT.folderDeleteAria, { name: selectedFolder.name })}
                    onClick={() => setFolderTarget(selectedFolder)}
                  >
                    <i className="ri-delete-bin-line" aria-hidden="true" /> {PROJECT_FILE_TEXT.folderDelete}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {notice && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700"
        >
          <span className="min-w-0 break-all">{notice}</span>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={() => setNotice(null)}>
            {PROJECT_FILE_TEXT.close}
          </button>
        </div>
      )}

      {refreshing && (
        <p role="status" className="text-xs text-foreground-500">
          {PROJECT_FILE_TEXT.filtering}
        </p>
      )}

      {items.length === 0 && !nextCursor && filter === "all" && queryIsDefault ? (
        <EmptyState icon="ri-folder-3-line" title={text.empty ?? PROJECT_FILE_TEXT.empty} description={uploadable ? (text.emptyHint ?? PROJECT_FILE_TEXT.emptyHint) : undefined} />
      ) : (
        <section className="card overflow-hidden" aria-label={text.listAria ?? PROJECT_FILE_TEXT.listAria} aria-busy={refreshing}>
          <div className="file-table-container overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {/* 넓은 화면에서 이름 열이 남는 폭을 다 가져가 이름과 크기 사이가 비지 않게 폭을 정한다. 남는 폭은 마지막 관리 열이 받는다 */}
                  <th className="th w-[30rem]">{PROJECT_FILE_TEXT.colName}</th>
                  <th className="th file-col-detail w-24">{PROJECT_FILE_TEXT.colSize}</th>
                  {showUploader && <th className="th file-col-detail w-36">{PROJECT_FILE_TEXT.colUploader}</th>}
                  <th className="th file-col-detail w-36">{PROJECT_FILE_TEXT.colCreatedAt}</th>
                  <th className="th w-36">{PROJECT_FILE_TEXT.colFolder}</th>
                  <th className="th">{PROJECT_FILE_TEXT.colManage}</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && items.length === 0 && !queryIsDefault && (
                  <tr>
                    <td className="td py-8 text-center" colSpan={columnCount}>
                      <p className="text-sm font-medium text-foreground-800">{PROJECT_FILE_TEXT.noMatch}</p>
                      <p className="mt-1 text-xs text-foreground-500">{nextCursor ? PROJECT_FILE_TEXT.folderEmptyMore : PROJECT_FILE_TEXT.noMatchHint}</p>
                      <button type="button" className="btn-outline mt-3" onClick={resetQuery}>
                        {PROJECT_FILE_TEXT.resetQuery}
                      </button>
                    </td>
                  </tr>
                )}
                {visible.length === 0 && !(items.length === 0 && !queryIsDefault) && (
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
                  const savingFavorite = favoriting.has(file.id);
                  return (
                    // 줄을 끌어 폴더 칩(옮기기)이나 파일 메뉴 왼쪽 공간(복사)에 놓는다. 키보드·터치는 폴더 선택과 복사 버튼을 쓴다
                    <tr
                      key={file.id}
                      className="border-b border-background-200 last:border-0"
                      draggable
                      onDragStart={(event) => {
                        writeFileDrag(event, { source: space.ref, fileId: file.id });
                        setFileDragImage(event, file.name);
                      }}
                      onDragEnd={() => setDropChip(null)}
                    >
                      <td className="td">
                        {/* 이름이 한 글자 폭으로 눌리지 않게 최소 폭을 둔다. 더 좁으면 표가 가로로 스크롤된다 */}
                        <div className="flex min-w-[15rem] items-start gap-1.5">
                          <button
                            type="button"
                            className="-my-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-base hover:bg-background-100"
                            aria-label={formatLabel(PROJECT_FILE_TEXT.favoriteAria, { name: file.name })}
                            aria-pressed={file.favorite}
                            aria-busy={savingFavorite}
                            disabled={savingFavorite}
                            onClick={() => void toggleFavorite(file)}
                          >
                            <i className={file.favorite ? "ri-star-fill text-amber-500" : "ri-star-line text-foreground-400"} aria-hidden="true" />
                          </button>
                          <FileKindIcon kind={fileKindOf(file.name)} />
                          <div className="min-w-0">
                            <p className="break-all text-sm font-medium text-foreground-950">{file.name}</p>
                            {/* 표가 좁으면 크기·올린 사람·게시일 열을 숨기고 이름 아래 한 줄로 보인다 */}
                            <p className="file-detail-line mt-0.5 text-xs text-foreground-600">
                              {[size, uploader, kstDateOf(file.createdAt)].filter((part) => part !== undefined).join(" · ")}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="td file-col-detail text-xs tabular-nums text-foreground-600">{size}</td>
                      {showUploader && <td className="td file-col-detail text-xs">{uploader}</td>}
                      <td className="td file-col-detail text-xs tabular-nums text-foreground-600">
                        {/* 날짜만 보이고 정확한 시각은 마우스를 올리면 보인다 */}
                        <time dateTime={file.createdAt} title={formatLabel(PROJECT_FILE_TEXT.createdAtTitle, { date: kstDateOf(file.createdAt), time: kstTimeOf(file.createdAt) })}>
                          {kstDateOf(file.createdAt)}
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
                        {/* 관리 열은 남는 폭을 받는 열이라, 좁아져도 버튼이 줄바꿈되지 않고 이름 열이 먼저 줄어들게 한다 */}
                        <div className="flex items-center gap-1">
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
                          <button
                            type="button"
                            className="btn-ghost whitespace-nowrap px-2 py-1 text-xs"
                            aria-label={formatLabel(PROJECT_FILE_TEXT.copyAria, { name: file.name })}
                            onClick={() => setCopying({ file, target: null })}
                          >
                            {PROJECT_FILE_TEXT.copy}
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

      {/* 아래 가운데 알림 묶음. 올리기 결과 위에 성공 스낵바를 쌓아 서로 가리지 않게 한다. 빈 자리는 클릭을 막지 않는다 */}
      <div className="pointer-events-none fixed bottom-6 left-1/2 z-[70] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2">
        <UploadList items={uploads.items} running={uploads.running} onCancel={uploads.cancel} onClose={uploads.clear} />
        {/* 스낵바마다 멈춤·되돌리는 중 상태를 새로 시작한다 */}
        <FileSnackbar key={snack?.id ?? 0} snack={snack} onClose={() => setSnack(null)} />
      </div>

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

      <FileCopyDialog
        file={copying?.file ?? null}
        source={space.ref}
        initialTarget={copying?.target}
        onClose={() => setCopying(null)}
        onCopied={(file, targetLabel) => {
          setCopying(null);
          showSnack(formatLabel(PROJECT_FILE_TEXT.copied, { name: file.name, target: targetLabel }));
        }}
      />

      <MemberConfirmDialog
        open={folderTarget !== null}
        title={PROJECT_FILE_TEXT.folderDelete}
        confirmLabel={PROJECT_FILE_TEXT.delete}
        tone="danger"
        submitting={folderSaving}
        onConfirm={() => void confirmFolderDelete()}
        onClose={() => setFolderTarget(null)}
      >
        <p className="break-all">{folderTarget && formatLabel(PROJECT_FILE_TEXT.folderDeleteLead, { name: folderTarget.name })}</p>
        <p>{PROJECT_FILE_TEXT.folderDeleteBody}</p>
      </MemberConfirmDialog>
    </div>
  );
}
