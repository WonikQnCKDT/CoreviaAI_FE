import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import MeetingNotesView from "@/features/meeting/components/MeetingNotesView";
import { projectNumberOf } from "@/features/project/utils/projectRef";

/**
 * 회의록 탭(SCRUM-191: 회의록은 노트 문서로 작성한다). 이 프로젝트에 공유된 '회의록' 태그 노트를 보인다.
 * 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정). 예전 ?meeting= 링크는 첫 회의록 노트로 연다.
 */
export default function MeetingsPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <MeetingNotesView key={serverId} projectId={serverId} />;
}
