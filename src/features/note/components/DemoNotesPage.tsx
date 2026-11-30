import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Editor } from "@tiptap/react";
import NoteEditor from "@/features/note/components/NoteEditor";
import NoteFolderPanel from "@/features/note/components/NoteFolderPanel";
import NoteLinkBar, { type LinkCandidate } from "@/features/note/components/NoteLinkBar";
import NoteTabBar from "@/features/note/components/NoteTabBar";
import NoteTagBar from "@/features/note/components/NoteTagBar";
import NoteToolbar, { type SaveStatus } from "@/features/note/components/NoteToolbar";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { Note, NoteLink, NotesState } from "@/features/note/types";
import {
  addFolder,
  addNote,
  checkImportFile,
  deleteFolder,
  deleteNote,
  folderPath,
  markdownFileName,
  moveFolder,
  moveNote,
  noteDisplayTitle,
  noteMarkdownForExport,
  ownedBy,
  renameFolder,
  reorderItem,
  shiftItem,
  titleFromFileName,
  toggleLink,
  updateNote,
} from "@/features/note/utils/noteRules";
import { readNotesState, writeNotesState } from "@/features/note/utils/noteStorage";
import { useDemoStore } from "@/stores/DemoStore";
import { isAssignedTo } from "@/utils/assignee";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { formatLabel } from "@/shared/i18n/store";
import "@/features/note/components/notes.css";

// randomUUID는 보안 연결(https·localhost)에서만 있어, 없으면 getRandomValues로 만드는 기존 함수를 쓴다
const newId = (prefix: string) => `${prefix}-${newRequestId()}`;
/** 넓은 화면(1024px 이상)이면 폴더 패널을 옆에 둔다. 좁은 화면에서는 노트를 고르면 패널을 닫는다 */
const isWide = () => typeof window.matchMedia !== "function" || window.matchMedia("(min-width: 1024px)").matches;
const nowIso = () => new Date().toISOString();

