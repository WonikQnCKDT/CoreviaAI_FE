import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import ServerWbsDraft from "@/features/wbs/components/ServerWbsDraft";
import { projectNumberOf } from "@/features/project/utils/projectRef";

/**
 * AI WBS 초안(FR-PRJ-07, 04. WBS·일정 API). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API 번호로 데모 API가 04 명세 형식(초안 생성·승인 항목 반영)으로 답한다.
 */
export default function WbsDraftPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <ServerWbsDraft project={{ ...project, serverId }} />;
}
