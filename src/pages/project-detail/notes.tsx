import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { notesLink, projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";

/**
 * 예전 프로젝트 노트 주소(/projects/:id/notes)를 새 위치로 보낸다.
 * 회의록(?tab=meeting)은 협업 문서 › 회의록으로, 그 밖(노트·업무일지)은 노트 화면의 그 프로젝트 노트로 간다.
 * 업무일지는 프로젝트 화면에 보이지 않는다.
 */
export default function ProjectNotesRedirect() {
  const { projectId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const { mode } = useAuth();
  const { projects } = useDemoStore();

  if (searchParams.get("tab") === "meeting") {
    const meeting = searchParams.get("meeting");
    return <Navigate replace to={`/projects/${projectId}/collab/meetings${meeting ? `?meeting=${encodeURIComponent(meeting)}` : ""}`} />;
  }
  const project = projects.find((item) => item.id === projectId);
  // 화면 목록에 아직 없으면 주소의 숫자 번호(서버 프로젝트 ID)를 그대로 쓴다. 볼 수 있는지는 노트 화면·서버가 판정한다
  const number = project ? projectNumberOf(project, mode) : /^\d{1,9}$/.test(projectId) ? Number(projectId) : undefined;
  return <Navigate replace to={notesLink(number)} />;
}
