import { useCallback, useEffect, useRef, useState } from "react";
import { fetchSecurityLogs, type SecurityLog } from "@/features/admin/api/adminSecurityLogApi";
import { ADMIN_ADMINAUDIT_TEXT as T } from "@/features/admin/i18n/literal/adminAudit";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

export default function ServerSecurityLogsPanel() {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [cursor, setCursor] = useState<string | null>(null); const [hasNext, setHasNext] = useState(false);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [userId, setUserId] = useState(""); const [type, setType] = useState("");
  const [loading, setLoading] = useState(true); const [error, setError] = useState(false);
  const requestGeneration = useRef(0);
  const load = useCallback((signal?: AbortSignal) => {
    requestGeneration.current += 1;
    setLoading(true); setError(false);
    void fetchSecurityLogs({ from, to, userId, type }, signal).then((result) => {
      if (result.ok) { setLogs(result.data.items); setCursor(result.data.nextCursor); setHasNext(result.data.hasNext); } else setError(true);
    }).catch(() => setError(true)).finally(() => setLoading(false));
  }, [from, to, userId, type]);
  const loadNext = () => {
    if (!cursor) return;
    const generation = requestGeneration.current;
    setLoading(true); setError(false);
    void fetchSecurityLogs({ from, to, userId, type, cursor }, undefined).then((result) => {
      if (generation !== requestGeneration.current) return;
      if (result.ok) { setLogs((current) => [...current, ...result.data.items]); setCursor(result.data.nextCursor); setHasNext(result.data.hasNext); } else setError(true);
    }).catch(() => { if (generation === requestGeneration.current) setError(true); })
      .finally(() => { if (generation === requestGeneration.current) setLoading(false); });
  };
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  return <section className="card overflow-hidden">
    <form className="flex flex-wrap items-end gap-2 border-b border-background-200 px-4 py-3" onSubmit={(e) => { e.preventDefault(); load(); }}>
      <label className="text-xs">{T.sijakil}<input type="date" className="field ml-2" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label className="text-xs">{T.jongryoil}<input type="date" className="field ml-2" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <label className="text-xs">{T.sayongja}<input inputMode="numeric" aria-label={T.sayongja} className="field ml-2 w-28" value={userId} onChange={(e) => setUserId(e.target.value.replace(/\D/g, ""))} /></label>
      <label className="text-xs">{T.yuhyeong}<input className="field ml-2 w-36" value={type} onChange={(e) => setType(e.target.value)} /></label>
      <button className="btn-outline" type="submit">{T.search}</button>
      <button className="btn-outline" type="button" disabled={!hasNext || loading} onClick={loadNext}>{ADMIN_TEXT.loadMore}</button>
      <span className="ml-auto text-xs text-foreground-500">{T.ilkgiJeonyong}</span>
    </form>
    {loading ? <p role="status" className="p-8 text-center">{ADMIN_TEXT.loading}</p> : error ? <div role="alert" className="p-8 text-center"><p>{ADMIN_TEXT.loadUsersFailed}</p><button className="btn-outline mt-2" onClick={() => load()}>{BUTTON_TEXT.retry}</button></div> : logs.length === 0 ? <p className="p-8 text-center text-sm">{T.jogeoneMatneunRogeugaEopsseupnida}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th>{T.ilsi}</th><th>{T.sayongja}</th><th>{T.yuhyeong}</th><th>{T.sangse}</th><th>{T.ipAddress}</th></tr></thead><tbody>{logs.map((log) => <tr key={`${log.source}-${log.id}`}><td>{new Date(log.occurredAt).toLocaleString()}</td><td>{log.userId ?? T.unknownUser}</td><td>{log.eventType}</td><td>{log.summary ?? T.noSummary}</td><td>{log.ipAddress ?? T.noSummary}</td></tr>)}</tbody></table></div>}
  </section>;
}
