import { Link } from "react-router-dom";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { TASK_WORKPLANTABS_TEXT } from "@/features/task/i18n/literal/workPlanTabs";
import { isPathEnabled } from "@/features/project/utils/projectMenu";
import { useDemoStore } from "@/stores/DemoStore";


export type WorkPlanView = "wbs" | "gantt" | "calendar" | "kanban";

const VIEWS: { key: WorkPlanView; label: string; icon: string }[] = [
  { key: "wbs", icon: "ri-node-tree", get label() { return PROJECT_MENU_TEXT.wbs; } },
  { key: "gantt", icon: "ri-bar-chart-horizontal-line", get label() { return PROJECT_MENU_TEXT.gantt; } },
  { key: "calendar", icon: "ri-calendar-line", get label() { return PROJECT_MENU_TEXT.calendar; } },
  { key: "kanban", icon: "ri-layout-grid-line", get label() { return PROJECT_MENU_TEXT.kanban; } },
];

interface WorkPlanTabsProps {
  projectId: string;
  active: WorkPlanView;
}

/**
 * 업무 계획 안에서만 쓰는 작은 보기 전환입니다. 프로젝트 공통 메뉴와 구분됩니다.
 * 기능 구성(FR-PRJ-06)에서 끈 보기(WBS·간트, 캘린더, 칸반)는 보이지 않습니다.
 */
export default function WorkPlanTabs({ projectId, active }: WorkPlanTabsProps) {
  const { projects } = useDemoStore();
  const features = projects.find((p) => p.id === projectId)?.features;
  const views = VIEWS.filter((view) => view.key === active || isPathEnabled(features, view.key));
  return (
    <div
      role="tablist"
      aria-label={TASK_WORKPLANTABS_TEXT.eopmuBogiJeonhwan}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-background-300 bg-background-100 p-0.5"
    >
      {views.map((view) => {
        const isActive = view.key === active;
        return (
          <Link
            key={view.key}
            role="tab"
            aria-selected={isActive}
            to={`/projects/${projectId}/${view.key}`}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
              isActive
                ? "bg-background-50 text-primary-700 shadow-card"
                : "text-foreground-600 hover:text-foreground-950"
            }`}
          >
            <i className={`${view.icon} text-[13px]`} aria-hidden="true" />
            {view.label}
          </Link>
        );
      })}
    </div>
  );
}