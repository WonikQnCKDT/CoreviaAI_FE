import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import { fetchActionPermissions, type ActionPermission } from "@/features/project/api/actionPermissionApi";
import { defaultActionPermissions } from "@/features/project/utils/actionPermissionDefaults";
import { actionScopesOf, type ActionScopes } from "@/features/project/utils/actionScopes";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";
import type { Project } from "@/types";
import { canContributeToProject } from "@/utils/permission";

export interface ActionAccess {
  /** 확인되기 전이거나 확인하지 못하면 비어 있다(아무것도 할 수 없음) */
  scopes: ActionScopes;
  failed: boolean;
  retry: () => void;
}

/**
 * 화면 저장소의 프로젝트(게시판·이슈·산출물·업무 상세)에서 내가 할 수 있는 행위.
 * 두 모드 모두 권한 표 API를 읽는다. 서버 번호가 없는 프로젝트는 읽을 표가 없어 명세 기본값을 쓴다.
 */
export const useActionScopes = function (project: Project | null | undefined): ActionAccess {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  const participant = canContributeToProject(project, currentUser);
  const projectNumber = project && participant ? projectNumberOf(project, mode) : undefined;
  const [permissions, setPermissions] = useState<ActionPermission[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((prev) => prev + 1), []);

  useEffect(() => {
    if (projectNumber === undefined) return undefined;
    const controller = new AbortController();
    fetchActionPermissions({ projectId: projectNumber, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) setPermissions(result.data);
      setFailed(!result.ok);
    });
    return () => {
      controller.abort();
      // 다른 프로젝트에 이전 프로젝트의 권한을 쓰지 않는다
      setPermissions(null);
      setFailed(false);
    };
  }, [projectNumber, attempt]);

  const scopes = useMemo(() => {
    if (!project || !participant) return {};
    const member = project.members.find(({ userId }) => userId === currentUser.id);
    if (!member) return {};
    return actionScopesOf({
      permissions: projectNumber === undefined ? defaultActionPermissions() : (permissions ?? []),
      actors: [member.role, ...(member.roles ?? [])],
      features: effectiveFeatures(project),
    });
  }, [project, participant, projectNumber, permissions, currentUser.id]);

  return { scopes, failed, retry };
};
