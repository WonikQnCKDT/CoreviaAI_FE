import { useState, type DragEvent, type ReactNode } from "react";
import ToolbarMenu, { MenuDivider, MenuItem } from "@/features/note/components/ToolbarMenu";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { DropPosition, Note, NoteFolder, NotesSortMode, NotesState, TreeItemRef } from "@/features/note/types";
import { dropPositionFor, folderItemCount, folderWithDescendants, treeChildren, type TreeEntry } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

export type TreeAction = "rename" | "move" | "delete" | "newNote" | "newSubfolder" | "moveUp" | "moveDown";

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
  onReorder: (dragged: TreeItemRef, target: TreeItemRef, position: DropPosition) => void;
  /** 옮기거나 지울 수 없는 폴더(기본 폴더 수신함) */
  lockedFolderId?: string | null;
  /** 노트 제목 옆 표시(지식 허브 공개·대기 등) */
  noteBadge?: (note: Note) => ReactNode;
}

const ROW = "flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-8 text-[12.5px]";
const MENU_BTN = "flex h-6 w-6 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong";
/** 끌기를 시작하려면(Firefox) 데이터가 있어야 해서 넣는 앱 전용 형식. 바깥에서 끌어온 것은 dragging 상태로 거른다 */
const DRAG_TYPE = "application/x-corevia-note-item";

const sameRef = (a: TreeItemRef | null, b: TreeItemRef) => a !== null && a.kind === b.kind && a.id === b.id;

/**
 * 폴더·노트 계층(Figma 노트 트리). 직접 정렬일 때 항목을 끌어서 앞·뒤나 폴더 안으로 옮긴다.
 * 놓을 자리는 선(앞·뒤)이나 테두리(폴더 안)로 보이고, 같은 일을 키보드로 할 수 있게 메뉴에 위로·아래로 이동을 둔다.
 */
