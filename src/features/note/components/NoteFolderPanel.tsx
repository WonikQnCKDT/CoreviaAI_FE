import { useMemo, useState, type ReactNode } from "react";
import Modal from "@/components/ui/Modal";
import NotePanelSection from "@/features/note/components/NotePanelSection";
import NoteTree, { type TreeAction } from "@/features/note/components/NoteTree";
import { NOTE_SECTION_TEXT, NOTE_TEMPLATE_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";
import type { DropPosition, Note, NotesSortMode, NotesState, TreeItemRef } from "@/features/note/types";
import { checkFolderName, FOLDER_NAME_MAX, folderMoveTargets, folderPath, matchedTags, NOTE_TITLE_MAX, noteTagLabel, searchNotes } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

interface NoteFolderPanelProps {
  state: NotesState;
  titleOf: (note: Note) => string;
  selectedFolderId: string | null;
  activeNoteId: string | null;
  expandedIds: string[];
  onToggleFolder: (id: string) => void;
  onSelectFolder: (id: string) => void;
  /** 모든 구역·폴더를 접는다(하나라도 펼쳐져 있으면) 또는 모두 펼친다 */
  onToggleAll: () => void;
  onOpenNote: (id: string) => void;
  onCreateNote: (folderId: string | null) => void;
  /** 노트 템플릿 창을 연다 */
  onOpenTemplates: () => void;
  onCreateFolder: (parentId: string | null, name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onRenameNote: (id: string, title: string) => void;
  onMoveFolder: (id: string, parentId: string | null) => void;
  onMoveNote: (id: string, folderId: string | null) => void;
  onDeleteFolder: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onReorder: (dragged: TreeItemRef, target: TreeItemRef, position: DropPosition) => void;
  onShift: (item: TreeItemRef, direction: -1 | 1) => void;
  onClosePanel: () => void;
  /** 끌어서 정한 순서(직접 정렬)를 쓸 수 있음. 서버 API에 순서 저장이 없어 api 모드는 false */
  manualSort: boolean;
  /** #태그 검색 안내를 보일지(태그를 쓸 수 있는 모드) */
  tagSearch: boolean;
  /** 처음 검색어(주소 ?q=, 다른 화면에서 '#업무일지'처럼 넘겨 온다) */
  initialQuery?: string;
  /** 기본 폴더(수신함). 옮기거나 지울 수 없다 */
  defaultFolderId: string | null;
  /** "개인" 구역(내 폴더·노트 트리)을 펼쳤는지. 접으면 트리를 숨긴다 */
  personalOpen: boolean;
  onTogglePersonal: () => void;
  /** 개인 트리 위 구역(템플릿·지식 허브·프로젝트). 검색 중에는 숨긴다 */
  beforeTree?: ReactNode;
  /** 노트 제목 옆 표시 */
  noteBadge?: (note: Note) => ReactNode;
}

type Dialog =
  | { mode: "createFolder"; parentId: string | null; value: string }
  | { mode: "renameFolder"; id: string; value: string }
  | { mode: "renameNote"; id: string; value: string }
  | { mode: "moveFolder" | "moveNote"; id: string; target: string | null }
  | { mode: "deleteFolder" | "deleteNote"; id: string; name: string }
  | null;

const ACTION_BTN = "flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-[15px] text-fg hover:bg-surface-strong";
const ROOT = "__root__";
const SORT_ORDER: NotesSortMode[] = ["manual", "updated", "name"];
const SORT_ICON: Record<NotesSortMode, string> = { manual: "ri-drag-move-2-line", updated: "ri-sort-desc", name: "ri-sort-asc" };
const sortLabel = (mode: NotesSortMode) => (mode === "manual" ? NOTE_TEXT.sortManual : mode === "updated" ? NOTE_TEXT.sortUpdated : NOTE_TEXT.sortName);

/** 노트 왼쪽 패널: 검색, 새 노트·새 폴더·정렬·전체 접기, 폴더 트리, 이름 변경·이동·삭제 대화 상자 */
export default function NoteFolderPanel(props: NoteFolderPanelProps) {
  const { state, titleOf, selectedFolderId, activeNoteId, expandedIds } = props;
  const [query, setQuery] = useState(props.initialQuery ?? "");
  const sortModes = props.manualSort ? SORT_ORDER : SORT_ORDER.filter((mode) => mode !== "manual");
  const [sortMode, setSortMode] = useState<NotesSortMode>(sortModes[0]);
  const nextSort = () => setSortMode((prev) => sortModes[(sortModes.indexOf(prev) + 1) % sortModes.length]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState("");

  const results = useMemo(() => searchNotes(state.notes, query), [state.notes, query]);
  const pathLabel = (folderId: string | null) => folderPath(state.folders, folderId).map((folder) => folder.name).join(" / ") || NOTE_TEXT.rootFolder;

  const open = (next: Dialog) => {
    setError("");
    setDialog(next);
  };

  const onAction = (action: TreeAction, kind: "folder" | "note", id: string) => {
    if (action === "moveUp" || action === "moveDown") {
      props.onShift({ kind, id }, action === "moveUp" ? -1 : 1);
      return;
    }
    if (kind === "folder") {
      const folder = state.folders.find((item) => item.id === id);
      if (!folder) return;
      if (action === "newNote") props.onCreateNote(id);
      else if (action === "newSubfolder") open({ mode: "createFolder", parentId: id, value: "" });
      else if (action === "rename") open({ mode: "renameFolder", id, value: folder.name });
      else if (action === "move") open({ mode: "moveFolder", id, target: folder.parentId });
      else open({ mode: "deleteFolder", id, name: folder.name });
      return;
    }
    const note = state.notes.find((item) => item.id === id);
    if (!note) return;
    if (action === "rename") open({ mode: "renameNote", id, value: note.title });
    else if (action === "move") open({ mode: "moveNote", id, target: note.folderId });
    else if (action === "delete") open({ mode: "deleteNote", id, name: titleOf(note) });
  };

  const submit = () => {
    if (!dialog) return;
    if (dialog.mode === "createFolder" || dialog.mode === "renameFolder") {
      const check = checkFolderName(dialog.value);
      if (check !== "ok") {
        setError(check === "empty" ? NOTE_TEXT.folderNameEmpty : NOTE_TEXT.folderNameTooLong);
        return;
      }
      if (dialog.mode === "createFolder") props.onCreateFolder(dialog.parentId, dialog.value);
      else props.onRenameFolder(dialog.id, dialog.value);
    } else if (dialog.mode === "renameNote") {
      if (!dialog.value.trim()) {
        setError(NOTE_TEXT.noteNameEmpty);
        return;
      }
      props.onRenameNote(dialog.id, dialog.value.trim());
    }
    else if (dialog.mode === "moveFolder") props.onMoveFolder(dialog.id, dialog.target);
    else if (dialog.mode === "moveNote") props.onMoveNote(dialog.id, dialog.target);
    else if (dialog.mode === "deleteFolder") props.onDeleteFolder(dialog.id);
    else props.onDeleteNote(dialog.id);
    setDialog(null);
  };

  const dialogTitle = !dialog
    ? ""
    : {
        createFolder: NOTE_TEXT.dialogNewFolder,
        renameFolder: NOTE_TEXT.dialogRenameFolder,
        renameNote: NOTE_TEXT.dialogRenameNote,
        moveFolder: NOTE_TEXT.dialogMoveFolder,
        moveNote: NOTE_TEXT.dialogMoveNote,
        deleteFolder: NOTE_TEXT.dialogDeleteFolder,
        deleteNote: NOTE_TEXT.dialogDeleteNote,
      }[dialog.mode];
  const isDelete = dialog?.mode === "deleteFolder" || dialog?.mode === "deleteNote";
  const isMove = dialog?.mode === "moveFolder" || dialog?.mode === "moveNote";
  const moveTargets = dialog?.mode === "moveFolder" ? folderMoveTargets(state.folders, dialog.id) : state.folders;
  // 노트는 폴더 안에만 둔다(서버: 폴더를 정하지 않으면 기본 폴더). 폴더는 최상위로도 옮길 수 있다
  const moveOptions = [...(dialog?.mode === "moveFolder" ? [{ id: ROOT, label: NOTE_TEXT.rootFolder }] : []), ...moveTargets.map((folder) => ({ id: folder.id, label: pathLabel(folder.id) }))];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle px-3 py-2">
        <h2 className="flex items-center gap-1.5 text-[12px] font-semibold text-fg">
          <i className="ri-folder-3-line text-[13px] text-fg-subtle" aria-hidden="true" /> {NOTE_TEXT.panelTitle}
        </h2>
        <button type="button" onClick={props.onClosePanel} aria-label={NOTE_TEXT.closePanel} title={NOTE_TEXT.closePanel} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong hover:text-fg">
          <i className="ri-layout-left-line text-[14px]" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2 border-b border-line-subtle px-3 py-3">
        <div className="relative">
          <i className="ri-search-line pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-fg-placeholder" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={props.tagSearch ? NOTE_TEXT.searchPlaceholder : NOTE_TEXT.searchPlaceholderPlain}
            aria-label={NOTE_TEXT.search}
            className="w-full rounded-full border border-line bg-surface py-1.5 pl-8 pr-8 text-[12px] text-fg outline-none placeholder:text-fg-placeholder focus:border-line-focus"
          />
          {query && (
            <button type="button" aria-label={NOTE_TEXT.clearSearch} onClick={() => setQuery("")} className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-fg-placeholder hover:bg-surface-strong">
              <i className="ri-close-line text-[12px]" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-5 gap-1">
          <button type="button" className={ACTION_BTN} title={NOTE_TEXT.newNote} aria-label={NOTE_TEXT.newNote} onClick={() => props.onCreateNote(selectedFolderId)}>
            <i className="ri-pencil-line" aria-hidden="true" />
          </button>
          <button type="button" className={ACTION_BTN} title={NOTE_TEMPLATE_TEXT.open} aria-label={NOTE_TEMPLATE_TEXT.open} onClick={props.onOpenTemplates}>
            <i className="ri-file-copy-2-line" aria-hidden="true" />
          </button>
          <button type="button" className={ACTION_BTN} title={NOTE_TEXT.newFolder} aria-label={NOTE_TEXT.newFolder} onClick={() => open({ mode: "createFolder", parentId: selectedFolderId, value: "" })}>
            <i className="ri-folder-add-line" aria-hidden="true" />
          </button>
          <button type="button" className={ACTION_BTN} title={sortLabel(sortMode)} aria-label={sortLabel(sortMode)} onClick={nextSort}>
            <i className={SORT_ICON[sortMode]} aria-hidden="true" />
          </button>
          <button type="button" className={ACTION_BTN} title={NOTE_TEXT.toggleAll} aria-label={NOTE_TEXT.toggleAll} onClick={props.onToggleAll}>
            <i className="ri-contract-up-down-line" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* relative: 줄의 hover 버튼·안내문(absolute)이 목록 밖으로 나가 페이지 전체를 늘리지 않게 이 스크롤 안에 가둔다 */}
      <nav aria-label={NOTE_TEXT.panelTitle} className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {query.trim() ? (
          results.length === 0 ? (
            <p className="px-2 py-6 text-center text-[11.5px] leading-5 text-fg-subtle">{NOTE_TEXT.searchEmpty}</p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((note) => (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => props.onOpenNote(note.id)}
                    aria-current={note.id === activeNoteId ? "page" : undefined}
                    className={`flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left ${note.id === activeNoteId ? "bg-surface-selected" : "hover:bg-surface-hover"}`}
                  >
                    <span className="flex w-full items-center gap-1.5 text-[12.5px] font-medium text-fg">
                      <i className="ri-file-text-line shrink-0 text-[13px] text-fg-subtle" aria-hidden="true" />
                      <span className="truncate">{titleOf(note)}</span>
                    </span>
                    <span className="w-full truncate pl-5 text-[10.5px] text-fg-subtle">{pathLabel(note.folderId)}</span>
                    {note.tags.length > 0 && (
                      <span className="flex w-full flex-wrap gap-1 pl-5">
                        {note.tags.map((tag) => (
                          <span key={tag} className={`rounded px-1 text-[10.5px] ${matchedTags(note, query).includes(tag) ? "bg-action-soft font-semibold text-fg-selected" : "text-fg-subtle"}`}>
                            #{noteTagLabel(tag)}
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
          {props.beforeTree}
          <NotePanelSection id="note-section-personal" icon="ri-user-3-line" title={NOTE_SECTION_TEXT.personal} open={props.personalOpen} onToggle={props.onTogglePersonal}>
            <NoteTree
              state={state}
              titleOf={titleOf}
              sortMode={sortMode}
              selectedFolderId={selectedFolderId}
              activeNoteId={activeNoteId}
              expandedIds={expandedIds}
              onToggleFolder={props.onToggleFolder}
              onSelectFolder={props.onSelectFolder}
              onOpenNote={props.onOpenNote}
              onAction={onAction}
              onReorder={props.onReorder}
              lockedFolderId={props.defaultFolderId}
              noteBadge={props.noteBadge}
            />
          </NotePanelSection>
          </>
        )}
      </nav>

      <p className="border-t border-line-subtle px-3 py-2 text-[10.5px] text-fg-subtle">
        {formatLabel(NOTE_TEXT.footerCount, { folders: state.folders.length, notes: state.notes.length })}
      </p>

      <Modal
        open={dialog !== null}
        title={dialogTitle}
        onClose={() => setDialog(null)}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDialog(null)}>
              {NOTE_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary" onClick={submit}>
              {isDelete ? NOTE_TEXT.confirmDelete : isMove ? NOTE_TEXT.confirmMove : NOTE_TEXT.save}
            </button>
          </>
        }
      >
        {dialog && (dialog.mode === "createFolder" || dialog.mode === "renameFolder" || dialog.mode === "renameNote") && (
          <div>
            <label htmlFor="note-dialog-name" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
              {dialog.mode === "renameNote" ? NOTE_TEXT.noteName : NOTE_TEXT.folderName}
            </label>
            <input
              id="note-dialog-name"
              autoFocus
              className="field text-[12.5px]"
              value={dialog.value}
              maxLength={dialog.mode === "renameNote" ? NOTE_TITLE_MAX : FOLDER_NAME_MAX + 1}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "note-dialog-error" : undefined}
              onChange={(event) => {
                setDialog({ ...dialog, value: event.target.value });
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
            {error && (
              <p id="note-dialog-error" role="alert" className="mt-1 text-[11.5px] text-danger">
                {error}
              </p>
            )}
          </div>
        )}
        {dialog && (dialog.mode === "moveFolder" || dialog.mode === "moveNote") && (
          <fieldset>
            <legend className="mb-2 text-[11.5px] font-medium text-fg-muted">{NOTE_TEXT.moveTarget}</legend>
            <div className="max-h-[45vh] space-y-0.5 overflow-y-auto">
              {moveOptions.map((option) => (
                <label key={option.id} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[12.5px] text-fg hover:bg-surface-hover">
                  <input
                    type="radio"
                    name="note-move-target"
                    checked={(dialog.target ?? ROOT) === option.id}
                    onChange={() => setDialog({ ...dialog, target: option.id === ROOT ? null : option.id })}
                    className="h-4 w-4 accent-[var(--color-action-primary)]"
                  />
                  <span className="truncate">{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {dialog && (dialog.mode === "deleteFolder" || dialog.mode === "deleteNote") && (
          <p className="text-[12.5px] leading-6 text-fg-secondary">
            {formatLabel(dialog.mode === "deleteFolder" ? NOTE_TEXT.deleteFolderBody : NOTE_TEXT.deleteNoteBody, { name: dialog.name })}
          </p>
        )}
      </Modal>
    </div>
  );
}
