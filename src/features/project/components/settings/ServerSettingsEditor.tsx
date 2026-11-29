import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  fetchCreationOptions,
  fetchProjectDetail,
  fetchProjectPhases,
  updateProjectSettings,
  type CreationOptions,
  type ProjectActor,
  type ProjectFeature,
  type ProjectSettingsInput,
  type ServerProjectDetail,
  type ServerProjectPhase,
} from "@/features/project/api/projectApi";
import type { MethodKey, Visibility } from "@/types";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { actorLabel } from "@/features/project/utils/memberRules";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";
import { FEATURE_LABEL, METHOD_LABEL, VISIBILITY_LABEL } from "@/features/project/utils/settingRules";
import type { ApiFailure } from "@/shared/api/client";
import { buildSettingsInput, draftFrom, type SettingsDraft } from "@/features/project/utils/settingsDraft";

/** 서버 프로젝트 설정 편집 (FR-PRJ-14). PM만 저장할 수 있고, 저장은 바뀐 구역만 보낸다. 입력 규칙은 settingsDraft.ts. */

/** 게이트 승인자 후보(PM 제외 멤버). 화면 프로젝트의 멤버에서 만든다(멤버 목록은 멤버 패널이 받는다). */
export interface GateCandidate {
  userId: number;
  name: string;
}

interface ServerSettingsEditorProps {
  projectId: number;
  /** PM인 경우 true. 아니면 같은 내용을 읽기 전용으로 보여 준다. */
  editable: boolean;
  gateCandidates: GateCandidate[];
  /** 저장이 성공하면 화면 프로젝트(PM·액터 표시)와 이력을 다시 맞추라고 알린다. */
  onSaved: () => void;
}

interface LoadedSettings {
  detail: ServerProjectDetail;
  phases: ServerProjectPhase[];
  options: CreationOptions;
}

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; data: LoadedSettings };

type Notice = { tone: "ok" | "error"; text: string } | null;

const VISIBILITY_OPTIONS: Visibility[] = ["company", "department", "members"];

