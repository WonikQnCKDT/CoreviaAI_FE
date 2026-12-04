import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchCreationOptions,
  fetchProjectDetail,
  fetchProjectPhases,
  updateProjectSettings,
  type ProjectFeature,
  type ServerProjectDetail,
} from "@/features/project/api/projectApi";
import ProjectFeaturesCard, { type FeaturesNotice } from "@/features/project/components/settings/ProjectFeaturesCard";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { blockedFeatures, toggledFeatures, type BlockedFeatures } from "@/features/project/utils/projectFeatures";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; detail: ServerProjectDetail; blocked: BlockedFeatures };

interface ServerFeaturesCardProps {
  projectId: number;
  /** PM이면 true. 아니면 같은 목록을 읽기 전용으로 보여 준다(서버도 PM이 아니면 403) */
  editable: boolean;
  /** 다른 설정이 바뀌면(version이 오르면) 다시 받는다 */
  refreshKey: number;
  /** 저장하면 프로젝트 상세를 다시 받아 상단 메뉴와 다른 설정 카드를 맞춘다 */
  onSaved: () => void;
}

/**
 * 사용 기능 카드(FR-PRJ-06·14). 칸을 누르면 바로 저장한다.
 * 서버는 기능 목록 전체를 받으며, 끈 기능의 데이터와 권한은 남긴다.
 */
const ServerFeaturesCard = function ({ projectId, editable, refreshKey, onSaved }: ServerFeaturesCardProps) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<FeaturesNotice>(null);
  const loadRef = useRef<AbortController | null>(null);
  const saveRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    loadRef.current?.abort();
    const controller = new AbortController();
    loadRef.current = controller;
    const { signal } = controller;
    // 켤 수 있는지는 바꿀 수 있는 사람에게만 필요하다
    const [detail, phases, options] = await Promise.all([
      fetchProjectDetail({ projectId, signal }),
      editable ? fetchProjectPhases({ projectId, signal }) : null,
      editable ? fetchCreationOptions({ signal }) : null,
    ]);
    if (signal.aborted) return;
    if (detail.ok === false) return setState({ phase: "error", message: interpretSettingsFailure(detail.failure).message });
    if (phases?.ok === false) return setState({ phase: "error", message: interpretSettingsFailure(phases.failure).message });
    if (options?.ok === false) return setState({ phase: "error", message: interpretSettingsFailure(options.failure).message });
    setState({
      phase: "ready",
      detail: detail.data,
      blocked: phases && options ? blockedFeatures({ options: options.data.features, hasPhases: phases.data.length > 0 }) : {},
    });
  }, [projectId, editable]);

  useEffect(() => {
    void load();
    return () => loadRef.current?.abort();
  }, [load, refreshKey]);

  useEffect(() => () => saveRef.current?.abort(), []);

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

  const { detail, blocked } = state;

  const toggle = async (feature: ProjectFeature) => {
    if (!editable || saving) return;
    setSaving(true);
    setNotice(null);
    const controller = new AbortController();
    saveRef.current = controller;
    const features = toggledFeatures({ current: detail.features, feature, blocked });
    const result = await updateProjectSettings({ projectId, input: { version: detail.version, features }, signal: controller.signal });
    if (controller.signal.aborted) return;
    setSaving(false);
    if (result.ok === false) {
      const view = interpretSettingsFailure(result.failure);
      setNotice({ tone: "error", text: view.message });
      if (view.stale) void load();
      return;
    }
    // 저장 전에 시작한 조회가 늦게 와서 옛 값으로 덮지 않게 한다
    loadRef.current?.abort();
    setState({ phase: "ready", detail: result.data, blocked });
    setNotice({ tone: "ok", text: DEMO_FEATURES_TEXT.saved });
    onSaved();
  };

  return (
    <ProjectFeaturesCard
      selected={detail.features}
      editable={editable}
      busy={saving}
      blocked={blocked}
      notice={notice}
      onToggle={(feature) => void toggle(feature)}
    />
  );
};

export default ServerFeaturesCard;
