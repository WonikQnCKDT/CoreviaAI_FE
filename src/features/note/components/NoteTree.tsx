import ToolbarMenu, { MenuDivider, MenuItem } from "@/features/note/components/ToolbarMenu";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { Note, NoteFolder, NotesSortMode, NotesState } from "@/features/note/types";
import { folderItemCount, sortFolders, sortNotes } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

export type TreeAction = "rename" | "move" | "delete" | "newNote" | "newSubfolder";

interface NoteTreeProps {
  state: NotesState;
  titleOf: (note: Note) => string;
  sortMode: NotesSortMode;
  selectedFolderId: string | null;
  activeNoteId: string | null;
  expandedIds: string[];
  onToggleFolder: (id: string) => void;
  onSelectFolder: (id: string) => void;
  onOpenNote: (id: string) => void;
  onAction: (action: TreeAction, kind: "folder" | "note", id: string) => void;
}

const ROW = "flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-8 text-[12.5px]";
const MENU_BTN = "flex h-6 w-6 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong";

/** 폴더·노트 계층(Figma 노트 트리). 각 항목의 메뉴에서 이름 변경·이동·삭제를 한다(키보드로도 쓸 수 있게 메뉴로 둔다) */
export default function NoteTree({ state, titleOf, sortMode, selectedFolderId, activeNoteId, expandedIds, onToggleFolder, onSelectFolder, onOpenNote, onAction }: NoteTreeProps) {
  const foldersIn = (parentId: string | null) => sortFolders(state.folders.filter((folder) => folder.parentId === parentId), sortMode);
  const notesIn = (folderId: string | null) => sortNotes(state.notes.filter((note) => note.folderId === folderId), sortMode, titleOf);

  const renderNote = (note: Note) => {
    const title = titleOf(note);
    const active = note.id === activeNoteId;
    return (
      <li key={note.id} className="group relative flex items-center">
        <button
          type="button"
          onClick={() => onOpenNote(note.id)}
          aria-current={active ? "page" : undefined}
          className={`${ROW} pl-6 ${active ? "bg-surface-strong font-medium text-fg-strong" : "text-fg-tertiary hover:bg-surface-hover"}`}
        >
          <i className="ri-file-text-line shrink-0 text-[13px] text-fg-subtle" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">{title}</span>
        </button>
        <span className="absolute right-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
          <ToolbarMenu label={formatLabel(NOTE_TEXT.itemMenu, { name: title })} panelClassName="w-36" triggerClassName={MENU_BTN} trigger={<i className="ri-more-fill text-[14px]" aria-hidden="true" />}>
            {(close) => (
              <>
                <MenuItem icon="ri-edit-line" label={NOTE_TEXT.rename} onClick={() => { close(); onAction("rename", "note", note.id); }} />
                <MenuItem icon="ri-folder-transfer-line" label={NOTE_TEXT.move} onClick={() => { close(); onAction("move", "note", note.id); }} />
                <MenuDivider />
                <MenuItem icon="ri-delete-bin-line" label={NOTE_TEXT.delete} danger onClick={() => { close(); onAction("delete", "note", note.id); }} />
              </>
            )}
          </ToolbarMenu>
        </span>
      </li>
    );
  };

  const renderFolder = (folder: NoteFolder) => {
    const expanded = expandedIds.includes(folder.id);
    const selected = folder.id === selectedFolderId;
    const children = foldersIn(folder.id);
    const childNotes = notesIn(folder.id);
    const hasChildren = children.length + childNotes.length > 0;
    return (
      <li key={folder.id}>
        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={() => onToggleFolder(folder.id)}
            disabled={!hasChildren}
            aria-expanded={hasChildren ? expanded : undefined}
            aria-label={formatLabel(expanded ? NOTE_TEXT.collapseFolder : NOTE_TEXT.expandFolder, { name: folder.name })}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[13px] text-fg-subtle hover:bg-surface-strong disabled:cursor-default disabled:text-transparent"
          >
            <i className={expanded ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSelectFolder(folder.id)}
            aria-current={selected ? "true" : undefined}
            className={`${ROW} pl-1 ${selected ? "bg-surface-selected font-semibold text-fg-selected" : "text-fg-secondary hover:bg-surface-hover"}`}
          >
            <i className={`shrink-0 text-[14px] ${selected ? "ri-folder-fill" : "ri-folder-line text-fg-subtle"}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{folder.name}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-fg-placeholder">{folderItemCount(state, folder.id)}</span>
          </button>
          <span className="absolute right-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
            <ToolbarMenu label={formatLabel(NOTE_TEXT.itemMenu, { name: folder.name })} panelClassName="w-40" triggerClassName={MENU_BTN} trigger={<i className="ri-more-fill text-[14px]" aria-hidden="true" />}>
              {(close) => (
                <>
                  <MenuItem icon="ri-file-add-line" label={NOTE_TEXT.newNote} onClick={() => { close(); onAction("newNote", "folder", folder.id); }} />
                  <MenuItem icon="ri-folder-add-line" label={NOTE_TEXT.newSubfolder} onClick={() => { close(); onAction("newSubfolder", "folder", folder.id); }} />
                  <MenuItem icon="ri-edit-line" label={NOTE_TEXT.rename} onClick={() => { close(); onAction("rename", "folder", folder.id); }} />
                  <MenuItem icon="ri-folder-transfer-line" label={NOTE_TEXT.move} onClick={() => { close(); onAction("move", "folder", folder.id); }} />
                  <MenuDivider />
                  <MenuItem icon="ri-delete-bin-line" label={NOTE_TEXT.delete} danger onClick={() => { close(); onAction("delete", "folder", folder.id); }} />
                </>
              )}
            </ToolbarMenu>
          </span>
        </div>
        {expanded && hasChildren && (
          <ul className="ml-3 space-y-0.5 border-l border-line pl-2">
            {children.map(renderFolder)}
            {childNotes.map(renderNote)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <ul className="space-y-0.5">
      {foldersIn(null).map(renderFolder)}
      {notesIn(null).map(renderNote)}
    </ul>
  );
}
