import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { fetchNote, fetchProjectNoteIds, createProjectNote, updateNote, deleteNote, exportNoteMarkdown, type NoteDto } from "@/features/note/api/notesApi";
import { useAuth } from "@/features/auth/authContext";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import ServerMeetingsView from "@/features/meeting/components/ServerMeetingsView";
import { fetchProjectWorklogs, type ProjectWorklog } from "@/features/mywork/api/scheduleApi";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { MYWORK_TAB_TEXT, PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { addDays } from "@/utils/date";

type Tab = "notes" | "meeting" | "worklogs";
type WorklogState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: ProjectWorklog[] };

function ProjectWorklogNotes({ projectId }: { projectId: number }) {
  const today = kstToday();
  const [from, setFrom] = useState(() => addDays(today, -29));
  const [to, setTo] = useState(today);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<WorklogState>({ phase: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchProjectWorklogs({ projectId, from, to, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok ? { phase: "ready", items: result.data } : { phase: "error" });
    });
    return () => controller.abort();
  }, [projectId, from, to, reload]);

  return (
    <section className="space-y-3" aria-label={MYWORK_TAB_TEXT.journal}>
      <div className="card flex flex-wrap items-end gap-3 p-3">
        <label className="text-[12px] font-medium text-foreground-700">{WORKLOG_TEXT.date}
          <input type="date" className="field mt-1 block text-[13px]" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="text-[12px] font-medium text-foreground-700">{WORKLOG_TEXT.date}
          <input type="date" className="field mt-1 block text-[13px]" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
        </label>
        <button type="button" className="btn-outline" onClick={() => setReload((value) => value + 1)}>{WORKLOG_TEXT.retry}</button>
      </div>
      {state.phase === "loading" && <p role="status" className="card p-8 text-center text-sm text-foreground-500">{WORKLOG_TEXT.loading}</p>}
      {state.phase === "error" && <EmptyState tone="danger" icon="ri-lock-2-line" title={WORKLOG_TEXT.loadFailed} action={<button type="button" className="btn-outline" onClick={() => setReload((value) => value + 1)}>{WORKLOG_TEXT.retry}</button>} />}
      {state.phase === "ready" && state.items.length === 0 && <EmptyState icon="ri-file-text-line" title={WORKLOG_TEXT.tasksEmpty} />}
      {state.phase === "ready" && state.items.map((item) => (
        <article key={`${item.userId}-${item.logDate}`} className="card space-y-2 p-3">
          <h3 className="text-[13px] font-semibold text-foreground-950">{formatLabel(WORKLOG_TEXT.noteTitle, { date: item.logDate })}</h3>
          <p className="text-[11px] text-foreground-500">#{item.userId} · {item.updatedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.updatedAt)) : ""}</p>
          {item.content ? <MarkdownPreview source={item.content} /> : <p className="text-[12px] text-foreground-500">{WORKLOG_TEXT.previewEmpty}</p>}
        </article>
      ))}
    </section>
  );
}

