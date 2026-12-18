import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import OverviewHeader from "@/features/project/components/overview/OverviewHeader";
import OverviewNotice from "@/features/project/components/overview/OverviewNotice";
import OverviewStart from "@/features/project/components/overview/OverviewStart";
import OverviewMyTasks from "@/features/project/components/overview/OverviewMyTasks";
import OverviewUpcoming from "@/features/project/components/overview/OverviewUpcoming";
import OverviewAttention, { type MissingRow } from "@/features/project/components/overview/OverviewAttention";
import OverviewIssuesCard, { type IssueSummary } from "@/features/project/components/overview/OverviewIssuesCard";
import { useProjectOverviewData, type SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { MISSING_REASON_LABEL } from "@/features/project/i18n/literal/projectDetailMissing";
import { kstDateOf } from "@/features/mywork/utils/scheduleRules";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import {
  assigneeNames,
  lateTasks,
  leafItems,
  milestoneTimeline,
  myTasks,
  notStartedTasks,
  taskNames,
  toAgendaEvents,
  unassignedTasks,
  upcomingAgenda,
  weeklyTrend,
  type AgendaItem,
  type LateTask,
  type MyTask,
  type NotStartedTask,
  type PlainTask,
} from "@/features/project/utils/overviewRules";
import { useViewerUserId } from "@/features/auth/hooks/useViewerUserId";
import { missingTargetPath } from "@/features/task/api/missingTaskApi";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { collectMissing, MISSING_LABEL } from "@/utils/business";
import { referenceToday } from "@/utils/date";
import { isProjectPm } from "@/utils/permission";
import type { Project } from "@/types";
import type { WbsItem } from "@/features/wbs/api/wbsApi";

/** 기능이 켜져 있는지. 예전 데모 데이터처럼 기능 목록이 없으면 모두 켠 것으로 본다 */
const featureOn = (project: Project, key: NonNullable<Project["features"]>[number]) => !project.features || project.features.includes(key);

/** WBS 업무 트리가 준비됐으면 계산하고, 아니면 트리의 불러오기 상태를 그대로 쓴다 */
const fromTree = function <T>(state: SectionState<WbsItem[]>, compute: (items: WbsItem[]) => T): SectionState<T> {
  return state.phase === "ready" ? { phase: "ready", data: compute(state.data) } : state;
};

/**
 * 프로젝트 개요(FR-DSH-01, SCRUM-155). 여러 프로젝트를 오가는 사람이 "지금 신경 써야 하나"를 먼저 보게 한다(2026-12-14 개편).
 * 고정 공지(한 줄) → ① 프로젝트 상태(정상·주의·위험·준비 중 판정과 근거 숫자) → ② 내 할 일 · ③ 다가오는 일정(단계·2주 안 마일스톤·캘린더 일정·마감)
 * → ④ 확인이 필요한 업무(지연·누락 의심·담당자 없음·시작 안 됨) → 참고(이슈·AI 리스크 요약).
 * 업무가 하나도 없는 새 프로젝트는 ②④ 대신 '시작하기'를 보이고(완료된 프로젝트는 빼고), 다가오는 일정은 항목이 있을 때만 보인다.
 * 숫자는 api 모드에서 서버 값을 쓴다(데모 업무로 계산한 가짜 0건을 보이지 않는다).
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
  const calendarOn = featureOn(project, "calendar");
  const userId = useViewerUserId();
  const data = useProjectOverviewData({ projectNumber, isApi, wbsOn, issueOn, calendarOn, today });

  const tree = data.tree.state;
  /** 최하위 업무 수. 0이면 새 프로젝트(준비 중) */
  const taskCount = tree.phase === "ready" ? leafItems(tree.data).length : null;
  /** 업무가 없는 새 프로젝트. 이미 완료된 프로젝트는 시작 안내를 보이지 않는다 */
  const done = project.status === "done";
  const empty = taskCount === 0;
  /** 화면 안내용 PM 판단(버튼을 보일지). 실제 권한은 각 화면과 서버가 판단한다 */
  const pmIds = new Set([project.pmId, ...project.members.filter((member) => member.role === "pm").map((member) => member.userId)]);
  const isPm = isApi ? users.some((user) => pmIds.has(user.id) && user.serverUserId === userId) : isProjectPm(project, currentUser.id);
  const late = useMemo<SectionState<LateTask[]>>(() => fromTree(tree, (items) => lateTasks(items, today)), [tree, today]);
  const mine = useMemo<SectionState<MyTask[]>>(() => fromTree(tree, (items) => myTasks(items, userId, today)), [tree, userId, today]);
  const unassigned = useMemo<SectionState<PlainTask[]>>(() => fromTree(tree, unassignedTasks), [tree]);
  const notStarted = useMemo<SectionState<NotStartedTask[]>>(() => fromTree(tree, (items) => notStartedTasks(items, today)), [tree, today]);

  /**
   * 다가오는 것: 불러온 마일스톤·업무·캘린더를 합친다. WBS를 쓰지 않으면(off·볼 수 없음) 캘린더 일정만으로 보인다.
   * 캘린더만 실패하면 나머지로 보이고 안내를 둔다. 셋 다 쓰지 않으면 off
   */
  const calendar = data.calendar.state;
  const agenda = useMemo<SectionState<AgendaItem[]>>(() => {
    const milestones = data.milestones.state;
    const unused = (state: SectionState<unknown>) => state.phase === "off" || state.phase === "forbidden";
    if (milestones.phase === "loading" || milestones.phase === "error") return milestones;
    if (tree.phase === "loading" || tree.phase === "error") return tree;
    if (calendar.phase === "loading") return calendar;
    if (unused(milestones) && unused(tree) && calendar.phase !== "ready") return { phase: "off" };
    return {
      phase: "ready",
      data: upcomingAgenda({
        milestones: milestones.phase === "ready" ? milestoneTimeline(milestones.data, today) : [],
        items: tree.phase === "ready" ? tree.data : [],
        events: calendar.phase === "ready" ? toAgendaEvents(calendar.data) : [],
        today,
      }),
    };
  }, [data.milestones.state, tree, calendar, today]);
  const retrySchedule = () => {
    if (data.milestones.state.phase === "error") data.milestones.reload();
    if (tree.phase === "error") data.tree.reload();
  };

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
    return {
      phase: "ready",
      data: {
        open: state.data.issues.filter((issue) => issue.status !== "CLOSED").length,
        trend: weeklyTrend(state.data.issues.flatMap((issue) => (issue.createdAt ? [kstDateOf(issue.createdAt)] : [])), today),
        truncated: state.data.truncated,
      },
    };
  }, [issueOn, isApi, issues, project.id, today, data.issues.state]);

  const upcoming = (
    <OverviewUpcoming
      project={project}
      tasks={tasks}
      today={today}
      agenda={agenda}
      calendarOn={calendarOn && calendar.phase !== "off"}
      calendarError={calendar.phase === "error" ? calendar.message : null}
      onRetry={retrySchedule}
      onRetryCalendar={data.calendar.reload}
    />
  );

  const issuesCard = <OverviewIssuesCard projectId={project.id} state={issueSummary} onRetry={data.issues.reload} />;

  return (
    <div className="space-y-4">
      {project.notice.trim() && <OverviewNotice notice={project.notice.trim()} />}

      <OverviewHeader
        project={project}
        users={users}
        progress={displayProjectProgress(tasks, project)}
        lateCount={late.phase === "ready" ? late.data.length : null}
        taskCount={taskCount}
        today={today}
        risk={data.risk.state}
        onRetryRisk={data.risk.reload}
      />

      {empty ? (
        <>
          {!done && (
          <OverviewStart
            projectId={project.id}
            isPm={isPm}
            calendarOn={calendarOn && calendar.phase !== "off"}
            done={{
              milestones: data.milestones.state.phase === "ready" && data.milestones.state.data.length > 0,
              members: project.members.length > 1,
              events: calendar.phase === "ready" && calendar.data.some((item) => item.source === "event"),
            }}
          />
          )}
          {agenda.phase === "ready" && agenda.data.length > 0 && upcoming}
          {issueOn && issuesCard}
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
            <OverviewMyTasks projectId={project.id} state={mine} onRetry={data.tree.reload} />
            {upcoming}
          </div>

          {/* 이슈는 4주 추이 그래프가 있어 따로 카드로 두고, 같은 '확인할 것' 성격인 막혀 있는 것 옆에 둔다(2026-12-18). 이슈를 쓰지 않으면 막혀 있는 것이 전체 폭 */}
          <div className={`grid grid-cols-1 items-start gap-4 ${issueOn ? "lg:grid-cols-3" : ""}`}>
            <div className={issueOn ? "min-w-0 lg:col-span-2" : "min-w-0"}>
              <OverviewAttention
                projectId={project.id}
                late={late}
                missing={missing}
                unassigned={unassigned}
                notStarted={notStarted}
                missingHasMore={missingHasMore}
                onRetryLate={data.tree.reload}
                onRetryMissing={isApi ? data.missing.reload : data.tree.reload}
              />
            </div>
            {issueOn && issuesCard}
          </div>
        </>
      )}
    </div>
  );
}
