import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { projectNumberOf, userNumberOf } from "@/features/project/utils/projectRef";
import ProjectReports from "@/features/report/components/ProjectReports";
import { isProjectPm } from "@/utils/permission";
import { referenceToday } from "@/utils/date";

/**
 * 프로젝트 상세 > 보고서(Confluence 11·11-1, SCRUM-154, FR-RPT-01). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 리스크 상세 열람은 공개 범위 안 내부 사용자(일반 사용자)다. 이 화면에 들어왔다면 프로젝트를 볼 수 있으므로 시스템 역할만 본다.
 */
export default function ReportPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return (
    <ProjectReports
      key={serverId}
      project={project}
      projectId={serverId}
      me={userNumberOf(currentUser, mode)}
      isPm={isProjectPm(project, currentUser.id)}
      canViewRisk={currentUser.active && currentUser.systemRole === "user"}
      today={referenceToday(mode)}
    />
  );
}