/** 프로젝트 노트 안에서 회의록과 PM 권한 업무일지를 확인한다. */
export default function ProjectNotesPage() {
  const { projectId = "" } = useParams();
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const serverId = Number(projectId);
  const project = projects.find((item) => projectNumberOf(item, mode) === serverId || item.id === projectId);
  const selectedTab = searchParams.get("tab");
  const tab: Tab = selectedTab === "meeting" || selectedTab === "worklogs" ? selectedTab : "notes";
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
    if (ids.ok === false) {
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

  const selectedNote = notes.find((note) => note.id === selectedId) ?? null;
  useEffect(() => {
    if (selectedId === null) return;
    setCreating(false);
    setTitle(selectedNote?.title ?? "");
    setContent(selectedNote?.content ?? "");
  }, [selectedId, selectedNote?.title, selectedNote?.content]);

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
    let newId: number;
    if (creating) {
      const result = await createProjectNote(serverId, title, content);
      if (result.ok === false) {
        setError((result.failure.kind === "http" ? result.failure.message : null) ?? "노트를 저장하지 못했습니다.");
        setSaving(false);
        return;
      }
      newId = result.data;
    } else if (selectedNote && !selectedNote.readOnly) {
      const result = await updateNote(selectedNote.id, { title, content });
      if (result.ok === false) {
        setError((result.failure.kind === "http" ? result.failure.message : null) ?? "노트를 저장하지 못했습니다.");
        setSaving(false);
        return;
      }
      newId = selectedNote.id;
    } else {
      setError("읽기 전용 노트입니다.");
      setSaving(false);
      return;
    }
    setCreating(false);
    setSelectedId(newId);
    await loadNotes();
    setSaving(false);
  };

  const remove = async () => {
    if (!selectedNote || selectedNote.readOnly || !window.confirm("이 노트를 삭제할까요?")) return;
    const result = await deleteNote(selectedNote.id);
    if (result.ok === false) {
      setError((result.failure.kind === "http" ? result.failure.message : null) ?? "노트를 삭제하지 못했습니다.");
      return;
    }
    setSelectedId(null);
    await loadNotes();
  };

  const download = async () => {
    if (!selectedNote) return;
    const result = await exportNoteMarkdown(selectedNote.id);
    if (result.ok === false) {
      setError((result.failure.kind === "http" ? result.failure.message : null) ?? "파일을 내보내지 못했습니다.");
      return;
    }
    const url = URL.createObjectURL(result.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selectedNote.title.replace(/[\\/:*?"<>|]/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const choose = (value: Tab) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    setSearchParams(next, { replace: true });
  };
  const serverProjectId = project ? projectNumberOf(project, mode) : serverId;

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={PROJECT_MENU_TEXT.projectNotes} className="flex flex-wrap gap-1 border-b border-background-300">
        {([["notes", PROJECT_MENU_TEXT.projectNotes], ["meeting", MEETING_TEXT.title], ["worklogs", MYWORK_TAB_TEXT.journal]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`border-b-2 px-3 py-2 text-[12.5px] ${tab === key ? "border-primary-500 font-medium text-primary-700" : "border-transparent text-foreground-600"}`} onClick={() => choose(key)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "notes" && mode !== "api" && <EmptyState icon="ri-sticky-note-line" title={PROJECT_FEATURE_LABEL.note} />}
      {tab === "notes" && mode === "api" && (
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
              {(creating || selectedNote) ? (
                <>
                  <div className="mb-3 flex flex-wrap justify-end gap-2">
                    {selectedNote && <button type="button" onClick={() => void download()} className="btn btn-secondary">Markdown 내보내기</button>}
                    {selectedNote && !selectedNote.readOnly && <button type="button" onClick={() => void remove()} className="btn btn-secondary">삭제</button>}
                    {!selectedNote?.readOnly && <button type="button" onClick={() => void save()} disabled={saving} className="btn btn-primary">{saving ? "저장 중…" : creating ? "만들기" : "저장"}</button>}
                  </div>
                  <input value={title} onChange={(event) => setTitle(event.target.value)} disabled={Boolean(selectedNote?.readOnly)} maxLength={200}
                    aria-label="노트 제목" placeholder="노트 제목" className="w-full rounded-md border border-background-300 px-3 py-2 text-lg font-semibold disabled:bg-background-100" />
                  <textarea value={content} onChange={(event) => setContent(event.target.value)} disabled={Boolean(selectedNote?.readOnly)} maxLength={50000}
                    aria-label="노트 본문" placeholder="노트 내용을 입력하세요" className="mt-3 min-h-[300px] w-full resize-y rounded-md border border-background-300 px-3 py-2 text-sm leading-6 disabled:bg-background-100" />
                </>
              ) : (
                <p className="py-16 text-center text-sm text-foreground-500">노트를 선택하거나 새 노트를 만드세요.</p>
              )}
              {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
            </div>
          </div>
        </section>
      )}
      {tab === "meeting" && project && <ServerMeetingsView key={serverProjectId} project={{ ...project, serverId: serverProjectId }} />}
      {tab === "meeting" && !project && <EmptyState tone="danger" icon="ri-error-warning-line" title={MEETING_TEXT.loadFailed} />}
      {tab === "worklogs" && mode === "api" && <ProjectWorklogNotes projectId={serverProjectId} />}
      {tab === "worklogs" && mode !== "api" && <EmptyState icon="ri-file-text-line" title={MYWORK_TAB_TEXT.journal} />}
    </div>
  );
}
