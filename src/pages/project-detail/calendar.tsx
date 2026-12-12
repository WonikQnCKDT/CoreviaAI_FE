import { useParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import ProjectCalendarView from "@/features/project/components/ProjectCalendarView";
import { PROJECT_CALENDAR_TEXT } from "@/features/project/i18n/ko";
import { useActionScopes } from "@/features/project/hooks/useActionScopes";
import { canDo } from "@/features/project/utils/actionScopes";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import WorkPlanTabs from "@/features/task/components/WorkPlanTabs";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

/**
 * 프로젝트 캘린더(FR-PRJ-06). 데모·api 모드가 같은 화면·같은 API를 쓴다(데모는 데모 API가 답한다).
 * api 모드에서 서버 번호가 없는 화면 전용 데모 프로젝트는 캘린더를 쓸 수 없다고 안내한다.
 */
export default function ProjectCalendarPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const access = useActionScopes(project);
  if (!project) return null;
  const serverId = projectNumberOf(project, mode);
  const today = mode === "api" ? kstToday() : TODAY;

  return (
    <div className="space-y-3">
      <WorkPlanTabs projectId={project.id} active="calendar" />
      {serverId === undefined ? (
        <EmptyState icon="ri-calendar-line" title={PROJECT_CALENDAR_TEXT.serverOnly} />
      ) : (
        <ProjectCalendarView key={serverId} projectId={serverId} today={today} canAdd={!project.archivedAt && canDo(access.scopes, "calendarEdit")} />
      )}
    </div>
  );
}
