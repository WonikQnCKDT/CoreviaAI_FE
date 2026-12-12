import { useNavigate } from "react-router-dom";
import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";

interface Props {
  /** 개인 할 일 추가 창을 연다 */
  onAddTodo: () => void;
  /** 같은 화면의 업무일지 탭을 연다 */
  onOpenJournal: () => void;
}

/**
 * 할 일이 하나도 없을 때(신입·미배정) 목록 자리에 두는 안내. 0만 늘어선 카드·그래프 대신 바로 할 수 있는 일을 보여 준다.
 * 프로젝트 목록 화면은 볼 프로젝트가 없으면 스스로 빈 상태를 안내하므로 세 번째 항목은 늘 둔다.
 */
export default function MyWorkStartCard({ onAddTodo, onOpenJournal }: Props) {
  const navigate = useNavigate();
  const steps = [
    { key: "todo", icon: "ri-checkbox-line", title: T.startTodo, hint: T.startTodoHint, action: T.startTodoAction, onClick: onAddTodo, primary: true },
    { key: "worklog", icon: "ri-file-text-line", title: T.startWorklog, hint: T.startWorklogHint, action: T.startWorklogAction, onClick: onOpenJournal, primary: false },
    { key: "projects", icon: "ri-folder-chart-line", title: T.startProjects, hint: T.startProjectsHint, action: T.startProjectsAction, onClick: () => navigate("/projects"), primary: false },
  ];
  return (
    <section aria-label={T.startTitle} className="card p-5">
      <h3 className="text-[15px] font-semibold text-fg-strong">{T.startTitle}</h3>
      <p className="mt-0.5 text-[12.5px] text-fg-muted">{T.startHint}</p>
      <ol className="mt-4 divide-y divide-line">
        {steps.map((step, index) => (
          <li key={step.key} className="flex flex-wrap items-center gap-3 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action-soft text-[13px] font-bold text-fg-link" aria-hidden="true">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-fg-strong">
                <i className={step.icon} aria-hidden="true" />
                {step.title}
              </p>
              <p className="mt-0.5 text-[12px] text-fg-muted">{step.hint}</p>
            </div>
            <button type="button" className={`${step.primary ? "btn-primary" : "btn-outline"} shrink-0`} onClick={step.onClick}>
              {step.action}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
