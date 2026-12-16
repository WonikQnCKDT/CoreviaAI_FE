import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import RiskDashboard from "@/features/risk/components/RiskDashboard";
import { isProjectPm } from "@/utils/permission";
import { referenceToday } from "@/utils/date";

/**
 * AI 리스크 분석(Confluence 10·10-1, SCRUM-89, FR-AIR-01·03·04·06~09). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API(mocks/demoApi/riskScore.ts)가 같은 경로로 답한다.
 */
export default function RiskPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <RiskDashboard key={serverId} projectId={serverId} isPm={isProjectPm(project, currentUser.id)} today={referenceToday(mode)} />;
}