export default function NoteTree({ state, titleOf, sortMode, selectedFolderId, activeNoteId, expandedIds, onToggleFolder, onSelectFolder, onOpenNote, onAction, onReorder, lockedFolderId = null, noteBadge }: NoteTreeProps) {
  const draggable = sortMode === "manual";
  const [dragging, setDragging] = useState<TreeItemRef | null>(null);
  const [drop, setDrop] = useState<{ ref: TreeItemRef; position: DropPosition } | null>(null);

  /** 폴더를 끌 때 그 폴더와 하위 폴더 안은 놓을 수 없는 자리다(선을 보이지 않는다) */
  const blocked = dragging?.kind === "folder" ? folderWithDescendants(state.folders, dragging.id) : null;
  const canDropOn = (ref: TreeItemRef) => {
    if (!dragging || sameRef(dragging, ref)) return false;
    // 폴더는 늘 노트 위에 보여 노트 앞·뒤에는 폴더를 놓을 수 없다
    if (dragging.kind === "folder" && ref.kind === "note") return false;
    if (!blocked) return true;
    if (ref.kind === "folder") return !blocked.has(ref.id);
    const folderId = state.notes.find((note) => note.id === ref.id)?.folderId;
    return folderId === null || folderId === undefined || !blocked.has(folderId);
  };

  const reset = () => {
    setDragging(null);
    setDrop(null);
  };

  /** 끌기·놓기 이벤트. 이 목록에서 시작한 끌기만 받는다(바깥에서 끌어온 파일·글자는 무시) */
  const dragHandlers = (ref: TreeItemRef) =>
    draggable
      ? {
          draggable: true,
          onDragStart: (event: DragEvent<HTMLDivElement>) => {
            event.stopPropagation();
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData(DRAG_TYPE, `${ref.kind}:${ref.id}`);
            setDragging(ref);
          },
          onDragOver: (event: DragEvent<HTMLDivElement>) => {
            if (!canDropOn(ref)) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = "move";
            const rect = event.currentTarget.getBoundingClientRect();
            const offered = dropPositionFor(ref.kind, event.clientY - rect.top, rect.height);
            // 앞·뒤 자리는 같은 종류끼리만. 노트를 폴더에 끌면 그 안에 넣는다
            const position = dragging?.kind === ref.kind ? offered : "inside";
            if (!drop || !sameRef(drop.ref, ref) || drop.position !== position) setDrop({ ref, position });
          },
          onDrop: (event: DragEvent<HTMLDivElement>) => {
            event.preventDefault();
            event.stopPropagation();
            if (dragging && drop && sameRef(drop.ref, ref)) onReorder(dragging, ref, drop.position);
            reset();
          },
          onDragEnd: reset,
        }
      : {};

  /** 기본 폴더는 끌 수 없고, 다른 항목을 그 안에만 놓을 수 있다 */
  const lockedDropHandlers = function (ref: TreeItemRef) {
    const handlers = dragHandlers(ref);
    if (!("draggable" in handlers)) return handlers;
    const { draggable: _draggable, onDragStart: _onDragStart, ...rest } = handlers;
    return {
      ...rest,
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        if (!canDropOn(ref)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        if (!drop || !sameRef(drop.ref, ref) || drop.position !== "inside") setDrop({ ref, position: "inside" });
      },
    };
  };

  const dropMark = (ref: TreeItemRef) => {
    if (!drop || !sameRef(drop.ref, ref)) return null;
    if (drop.position === "inside") return <span className="pointer-events-none absolute inset-0 rounded-md ring-2 ring-line-focus" aria-hidden="true" />;
    return <span className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-action ${drop.position === "before" ? "-top-px" : "-bottom-px"}`} aria-hidden="true" />;
  };

  const orderItems = (kind: "folder" | "note", id: string, close: () => void) =>
    draggable ? (
      <>
        <MenuItem icon="ri-arrow-up-line" label={NOTE_TEXT.moveUp} onClick={() => { close(); onAction("moveUp", kind, id); }} />
        <MenuItem icon="ri-arrow-down-line" label={NOTE_TEXT.moveDown} onClick={() => { close(); onAction("moveDown", kind, id); }} />
      </>
    ) : null;

  const renderNote = (note: Note) => {
    const ref: TreeItemRef = { kind: "note", id: note.id };
    const title = titleOf(note);
    const active = note.id === activeNoteId;
    return (
      <li key={note.id}>
        <div {...dragHandlers(ref)} data-testid={`tree-note-${note.id}`} className={`group relative flex items-center ${sameRef(dragging, ref) ? "opacity-50" : ""}`}>
          {dropMark(ref)}
          <button
            type="button"
            onClick={() => onOpenNote(note.id)}
            aria-current={active ? "page" : undefined}
            className={`${ROW} pl-6 ${active ? "bg-surface-selected font-semibold text-fg-selected" : "text-fg-tertiary hover:bg-surface-hover"}`}
          >
            <i className="ri-file-text-line shrink-0 text-[13px] text-fg-subtle" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{title}</span>
            {noteBadge?.(note)}
          </button>
          <span className="absolute right-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
            <ToolbarMenu label={formatLabel(NOTE_TEXT.itemMenu, { name: title })} panelClassName="w-36" triggerClassName={MENU_BTN} trigger={<i className="ri-more-fill text-[14px]" aria-hidden="true" />}>
              {(close) => (
                <>
                  <MenuItem icon="ri-edit-line" label={NOTE_TEXT.rename} onClick={() => { close(); onAction("rename", "note", note.id); }} />
                  <MenuItem icon="ri-folder-transfer-line" label={NOTE_TEXT.move} onClick={() => { close(); onAction("move", "note", note.id); }} />
                  {orderItems("note", note.id, close)}
                  <MenuDivider />
                  <MenuItem icon="ri-delete-bin-line" label={NOTE_TEXT.delete} danger onClick={() => { close(); onAction("delete", "note", note.id); }} />
                </>
              )}
            </ToolbarMenu>
          </span>
        </div>
      </li>
    );
  };

  const renderEntry = (entry: TreeEntry) => (entry.kind === "folder" ? renderFolder(entry.folder) : renderNote(entry.note));

  const renderFolder = (folder: NoteFolder) => {
    const ref: TreeItemRef = { kind: "folder", id: folder.id };
    const locked = folder.id === lockedFolderId;
    const expanded = expandedIds.includes(folder.id);
    const selected = folder.id === selectedFolderId;
    const children = treeChildren(state, folder.id, sortMode, titleOf);
    const hasChildren = children.length > 0;
    return (
      <li key={folder.id}>
        <div {...(locked ? lockedDropHandlers(ref) : dragHandlers(ref))} data-testid={`tree-folder-${folder.id}`} className={`group relative flex items-center ${sameRef(dragging, ref) ? "opacity-50" : ""}`}>
          {dropMark(ref)}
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
                  {!locked && <MenuItem icon="ri-folder-transfer-line" label={NOTE_TEXT.move} onClick={() => { close(); onAction("move", "folder", folder.id); }} />}
                  {!locked && orderItems("folder", folder.id, close)}
                  {!locked && <MenuDivider />}
                  {!locked && <MenuItem icon="ri-delete-bin-line" label={NOTE_TEXT.delete} danger onClick={() => { close(); onAction("delete", "folder", folder.id); }} />}
                </>
              )}
            </ToolbarMenu>
          </span>
        </div>
        {expanded && hasChildren && <ul className="ml-3 space-y-0.5 border-l border-line pl-2">{children.map(renderEntry)}</ul>}
      </li>
    );
  };

  return (
    <>
      {draggable && <p className="sr-only">{NOTE_TEXT.dragHint}</p>}
      <ul className="space-y-0.5" title={draggable ? NOTE_TEXT.dragHint : undefined}>
        {treeChildren(state, null, sortMode, titleOf).map(renderEntry)}
      </ul>
    </>
  );
}
