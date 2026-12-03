import { useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import ServerProjectFilesView from "@/features/file/components/ServerProjectFilesView";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";

/** 프로젝트 파일(FR-DOC-09, 08 프로젝트 파일 API, SCRUM-181). 데모·api 모드가 같은 화면을 쓴다. */
export default function ProjectFilesPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (serverId === undefined) return null;
  // 계정이 바뀌면 볼 수 있는 범위가 달라지므로 새로 불러온다
  return <ServerProjectFilesView key={`${serverId}-${currentUser.id}`} projectId={serverId} />;
}
