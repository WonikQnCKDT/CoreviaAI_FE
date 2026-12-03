import { useAuth } from "@/features/auth/authContext";
import { useViewerUserId } from "@/features/auth/hooks/useViewerUserId";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";
import { isExecutive, isSystemAdmin } from "@/utils/permission";

/** 프로젝트 API 화면이 내 권한을 판정할 때 쓰는 값: 내 번호, 조회만 하는 시스템 역할인지, 켜진 기능(모르면 undefined) */
export const useViewerAccess = function (projectId: number) {
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const userId = useViewerUserId();
  const project = findProjectByNumber(projects, projectId, mode);
  return {
    userId,
    readOnly: isExecutive(currentUser) || isSystemAdmin(currentUser),
    features: project && effectiveFeatures(project),
  };
};
