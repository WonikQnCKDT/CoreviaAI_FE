import { useEffect, useMemo, useRef, useState } from "react";
import NoteEditor from "@/features/note/components/NoteEditor";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { Note } from "@/features/note/types";
import { formatLabel } from "@/shared/i18n/store";
import {
  createNote,
  createNoteFolder,
  deleteNote,
  deleteNoteFolder,
  exportNoteMarkdown,
  fetchNote,
  fetchNoteFolders,
  fetchNotes,
  fetchNotesSharedWithMe,
  listNoteShares,
  moveNoteFolder,
  renameNoteFolder,
  revokeNoteShare,
  shareNote,
  updateNote,
  type NoteDto,
  type NoteFolderDto,
  type NoteShareDto,
  type NoteSummaryDto,
} from "@/features/note/api/notesApi";
import "@/features/note/components/notes.css";

const toEditorNote = (note: NoteDto): Note => ({
  id: String(note.id),
  ownerId: "server",
  title: note.title,
  markdown: note.content ?? "",
  folderId: note.folderId === null ? null : String(note.folderId),
  order: 0,
  tags: [],
  links: [],
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
});

export default function ApiNotesPage() {
  const [folders, setFolders] = useState<NoteFolderDto[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [notes, setNotes] = useState<NoteSummaryDto[]>([]);
  const [sharedNotes, setSharedNotes] = useState<NoteSummaryDto[]>([]);
  const [sharedMode, setSharedMode] = useState(false);
  const [active, setActive] = useState<NoteDto | null>(null);
  const [shares, setShares] = useState<NoteShareDto[]>([]);
  const [folderName, setFolderName] = useState("");
  const [shareType, setShareType] = useState<NoteShareDto["shareType"]>("USER");
  const [shareTarget, setShareTarget] = useState("");
  const [folderParentId, setFolderParentId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = useRef(false);

  const selectedFolder = folders.find((folder) => folder.id === selectedFolderId) ?? null;
  const editorNote = useMemo(() => (active ? toEditorNote(active) : null), [active]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchNoteFolders(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setError(NOTE_TEXT.loadNotesFailed);
        return;
      }
      const values = result.data ?? [];
      setFolders(values);
      const inbox = values.find((folder) => folder.defaultFolder) ?? values[0];
      setSelectedFolderId(inbox?.id ?? null);
      setFolderParentId(inbox?.id ?? null);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedFolderId === null) return;
    const controller = new AbortController();
    void fetchNotes(selectedFolderId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setError(NOTE_TEXT.loadNotesFailed);
        return;
      }
      setNotes(result.data ?? []);
      setError("");
    });
    return () => controller.abort();
  }, [selectedFolderId]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchNotesSharedWithMe(controller.signal).then((result) => {
      if (!controller.signal.aborted && result.ok) setSharedNotes(result.data ?? []);
    });
    return () => controller.abort();
  }, []);

  const activeNoteId = active?.id;
  const activeIsReadOnly = active?.readOnly;

  useEffect(() => {
    if (!activeNoteId || activeIsReadOnly) {
      setShares([]);
      return;
    }
    const controller = new AbortController();
    void listNoteShares(activeNoteId, controller.signal).then((result) => {
      if (!controller.signal.aborted && result.ok) setShares(result.data ?? []);
    });
    return () => controller.abort();
  }, [activeNoteId, activeIsReadOnly]);

  useEffect(() => {
    if (!active || !dirty.current || active.readOnly) return;
    const noteId = active.id;
    const title = active.title;
    const content = active.content;
    const timer = window.setTimeout(() => {
      setSaving(true);
      void updateNote(Number(noteId), { title, content }).then((result) => {
        if (!result.ok) {
          setError(NOTE_TEXT.saveFailed);
          setSaving(false);
          return;
        }
        dirty.current = false;
        setActive((current) => current?.id === noteId ? result.data : current);
        setSaving(false);
        setError("");
        setNotes((current) => current.map((item) => item.id === Number(noteId) ? { ...item, title, updatedAt: result.data.updatedAt } : item));
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [active]);

  const openNote = async (id: number) => {
    setBusy(true);
    setError("");
    const result = await fetchNote(id);
    setBusy(false);
    if (!result.ok) {
      setError(NOTE_TEXT.loadNotesFailed);
      return;
    }
    dirty.current = false;
    setActive(result.data);
  };

  const refreshFolders = async () => {
    const result = await fetchNoteFolders();
    if (result.ok) {
      setFolders(result.data ?? []);
      if (selectedFolderId === null) {
        const inbox = result.data?.find((folder) => folder.defaultFolder) ?? result.data?.[0];
        setSelectedFolderId(inbox?.id ?? null);
      }
    } else {
      setError(NOTE_TEXT.loadNotesFailed);
    }
  };

  const refreshNotes = async () => {
    if (selectedFolderId === null) return;
    const result = await fetchNotes(selectedFolderId);
    if (result.ok) setNotes(result.data ?? []);
    else setError(NOTE_TEXT.loadNotesFailed);
  };

  const onCreateFolder = async () => {
    const name = folderName.trim();
    if (!name) return;
    const result = await createNoteFolder(name, folderParentId);
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    setFolderName("");
    setFolders((current) => [...current, result.data]);
    setSelectedFolderId(result.data.id);
    setError("");
  };

  const onCreateNote = async () => {
    if (!selectedFolderId) return;
    const result = await createNote({
      title: formatLabel(NOTE_TEXT.untitled, { index: notes.length + 1 }),
      folderId: selectedFolderId,
    });
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    dirty.current = false;
    setActive(result.data);
    setNotes((current) => [result.data, ...current]);
    setSharedMode(false);
  };

  const onDeleteNote = async () => {
    if (!active || active.readOnly) return;
    const result = await deleteNote(active.id);
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    dirty.current = false;
    setActive(null);
    await refreshNotes();
  };

  const onMoveNote = async (folderId: number) => {
    if (!active || active.readOnly || folderId === active.folderId) return;
    const result = await updateNote(active.id, { folderId });
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    dirty.current = false;
    setActive(result.data);
    await refreshNotes();
  };

  const onDeleteFolder = async () => {
    if (!selectedFolder || selectedFolder.defaultFolder) return;
    const result = await deleteNoteFolder(selectedFolder.id);
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    const inbox = folders.find((folder) => folder.defaultFolder);
    setFolders((current) => current.filter((folder) => folder.id !== selectedFolder.id));
    setSelectedFolderId(inbox?.id ?? null);
    setActive(null);
  };

  const onRenameFolder = async () => {
    if (!selectedFolder || selectedFolder.defaultFolder || !folderName.trim()) return;
    const result = await renameNoteFolder(selectedFolder.id, folderName.trim());
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    setFolders((current) => current.map((folder) => folder.id === selectedFolder.id ? result.data : folder));
    setFolderName("");
  };

  const onMoveFolder = async () => {
    if (!selectedFolder || selectedFolder.defaultFolder || folderParentId === selectedFolder.id) return;
    const result = await moveNoteFolder(selectedFolder.id, folderParentId);
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    setFolders((current) => current.map((folder) => folder.id === selectedFolder.id ? result.data : folder));
  };

  const onExport = async () => {
    if (!active) return;
    const result = await exportNoteMarkdown(active.id);
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    const url = URL.createObjectURL(result.data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${active.title.replace(/[\\/:*?"<>|]/g, "-")}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const onShare = async () => {
    if (!active || active.readOnly || !/^\\d+$/.test(shareTarget)) return;
    const result = await shareNote(active.id, shareType, Number(shareTarget));
    if (!result.ok) {
      setError(NOTE_TEXT.saveFailed);
      return;
    }
    setShares((current) => [...current, result.data]);
    setShareTarget("");
    setError("");
  };

  const onRevokeShare = async (shareId: number) => {
    if (!active || active.readOnly) return;
    const result = await revokeNoteShare(active.id, shareId);
    if (result.ok) setShares((current) => current.filter((share) => share.id !== shareId));
    else setError(NOTE_TEXT.saveFailed);
  };

  const noteItems = sharedMode ? sharedNotes : notes;

  return (
    <div className="flex min-h-[620px] flex-col gap-3 lg:flex-row">
      <aside className="card w-full shrink-0 space-y-3 p-4 lg:w-64">
        <div className="flex gap-2">
          <button type="button" className={sharedMode ? "btn-outline" : "btn-primary"} onClick={() => setSharedMode(false)}>{NOTE_TEXT.myNotes}</button>
          <button type="button" className={sharedMode ? "btn-primary" : "btn-outline"} onClick={() => setSharedMode(true)}>{NOTE_TEXT.sharedNotes}</button>
        </div>
        {!sharedMode && (
          <>
            <label className="block text-[11px] text-fg-subtle" htmlFor="note-folder-select">{NOTE_TEXT.panelTitle}</label>
            <select id="note-folder-select" className="input w-full" value={selectedFolderId ?? ""} onChange={(event) => setSelectedFolderId(Number(event.target.value))}>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
            {selectedFolder && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline" onClick={() => void onCreateNote()}>{NOTE_TEXT.newNote}</button>
                <button type="button" className="btn-outline" disabled={selectedFolder.defaultFolder} onClick={() => void onDeleteFolder()}>{NOTE_TEXT.deleteFolderAction}</button>
              </div>
            )}
            <div className="space-y-2 border-t border-line pt-3">
              <label className="block text-[11px] text-fg-subtle" htmlFor="note-folder-name">{NOTE_TEXT.folderName}</label>
              <input id="note-folder-name" className="input w-full" value={folderName} onChange={(event) => setFolderName(event.target.value)} maxLength={100} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline" onClick={() => void onCreateFolder()}>{NOTE_TEXT.createFolderAction}</button>
                <button type="button" className="btn-outline" disabled={!selectedFolder || selectedFolder.defaultFolder} onClick={() => void onRenameFolder()}>{NOTE_TEXT.renameFolderAction}</button>
              </div>
              <label className="block text-[11px] text-fg-subtle" htmlFor="note-parent-folder">{NOTE_TEXT.moveFolderAction}</label>
              <select id="note-parent-folder" className="input w-full" value={folderParentId ?? ""} onChange={(event) => setFolderParentId(event.target.value ? Number(event.target.value) : null)}>
                <option value="">{NOTE_TEXT.rootFolder}</option>
                {folders.filter((folder) => folder.id !== selectedFolder?.id).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
              <button type="button" className="btn-outline" disabled={!selectedFolder || selectedFolder.defaultFolder} onClick={() => void onMoveFolder()}>{NOTE_TEXT.moveFolderAction}</button>
            </div>
          </>
        )}
        <div className="max-h-[38vh] space-y-1 overflow-auto border-t border-line pt-3 lg:max-h-[55vh]">
          {noteItems.map((note) => (
            <button key={note.id} type="button" className="w-full truncate rounded-md px-2 py-2 text-left text-[12px] text-fg hover:bg-surface-hover" onClick={() => void openNote(note.id)}>
              {note.title || NOTE_TEXT.untitled.replace("{index}", "1")}
            </button>
          ))}
          {noteItems.length === 0 && <p className="px-2 py-2 text-[12px] text-fg-subtle">{NOTE_TEXT.emptyDescription}</p>}
        </div>
      </aside>

      <main className="card min-w-0 flex-1 p-4 md:p-6">
        {error && <p role="alert" className="mb-3 text-[12px] text-rose-700">{error}</p>}
        {busy && <p role="status" className="text-[12px] text-fg-subtle">{NOTE_TEXT.loading}</p>}
        {editorNote && active ? (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <span className="text-[11px] text-fg-subtle">{saving ? NOTE_TEXT.saving : NOTE_TEXT.saved}</span>
              <div className="flex gap-2">
                <button type="button" className="btn-outline" onClick={() => void onExport()}>{NOTE_TEXT.exportMd}</button>
                {!active.readOnly && <button type="button" className="btn-outline" onClick={() => void onDeleteNote()}>{NOTE_TEXT.delete}</button>}
              </div>
            </div>
            {active.readOnly ? (
              <article className="note-prose whitespace-pre-wrap" aria-label={NOTE_TEXT.bodyLabel}>{active.content}</article>
            ) : (
              <NoteEditor
                key={editorNote.id}
                note={editorNote}
                onTitleChange={(title) => { dirty.current = true; setActive((current) => current ? { ...current, title } : current); }}
                onMarkdownChange={(content) => { dirty.current = true; setActive((current) => current ? { ...current, content } : current); }}
                onDirty={() => { setSaving(true); }}
                onEditorReady={() => undefined}
              />
            )}
            {!active.readOnly && (
              <>
                <div className="mt-5 border-t border-line pt-4">
                  <h2 className="mb-2 text-[12px] font-semibold text-fg-strong">{NOTE_TEXT.shareSection}</h2>
                  <div className="flex flex-wrap gap-2">
                    <select className="input" aria-label={NOTE_TEXT.shareTargetType} value={shareType} onChange={(event) => setShareType(event.target.value as NoteShareDto["shareType"])}>
                      <option value="USER">{NOTE_TEXT.shareUser}</option><option value="PROJECT">{NOTE_TEXT.shareProject}</option>
                    </select>
                    <input className="input w-36" aria-label={NOTE_TEXT.shareTargetId} inputMode="numeric" value={shareTarget} onChange={(event) => setShareTarget(event.target.value)} />
                    <button type="button" className="btn-outline" onClick={() => void onShare()}>{NOTE_TEXT.addShare}</button>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {shares.map((share) => (
                      <li key={share.id} className="flex items-center justify-between text-[11px] text-fg-subtle">
                        <span>{share.targetName || share.targetId}</span>
                        <button type="button" className="btn-outline" onClick={() => void onRevokeShare(share.id)}>{NOTE_TEXT.revokeShare}</button>
                      </li>
                    ))}
                  </ul>
                </div>
                {active.folderId !== null && folders.length > 1 && (
                  <div className="mt-4 flex items-center gap-2">
                    <label htmlFor="note-move-target" className="text-[11px] text-fg-subtle">{NOTE_TEXT.moveNoteAction}</label>
                    <select id="note-move-target" className="input" value={active.folderId} onChange={(event) => void onMoveNote(Number(event.target.value))}>
                      {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                    </select>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
            <p className="text-[13px] font-semibold text-fg-strong">{NOTE_TEXT.emptyTitle}</p>
            <p className="text-[12px] text-fg-subtle">{NOTE_TEXT.emptyDescription}</p>
            {!sharedMode && <button type="button" className="btn-primary" onClick={() => void onCreateNote()}>{NOTE_TEXT.newNote}</button>}
          </div>
        )}
      </main>
    </div>
  );
}
