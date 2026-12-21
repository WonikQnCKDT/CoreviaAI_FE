import { useState } from "react";
import Modal from "@/components/ui/Modal";
import type { ProjectNoteFolder, ProjectNoteSummary } from "@/features/note/api/projectNoteApi";
import ToolbarMenu, { MenuDivider, MenuItem } from "@/features/note/components/ToolbarMenu";
import { NOTE_TEXT as T, NOTE_SECTION_TEXT as S } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectName: string;
  folder: ProjectNoteFolder;
  folders: ProjectNoteFolder[];
  items: ProjectNoteSummary[];
  activeId: string | null;
  storageKey: string;
  titles: ReadonlyMap<string, string>;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onMove: (id: string, folderId: string) => void;
  onRemove: (id: string, path: string) => void;
}

function readOrder(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) && value.every((id) => typeof id === "string") ? value : [];
  } catch {
    return [];
  }
}

export default function ProjectNoteRows(props: Props) {
  const { projectName, folder, folders, items, titles, activeId, storageKey, onOpen, onRename, onMove, onRemove } = props;
  const [dialog, setDialog] = useState<{ mode: "rename" | "move"; id: string; value: string } | null>(null);
  const [order, setOrder] = useState(() => readOrder(storageKey));
  const [error, setError] = useState(false);
  const rank = new Map(order.map((id, index) => [id, index] as const));
  const rows = [...items].sort((a, b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1));
  const move = dialog?.mode === "move";
  const destinations = folders.filter((f) => f.parentId === folder.parentId && f.id !== folder.id);
  const shift = (index: number, delta: number) => {
    const ids = rows.map((note) => note.id);
    const next = index + delta;
    if (next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
      setOrder(ids);
      setError(false);
    } catch {
      setError(true);
    }
  };
  const submit = () => {
    if (!dialog || !dialog.value.trim() || !titles.has(dialog.id)) return;
    if (dialog.mode === "move") {
      if (!destinations.some((f) => String(f.id) === dialog.value)) return;
      onMove(dialog.id, dialog.value);
    } else onRename(dialog.id, dialog.value.trim());
    setDialog(null);
  };

  return (
    <>
      <ul className="pl-4">
        {rows.map((note, index) => {
          const title = (titles.get(note.id) ?? note.title) || S.newProjectNoteTitle;
          const active = note.id === activeId;
          const tone = active ? "bg-surface-selected font-semibold text-fg-selected" : "text-fg hover:bg-surface-hover";
          return (
            <li key={note.id} className="group relative flex min-w-0 items-center">
              <button type="button" onClick={() => onOpen(note.id)} aria-current={active ? "page" : undefined}
                className={"flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md py-1 pl-[26px] pr-8 text-left text-[12px] " + tone}>
                <i className="ri-file-text-line shrink-0 text-[13px]" aria-hidden="true" />
                <span className="truncate">{title}</span>
              </button>
              {titles.has(note.id) && (
                <span className="absolute right-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
                  <ToolbarMenu label={formatLabel(T.itemMenu, { name: title })} panelClassName="w-36"
                    triggerClassName="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong"
                    trigger={<i className="ri-more-fill text-[14px]" aria-hidden="true" />}>
                    {(close) => (
                      <>
                        <MenuItem icon="ri-edit-line" label={T.rename} onClick={() => { close(); setDialog({ mode: "rename", id: note.id, value: title }); }} />
                        <MenuItem icon="ri-folder-transfer-line" label={T.move} disabled={!destinations.length} onClick={() => { close(); setDialog({ mode: "move", id: note.id, value: "" }); }} />
                        <div title={S.localOrder}>
                          <MenuItem icon="ri-arrow-up-line" label={T.moveUp} disabled={index === 0} onClick={() => { close(); shift(index, -1); }} />
                          <MenuItem icon="ri-arrow-down-line" label={T.moveDown} disabled={index === rows.length - 1} onClick={() => { close(); shift(index, 1); }} />
                        </div>
                        <MenuDivider />
                        <MenuItem icon="ri-delete-bin-line" label={T.delete} danger onClick={() => { close(); onRemove(note.id, [projectName, folder.name, title].join(" / ")); }} />
                      </>
                    )}
                  </ToolbarMenu>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="text-xs text-danger">{T.errorUnknown}</p>}
      {dialog && (
        <Modal open title={move ? T.dialogMoveNote : T.dialogRenameNote} width="max-w-sm" onClose={() => setDialog(null)}
          footer={<>
            <button type="button" className="btn-outline" onClick={() => setDialog(null)}>{T.cancel}</button>
            <button type="button" className="btn-primary" disabled={!dialog.value.trim()} onClick={submit}>{move ? T.confirmMove : T.save}</button>
          </>}>
          {move ? (
            <fieldset className="grid gap-2 text-sm">
              <legend className="mb-2">{T.moveTarget}</legend>
              {destinations.map((f) => (
                <label key={f.id} className="flex items-center gap-2">
                  <input type="radio" name="project-note-destination" checked={dialog.value === String(f.id)}
                    onChange={() => setDialog({ ...dialog, value: String(f.id) })} />{f.name}
                </label>
              ))}
            </fieldset>
          ) : (
            <label className="grid gap-2 text-sm">{T.noteName}
              <input className="rounded-md border border-line px-3 py-2" value={dialog.value} maxLength={200}
                onChange={(e) => setDialog({ ...dialog, value: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) submit(); }} />
            </label>
          )}
        </Modal>
      )}
    </>
  );
}
