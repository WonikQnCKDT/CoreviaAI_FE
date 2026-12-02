import { useCallback, useEffect, useRef, useState } from "react";
import { fetchProjectDetail, type ServerProjectDetail } from "@/features/project/api/projectApi";
import ProjectFeaturesCard from "@/features/project/components/settings/ProjectFeaturesCard";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";

type LoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; detail: ServerProjectDetail };

interface ServerFeaturesCardProps {
  projectId: number;
  /** 다른 설정이 바뀌면 상세를 다시 받아 표시만 맞춘다. 기능 목록은 생성 후 바뀌지 않는다 */
  refreshKey: number;
}

/**
 * 사용 기능 카드(FR-PRJ-06). 생성 때 저장된 기능만 보여 주고 바꾸지 않는다.
 * 다른 값으로 PATCH하면 서버가 409 PROJECT_FEATURES_IMMUTABLE로 거부하고 기존 데이터는 유지한다.
 */
const ServerFeaturesCard = function ({ projectId, refreshKey }: ServerFeaturesCardProps) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const detail = await fetchProjectDetail({ projectId, signal });
    if (signal.aborted) return;
    if (detail.ok === false) {
      setState({ phase: "error", message: interpretSettingsFailure(detail.failure).message });
      return;
    }
    setState({ phase: "ready", detail: detail.data });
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

  return <ProjectFeaturesCard selected={state.detail.features.filter((feature) => feature !== "git" && feature !== "calendar")} />;
};

export default ServerFeaturesCard;
