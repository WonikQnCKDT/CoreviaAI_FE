import { Link } from "react-router-dom";
import ProjectCompletionAction from "@/features/project/components/ProjectCompletionAction";
import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: number;
  routeProjectId: string;
  /** 완료되지 않은 말단 업무 수 */
  openCount: number;
  /** 화면에 보이는 프로젝트 진척률(0~100) */
  progress: number;
  onChanged: () => void;
}

/**
 * 개요의 프로젝트 완료 안내(SCRUM-133). PM에게만, 완료되지 않은 프로젝트에서 보인다(부르는 쪽이 판단).
 * - 말단 업무가 모두 완료: 완료 버튼
 * - 진척률은 100%인데 완료 상태가 아닌 업무가 남음: 남은 수와 WBS 링크(진척률만 100%로 두고 상태를 안 바꾼 경우)
 * - 그 밖에는 보이지 않는다
 */
export default function OverviewCompletion({ projectId, routeProjectId, openCount, progress, onChanged }: Props) {
  if (openCount > 0 && progress < 100) return null;
  const ready = openCount === 0;
  return (
    <section
      className={`card flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${ready ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/60"}`}
      aria-label={T.sectionTitle}
    >
      <p className="flex items-center gap-2 text-[12.5px] text-foreground-800">
        <i className={ready ? "ri-flag-fill text-emerald-600" : "ri-error-warning-line text-amber-600"} aria-hidden="true" />
        {ready ? T.bannerReady : formatLabel(T.bannerOpenTasks, { count: openCount })}
      </p>
      {ready ? (
        <ProjectCompletionAction projectId={projectId} routeProjectId={routeProjectId} action="complete" onChanged={onChanged} />
      ) : (
        <Link to={`/projects/${routeProjectId}/wbs`} className="btn-outline whitespace-nowrap">
          {T.openWbs}
        </Link>
      )}
    </section>
  );
}
