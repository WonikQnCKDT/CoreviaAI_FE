import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import { referenceToday } from "@/utils/date";
import { projectStages } from "@/utils/stages";
import GanttChart, { type GanttChartRow } from "@/features/task/components/GanttChart";
import type { GanttViewMode } from "@/features/task/components/GanttToolbar";
import WorkPlanTabs from "@/features/task/components/WorkPlanTabs";
import { childrenOf, isLateTask, rollupMap, weightedProgress } from "@/features/task/utils/taskTree";
import ServerGanttView from "@/features/wbs/components/ServerGanttView";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import type { Project } from "@/types";
import { PROJECT_PROJECTDETAILGANTT_TEXT } from "@/features/project/i18n/literal/projectDetailGantt";

/**
 * api 모드에서 서버 ID가 없는 프론트 데모 프로젝트만 쓰는 간트. 화면 안 데모 업무로 그린다.
 * 데모·api 모드의 나머지 프로젝트는 WBS와 같은 API로 그린다(ServerGanttView).
 */
function DemoGantt({ project }: { project: Project }) {
  const { mode } = useAuth();
  const { tasks, users, openTask } = useDemoStore();
  const [view, setView] = useState<GanttViewMode>("week");
  const today = referenceToday(mode);

  const projectTasks = useMemo(() => tasks.filter((t) => t.projectId === project.id), [tasks, project.id]);
  const rollup = useMemo(() => rollupMap(projectTasks), [projectTasks]);

  const rows = useMemo<GanttChartRow[]>(() => {
    const list: GanttChartRow[] = [];
    const stages = projectStages(project);
    const taskRow = (task: (typeof projectTasks)[number], indent: 0 | 1, stageKey: string | undefined): GanttChartRow => {
      const value = rollup[task.id];
      return {
        key: task.id,
        type: "task",
        label: task.name,
        progress: value?.progress ?? task.progress,
        start: value?.startDate || task.startDate,
        end: value?.endDate || task.endDate,
        indent,
        stageKey,
        subLabel: users.find((u) => u.id === task.assigneeId)?.name,
        late: isLateTask(task, today),
        done: task.status === "done",
        predecessorKeys: task.predecessors,
        onOpen: () => openTask(task.id),
      };
    };
    // 단계가 없는 업무는 단계 줄 없이 맨 위에 보여 준다
    [{ key: null, label: "" }, ...stages].forEach((stage) => {
      const stageTasks = projectTasks.filter((t) => (stages.some(({ key }) => key === t.stage) ? t.stage : null) === stage.key);
      if (stageTasks.length === 0) return;
      const roots = stageTasks.filter((t) => t.level === 2).sort((a, b) => a.order - b.order);
      // 단계 진척률: 리프 업무의 예상 공수 가중 평균(서버·데모 API와 같은 규칙)
      const leaves = stageTasks.filter((t) => childrenOf(stageTasks, t.id).length === 0);
      if (stage.key) list.push({ key: `stage-${stage.key}`, type: "stage", label: stage.label, progress: weightedProgress(leaves) });
      roots.forEach((task) => {
        const stageKey = stage.key ? `stage-${stage.key}` : undefined;
        list.push(taskRow(task, 0, stageKey));
        childrenOf(projectTasks, task.id)
          .sort((a, b) => a.order - b.order)
          .forEach((child) => list.push(taskRow(child, 1, stageKey)));
      });
    });
    return list;
  }, [project, projectTasks, rollup, users, today, openTask]);

  return (
    <GanttChart
      rows={rows}
      milestones={project.milestones.map((m) => ({ id: m.id, name: m.name, date: m.date }))}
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
  );
}

export default function GanttPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  if (!project) return null;
  // WBS 화면과 같은 기준: 데모 모드는 데모 API 번호, api 모드는 서버 프로젝트만 API로 그린다
  const serverId = projectNumberOf(project, mode);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WorkPlanTabs projectId={project.id} active="gantt" />
        <span className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILGANTT_TEXT.readOnly}</span>
      </div>

      {serverId !== undefined ? <ServerGanttView project={{ ...project, serverId }} /> : <DemoGantt project={project} />}

      <p className="text-[10.5px] leading-4 text-foreground-500">{PROJECT_PROJECTDETAILGANTT_TEXT.footnote}</p>
    </div>
  );
}
