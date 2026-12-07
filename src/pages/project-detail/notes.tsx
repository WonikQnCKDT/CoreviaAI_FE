import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";

/**
 * 예전 프로젝트 노트 주소(/projects/:id/notes)를 새 위치로 보낸다.
 * 회의록(?tab=meeting)은 협업 문서 › 회의록으로, 그 밖(노트·업무일지)은 노트 화면으로 간다.
 * 업무일지는 프로젝트 화면에 보이지 않는다.
 */
export default function ProjectNotesRedirect() {
  const { projectId = "" } = useParams();
  const [searchParams] = useSearchParams();

  if (searchParams.get("tab") === "meeting") {
    const meeting = searchParams.get("meeting");
    return <Navigate replace to={`/projects/${projectId}/collab/meetings${meeting ? `?meeting=${encodeURIComponent(meeting)}` : ""}`} />;
  }
  return <Navigate replace to={PROJECT_NOTES_PATH} />;
}
