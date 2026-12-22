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
import OverviewCompletion from "@/features/project/components/overview/OverviewCompletion";
import { useProjectServerReload } from "@/features/project/hooks/useProjectOutlet";
import { openLeafCount } from "@/features/project/utils/projectCompletion";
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
 * 고정 공지(게시판의 고정 글 한 줄) → ① 프로젝트 상태(판정·근거 숫자와 AI 리스크) → (PM에게) 프로젝트 완료 안내 → ② 내 할 일 · ③ 다가오는 일정(단계·2주 안 마일스톤·캘린더 일정·마감)
 * → ④ 확인이 필요한 업무(지연·누락 의심·담당자 없음·시작 안 됨)와 그 옆 이슈 카드.
 * 업무가 하나도 없는 새 프로젝트는 ②④ 대신 '시작하기'를 보이고(완료된 프로젝트는 빼고), 다가오는 일정은 항목이 있을 때만 보인다.
 * 두 모드 모두 같은 API로 그린다(데모는 데모 API가 서버와 같은 형식으로 답한다).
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
  const { tasks, users, currentUser } = useDemoStore();
  const isApi = mode === "api";
  const today = referenceToday(mode);
  const wbsOn = featureOn(project, "wbs");
  const issueOn = featureOn(project, "issue");
  const calendarOn = featureOn(project, "calendar");
  const boardOn = featureOn(project, "board");
  const userId = useViewerUserId();
  const data = useProjectOverviewData({ projectNumber, wbsOn, issueOn, boardOn, calendarOn, today });

  const tree = data.tree.state;
  /** 최하위 업무 수. 0이면 새 프로젝트(준비 중) */
  const leaves = tree.phase === "ready" ? leafItems(tree.data) : null;
  const taskCount = leaves ? leaves.length : null;
  /** 완료되지 않은 최하위 업무 수. 0이면 프로젝트를 완료할 수 있다(삭제와 같은 조건, SCRUM-133) */
  const openCount = leaves ? openLeafCount(leaves) : null;
  /** 업무가 없는 새 프로젝트. 이미 완료된 프로젝트는 시작 안내를 보이지 않는다 */
  const done = project.status === "done";
  const empty = taskCount === 0;
  /** 화면 안내용 PM 판단(버튼을 보일지). 실제 권한은 각 화면과 서버가 판단한다 */
  const pmIds = new Set([project.pmId, ...project.members.filter((member) => member.role === "pm").map((member) => member.userId)]);
  const isPm = isApi ? users.some((user) => pmIds.has(user.id) && user.serverUserId === userId) : isProjectPm(project, currentUser.id);
  const reloadServer = useProjectServerReload();
  const progress = displayProjectProgress(tasks, project);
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

  /** 누락 의심은 첫 페이지만 받으므로 더 있으면 탭 숫자에 +를 붙인다 */
  const missingHasMore = data.missing.state.phase === "ready" && data.missing.state.data.hasNext;
  const missing = useMemo<SectionState<MissingRow[]>>(() => {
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
  }, [project.id, data.missing.state, data.tree.state]);

  const issueSummary = useMemo<SectionState<IssueSummary>>(() => {
    if (!issueOn) return { phase: "off" };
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
  }, [issueOn, today, data.issues.state]);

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
      {/* 고정 공지는 있으면만 보인다. 불러오는 중·실패해도 다른 영역을 가리지 않도록 자리를 비워 둔다 */}
      {data.notice.state.phase === "ready" && data.notice.state.data && <OverviewNotice notice={data.notice.state.data} />}

      <OverviewHeader
        project={project}
        users={users}
        progress={progress}
        lateCount={late.phase === "ready" ? late.data.length : null}
        taskCount={taskCount}
        today={today}
        risk={data.risk.state}
        onRetryRisk={data.risk.reload}
      />

      {isPm && !done && taskCount !== null && taskCount > 0 && openCount !== null && (
        <OverviewCompletion projectId={projectNumber} routeProjectId={project.id} openCount={openCount} progress={progress ?? 0} onChanged={reloadServer} />
      )}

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

          {/* 이슈는 4주 추이 그래프가 있어 따로 카드로 두고, 같은 '확인할 것' 성격인 막혀 있는 것 옆에 둔다(2026-12-18).
              열 경계가 위 줄(내 할 일 · 다가오는 일정)과 맞도록 같은 1/2 + 1/2로 나누고, 높이도 맞춘다(이슈 카드는 남는 높이를 그래프로 채운다). 이슈를 쓰지 않으면 막혀 있는 것이 전체 폭 */}
          <div className={`grid grid-cols-1 items-stretch gap-4 ${issueOn ? "lg:grid-cols-2" : ""}`}>
            <div className="min-w-0">
              <OverviewAttention
                projectId={project.id}
                late={late}
                missing={missing}
                unassigned={unassigned}
                notStarted={notStarted}
                missingHasMore={missingHasMore}
                onRetryLate={data.tree.reload}
                onRetryMissing={data.missing.reload}
              />
            </div>
            {issueOn && issuesCard}
          </div>
        </>
      )}
    </div>
  );
}
