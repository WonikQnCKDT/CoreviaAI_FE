import ProjectCompletionAction from "@/features/project/components/ProjectCompletionAction";
import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";

interface Props {
  projectId: number;
  routeProjectId: string;
  /** 이 사용자가 PM이고 경영진이 아니면 보인다(최종 판정은 서버) */
  canManage: boolean;
  /** 화면 프로젝트가 완료 상태인지. 완료면 '다시 진행'을 보인다 */
  completed: boolean;
  onChanged: () => void;
}

/** 프로젝트 완료·다시 진행 카드(SCRUM-133). 멤버·설정 맨 아래, 삭제 카드 위에 둔다 */
export default function ServerProjectCompleteCard({ projectId, routeProjectId, canManage, completed, onChanged }: Props) {
  if (!canManage) return null;
  return (
    <section className="card px-4 py-4" aria-label={T.sectionTitle}>
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-900">
        <i className="ri-flag-line" aria-hidden="true" />
        {T.sectionTitle}
      </h4>
      <p className="mt-2 text-[11px] leading-5 text-foreground-600">{completed ? T.doneGuide : T.guide}</p>
      <div className="mt-3">
        <ProjectCompletionAction projectId={projectId} routeProjectId={routeProjectId} action={completed ? "reopen" : "complete"} onChanged={onChanged} />
      </div>
    </section>
  );
}
