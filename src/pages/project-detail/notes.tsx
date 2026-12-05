import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { fetchNote, fetchProjectNoteIds, createProjectNote, updateNote, deleteNote, exportNoteMarkdown, type NoteDto } from "@/features/note/api/notesApi";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import EmptyState from "@/components/ui/EmptyState";

export default function ProjectNotesPage() {
  const { projectId = "" } = useParams();
  const { mode } = useAuth();
  const serverId = Number(projectId);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadNotes = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const ids = await fetchProjectNoteIds(serverId, signal);
    if (!ids.ok) {
      if (!signal?.aborted) setError((ids.failure.kind === "http" ? ids.failure.message : null) ?? "프로젝트 노트를 불러오지 못했습니다.");
      setLoading(false);
      return;
    }
    const results = await Promise.all((ids.data ?? []).map((id) => fetchNote(id, signal)));
    if (signal?.aborted) return;
    const loaded = results.flatMap((result) => result.ok && result.data ? [result.data] : []);
    setNotes(loaded);
    setSelectedId((previous) => loaded.some((note) => note.id === previous) ? previous : loaded[0]?.id ?? null);
    setLoading(false);
  }, [serverId]);

  useEffect(() => {
    if (mode !== "api" || !Number.isInteger(serverId) || serverId <= 0) return;
    const controller = new AbortController();
    void loadNotes(controller.signal);
    return () => controller.abort();
  }, [mode, serverId, loadNotes]);

  const selected = notes.find((note) => note.id === selectedId) ?? null;
  useEffect(() => {
    setCreating(false);
    setTitle(selected?.title ?? "");
    setContent(selected?.content ?? "");
  }, [selectedId, selected?.title, selected?.content]);

  const beginNew = () => {
    setSelectedId(null);
    setCreating(true);
    setTitle("");
    setContent("");
    setError("");
  };

  const save = async () => {
    if (!title.trim()) {
      setError("노트 제목을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    const result = creating
      ? await createProjectNote(serverId, title, content)
      : selected && !selected.readOnly
        ? await updateNote(selected.id, { title, content })
        : null;
    if (!result || !result.ok) {
      setError(result && !result.ok ? ((result.failure.kind === "http" ? result.failure.message : null) ?? "노트를 저장하지 못했습니다.") : "읽기 전용 노트입니다.");
      setSaving(false);
      return;
    }
    const newId = creating ? result.data : selected?.id;
    setCreating(false);
    if (newId != null) setSelectedId(newId);
    await loadNotes();
    setSaving(false);
  };

  const remove = async () => {
    if (!selected || selected.readOnly || !window.confirm("이 노트를 삭제할까요?")) return;
    const result = await deleteNote(selected.id);
    if (!result.ok) {
      setError((result.failure.kind === "http" ? result.failure.message : null) ?? "노트를 삭제하지 못했습니다.");
      return;
    }
    setSelectedId(null);
    await loadNotes();
  };

  const download = async () => {
    if (!selected) return;
    const result = await exportNoteMarkdown(selected.id);
    if (!result.ok || !result.data) {
      setError(result.ok ? "파일을 내보내지 못했습니다." : ((result.failure.kind === "http" ? result.failure.message : null) ?? "파일을 내보내지 못했습니다."));
      return;
    }
    const url = URL.createObjectURL(result.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected.title.replace(/[\\/:*?"<>|]/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (mode !== "api") {
    return <EmptyState icon="ri-sticky-note-line" title={PROJECT_FEATURE_LABEL.note} />;
  }

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-background-200 px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground-950">{PROJECT_FEATURE_LABEL.note}</h2>
          <p className="mt-0.5 text-[11px] text-foreground-500">프로젝트 구성원과 공개 범위에 따라 노트를 읽을 수 있습니다.</p>
        </div>
        <button type="button" onClick={beginNew} className="btn btn-primary">새 노트</button>
      </header>
      <div className="grid min-h-[420px] md:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="프로젝트 노트 목록" className="border-b border-background-200 p-2 md:border-b-0 md:border-r">
          {loading && <p className="p-3 text-sm text-foreground-500">불러오는 중…</p>}
          {!loading && notes.length === 0 && <p className="p-3 text-sm text-foreground-500">등록된 노트가 없습니다.</p>}
          {notes.map((note) => (
            <button key={note.id} type="button" onClick={() => { setCreating(false); setSelectedId(note.id); }}
              className={`mb-1 block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-background-100 ${note.id === selectedId ? "bg-primary-50 text-primary-800" : "text-foreground-800"}`}>
              <span className="block truncate font-medium">{note.title}</span>
              {note.readOnly && <span className="text-[10px] text-foreground-500">읽기 전용</span>}
            </button>
          ))}
        </nav>
        <div className="min-w-0 p-4">
          {(creating || selected) ? (
            <>
              <div className="mb-3 flex flex-wrap justify-end gap-2">
                {selected && <button type="button" onClick={() => void download()} className="btn btn-secondary">Markdown 내보내기</button>}
                {selected && !selected.readOnly && <button type="button" onClick={() => void remove()} className="btn btn-secondary">삭제</button>}
                {!selected?.readOnly && <button type="button" onClick={() => void save()} disabled={saving} className="btn btn-primary">{saving ? "저장 중…" : creating ? "만들기" : "저장"}</button>}
              </div>
              <input value={title} onChange={(event) => setTitle(event.target.value)} disabled={Boolean(selected?.readOnly)} maxLength={200}
                aria-label="노트 제목" placeholder="노트 제목" className="w-full rounded-md border border-background-300 px-3 py-2 text-lg font-semibold disabled:bg-background-100" />
              <textarea value={content} onChange={(event) => setContent(event.target.value)} disabled={Boolean(selected?.readOnly)} maxLength={50000}
                aria-label="노트 본문" placeholder="노트 내용을 입력하세요" className="mt-3 min-h-[300px] w-full resize-y rounded-md border border-background-300 px-3 py-2 text-sm leading-6 disabled:bg-background-100" />
            </>
          ) : (
            <p className="py-16 text-center text-sm text-foreground-500">노트를 선택하거나 새 노트를 만드세요.</p>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
        </div>
      </div>
    </section>
  );
}