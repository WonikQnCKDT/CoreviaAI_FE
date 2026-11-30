import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchCreationOptions,
  fetchProjectDetail,
  fetchProjectPhases,
  updateProjectSettings,
  type CreationOptions,
  type ProjectFeature,
  type ServerProjectDetail,
} from "@/features/project/api/projectApi";
import ProjectFeaturesCard, { type FeaturesNotice } from "@/features/project/components/settings/ProjectFeaturesCard";
import { TOGGLEABLE_FEATURES } from "@/features/project/utils/projectFeatures";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; detail: ServerProjectDetail; hasPhases: boolean; options: CreationOptions };

interface ServerFeaturesCardProps {
  projectId: number;
  /** PM만 바꾼다(서버도 PM이 아니면 403) */
  editable: boolean;
  /** 다른 설정이 바뀌면(version이 오르면) 다시 받는다 */
  refreshKey: number;
  /** 저장했으면 프로젝트 상세를 다시 받아 상단 메뉴에 반영한다 */
  onSaved: () => void;
}

/**
 * api 모드 사용 기능 카드. 칸을 누르면 바로 PATCH /api/projects/{id}/settings 로 기능 목록만 보낸다(03 프로젝트 설정, version 필수).
 * 켤 수 없는 기능(생성 선택지에서 꺼짐, 단계가 필요한데 단계 없음)은 막고 이유를 보인다. 409·404·403이면 다시 받는다.
 */
const ServerFeaturesCard = function ({ projectId, editable, refreshKey, onSaved }: ServerFeaturesCardProps) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<FeaturesNotice>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const [detail, phases, options] = await Promise.all([
      fetchProjectDetail({ projectId, signal }),
      fetchProjectPhases({ projectId, signal }),
      fetchCreationOptions({ signal }),
    ]);
    if (signal.aborted) return;
    const failed = [detail, phases, options].find((result) => result.ok === false);
    if (failed && failed.ok === false) {
      setState({ phase: "error", message: interpretSettingsFailure(failed.failure).message });
      return;
    }
    if (detail.ok && phases.ok && options.ok) setState({ phase: "ready", detail: detail.data, hasPhases: phases.data.length > 0, options: options.data });
  }, [projectId]);

  useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load, refreshKey]);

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

  const { detail, hasPhases, options } = state;
  const blocked: Partial<Record<ProjectFeature, string>> = {};
  TOGGLEABLE_FEATURES.forEach(({ key }) => {
    const option = options.features.find(({ value }) => value === key);
    if (!option || !option.enabled) blocked[key] = DEMO_FEATURES_TEXT.unavailable;
    else if (option.requiresPhases && !hasPhases) blocked[key] = PROJECT_SETTINGS_EDIT_TEXT.featureNeedsPhases;
  });

  const save = async (features: ProjectFeature[]) => {
    if (!editable || saving) return;
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setSaving(true);
    setNotice(null);
    const result = await updateProjectSettings({ projectId, input: { version: detail.version, features }, signal: controller.signal });
    if (controller.signal.aborted) return;
    setSaving(false);
    if (result.ok === false) {
      const view = interpretSettingsFailure(result.failure);
      setNotice({ tone: "error", text: view.message });
      if (view.stale) void load();
      return;
    }
    setState({ ...state, detail: result.data });
    setNotice({ tone: "ok", text: DEMO_FEATURES_TEXT.saved });
    onSaved();
  };

  return (
    <ProjectFeaturesCard
      selected={detail.features.filter((feature) => feature !== "git")}
      editable={editable}
      busy={saving}
      blocked={blocked}
      notice={notice}
      // 준비 중이라 카드에 없는 기능(Git)이 켜져 있었다면 그대로 둔다(빼고 보내면 꺼진다)
      onChange={(features) => void save(detail.features.includes("git") ? [...features, "git"] : features)}
    />
  );
};

export default ServerFeaturesCard;
