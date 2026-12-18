import { useParams, useSearchParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import RiskDashboard, { type RiskFocus, type RiskTab } from "@/features/risk/components/RiskDashboard";
import { isProjectPm } from "@/utils/permission";
import { referenceToday } from "@/utils/date";

const TABS: RiskTab[] = ["summary", "delay", "overload", "impact"];
const positiveInt = (raw: string | null) => (raw && /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : undefined);

/** 주소의 ?tab=&taskId=&snapshotId=(내 업무 판정 배지에서 연다). 잘못된 값은 무시한다 */
const readFocus = (params: URLSearchParams): RiskFocus => {
  const tab = params.get("tab");
  return { tab: TABS.find((t) => t === tab), taskId: positiveInt(params.get("taskId")), snapshotId: positiveInt(params.get("snapshotId")) };
};

/**
 * AI 리스크 분석(Confluence 10·10-1, SCRUM-89, FR-AIR-01·03·04·06~09). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API(mocks/demoApi/riskScore.ts)가 같은 경로로 답한다.
 * 리스크 상세 열람은 공개 범위 안 내부 사용자(일반 사용자)다. 이 화면에 들어왔다면 프로젝트를 볼 수 있으므로 시스템 역할만 본다.
 */
export default function RiskPage() {
  const { projectId } = useParams();
  const [params] = useSearchParams();
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  const focus = readFocus(params);
  return (
    <RiskDashboard
      key={`${serverId}-${focus.snapshotId ?? ""}-${focus.taskId ?? ""}-${focus.tab ?? ""}`}
      projectId={serverId}
      isPm={isProjectPm(project, currentUser.id)}
      canViewDetail={currentUser.active && currentUser.systemRole === "user"}
      today={referenceToday(mode)}
      focus={focus}
    />
  );
}
