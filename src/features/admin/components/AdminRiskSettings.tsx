import { useState } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import type { RiskSettings } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ADMIN_ADMINRISKSETTINGS_TEXT } from "@/features/admin/i18n/literal/adminRiskSettings";
import { formatLabel } from "@/shared/i18n/store";
import { useAuth } from "@/features/auth/authContext";
import ServerOperationalRiskSettings from "@/features/admin/components/ServerOperationalRiskSettings";


function cloneSettings(settings: RiskSettings): RiskSettings {
  return {
    weights: { ...settings.weights },
    thresholds: { ...settings.thresholds },
    bottleneckWip: settings.bottleneckWip ?? 4,
    workloadShare: settings.workloadShare ?? 40,
  };
}

export default function AdminRiskSettings() {
  const { mode } = useAuth();
  if (mode === "api") return <ServerOperationalRiskSettings />;
  return <DemoAdminRiskSettings />;
}

function DemoAdminRiskSettings() {
  const { riskSettings, riskSettingHistory, updateRiskSettings, users } = useDemoStore();
  const [draft, setDraft] = useState<RiskSettings>(() => cloneSettings(riskSettings));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const weightTotal = draft.weights.schedule + draft.weights.bottleneck + draft.weights.workload + draft.weights.impact;

  const setWeight = (key: keyof RiskSettings["weights"], value: number) => {
    setDraft((prev) => ({ ...prev, weights: { ...prev.weights, [key]: Math.max(0, Math.min(100, value)) } }));
    setSaved("");
  };

  const handleSave = () => {
    setError("");
    setSaved("");
    if (weightTotal !== 100) {
      setError(formatLabel(ADMIN_ADMINRISKSETTINGS_TEXT.gajungchiHapgyegaP1IpnidaNeGaeGajungchiu, { p1: weightTotal }));
      return;
    }
    if (draft.thresholds.caution >= draft.thresholds.danger) {
      setError(ADMIN_ADMINRISKSETTINGS_TEXT.juuiGijunJeomsuneunWiheomGijunJeomsuboda);
      return;
    }
    if (draft.thresholds.danger > 100 || draft.thresholds.caution < 0) {
      setError(ADMIN_ADMINRISKSETTINGS_TEXT.deunggeupGijuneun0100SairoIpryeokhaeJuse);
      return;
    }
    if (!note.trim()) {
      setError(ADMIN_ADMINRISKSETTINGS_TEXT.byeongyeongSayureulIpryeokhaeJuseyoByeon);
      return;
    }
    updateRiskSettings({ ...draft, updatedBy: undefined, updatedAt: undefined }, note.trim());
    setSaved(ADMIN_ADMINRISKSETTINGS_TEXT.seoljeongeulJeojanghaessseupnidaDaeumRis);
    setNote("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.aiRiseukeuSeoljeong}</h3>
        </div>
        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-medium text-amber-800">
          {ADMIN_ADMINRISKSETTINGS_TEXT.demoSeoljeongModelSeontaekSayongryangGwa}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="border-b border-background-200 px-4 py-3">
            <h4 className="text-[13px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.riseukeuGajungchi}</h4>
            <p className="mt-0.5 text-[11px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.neYeongyeokuiHapi100GaDoeeoyaJeojanghalS}</p>
          </div>
          <div className="space-y-4 px-4 py-4">
            {(
              [
                { key: "schedule", label: ADMIN_ADMINRISKSETTINGS_TEXT.iljeongJiyeon, hint: ADMIN_ADMINRISKSETTINGS_TEXT.magamGyeonggwaYesangJongryoilChogwa },
                { key: "bottleneck", label: ADMIN_ADMINRISKSETTINGS_TEXT.byeongmok, hint: ADMIN_ADMINRISKSETTINGS_TEXT.seonhaengJiyeonWipHandoChogwa },
                { key: "workload", label: ADMIN_ADMINRISKSETTINGS_TEXT.inryeokPyeonjung, hint: ADMIN_ADMINRISKSETTINGS_TEXT.teukjeongDamdangjaEopmuJipjungdo },
                { key: "impact", label: ADMIN_ADMINRISKSETTINGS_TEXT.pageupHyogwa, hint: ADMIN_ADMINRISKSETTINGS_TEXT.huhaengJakeopMailseutonYeonghyangBeomwi },
              ] as const
            ).map((item) => (
              <div key={item.key}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[12.5px] font-medium text-foreground-900">{item.label}</p>
                    <p className="text-[10.5px] text-foreground-500">{item.hint}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="field w-[76px] text-right text-[12.5px]"
                      value={draft.weights[item.key]}
                      onChange={(event) => setWeight(item.key, Number(event.target.value))}
                    />
                    <span className="text-[11.5px] text-foreground-500">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="mt-2 w-full cursor-pointer accent-primary-600"
                  value={draft.weights[item.key]}
                  onChange={(event) => setWeight(item.key, Number(event.target.value))}
                />
              </div>
            ))}
            <div
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-[11.5px] ${
                weightTotal === 100
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <span>{ADMIN_ADMINRISKSETTINGS_TEXT.gajungchiHapgye}</span>
              <span className="font-semibold tabular-nums">{weightTotal}%</span>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="border-b border-background-200 px-4 py-3">
            <h4 className="text-[13px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.deunggeupGijun}</h4>
            <p className="mt-0.5 text-[11px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.m0100jeomGuganeulNanupnida}</p>
          </div>
          <div className="space-y-4 px-4 py-4">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINRISKSETTINGS_TEXT.juuiSijakJeomsu}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="field text-[12.5px]"
                  value={draft.thresholds.caution}
                  onChange={(event) => {
                    setDraft((prev) => ({ ...prev, thresholds: { ...prev.thresholds, caution: Number(event.target.value) } }));
                    setSaved("");
                  }}
                />
                <span className="text-[11.5px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.jeomIsang}</span>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINRISKSETTINGS_TEXT.wiheomSijakJeomsu}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="field text-[12.5px]"
                  value={draft.thresholds.danger}
                  onChange={(event) => {
                    setDraft((prev) => ({ ...prev, thresholds: { ...prev.thresholds, danger: Number(event.target.value) } }));
                    setSaved("");
                  }}
                />
                <span className="text-[11.5px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.jeomIsang}</span>
              </div>
            </div>
            <div className="rounded-lg border border-background-300 bg-background-100 px-3 py-2.5 text-[11px] leading-5 text-foreground-600">
              <p className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> 0 ~ {draft.thresholds.caution - 1}{ADMIN_ADMINRISKSETTINGS_TEXT.jeomJeongsang}</p>
              <p className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> {draft.thresholds.caution} ~ {draft.thresholds.danger - 1}{ADMIN_ADMINRISKSETTINGS_TEXT.jeomJuui}</p>
              <p className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> {draft.thresholds.danger} {ADMIN_ADMINRISKSETTINGS_TEXT.m100jeomWiheom}</p>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="border-b border-background-200 px-4 py-3">
            <h4 className="text-[13px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.byeongmokPyeonjungImgyegaps}</h4>
            <p className="mt-0.5 text-[11px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.chogwaSiRiseukeuGeungeowaDaeeungJeaneBan}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINRISKSETTINGS_TEXT.wipJinhaengEopmuByeongmokGijun}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  className="field text-[12.5px]"
                  value={draft.bottleneckWip}
                  onChange={(event) => setDraft({ ...draft, bottleneckWip: Number(event.target.value) })}
                />
                <span className="whitespace-nowrap text-[11.5px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.geonChogwa}</span>
              </div>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINRISKSETTINGS_TEXT.teukjeongDamdangjaPyeonjungGijun}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="field text-[12.5px]"
                  value={draft.workloadShare}
                  onChange={(event) => setDraft({ ...draft, workloadShare: Number(event.target.value) })}
                />
                <span className="whitespace-nowrap text-[11.5px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.chogwa}</span>
              </div>
            </div>
          </div>
          <div className="border-t border-background-200 px-4 py-3">
            <label className="mb-1 block text-[12px] font-medium text-foreground-800">{ADMIN_ADMINRISKSETTINGS_TEXT.byeongyeongSayu}<span className="text-rose-600">*</span></label>
            <textarea
              className="field min-h-[64px] text-[12.5px]"
              maxLength={200}
              placeholder={ADMIN_ADMINRISKSETTINGS_TEXT.ye11wolHoegoeseoIljeongJiyeonGajungchiSa}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            {error && (
              <p className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11.5px] text-rose-700">{error}</p>
            )}
            {saved && (
              <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11.5px] text-emerald-700">{saved}</p>
            )}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10.5px] leading-4 text-foreground-500">
                {ADMIN_ADMINRISKSETTINGS_TEXT.jeojangSiDaeumGyesanbuteoJeokyongdoemyeo}</p>
              <div className="flex gap-2">
                <button type="button" className="btn-outline" onClick={() => { setDraft(cloneSettings(riskSettings)); setNote(""); setError(""); setSaved(""); }}>
                  {BUTTON_TEXT.revert}
                </button>
                <button type="button" className="btn-primary" onClick={handleSave}>
                  {BUTTON_TEXT.saveSettings}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="border-b border-background-200 px-4 py-3">
            <h4 className="text-[13px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.hyeonjaeJeokyongSeoljeong}</h4>
            <p className="mt-0.5 text-[11px] text-foreground-500">
              {ADMIN_ADMINRISKSETTINGS_TEXT.choegeunByeongyeong}{riskSettings.updatedAt ? riskSettings.updatedAt.slice(0, 16).replace("T", " ") : ADMIN_ADMINRISKSETTINGS_TEXT.eopseum}
            </p>
          </div>
          <ul className="space-y-2 px-4 py-3 text-[11.5px] text-foreground-700">
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.iljeongJiyeon}</span><span className="font-medium">{riskSettings.weights.schedule}%</span></li>
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.byeongmok}</span><span className="font-medium">{riskSettings.weights.bottleneck}%</span></li>
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.inryeokPyeonjung}</span><span className="font-medium">{riskSettings.weights.workload}%</span></li>
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.pageupHyogwa}</span><span className="font-medium">{riskSettings.weights.impact}%</span></li>
            <li className="flex justify-between border-t border-background-200 pt-2"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.juuiGijun}</span><span className="font-medium">{riskSettings.thresholds.caution}{ADMIN_ADMINRISKSETTINGS_TEXT.jeom}</span></li>
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.wiheomGijun}</span><span className="font-medium">{riskSettings.thresholds.danger}{ADMIN_ADMINRISKSETTINGS_TEXT.jeom}</span></li>
            <li className="flex justify-between border-t border-background-200 pt-2"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.wipByeongmokGijun}</span><span className="font-medium">{riskSettings.bottleneckWip ?? 4}{ADMIN_ADMINRISKSETTINGS_TEXT.geon}</span></li>
            <li className="flex justify-between"><span>{ADMIN_ADMINRISKSETTINGS_TEXT.pyeonjungGijun}</span><span className="font-medium">{riskSettings.workloadShare ?? 40}%</span></li>
          </ul>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-background-200 px-4 py-3">
          <h4 className="text-[13px] font-semibold text-foreground-950">{ADMIN_ADMINRISKSETTINGS_TEXT.byeongyeongIryeok}</h4>
          <p className="mt-0.5 text-[11px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.seoljeongByeongyeongeunSayuwaHamkkeGirok}</p>
        </div>
        {riskSettingHistory.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{ADMIN_ADMINRISKSETTINGS_TEXT.ajikByeongyeongIryeokiEopsseupnidaWieseo}</p>
        ) : (
          <ul className="divide-y divide-background-200">
            {riskSettingHistory.map((entry) => (
              <li key={entry.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] font-medium text-foreground-900">{entry.note}</p>
                  <p className="text-[10.5px] text-foreground-500">
                    {users.find((u) => u.id === entry.changedBy)?.name || entry.changedBy} · {entry.changedAt.slice(0, 16).replace("T", " ")}
                  </p>
                </div>
                <div className="mt-1.5 grid grid-cols-1 gap-1.5 text-[11px] leading-5 sm:grid-cols-2">
                  <p className="rounded border border-background-200 bg-background-100 px-2 py-1.5 text-foreground-600">
                    {ADMIN_ADMINRISKSETTINGS_TEXT.byeongyeongJeon}{entry.before}
                  </p>
                  <p className="rounded border border-primary-200 bg-primary-50 px-2 py-1.5 text-primary-800">
                    {ADMIN_ADMINRISKSETTINGS_TEXT.byeongyeongHu}{entry.after}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
