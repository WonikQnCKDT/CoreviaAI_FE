import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import ServerMeetingsView from "@/features/meeting/components/ServerMeetingsView";
import { projectNumberOf } from "@/features/project/utils/projectRef";

/**
 * 회의록(FR-DOC-01·02·03, 08. 회의록 API). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API 번호로 데모 API가 08 명세 형식으로 답하고,
 * 서버에 아직 없는 액션아이템 → 업무·지식 허브 저장도 docs/backend-requests.md 14-3 제안 형식으로 답한다.
 */
export default function MeetingsPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <ServerMeetingsView key={serverId} project={{ ...project, serverId }} />;
}
