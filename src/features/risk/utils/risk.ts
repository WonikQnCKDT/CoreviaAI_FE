import type { Issue, Milestone, Project, Task, User } from "@/types";
import { addDays, diffDays, TODAY } from "@/utils/date";
import { isLateTask, leafTasks } from "@/features/task/utils/taskTree";
import { RISK_TEXT_TEXT } from "@/features/risk/i18n/literal/text";
import { formatLabel } from "@/shared/i18n/store";


export interface ImpactInfo {
  task: Task;
  delayDays: number;
  expectedEnd: string;
  depth: number;
}

export function successorsOf(taskId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => t.predecessors.includes(taskId));
}

export function impactOf(rootId: string, allTasks: Task[]): ImpactInfo[] {
  const tasks = allTasks.filter((t) => !t.personal);
  const root = tasks.find((t) => t.id === rootId);
  if (!root) return [];

  const expected = new Map<string, string>();
  expected.set(root.id, root.endDate < TODAY ? TODAY : root.endDate);
  const depth = new Map<string, number>([[root.id, 0]]);
  const queue: string[] = [root.id];
  const visited = new Set<string>([root.id]);
  const result: ImpactInfo[] = [];

  while (queue.length > 0) {
    const currentId = queue.shift() as string;
    const currentEnd = expected.get(currentId) || TODAY;
    const currentDepth = depth.get(currentId) || 0;
    const currentTask = tasks.find((t) => t.id === currentId);
    if (!currentTask) continue;

    successorsOf(currentId, tasks).forEach((next) => {
      const requiredStart = addDays(currentEnd, 1);
      const shift = Math.max(0, diffDays(next.startDate, requiredStart));
      const nextExpectedEnd = addDays(next.endDate, shift);
      const previous = expected.get(next.id);
      if (!previous || nextExpectedEnd > previous) {
        expected.set(next.id, nextExpectedEnd);
        depth.set(next.id, currentDepth + 1);
        result.push({
          task: next,
          delayDays: shift,
          expectedEnd: nextExpectedEnd,
          depth: currentDepth + 1,
        });
      }
      if (!visited.has(next.id)) {
        visited.add(next.id);
        queue.push(next.id);
      }
    });
  }

  return result.sort((a, b) => a.depth - b.depth || b.delayDays - a.delayDays);
}

export interface RippleTask {
  task: Task;
  downstreamCount: number;
  estimate: number;
}

export function topRippleTasks(allTasks: Task[], limit = 5): RippleTask[] {
  const tasks = allTasks.filter((t) => !t.personal);
  return tasks
    .map((task) => {
      const downstream = impactOf(task.id, tasks);
      return {
        task,
        downstreamCount: downstream.length,
        estimate: task.estimate + downstream.reduce((sum, i) => sum + i.task.estimate, 0),
      };
    })
    .sort((a, b) => b.downstreamCount - a.downstreamCount || b.estimate - a.estimate)
    .slice(0, limit);
}

export function issueOpenCount(issues: Issue[], projectId: string): number {
  return issues.filter((i) => i.projectId === projectId && i.status !== "closed").length;
}