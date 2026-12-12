import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import OverviewHeader from "@/features/project/components/overview/OverviewHeader";
import OverviewSchedule from "@/features/project/components/overview/OverviewSchedule";
import OverviewAttention, { type MissingRow } from "@/features/project/components/overview/OverviewAttention";
import OverviewIssuesCard, { type IssueSummary } from "@/features/project/components/overview/OverviewIssuesCard";
import OverviewOverloadCard from "@/features/project/components/overview/OverviewOverloadCard";
import { useProjectOverviewData, type SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { MISSING_REASON_LABEL } from "@/features/project/i18n/literal/projectDetailMissing";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { assigneeNames, lateTasks, taskNames, weeklyTrend, type LateTask } from "@/features/project/utils/overviewRules";
import { missingTargetPath } from "@/features/task/api/missingTaskApi";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { collectMissing, MISSING_LABEL } from "@/utils/business";
import { referenceToday } from "@/utils/date";
import { isProjectPm } from "@/utils/permission";
import type { Project } from "@/types";

/** 기능이 켜져 있는지. 예전 데모 데이터처럼 기능 목록이 없으면 모두 켠 것으로 본다 */
const featureOn = (project: Project, key: NonNullable<Project["features"]>[number]) => !project.features || project.features.includes(key);

/**
 * 프로젝트 개요(FR-DSH-01, SCRUM-155). 머리(진척률·기간 경과) → 일정 흐름(단계·마일스톤) → 주의할 업무(지연·누락 의심) + 이슈·인력 편중.
 * 단계가 없는 프로젝트도 일정 흐름 자리에 마일스톤을 보인다. 숫자는 api 모드에서 서버 값을 쓴다(데모 업무로 계산한 가짜 0건을 보이지 않는다).
 */
export default function ProjectOverviewPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const projectNumber = project ? projectNumberOf(project, mode) : undefined;
  if (!project || projectNumber === undefined) return null;
  return <Overview key={projectNumber} project={project} projectNumber={projectNumber} />;
}

function Overview({ project, projectNumber }: { project: Project; projectNumber: number }) {
  const { mode } = useAuth();
  const { tasks, issues, users, meetings, journals, currentUser } = useDemoStore();
  const isApi = mode === "api";
  const today = referenceToday(mode);
  const wbsOn = featureOn(project, "wbs");
  const issueOn = featureOn(project, "issue");
  const data = useProjectOverviewData({ projectNumber, isApi, wbsOn, issueOn });

  const late = useMemo<SectionState<LateTask[]>>(
    () => (data.tree.state.phase === "ready" ? { phase: "ready", data: lateTasks(data.tree.state.data, today) } : data.tree.state),
    [data.tree.state, today],
  );

  /** api 모드 누락 의심은 첫 페이지만 받으므로 더 있으면 탭 숫자에 +를 붙인다 */
  const missingHasMore = isApi && data.missing.state.phase === "ready" && data.missing.state.data.hasNext;
  const missing = useMemo<SectionState<MissingRow[]>>(() => {
    if (!isApi) {
      const items = collectMissing(project, tasks, meetings, journals, currentUser, isProjectPm(project, currentUser.id));
      return {
        phase: "ready",
        data: items.map((item) => ({
          key: item.key,
          title: item.title,
          reason: MISSING_LABEL[item.type],
          assignee: users.find((u) => u.id === item.assigneeId)?.name ?? null,
          dueDate: item.dueDate || null,
          to: `/projects/${project.id}/missing`,
        })),
      };
    }
    const state = data.missing.state;
    if (state.phase !== "ready") return state;
    const tree = data.tree.state.phase === "ready" ? data.tree.state.data : [];
    const names = taskNames(tree);
    const people = assigneeNames(tree);
    return {
      phase: "ready",
      data: state.data.items.map((finding) => ({
        key: String(finding.id),
        title: finding.targetType === "TASK" ? names.get(finding.targetId) ?? `#${finding.targetId}` : T.actionItem,
        reason: MISSING_REASON_LABEL[finding.reason],
        assignee: finding.assigneeUserId !== null ? people.get(finding.assigneeUserId) ?? null : null,
        dueDate: null,
        to: missingTargetPath(project.id, finding),
      })),
    };
  }, [isApi, project, tasks, meetings, journals, currentUser, users, data.missing.state, data.tree.state]);

  const issueSummary = useMemo<SectionState<IssueSummary>>(() => {
    if (!issueOn) return { phase: "off" };
    if (!isApi) {
      const mine = issues.filter((issue) => issue.projectId === project.id);
      return {
        phase: "ready",
        data: {
          open: mine.filter((issue) => issue.status !== "closed").length,
          trend: weeklyTrend(mine.map((issue) => issue.createdAt.slice(0, 10)), today),
          truncated: false,
        },
      };
    }
    const state = data.issues.state;
    if (state.phase !== "ready") return state;
    // 서버 이슈 응답에는 등록일이 없어 추이는 보이지 않는다(서버 지원 전)
    return { phase: "ready", data: { open: state.data.issues.filter((issue) => issue.status !== "CLOSED").length, trend: null, truncated: state.data.truncated } };
  }, [issueOn, isApi, issues, project.id, today, data.issues.state]);

  return (
    <div className="space-y-4">
      {project.notice.trim() && (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded bg-amber-100 text-amber-700" aria-hidden="true">
            <i className="ri-pushpin-2-line text-[12px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold text-amber-900">{T.pinnedNotice}</p>
            <p className="mt-0.5 text-[11.5px] leading-5 text-amber-800">{project.notice}</p>
          </div>
        </div>
      )}

      <OverviewHeader project={project} users={users} progress={displayProjectProgress(tasks, project)} today={today} />

      <OverviewSchedule project={project} tasks={tasks} today={today} milestones={data.milestones.state} onRetry={data.milestones.reload} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <OverviewAttention
            projectId={project.id}
            late={late}
            missing={missing}
            missingHasMore={missingHasMore}
            onRetryLate={data.tree.reload}
            onRetryMissing={isApi ? data.missing.reload : data.tree.reload}
          />
        </div>
        <div className="space-y-4">
          <OverviewIssuesCard projectId={project.id} state={issueSummary} onRetry={data.issues.reload} />
          <OverviewOverloadCard projectId={project.id} state={data.overload.state} onRetry={data.overload.reload} />
        </div>
      </div>
    </div>
  );
}