const ServerSettingsEditor = function ({ projectId, editable, gateCandidates, onSaved }: ServerSettingsEditorProps) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const titleId = useId();

  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    const signal = controller.signal;
    const [detail, phases, options] = await Promise.all([
      fetchProjectDetail({ projectId, signal }),
      fetchProjectPhases({ projectId, signal }),
      fetchCreationOptions({ signal }),
    ]);
    if (signal.aborted) return;
    const fail = (failure: ApiFailure) => setState({ phase: "error", message: interpretSettingsFailure(failure).message });
    if (detail.ok === false) return fail(detail.failure);
    if (phases.ok === false) return fail(phases.failure);
    if (options.ok === false) return fail(options.failure);
    const data = { detail: detail.data, phases: phases.data, options: options.data };
    setState({ phase: "ready", data });
    setDraft(draftFrom(data));
  }, [projectId]);

  useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load]);

  if (state.phase === "loading") {
    return (
      <section className="card px-4 py-6 text-center text-[12px] text-foreground-500" role="status">
        {PROJECT_SETTINGS_EDIT_TEXT.loading}
      </section>
    );
  }

  if (state.phase === "error") {
    return (
      <section className="card px-4 py-6 text-center" role="alert">
        <p className="text-[12px] text-foreground-800">{PROJECT_SETTINGS_EDIT_TEXT.loadFailed}</p>
        <p className="mt-1 text-[11px] text-foreground-600">{state.message}</p>
        <button type="button" className="btn-outline mt-3" onClick={() => void load()}>
          {PROJECT_SETTINGS_EDIT_TEXT.retry}
        </button>
      </section>
    );
  }

  const { detail, phases, options } = state.data;
  const current = draft ?? draftFrom(state.data);
  const hasPhases = phases.length > 0;
  const departmentOption = options.departmentTypes.find(({ value }) => value === detail.departmentType);
  const actorOptions = (departmentOption?.actors ?? []).filter(({ enabled }) => enabled);
  const methodOptions = options.methodologies.filter(({ enabled, value }) => enabled || value === detail.methodology);
  const update = (patch: Partial<SettingsDraft>) => {
    setDraft({ ...current, ...patch });
    setNotice(null);
  };
  const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  const save = async () => {
    if (!editable || saving) return;
    if (current.startDate && current.endDate && current.startDate > current.endDate) {
      setNotice({ tone: "error", text: PROJECT_SETTINGS_EDIT_TEXT.startAfterEnd });
      return;
    }
    const input = buildSettingsInput({ detail, phases, draft: current });
    if (input === null) {
      setNotice({ tone: "error", text: PROJECT_SETTINGS_EDIT_TEXT.noChange });
      return;
    }
    setSaving(true);
    setNotice(null);
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    const result = await updateProjectSettings({ projectId, input, signal: controller.signal });
    setSaving(false);
    if (controller.signal.aborted) return;
    if (result.ok === false) {
      const view = interpretSettingsFailure(result.failure);
      setNotice({ tone: "error", text: view.message });
      if (view.stale) void load();
      return;
    }
    setNotice({ tone: "ok", text: PROJECT_SETTINGS_EDIT_TEXT.saved });
    onSaved();
    void load();
  };

  const disabled = !editable || saving;

  return (
    <section className="card overflow-hidden" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-background-200 px-4 py-3">
        <h4 id={titleId} className="text-[13px] font-semibold text-foreground-950">
          {PROJECT_SETTINGS_EDIT_TEXT.title}
        </h4>
        {!editable && <span className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.readOnlyNote}</span>}
      </div>

      <div className="grid grid-cols-1 gap-4 px-4 py-4 xl:grid-cols-2">
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_EDIT_TEXT.basicInfoTitle}</legend>
          <label className="block text-[11px] text-foreground-700">
            {PROJECT_SETTINGS_EDIT_TEXT.startDate}
            <input type="date" className="field mt-1 text-[12px]" value={current.startDate} onChange={(e) => update({ startDate: e.target.value })} />
          </label>
          <label className="block text-[11px] text-foreground-700">
            {PROJECT_SETTINGS_EDIT_TEXT.endDate}
            <input type="date" className="field mt-1 text-[12px]" value={current.endDate} onChange={(e) => update({ endDate: e.target.value })} />
          </label>
          <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.periodOptional}</p>
          <label className="block text-[11px] text-foreground-700">
            {PROJECT_SETTINGS_EDIT_TEXT.visibility}
            <select className="field mt-1 text-[12px]" value={current.visibility} onChange={(e) => update({ visibility: e.target.value as Visibility })}>
              {VISIBILITY_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {VISIBILITY_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_EDIT_TEXT.methodologyTitle}</legend>
          <select
            className="field text-[12px]"
            aria-label={PROJECT_SETTINGS_EDIT_TEXT.methodologyTitle}
            value={current.methodology}
            onChange={(e) => update({ methodology: e.target.value as MethodKey })}
          >
            {methodOptions.map(({ value, enabled }) => (
              <option key={value} value={value} disabled={!enabled}>
                {METHOD_LABEL[value]}
                {enabled ? "" : ` (${PROJECT_SETTINGS_EDIT_TEXT.methodologyUnavailable})`}
              </option>
            ))}
          </select>
          <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.methodologyNote}</p>
        </fieldset>

        <fieldset className="space-y-1.5" disabled={disabled}>
          <legend className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_EDIT_TEXT.actorsTitle}</legend>
          {actorOptions.map(({ value, required }) => {
            const locked = required || value === "pm";
            return (
              <label key={value} className="flex items-center gap-2 text-[12px] text-foreground-800">
                <input
                  type="checkbox"
                  checked={current.actors.includes(value)}
                  disabled={locked}
                  onChange={() => update({ actors: toggle(current.actors, value) })}
                />
                {actorLabel(value)}
                {locked && <span className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.actorRequired}</span>}
              </label>
            );
          })}
        </fieldset>

        <fieldset className="space-y-1.5" disabled={disabled}>
          <legend className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_EDIT_TEXT.featuresTitle}</legend>
          {options.features.map(({ value, enabled, requiresPhases }) => {
            const checked = current.features.includes(value);
            const needsPhases = requiresPhases && !hasPhases;
            // 이미 켜 둔 모듈은 끌 수 있게 두고, 켤 수 없는 모듈만 막는다(서버도 끄는 것은 막지 않는다)
            const blocked = !enabled || needsPhases;
            const reason = needsPhases ? PROJECT_SETTINGS_EDIT_TEXT.featureNeedsPhases : "";
            return (
              <label key={value} className="flex items-center gap-2 text-[12px] text-foreground-800">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={blocked && !checked}
                  onChange={() => update({ features: toggle(current.features, value) })}
                />
                {FEATURE_LABEL[value]}
                {reason && <span className="text-[10.5px] text-foreground-500">{reason}</span>}
              </label>
            );
          })}
          <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.featureRemoveNote}</p>
        </fieldset>

        <fieldset className="space-y-2 xl:col-span-2" disabled={disabled || !hasPhases}>
          <legend className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_EDIT_TEXT.gateTitle}</legend>
          {hasPhases ? (
            <>
              <select
                className="field text-[12px]"
                aria-label={PROJECT_SETTINGS_EDIT_TEXT.gateTitle}
                value={current.gateUserId}
                onChange={(e) => update({ gateUserId: e.target.value })}
              >
                <option value="">{PROJECT_SETTINGS_EDIT_TEXT.gateNone}</option>
                {gateCandidates.map(({ userId, name }) => (
                  <option key={userId} value={String(userId)}>
                    {name}
                  </option>
                ))}
              </select>
              <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.gateHint}</p>
            </>
          ) : (
            <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_EDIT_TEXT.gateNoPhases}</p>
          )}
        </fieldset>
      </div>

      {notice && (
        <p role="status" className={`mx-4 mb-3 rounded-md border px-2.5 py-2 text-[11px] leading-4 ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
          {notice.text}
        </p>
      )}

      {editable && (
        <div className="flex justify-end border-t border-background-200 px-4 py-3">
          <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void save()} disabled={saving}>
            {saving ? PROJECT_SETTINGS_EDIT_TEXT.saving : PROJECT_SETTINGS_EDIT_TEXT.save}
          </button>
        </div>
      )}
    </section>
  );
};

export default ServerSettingsEditor;