/** 내보낼 Markdown을 파일로 내려받게 한다 */
const downloadMarkdown = function (fileName: string, markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const updatedLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

/**
 * 데모 개인 노트 화면(FR-PSN-05, SCRUM-178, Figma '노트').
 * 노트는 이 브라우저에 저장하고, 지금 데모 계정의 노트만 보이고 고칠 수 있다(본인만 조회).
 */
export default function DemoNotesPage() {
  const { currentUser, tasks, schedules, openTask } = useDemoStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const me = currentUser.id;

  const [all, setAll] = useState<NotesState>(readNotesState);
  const state = useMemo(() => ownedBy(all, me), [all, me]);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(isWide);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | null>(null);
  const firstWrite = useRef(true);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2800);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  // 바뀔 때마다 저장한다(처음 읽은 값은 다시 쓰지 않는다)
  useEffect(() => {
    if (firstWrite.current) {
      firstWrite.current = false;
      return;
    }
    const ok = writeNotesState(all);
    setSaveStatus(ok ? "saved" : "failed");
    if (!ok) notify(NOTE_TEXT.toastStorageFull);
  }, [all, notify]);

  const titleOf = useCallback(
    (note: Note) => noteDisplayTitle(note, state.notes, (index) => formatLabel(NOTE_TEXT.untitled, { index })),
    [state.notes],
  );

  const activeNote = state.notes.find((note) => note.id === activeId) ?? null;

  const openNote = useCallback(
    (noteId: string) => {
      const note = state.notes.find((item) => item.id === noteId);
      if (!note) return;
      setOpenIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
      setActiveId(noteId);
      setSelectedFolderId(note.folderId);
      const ancestors = folderPath(state.folders, note.folderId).map((folder) => folder.id);
      setExpandedIds((prev) => Array.from(new Set([...prev, ...ancestors])));
    },
    [state],
  );

  // 처음 들어오면 주소의 노트(?note=, 본인 노트만) 또는 최근 수정한 노트를 연다
  useEffect(() => {
    const requested = searchParams.get("note");
    const first = (requested && state.notes.find((note) => note.id === requested)) || [...state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (first) openNote(first.id);
    // 처음 한 번만 연다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 상태 변경은 항상 최신 상태를 기준으로 한다(늦게 들어오는 본문 저장과 섞이지 않게) */
  const change = (update: (prev: NotesState) => NotesState) => setAll(update);
  /** 최신 노트 값으로 바뀔 내용을 만든다(태그·연결처럼 지금 값에 더하거나 빼는 변경) */
  const editNote = (noteId: string, makePatch: (note: Note) => Partial<Pick<Note, "tags" | "links">>) =>
    change((prev) => {
      const note = prev.notes.find((item) => item.id === noteId && item.ownerId === me);
      return note ? updateNote(prev, me, noteId, makePatch(note), nowIso()) : prev;
    });

  const createNote = (folderId: string | null) => {
    const id = newId("nt");
    change((prev) => addNote(prev, { id, ownerId: me, folderId, now: nowIso() }));
    setOpenIds((prev) => [...prev, id]);
    setActiveId(id);
    setSelectedFolderId(folderId);
    if (folderId) setExpandedIds((prev) => Array.from(new Set([...prev, folderId])));
  };

  const closeTabs = (ids: readonly string[]) => {
    const index = activeId ? openIds.indexOf(activeId) : -1;
    const rest = openIds.filter((id) => !ids.includes(id));
    setOpenIds(rest);
    if (activeId && ids.includes(activeId)) setActiveId(rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? null);
  };

  const exportNote = () => {
    if (!activeNote) return;
    const markdown = editor && !editor.isDestroyed ? editor.getMarkdown() : activeNote.markdown;
    const title = titleOf(activeNote);
    const fileName = markdownFileName(title);
    downloadMarkdown(fileName, noteMarkdownForExport(title, markdown));
    notify(formatLabel(NOTE_TEXT.toastExported, { file: fileName }));
  };

  const importNote = async (file: File) => {
    if (!activeNote || !editor || editor.isDestroyed) return;
    const check = checkImportFile(file);
    if (check !== "ok") {
      notify(check === "type" ? NOTE_TEXT.toastImportType : check === "size" ? NOTE_TEXT.toastImportSize : NOTE_TEXT.toastImportEmpty);
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        notify(NOTE_TEXT.toastImportEmpty);
        return;
      }
      // 편집기 스키마를 거쳐 허용한 서식만 남긴 뒤 Markdown으로 다시 저장한다
      editor.commands.setContent(text, { contentType: "markdown" });
      const patch = { markdown: editor.getMarkdown(), ...(activeNote.title.trim() ? {} : { title: titleFromFileName(file.name) }) };
      change((prev) => updateNote(prev, me, activeNote.id, patch, nowIso()));
      notify(NOTE_TEXT.toastImported);
    } catch {
      notify(NOTE_TEXT.toastImportFailed);
    }
  };

  const openNewWindow = () => {
    if (!activeNote) return;
    const base = __BASE_PATH__.replace(/\/$/, "");
    window.open(`${window.location.origin}${base}/notes?note=${encodeURIComponent(activeNote.id)}`, "_blank", "noopener,noreferrer");
  };

  const folderLabel = useCallback(
    (folderId: string | null) => folderPath(state.folders, folderId).map((folder) => folder.name).join(" / ") || NOTE_TEXT.rootFolder,
    [state.folders],
  );
  const noteCandidate = useCallback(
    (note: Note): LinkCandidate => ({ kind: "note", id: note.id, name: titleOf(note), detail: folderLabel(note.folderId) }),
    [titleOf, folderLabel],
  );

  /** 연결할 수 있는 항목: 내가 담당한 업무, 내 일정, 내 다른 노트(지금 노트 제외) */
  const candidates = useMemo<LinkCandidate[]>(
    () => [
      ...tasks.filter((task) => isAssignedTo(task, me)).map((task) => ({ kind: "task" as const, id: task.id, name: task.name, detail: task.endDate })),
      ...schedules.filter((schedule) => schedule.userId === me).map((schedule) => ({ kind: "schedule" as const, id: schedule.id, name: schedule.title, detail: schedule.date })),
      ...state.notes.filter((note) => note.id !== activeId).map(noteCandidate),
    ],
    [tasks, schedules, me, state.notes, activeId, noteCandidate],
  );

  /** 연결된 항목의 이름. 일정·노트는 내 것만 보인다(다른 사람 것은 삭제된 항목처럼 보인다) */
  const resolveLink = (link: NoteLink): LinkCandidate | undefined => {
    if (link.kind === "task") {
      const task = tasks.find((item) => item.id === link.id);
      return task && { kind: "task", id: task.id, name: task.name, detail: task.endDate };
    }
    if (link.kind === "schedule") {
      const schedule = schedules.find((item) => item.id === link.id && item.userId === me);
      return schedule && { kind: "schedule", id: schedule.id, name: schedule.title, detail: schedule.date };
    }
    const note = state.notes.find((item) => item.id === link.id);
    return note && noteCandidate(note);
  };

  /** 업무는 업무 상세 패널, 일정은 내 업무 캘린더의 일정 상세, 노트는 이 화면에서 연다 */
  const openLink = (target: LinkCandidate) => {
    if (target.kind === "task") openTask(target.id);
    else if (target.kind === "schedule") navigate(`/?tab=calendar&date=${encodeURIComponent(target.detail)}&schedule=${encodeURIComponent(target.id)}`);
    else openNote(target.id);
  };

  const tabs = openIds.map((id) => state.notes.find((note) => note.id === id)).filter((note): note is Note => Boolean(note)).map((note) => ({ id: note.id, title: titleOf(note) }));

  return (
    <div className="note-shell flex h-[calc(100vh-136px)] min-h-[620px] items-stretch gap-3">
      {panelOpen && (
        <aside className="flex w-[260px] shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface max-lg:fixed max-lg:inset-y-16 max-lg:left-0 max-lg:z-50 max-lg:rounded-none">
          <NoteFolderPanel
            state={state}
            titleOf={titleOf}
            selectedFolderId={selectedFolderId}
            activeNoteId={activeId}
            expandedIds={expandedIds}
            onToggleFolder={(id) => setExpandedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
            onSelectFolder={(id) => {
              setSelectedFolderId(id);
              setExpandedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
            }}
            onExpandAll={() => setExpandedIds(state.folders.map((folder) => folder.id))}
            onCollapseAll={() => setExpandedIds([])}
            onOpenNote={(id) => {
              openNote(id);
              if (!isWide()) setPanelOpen(false);
            }}
            onCreateNote={createNote}
            onCreateFolder={(parentId, name) => {
              change((prev) => addFolder(prev, { id: newId("nf"), ownerId: me, parentId, name }));
              if (parentId) setExpandedIds((prev) => Array.from(new Set([...prev, parentId])));
              notify(NOTE_TEXT.toastFolderCreated);
            }}
            onRenameFolder={(id, name) => {
              change((prev) => renameFolder(prev, me, id, name));
              notify(NOTE_TEXT.toastFolderRenamed);
            }}
            onRenameNote={(id, title) => {
              change((prev) => updateNote(prev, me, id, { title }, nowIso()));
              notify(NOTE_TEXT.toastNoteRenamed);
            }}
            onMoveFolder={(id, parentId) => {
              change((prev) => moveFolder(prev, me, id, parentId));
              notify(NOTE_TEXT.toastMoved);
            }}
            onMoveNote={(id, folderId) => {
              change((prev) => moveNote(prev, me, id, folderId, nowIso()));
              notify(NOTE_TEXT.toastMoved);
            }}
            onDeleteFolder={(id) => {
              const result = deleteFolder(all, me, id);
              change((prev) => deleteFolder(prev, me, id).state);
              closeTabs(result.removedNoteIds);
              if (selectedFolderId && !result.state.folders.some((folder) => folder.id === selectedFolderId)) setSelectedFolderId(null);
              notify(NOTE_TEXT.toastFolderDeleted);
            }}
            onDeleteNote={(id) => {
              change((prev) => deleteNote(prev, me, id));
              closeTabs([id]);
              notify(NOTE_TEXT.toastNoteDeleted);
            }}
            onReorder={(dragged, target, position) => {
              change((prev) => reorderItem(prev, me, dragged, target, position));
              if (position === "inside") setExpandedIds((prev) => Array.from(new Set([...prev, target.id])));
            }}
            onShift={(item, direction) => change((prev) => shiftItem(prev, me, item, direction))}
            onClosePanel={() => setPanelOpen(false)}
          />
        </aside>
      )}

      <section aria-label={NOTE_TEXT.panelTitle} className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
        <NoteTabBar
          tabs={tabs}
          activeId={activeId}
          savingId={saveStatus === "saving" ? activeId : null}
          panelOpen={panelOpen}
          onSelect={openNote}
          onClose={(id) => closeTabs([id])}
          onNew={() => createNote(selectedFolderId)}
          onOpenPanel={() => setPanelOpen(true)}
        />
        {activeNote ? (
          <>
            <div className="border-b border-line-subtle px-3 py-2">
              <NoteToolbar editor={editor} saveStatus={saveStatus} onExport={exportNote} onImport={(file) => void importNote(file)} onOpenNewWindow={openNewWindow} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[700px] px-5 py-8 md:px-6">
                <NoteEditor
                  key={activeNote.id}
                  note={activeNote}
                  onTitleChange={(title) => change((prev) => updateNote(prev, me, activeNote.id, { title }, nowIso()))}
                  onMarkdownChange={(markdown) => change((prev) => updateNote(prev, me, activeNote.id, { markdown }, nowIso()))}
                  onDirty={() => setSaveStatus("saving")}
                  onEditorReady={setEditor}
                />
                <NoteLinkBar
                  links={activeNote.links}
                  resolve={resolveLink}
                  candidates={candidates}
                  onToggle={(link) => editNote(activeNote.id, (note) => ({ links: toggleLink(note.links, link) }))}
                  onOpen={openLink}
                />
                <NoteTagBar
                  tags={activeNote.tags}
                  onAdd={(tag) => editNote(activeNote.id, (note) => ({ tags: note.tags.includes(tag) ? note.tags : [...note.tags, tag] }))}
                  onRemove={(tag) => editNote(activeNote.id, (note) => ({ tags: note.tags.filter((item) => item !== tag) }))}
                />
                <p className="mt-4 flex items-center gap-1.5 text-[10.5px] text-fg-placeholder">
                  <i className="ri-save-3-line" aria-hidden="true" /> {formatLabel(NOTE_TEXT.footerSaved, { at: updatedLabel(activeNote.updatedAt) })}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-fg-placeholder">
              <i className="ri-sticky-note-line text-[22px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-fg-strong">{NOTE_TEXT.emptyTitle}</p>
              <p className="mt-1 text-[12px] leading-5 text-fg-subtle">{NOTE_TEXT.emptyDescription}</p>
            </div>
            <button type="button" className="btn-primary" onClick={() => createNote(selectedFolderId)}>
              <i className="ri-pencil-line" aria-hidden="true" /> {NOTE_TEXT.newNote}
            </button>
          </div>
        )}
      </section>

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-lg bg-fg-strong px-3.5 py-2 text-[12px] font-medium text-fg-on-action shadow-panel">
          <i className="ri-checkbox-circle-line text-[14px]" aria-hidden="true" /> {toast}
        </div>
      )}
    </div>
  );
}
