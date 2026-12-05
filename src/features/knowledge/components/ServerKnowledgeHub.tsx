import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import {
  approveRegistration, deleteCompanyNote, getRegistrationSourceNote, listCompanyNotes, listHubVersions, listMyRegistrations,
  listRegistrations, rejectRegistration, revokeRegistration, saveCompanyNote, searchHub,
  type HubCompanyNote, type HubEntry, type HubRegistration, type HubVersion,
  type HubSourceNote,
} from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT as T } from "@/features/knowledge/i18n/serverHub";
import { formatLabel } from "@/shared/i18n/store";

type Tab = "browse" | "mine" | "review" | "company";
type RegistrationStatus = HubRegistration["status"];
type NoteForm = { id?: number; title: string; content: string };
const statusText: Record<RegistrationStatus, () => string> = {
  PENDING: () => T.pending, APPROVED: () => T.approved, REJECTED: () => T.rejected, REVOKED: () => T.revoked,
};
const panel = "card space-y-3 p-4";
const input = "field w-full";

export default function ServerKnowledgeHub() {
  const { account } = useAuth();
  const isAdmin = (account?.additionalRoles ?? []).includes("KNOWLEDGE_HUB_ADMIN");
  const [tab, setTab] = useState<Tab>("browse");
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [entries, setEntries] = useState<HubEntry[]>([]);
  const [companies, setCompanies] = useState<HubCompanyNote[]>([]);
  const [selected, setSelected] = useState<HubEntry | null>(null);
  const [versions, setVersions] = useState<HubVersion[]>([]);
  const [mine, setMine] = useState<HubRegistration[]>([]);
  const [myNoteIds, setMyNoteIds] = useState<Set<number>>(new Set());
  const [reviews, setReviews] = useState<HubRegistration[]>([]);
  const [reviewSources, setReviewSources] = useState<Record<number, HubSourceNote>>({});
  const [reason, setReason] = useState("");
  const [form, setForm] = useState<NoteForm | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadBrowse = useCallback(async () => {
    setLoading(true); setError("");
    const [hub, company] = await Promise.all([searchHub(searchTerm), listCompanyNotes()]);
    if (hub.ok === false || company.ok === false) { setError(T.failed); setLoading(false); return; }
    const list = hub.data ?? [];
    setEntries(list); setCompanies(company.data ?? []);
    setSelected((current) => current ? list.find((item) => item.registrationId === current.registrationId) ?? null : list[0] ?? null);
    setLoading(false);
  }, [searchTerm]);

  const loadMine = useCallback(async () => {
    setLoading(true); setError("");
    const result = await listMyRegistrations();
    if (result.ok === false) setError(T.failed); else setMine(result.data ?? []);
    setLoading(false);
  }, []);

  const loadReviews = useCallback(async () => {
    setLoading(true); setError("");
    const result = await listRegistrations();
    if (result.ok === false) setError(T.failed); else setReviews(result.data ?? []);
    setLoading(false);
  }, []);

  const loadCompany = useCallback(async () => {
    setLoading(true); setError("");
    const result = await listCompanyNotes();
    if (result.ok === false) setError(T.failed); else setCompanies(result.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void loadBrowse(); }, [loadBrowse]);
  useEffect(() => {
    void listMyRegistrations().then((result) => {
      if (result.ok === true) setMyNoteIds(new Set((result.data ?? []).map((registration) => registration.noteId)));
    });
  }, []);
  useEffect(() => {
    if (tab === "mine") void loadMine();
    else if (tab === "review" && isAdmin) void loadReviews();
    else if (tab === "company") void loadCompany();
  }, [tab, isAdmin, loadMine, loadReviews, loadCompany]);
  const selectedId = selected?.registrationId;
  useEffect(() => {
    if (selectedId === undefined) { setVersions([]); return; }
    const controller = new AbortController();
    void listHubVersions(selectedId, controller.signal).then((result) => { if (result.ok === true) setVersions(result.data ?? []); });
    return () => controller.abort();
  }, [selectedId]);

  const run = async (action: () => Promise<{ ok: boolean }>, success?: string) => {
    setError(""); setNotice("");
    const result = await action();
    if (!result.ok) { setError(T.failed); return false; }
    setNotice(success ?? T.saved); return true;
  };

  const tabs = useMemo(() => [
    { id: "browse" as const, label: T.browse }, { id: "mine" as const, label: T.myRequests },
    ...(isAdmin ? [{ id: "review" as const, label: T.review }] : []), { id: "company" as const, label: T.company },
  ], [isAdmin]);

  const statusLabel = (status: RegistrationStatus) => statusText[status]?.() ?? status;
  const editCompany = (note: HubCompanyNote) => setForm({ id: note.id, title: note.title, content: note.content });

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-foreground-950">{T.title}</h1>
      <div role="tablist" aria-label={T.title} className="flex flex-wrap gap-1 border-b border-background-300">
        {tabs.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} type="button" onClick={() => setTab(item.id)} className={`px-3 py-2 text-sm ${tab === item.id ? "border-b-2 border-primary-600 font-semibold text-primary-700" : "text-foreground-600"}`}>{item.label}</button>)}
      </div>
      {error && <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {tab === "browse" && <>
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setSearchTerm(query); }}>
          <input className={input} aria-label={T.search} placeholder={T.searchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className="btn-primary shrink-0">{T.searchButton}</button>
        </form>
        {loading ? <p role="status" className="py-8 text-center text-sm text-foreground-500">{T.loading}</p> : <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <section className={panel} aria-label={T.browse}>
            <ul className="divide-y divide-background-200">{entries.map((entry) => <li key={`entry-${entry.registrationId}`}><button type="button" onClick={() => setSelected(entry)} className={`w-full px-2 py-2 text-left text-sm ${selected?.registrationId === entry.registrationId ? "bg-primary-50 text-primary-800" : "hover:bg-background-100"}`}><span className="block font-medium">{entry.title}</span><span className="text-xs text-foreground-500">{formatLabel(T.versionNumber, { number: entry.versionNo })}</span></button></li>)}
              {companies.filter((note) => !query.trim() || `${note.title} ${note.content}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map((note) => <li key={`company-${note.id}`}><article className="px-2 py-2"><h2 className="text-sm font-medium">{note.title}</h2><span className="text-xs text-foreground-500">{T.company}</span><p className="mt-1 line-clamp-2 text-xs text-foreground-600">{note.content}</p></article></li>)}
            </ul>
            {entries.length === 0 && companies.length === 0 && <p className="py-5 text-sm text-foreground-500">{T.empty}</p>}
          </section>
          <section className={panel}>
            {selected ? <><div><h2 className="text-base font-semibold">{selected.title}</h2><p className="text-xs text-foreground-500">{formatLabel(T.versionNumber, { number: selected.versionNo })}</p>{myNoteIds.has(selected.noteId) && <Link className="mt-2 inline-block text-sm text-primary-700 underline" to={`/notes?note=${selected.noteId}`}>{T.openOriginal}</Link>}</div><article className="whitespace-pre-wrap text-sm leading-6">{selected.content}</article><details><summary className="cursor-pointer text-sm font-medium">{T.history}</summary><ol className="mt-2 space-y-2">{versions.map((version) => <li key={version.versionId} className="rounded bg-background-100 p-2"><strong>{formatLabel(T.versionNumber, { number: version.versionNo })} · {version.title}</strong><p className="whitespace-pre-wrap text-xs">{version.content}</p></li>)}</ol></details></> : <p className="py-10 text-center text-sm text-foreground-500">{T.empty}</p>}
          </section>
        </div>}
      </>}

      {tab === "mine" && <section className={panel}>
        {loading ? <p role="status">{T.loading}</p> : mine.length === 0 ? <p className="py-6 text-center text-sm text-foreground-500">{T.empty}</p> : <ul className="divide-y divide-background-200">{mine.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span className="text-sm">{formatLabel(T.noteId, { id: item.noteId })}</span><div className="text-right"><strong className="text-sm">{statusLabel(item.status)}</strong>{item.changedAfterApproval && <p className="text-xs text-amber-700">{T.changed}</p>}{item.rejectReason && <p className="text-xs text-rose-700">{item.rejectReason}</p>}</div></li>)}</ul>}
      </section>}

      {tab === "review" && isAdmin && <section className={panel}>
        {loading ? <p role="status">{T.loading}</p> : reviews.length === 0 ? <p className="py-6 text-center text-sm text-foreground-500">{T.empty}</p> : <ul className="divide-y divide-background-200">{reviews.map((item) => <li key={item.id} className="space-y-2 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm">{formatLabel(T.requester, { id: item.requesterUserId })} · {statusLabel(item.status)} · {formatLabel(T.noteId, { id: item.noteId })}</span>{item.changedAfterApproval && <span className="text-xs text-amber-700">{T.changed}</span>}</div><button className="btn-outline" type="button" onClick={async () => { const result = await getRegistrationSourceNote(item.id); if (result.ok === true) setReviewSources((current) => ({ ...current, [item.id]: result.data })); else setError(T.failed); }}>{T.viewSource}</button>{reviewSources[item.id] && <article className="rounded border border-background-300 p-3"><h3 className="mb-2 font-semibold">{reviewSources[item.id].title}</h3><p className="whitespace-pre-wrap text-sm">{reviewSources[item.id].content}</p></article>}{item.status === "PENDING" && <div className="flex flex-wrap gap-2"><button className="btn-primary" type="button" onClick={async () => { if (await run(() => approveRegistration(item.id), T.approvedNotice)) await loadReviews(); }}>{T.approve}</button><input className="field min-w-52 flex-1" aria-label={T.reason} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={T.reason} /><button className="btn-outline" type="button" disabled={!reason.trim()} onClick={async () => { if (await run(() => rejectRegistration(item.id, reason.trim()), T.rejectedNotice)) { setReason(""); await loadReviews(); } }}>{T.reject}</button></div>}{item.status === "APPROVED" && <button className="btn-outline" type="button" onClick={async () => { if (await run(() => revokeRegistration(item.id), T.revokedNotice)) await loadReviews(); }}>{T.revoke}</button>}{item.rejectReason && <p className="text-xs text-rose-700">{item.rejectReason}</p>}</li>)}</ul>}
      </section>}

      {tab === "company" && <section className={panel}>
        {isAdmin && <><p className="text-xs text-foreground-500">{T.companyNoteNotice}</p><button className="btn-primary self-start" type="button" onClick={() => setForm({ title: "", content: "" })}>{T.companyCreate}</button></>}
        {loading ? <p role="status">{T.loading}</p> : companies.length === 0 ? <p className="py-6 text-center text-sm text-foreground-500">{T.empty}</p> : <ul className="divide-y divide-background-200">{companies.map((note) => <li key={note.id} className="flex items-start justify-between gap-3 py-3"><div><h2 className="font-medium">{note.title}</h2><p className="whitespace-pre-wrap text-sm text-foreground-600">{note.content}</p></div>{isAdmin && <div className="flex shrink-0 gap-2"><button className="btn-outline" type="button" onClick={() => editCompany(note)}>{T.edit}</button><button className="btn-outline" type="button" onClick={async () => { if (window.confirm(T.confirmDelete) && await run(() => deleteCompanyNote(note.id))) await loadCompany(); }}>{T.delete}</button></div>}</li>)}</ul>}
      </section>}

      {form && isAdmin && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-foreground-950/35 p-5"><form className="card mt-10 w-full max-w-2xl space-y-3 p-5" onSubmit={async (event) => { event.preventDefault(); if (await run(() => saveCompanyNote(form), T.saved)) { setForm(null); await loadCompany(); } }}><h2 className="font-semibold">{form.id ? T.edit : T.companyCreate}</h2><label className="block space-y-1 text-xs">{T.titleLabel}<input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label><label className="block space-y-1 text-xs">{T.contentLabel}<textarea className={`${input} min-h-56`} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required /></label><div className="flex justify-end gap-2"><button className="btn-outline" type="button" onClick={() => setForm(null)}>{T.cancel}</button><button className="btn-primary" type="submit">{T.save}</button></div></form></div>}
    </div>
  );
}
