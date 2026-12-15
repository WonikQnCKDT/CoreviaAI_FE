import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { assigneeNamesOf } from "@/features/board/utils/boardRules";
import ServerTaskDetailDialog from "@/features/board/components/ServerTaskDetailDialog";
import { useServerProgressRefresh } from "@/features/project/hooks/useServerProjects";
import GanttChart, { type GanttChartRow } from "@/features/task/components/GanttChart";
import type { GanttViewMode } from "@/features/task/components/GanttToolbar";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import { useServerMilestones } from "@/features/wbs/hooks/useServerMilestones";
import { useServerWbs } from "@/features/wbs/hooks/useServerWbs";
import { WBS_TEXT } from "@/features/wbs/i18n/ko";
import { deriveDisplayStatus } from "@/features/wbs/utils/wbsRules";
import type { Project } from "@/types";
import { referenceToday } from "@/utils/date";
import { PROJECT_PROJECTDETAILGANTT_TEXT } from "@/features/project/i18n/literal/projectDetailGantt";

/**
 * 간트(FR-WBS-02, 보기 전용)를 WBS와 같은 API(04. WBS·일정)로 그린다. 데모 모드는 데모 API가 같은 형식으로 답한다.
 * 진척률·단계 진척률은 서버가 집계한 값을 그대로 쓰고, 화면에서 따로 계산하지 않는다(WBS·업무 상세와 같은 값).
 */
export default function ServerGanttView({ project }: { project: Project & { serverId: number } }) {
  const projectId = project.serverId;
  const { mode } = useAuth();
  const { state, reload, viewer } = useServerWbs(projectId);
  const { state: milestoneState, reload: reloadMilestones } = useServerMilestones(projectId);
  // 마일스톤 훅은 스스로 불러오지 않는다(WBS 패널과 같은 방식). 간트가 열릴 때 받는다
  useEffect(() => reloadMilestones(), [reloadMilestones]);
  const refreshProjectProgress = useServerProgressRefresh();
  const [view, setView] = useState<GanttViewMode>("week");
  const [detailTaskId, setDetailTaskId] = useState<number | null>(null);
  const today = referenceToday(mode);

  if (state.phase === "loading") {
    return <p className="py-10 text-center text-[13px] text-foreground-500" role="status">{WBS_TEXT.loading}</p>;
  }
  if (state.phase === "unavailable") return <EmptyState icon="ri-bar-chart-horizontal-line" title={WBS_TEXT.unavailable} />;
  if (state.phase === "error") {
    return (
      <EmptyState
        tone="danger"
        icon="ri-error-warning-line"
        title={WBS_TEXT.loadFailed}
        description={state.message}
        action={
          <button type="button" className="btn-outline" onClick={reload}>
            {WBS_TEXT.retry}
          </button>
        }
      />
    );
  }

  const { tree, phases, members } = state;
  const taskRow = (item: WbsItem, indent: 0 | 1, stageKey: string | undefined): GanttChartRow => {
    const done = deriveDisplayStatus(item) === "done";
    return {
      key: `task-${item.id}`,
      type: "task",
      label: item.name,
      progress: item.progress,
      start: item.startDate,
      end: item.endDate,
      indent,
      stageKey,
      subLabel: assigneeNamesOf(item).join(", "),
      done,
      predecessorKeys: item.predecessorTaskIds.map((id) => `task-${id}`),
      late: !done && item.endDate !== "" && item.endDate < today,
      onOpen: () => setDetailTaskId(item.id),
    };
  };
  const groups = [
    ...phases.map((phase) => ({ key: `phase-${phase.id}`, name: phase.name, progress: phase.progress, items: tree.filter((t) => t.phaseId === phase.id) })),
    // 단계 없는 프로젝트이거나 단계가 사라진 작업은 단계 줄 없이 맨 아래에 둔다
    { key: "none", name: null, progress: 0, items: tree.filter((t) => t.phaseId === null || !phases.some((p) => p.id === t.phaseId)) },
  ];
  const rows = groups.flatMap((group): GanttChartRow[] => {
    if (group.items.length === 0) return [];
    const header: GanttChartRow[] = group.name === null ? [] : [{ key: group.key, type: "stage", label: group.name, progress: group.progress }];
    const stageKey = group.name === null ? undefined : group.key;
    return [...header, ...group.items.flatMap((item) => [taskRow(item, 0, stageKey), ...item.subtasks.map((sub) => taskRow(sub, 1, stageKey))])];
  });
  const milestones = milestoneState.phase === "ready" ? milestoneState.milestones.map((m) => ({ id: `ms-${m.id}`, name: m.name, date: m.targetDate })) : [];

  return (
    <>
      <GanttChart
        rows={rows}
        milestones={milestones}
        bounds={[project.startDate, project.endDate]}
        today={today}
        view={view}
        onChangeView={setView}
        emptyAction={
          <Link to={`/projects/${project.id}/wbs`} className="btn-outline min-h-[30px] px-3 text-[12px]">
            {PROJECT_PROJECTDETAILGANTT_TEXT.goWbs}
          </Link>
        }
      />
      {detailTaskId !== null && (
        <ServerTaskDetailDialog
          projectId={projectId}
          taskId={detailTaskId}
          viewer={viewer}
          members={members}
          onClose={() => setDetailTaskId(null)}
          onChanged={() => {
            reload();
            void refreshProjectProgress(projectId);
          }}
        />
      )}
    </>
  );
}
