import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import { fetchAllProjects, fetchProjectDetail, type ProjectFeature } from "@/features/project/api/projectApi";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";
import { canViewProject, hasProjectRole } from "@/utils/permission";

export interface TemplateProject {
  /** API 프로젝트 번호 */
  id: number;
  name: string;
  /** PM이면 프로젝트 템플릿을 만들고 고칠 수 있다(서버가 다시 판정한다. 화면은 버튼만 숨긴다) */
  canManage: boolean;
}

export type TemplateProjectsState = { status: "idle" | "loading" } | { status: "failed" } | { status: "ready"; projects: TemplateProject[] };

/**
 * 프로젝트 템플릿을 고를 프로젝트 목록. enabled일 때만 받는다.
 * api 모드는 GET /api/projects(볼 수 있는 프로젝트만 내려온다)와 PM 목록, 데모 모드는 데모 저장소의 프로젝트와 같은 조회 범위(canViewProject)를 쓴다.
 */
export const useTemplateProjects = function (enabled: boolean, requiredFeature?: ProjectFeature): TemplateProjectsState {
  const { mode, account } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const [apiState, setApiState] = useState<TemplateProjectsState>({
    status: "idle",
  });
  const userId = account?.userId ?? null;

  useEffect(() => {
    if (!enabled || mode !== "api") return;
    const controller = new AbortController();
    setApiState({ status: "loading" });
    void fetchAllProjects({ signal: controller.signal }).then(async (result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        // 시스템 관리자는 프로젝트 API가 404다(볼 수 있는 프로젝트 없음)
        setApiState(result.failure.kind === "http" && result.failure.status === 404 ? { status: "ready", projects: [] } : { status: "failed" });
        return;
      }
      const candidates = result.data;
      const details = requiredFeature
        ? await Promise.all(candidates.map((project) => fetchProjectDetail({ projectId: project.id, signal: controller.signal })))
        : null;
      if (controller.signal.aborted) return;
      if (details?.some((detail) => detail.ok === false)) {
        setApiState({ status: "failed" });
        return;
      }
      setApiState({
        status: "ready",
        projects: candidates.flatMap((project, index) => {
          const detail = details?.[index];
          if (requiredFeature && (!detail || !detail.ok || !detail.data.features.includes(requiredFeature))) return [];
          return [{
            id: project.id,
            name: project.name,
            canManage: userId !== null && project.pms.some((pm) => pm.id === userId),
          }];
        }),
      });
    });
    return () => controller.abort();
  }, [enabled, mode, requiredFeature, userId]);

  const demoState = useMemo<TemplateProjectsState>(() => {
    if (mode === "api" || !enabled) return { status: "idle" };
    const visible = projects.filter(
      (project) => project.serverId === undefined && canViewProject(project, currentUser) && (!requiredFeature || project.features?.includes(requiredFeature)),
    );
    return {
      status: "ready",
      projects: visible.map((project) => ({
        id: toDemoNumber("project", project.id),
        name: project.name,
        canManage: project.pmId === currentUser.id || hasProjectRole(project, currentUser.id, ["pm"]),
      })),
    };
  }, [mode, enabled, projects, currentUser, requiredFeature]);

  return mode === "api" ? apiState : demoState;
};
