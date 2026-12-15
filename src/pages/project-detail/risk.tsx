import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import ServerRiskView from "@/features/risk/components/ServerRiskView";
import { isProjectPm } from "@/utils/permission";

/**
 * AI 리스크(FR-AIR-01·03·06~09, ERD 10). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * api 모드는 지연 감지·인력 편중을 서버에서 조회한다. 대응 제안은 후속 API 범위다.
 */
export default function RiskPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <ServerRiskView key={serverId} projectId={serverId} viewerIsPm={isProjectPm(project, currentUser.id)} riskApiSupported responsesSupported={mode !== "api"} />;
}
