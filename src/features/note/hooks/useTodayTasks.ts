import { useEffect, useMemo, useState } from "react";
import { fetchCalendarTasks, type CalendarTask } from "@/features/mywork/api/scheduleApi";
import { kstDayStart, kstToday } from "@/features/mywork/utils/scheduleRules";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { addDays } from "@/utils/date";

export interface TaskGroup {
  projectId: number;
  /** 프로젝트 이름을 받지 못하면 null(화면이 번호로 보여 준다) */
  projectName: string | null;
  tasks: CalendarTask[];
}

/** 연결 업무 후보를 찾는 기간(오늘 앞뒤 일수). 서버 조회 한도(366일) 안이다 */
const WINDOW_DAYS = 30;

export type TodayTasksState = { status: "idle" | "loading" } | { status: "failed" } | { status: "ready"; groups: TaskGroup[] };

/**
 * 업무일지 템플릿의 연결 업무 후보: 오늘(KST) 앞뒤 30일 안에 기간이 걸친, 끝나지 않은 내 담당 업무를 프로젝트별로 묶는다.
 * 내 업무의 업무일지 화면과 같은 API(GET /api/me/calendar, 담당 업무만)를 쓴다. 데모는 데모 API가 같은 경로로 답한다.
 */
export const useTodayTasks = function (enabled: boolean): TodayTasksState {
  const projects = useTemplateProjects(enabled);
  const [tasks, setTasks] = useState<{ status: "idle" | "loading" | "failed" } | { status: "ready"; items: CalendarTask[] }>({ status: "idle" });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const today = kstToday();
    setTasks({ status: "loading" });
    void fetchCalendarTasks({ from: kstDayStart(addDays(today, -WINDOW_DAYS)), to: kstDayStart(addDays(today, WINDOW_DAYS + 1)), signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setTasks(result.ok === true ? { status: "ready", items: result.data.items.filter((task) => task.status !== "done") } : { status: "failed" });
    });
    return () => controller.abort();
  }, [enabled]);

  return useMemo<TodayTasksState>(() => {
    if (tasks.status !== "ready") return tasks.status === "failed" ? { status: "failed" } : { status: tasks.status };
    // 프로젝트 이름을 못 받아도 업무는 고를 수 있게 한다
    const names = new Map(projects.status === "ready" ? projects.projects.map((project) => [project.id, project.name]) : []);
    const groups = new Map<number, TaskGroup>();
    tasks.items.forEach((task) => {
      const group = groups.get(task.projectId) ?? { projectId: task.projectId, projectName: names.get(task.projectId) ?? null, tasks: [] };
      group.tasks.push(task);
      groups.set(task.projectId, group);
    });
    return { status: "ready", groups: [...groups.values()] };
  }, [tasks, projects]);
};
