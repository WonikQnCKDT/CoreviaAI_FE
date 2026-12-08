import { useEffect, useState } from "react";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ADMIN_ADMINRISKSETTINGS_TEXT as T } from "@/features/admin/i18n/literal/adminRiskSettings";
import { getOperationalRiskSettings, getOperationalRiskSettingsHistory, updateOperationalRiskSettings, type OperationalRiskHistory, type OperationalRiskSettings } from "@/features/admin/api/operationalRiskSettingsApi";

const defaults: OperationalRiskSettings = { bottleneckWipThreshold: 4, workloadSharePercent: 40, inactiveProjectDays: 90, inactiveGraceDays: 30, updatedAt: null, updatedBy: null };

export default function ServerOperationalRiskSettings() {
  const [draft, setDraft] = useState(defaults);
  const [history, setHistory] = useState<OperationalRiskHistory[]>([]);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = async (signal?: AbortSignal) => {
    const [settings, rows] = await Promise.all([getOperationalRiskSettings(signal), getOperationalRiskSettingsHistory(signal)]);
    if (settings.ok) setDraft(settings.data);
    if (rows.ok) setHistory(rows.data);
    if (!settings.ok || !rows.ok) setMessage(T.operationalSettingsLoadFailed);
  };
  useEffect(() => { const controller = new AbortController(); void reload(controller.signal); return () => controller.abort(); }, []);

  const save = async () => {
    if (!reason.trim() || busy) return;
    setBusy(true); setMessage("");
    const { updatedAt: _updatedAt, updatedBy: _updatedBy, ...values } = draft;
    const result = await updateOperationalRiskSettings({ ...values, reason: reason.trim() });
    setBusy(false);
    if (!result.ok) { setMessage(T.operationalSettingsSaveFailed); return; }
    setDraft(result.data); setReason(""); setMessage(T.seoljeongeulJeojanghaessseupnidaDaeumRis);
    await reload();
  };

  return <section className="card space-y-4 p-4">
    <div><h4 className="text-[13px] font-semibold text-foreground-950">{T.byeongmokPyeonjungImgyegaps}</h4><p className="text-[11px] text-foreground-500">{T.currentOperationalValues}</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      {([ ["bottleneckWipThreshold", T.wipJinhaengEopmuByeongmokGijun, 1, 1000], ["workloadSharePercent", T.teukjeongDamdangjaPyeonjungGijun, 1, 100], ["inactiveProjectDays", T.inactiveProjectDays, 1, 3650], ["inactiveGraceDays", T.inactiveGraceDays, 0, 3650] ] as const).map(([key, label, min, max]) => <label key={key} className="space-y-1 text-[12px] font-medium text-foreground-800">{label}<input className="field w-full" type="number" min={min} max={max} value={draft[key]} onChange={(event) => setDraft((old) => ({ ...old, [key]: Number(event.target.value) }))} /></label>)}
    </div>
    <label className="block text-[12px] font-medium text-foreground-800">{T.byeongyeongSayu}<textarea className="field mt-1 min-h-16 w-full" maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
    {message && <p role="status" className="text-[12px] text-foreground-600">{message}</p>}
    <button type="button" className="btn-primary" disabled={busy || !reason.trim()} onClick={() => void save()}>{BUTTON_TEXT.saveSettings}</button>
    <div><h5 className="mb-2 text-[12px] font-semibold">{T.byeongyeongIryeok}</h5><ul className="divide-y divide-background-200">{history.map((row) => <li key={row.id} className="py-2 text-[11px]">{row.reason} · {row.changedAt.slice(0, 16).replace("T", " ")} · WIP {row.bottleneckWipThreshold}, {row.workloadSharePercent}%, {row.inactiveProjectDays}/{row.inactiveGraceDays}</li>)}</ul></div>
  </section>;
}
