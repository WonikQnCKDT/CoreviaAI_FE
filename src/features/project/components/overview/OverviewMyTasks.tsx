import { Link } from "react-router-dom";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { MyTask, MyTaskTone } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

interface Props {
  projectId: string;
  state: SectionState<MyTask[]>;
  onRetry: () => void;
}

/** 개요에 보일 내 업무 수. 나머지는 내 업무 화면에서 */
export const MY_TASK_ROWS = 4;

const TONE_STYLE: Record<MyTaskTone, { icon: string; text: string }> = {
  late: { icon: "ri-alarm-warning-line bg-rose-50 text-rose-600", text: "font-semibold text-rose-600" },
  today: { icon: "ri-time-line bg-amber-50 text-amber-600", text: "font-semibold text-amber-700" },
  upcoming: { icon: "ri-calendar-line bg-background-100 text-foreground-500", text: "text-foreground-600" },
  noDue: { icon: "ri-subtract-line bg-background-100 text-foreground-400", text: "text-foreground-500" },
};

const dueText = (task: MyTask) =>
  task.tone === "late" ? formatLabel(T.myLate, { days: -(task.dDay ?? 0) })
  : task.tone === "today" ? T.myToday
  : task.tone === "noDue" ? T.myNoDue
  : formatLabel(T.myDue, { date: formatShort(task.endDate) });

/** ② 내 할 일: 이 프로젝트에서 내가 맡은 미완료 업무를 지연 → 오늘 → 마감 가까운 순으로 */
export default function OverviewMyTasks({ projectId, state, onRetry }: Props) {
  const count = state.phase === "ready" ? state.data.length : null;
  return (
    <section className="card flex flex-col" aria-labelledby="overview-my">
      <div className="flex items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
        <h3 id="overview-my" className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground-950">
          {T.myTitle}
          {count !== null && count > 0 && <span className="text-[12px] font-medium tabular-nums text-foreground-500">{formatLabel(T.countValue, { count })}</span>}
        </h3>
      </div>
      <Body projectId={projectId} state={state} onRetry={onRetry} />
    </section>
  );
}

function Body({ projectId, state, onRetry }: Props) {
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  if (state.data.length === 0) return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.myEmpty}</p>;
  const rest = state.data.length - MY_TASK_ROWS;
  return (
    <>
      <ul className="flex-1 divide-y divide-background-200">
        {state.data.slice(0, MY_TASK_ROWS).map((task) => {
          const style = TONE_STYLE[task.tone];
          return (
            <li key={task.id}>
              <Link to={`/projects/${projectId}/kanban?task=${task.id}`} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-background-100">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${style.icon}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground-900">{task.name}</span>
                <span className={`shrink-0 text-[11.5px] tabular-nums ${style.text}`}>{dueText(task)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-background-200 px-4 py-2 text-[11.5px]">
        <span className="text-foreground-500">{rest > 0 ? formatLabel(T.myMore, { count: rest }) : ""}</span>
        <Link to="/" className="font-medium text-primary-600 hover:text-primary-700">
          {T.myOpenAll}
          <i className="ri-arrow-right-s-line" aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
