import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { fetchAllProjects } from "@/features/project/api/projectApi";
import {
  applyTemplate, createNote, createSystemTemplate, createTemplate, deleteNote, fetchAllNotes, fetchTemplates,
  getNote, previewTemplate, removeSystemTemplate, removeTemplate, requestHubRegistration, updateNote, updateSystemTemplate, updateTemplate,
  type ServerNote, type ServerNoteSummary, type ServerNoteTemplate, type TemplateScope, type WorklogTemplateFields,
} from "@/features/note/api/serverNoteApi";
import { SERVER_NOTES_TEXT as T } from "@/features/note/i18n/serverNotes";

type ProjectOption = { id: number; name: string };
type TemplateForm = { id?: number; scope: TemplateScope; projectId?: number; kind: string; name: string; content: string; sourceNoteId?: number };

const field = "field w-full";
const btn = "btn-outline";

export default function ServerNotesPage({ templatesOnly = false }: { templatesOnly?: boolean }) {
  const { account } = useAuth();
  const canManageSystemTemplates = account?.systemRole === "admin";
  const [searchParams] = useSearchParams();
  const [notes, setNotes] = useState<ServerNoteSummary[]>([]);
  const [active, setActive] = useState<ServerNote | null>(null);
  const [templates, setTemplates] = useState<ServerNoteTemplate[]>([]);
  const [scope, setScope] = useState<TemplateScope>("PERSONAL");
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectId, setProjectId] = useState<number | undefined>();
  const [form, setForm] = useState<TemplateForm | null>(null);
  const [templateTitle, setTemplateTitle] = useState("");
  const [preview, setPreview] = useState("");
  const [worklogTemplate, setWorklogTemplate] = useState<ServerNoteTemplate | null>(null);
  const [worklogFields, setWorklogFields] = useState({ linkedTask: "", progress: "", durationMinutes: "", completed: false });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeId = active?.id;

  const loadNotes = useCallback(async () => {
    setLoading(true); setError("");
    const result = await fetchAllNotes();
    if (result.ok === false) { setError(T.loadFailed); setLoading(false); return; }
    setNotes(result.data);
    if (active && !result.data.some((note) => note.id === active.id)) setActive(null);
    setLoading(false);
  }, [active]);

  const loadTemplates = useCallback(async () => {
    setError("");
    if (scope === "PROJECT" && projectId === undefined) { setTemplates([]); return; }
    const result = await fetchTemplates(scope, scope === "PROJECT" ? projectId : undefined);
    if (result.ok === false) { setError(T.loadFailed); return; }
    setTemplates(result.data ?? []);
  }, [scope, projectId]);

  useEffect(() => { void loadNotes(); }, [loadNotes]);
  useEffect(() => {
    const id = Number(searchParams.get("note"));
    if (!Number.isInteger(id) || id < 1 || activeId === id) return;
    const controller = new AbortController();
    void getNote(id, controller.signal).then((result) => { if (result.ok === true) setActive(result.data); });
    return () => controller.abort();
  }, [searchParams, activeId]);
  useEffect(() => {
    if (activeId === undefined || activeId < 1) return;
    const controller = new AbortController();
    void getNote(activeId, controller.signal).then((result) => {
      if (result.ok === true) setActive(result.data);
    });
    return () => controller.abort();
  }, [activeId]);
  useEffect(() => { void loadTemplates(); }, [loadTemplates]);
  useEffect(() => {
    const controller = new AbortController();
    void fetchAllProjects({ signal: controller.signal }).then((result) => {
      if (result.ok === true) setProjects(result.data.map((item) => ({ id: item.id, name: item.name })));
    });
    return () => controller.abort();
  }, []);

  const call = async (action: () => Promise<{ ok: boolean }>) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await action();
      if (!result.ok) { setError(T.failed); return false; }
      return true;
    } catch { setError(T.failed); return false; }
    finally { setBusy(false); }
  };

  const saveNote = async () => {
    if (!active || active.readOnly) return;
    const result = active.id < 0
      ? await createNote({ title: active.title, content: active.content })
      : await updateNote(active.id, { title: active.title, content: active.content });
    if (result.ok === false) { setError(T.failed); return; }
    setActive(result.data); setNotice(T.saved); await loadNotes();
  };

  const makeNote = async () => {
    setActive({ id: -Date.now(), folderId: null, title: "", content: "", createdAt: "", updatedAt: "", readOnly: false });
  };

  const chooseNote = async (note: ServerNoteSummary) => {
    const result = await getNote(note.id);
    if (result.ok === true) setActive(result.data); else setError(T.failed);
  };

  const templateList = useMemo(() => templates.filter((item) => item.scope === scope), [templates, scope]);
  const startTemplate = (source?: ServerNote) => setForm({ scope: source ? "PERSONAL" : scope, kind: "CUSTOM", ...(!source && scope === "PROJECT" && projectId ? { projectId } : {}), name: source?.title || "", content: source?.content || "", ...(source ? { sourceNoteId: source.id } : {}) });

  const saveTemplate = async () => {
    if (!form) return;
    const result = form.id
      ? form.scope === "SYSTEM"
        ? await updateSystemTemplate(form.id, { name: form.name, content: form.content })
        : await updateTemplate(form.id, { name: form.name, content: form.content })
      : form.scope === "SYSTEM"
        ? await createSystemTemplate({ kind: form.kind, name: form.name, content: form.content })
        : await createTemplate({ scope: form.scope, projectId: form.projectId, kind: form.kind, name: form.name, content: form.content, sourceNoteId: form.sourceNoteId });
    if (result.ok === false) { setError(T.failed); return; }
    setForm(null); setNotice(T.templateSaved); await loadTemplates();
  };

  const parsedWorklogFields = (): WorklogTemplateFields | null => {
    if (!worklogFields.progress.trim() || !worklogFields.durationMinutes.trim()) { setError(T.worklogRequired); return null; }
    const progress = Number(worklogFields.progress);
    const durationMinutes = Number(worklogFields.durationMinutes);
    if (!Number.isInteger(progress) || progress < 0 || progress > 100 || !Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440) { setError(T.worklogRequired); return null; }
    return { linkedTask: worklogFields.linkedTask, progress, durationMinutes, completed: worklogFields.completed };
  };

  const showPreview = async (template: ServerNoteTemplate, fields?: WorklogTemplateFields) => {
    const title = templateTitle.trim() || template.name;
    const result = await previewTemplate(template.id, title, fields);
    if (result.ok === false) { setError(T.failed); return; }
    setPreview(result.data.content);
  };

  const createFromTemplate = async (template: ServerNoteTemplate, fields?: WorklogTemplateFields) => {
    const title = templateTitle.trim() || template.name;
    const result = await applyTemplate(template.id, title, fields);
    if (result.ok === false) { setError(T.failed); return; }
    setActive(result.data); setNotice(T.templateApplied); await loadNotes();
  };

  const remove = async () => {
    if (!active || active.id < 1 || !window.confirm(T.confirmDelete)) return;
    if (await call(() => deleteNote(active.id))) { setActive(null); await loadNotes(); }
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div hidden={templatesOnly}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-foreground-950">{T.title}</h1>
          <button type="button" className="btn-primary" onClick={() => void makeNote()} disabled={busy}>{T.create}</button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <section className="card space-y-2 p-3" aria-label={T.title}>
          <div className="flex items-center justify-between"><strong className="text-sm">{T.title}</strong><button className={btn} type="button" onClick={() => void loadNotes()}>{T.refresh}</button></div>
          {loading ? <p role="status" className="py-5 text-sm text-foreground-500">{T.loading}</p> : notes.length === 0 ? <p className="py-5 text-sm text-foreground-500">{T.empty}</p> : (
            <ul className="space-y-1">{notes.map((note) => <li key={note.id}><button type="button" onClick={() => void chooseNote(note)} className={`w-full rounded-md px-3 py-2 text-left text-sm ${active?.id === note.id ? "bg-primary-50 text-primary-800" : "hover:bg-background-100"}`}>{note.title || T.title}</button></li>)}</ul>
          )}
        </section>
        <section className="card min-h-80 space-y-3 p-4">
          {active ? <>
            <label className="block space-y-1 text-xs text-foreground-600">{T.titleLabel}<input className={field} value={active.title} readOnly={active.readOnly} onChange={(e) => setActive({ ...active, title: e.target.value })} /></label>
            <label className="block space-y-1 text-xs text-foreground-600">{T.contentLabel}<textarea className={`${field} min-h-64 font-mono`} value={active.content} readOnly={active.readOnly} onChange={(e) => setActive({ ...active, content: e.target.value })} /></label>
            <div className="flex flex-wrap gap-2">
              {!active.readOnly && <button type="button" className="btn-primary" disabled={busy} onClick={() => void saveNote()}>{T.save}</button>}
              {!active.readOnly && active.id > 0 && <button type="button" className={btn} onClick={() => startTemplate(active)}>{T.saveAsTemplate}</button>}
              {!active.readOnly && active.id > 0 && <button type="button" className={btn} onClick={async () => { const result = await requestHubRegistration(active.id); if (result.ok) setNotice(T.registrationRequested); else setError(T.failed); }}>{T.requestPublication}</button>}
              {!active.readOnly && active.id > 0 && <button type="button" className={btn} onClick={() => void remove()}>{T.delete}</button>}
            </div>
          </> : <p className="py-16 text-center text-sm text-foreground-500">{T.empty}</p>}
        </section>
        </div>
      </div>
      <section className="card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{T.templates}</h2><button type="button" className={btn} onClick={() => startTemplate()}>{T.newTemplate}</button></div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field w-auto" value={scope} onChange={(e) => { setScope(e.target.value as TemplateScope); setPreview(""); }}>
            <option value="PERSONAL">{T.personal}</option><option value="PROJECT">{T.project}</option>{canManageSystemTemplates && <option value="SYSTEM">{T.system}</option>}
          </select>
          {scope === "PROJECT" && <select className="field w-auto" aria-label={T.projectSelect} value={projectId ?? ""} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : undefined)}><option value="">{T.projectSelect}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          <input className="field w-auto" aria-label={T.previewTitle} value={templateTitle} onChange={(e) => setTemplateTitle(e.target.value)} placeholder={T.previewTitle} />
        </div>
        <ul className="divide-y divide-background-200">{templateList.map((template) => <li key={template.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-sm font-medium">{template.name}</span><div className="flex flex-wrap gap-2">
            <button className={btn} type="button" onClick={() => template.kind === "WORKLOG" ? (setWorklogTemplate(template), setPreview("")) : void showPreview(template)}>{T.preview}</button><button className="btn-primary" type="button" onClick={() => template.kind === "WORKLOG" ? (setWorklogTemplate(template), setPreview("")) : void createFromTemplate(template)}>{T.apply}</button>
            {(template.scope !== "SYSTEM" || canManageSystemTemplates) && <><button className={btn} type="button" onClick={() => setForm({ id: template.id, scope: template.scope, projectId: template.projectId ?? undefined, kind: template.kind, name: template.name, content: template.content })}>{T.edit}</button><button className={btn} type="button" onClick={async () => { if (window.confirm(T.confirmDelete)) { const result = template.scope === "SYSTEM" ? await removeSystemTemplate(template.id) : await removeTemplate(template.id); if (result.ok) await loadTemplates(); else setError(T.failed); } }}>{T.delete}</button></>}
          </div>
        </li>)}</ul>
        {preview && <pre className="max-h-72 overflow-auto rounded bg-background-100 p-3 text-sm whitespace-pre-wrap">{preview}</pre>}
        {worklogTemplate && <div className="space-y-2 rounded border border-background-300 p-3">
          <label className="block space-y-1 text-xs">{T.linkedTask}<input className={field} value={worklogFields.linkedTask} onChange={(e) => setWorklogFields({ ...worklogFields, linkedTask: e.target.value })} /></label>
          <label className="block space-y-1 text-xs">{T.progress}<input className={field} type="number" min={0} max={100} value={worklogFields.progress} onChange={(e) => setWorklogFields({ ...worklogFields, progress: e.target.value })} /></label>
          <label className="block space-y-1 text-xs">{T.durationMinutes}<input className={field} type="number" min={0} max={1440} value={worklogFields.durationMinutes} onChange={(e) => setWorklogFields({ ...worklogFields, durationMinutes: e.target.value })} /></label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={worklogFields.completed} onChange={(e) => setWorklogFields({ ...worklogFields, completed: e.target.checked })} />{T.completion}</label>
          <div className="flex gap-2"><button type="button" className={btn} onClick={() => { const fields = parsedWorklogFields(); if (fields) void showPreview(worklogTemplate, fields); }}>{T.preview}</button><button type="button" className="btn-primary" onClick={() => { const fields = parsedWorklogFields(); if (fields) void createFromTemplate(worklogTemplate, fields); }}>{T.createWorklogNote}</button><button type="button" className={btn} onClick={() => setWorklogTemplate(null)}>{T.cancel}</button></div>
        </div>}
        {form && <div className="space-y-2 rounded border border-background-300 p-3">
          <label className="block space-y-1 text-xs">{T.templateKind}<select className={field} value={form.kind} disabled={Boolean(form.id)} onChange={(e) => setForm({ ...form, kind: e.target.value, content: e.target.value === "WORKLOG" && !form.content ? "# {{date}} 업무일지\\n\\n- 연결 업무(선택): {{linkedTask}}\\n- 진척률: {{progress}}\\n- 소요 시간: {{duration}}\\n- 완료 상태: {{completion}}\\n\\n## 오늘 한 일\\n\\n- \\n\\n## 이슈·막힘\\n\\n- " : form.content })}><option value="CUSTOM">{T.kindCustom}</option><option value="BLANK">{T.kindBlank}</option><option value="WORKLOG">{T.kindWorklog}</option><option value="MEETING">{T.kindMeeting}</option><option value="WEEKLY_REPORT">{T.kindWeeklyReport}</option></select></label>
          <label className="block space-y-1 text-xs">{T.templateName}<input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="block space-y-1 text-xs">{T.templateContent}<textarea className={`${field} min-h-40 font-mono`} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
          <p className="text-xs text-foreground-500">{T.scopeLabel}: {form.scope === "PERSONAL" ? T.personal : form.scope === "PROJECT" ? T.project : T.system}</p>
          <div className="flex gap-2"><button className="btn-primary" type="button" disabled={busy} onClick={() => void saveTemplate()}>{T.saveTemplate}</button><button className={btn} type="button" onClick={() => setForm(null)}>{T.cancel}</button></div>
        </div>}
      </section>
    </div>
  );
}
