import { Link } from "react-router-dom";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";

interface Props {
  projectId: string;
  /** PM이면 단계마다 바로 가는 버튼을 둔다. 실제 권한은 각 화면과 서버가 판단한다 */
  isPm: boolean;
  /** 프로젝트 캘린더를 쓰는지. 쓰지 않으면 일정 단계를 뺀다 */
  calendarOn: boolean;
  /** 이미 마친 단계 */
  done: { milestones: boolean; members: boolean; events: boolean };
}

interface Step {
  key: string;
  title: string;
  desc: string;
  done: boolean;
  actions: { label: string; to: string; primary?: boolean }[];
}

/**
 * 업무가 하나도 없는 새 프로젝트의 개요. 빈 카드 여러 개 대신 무엇부터 하면 되는지 순서대로 보인다.
 * 업무가 생기면 이 카드는 사라지고 내 할 일·확인이 필요한 업무가 그 자리에 보인다.
 */
export default function OverviewStart({ projectId, isPm, calendarOn, done }: Props) {
  const base = `/projects/${projectId}`;
  const steps: Step[] = [
    {
      key: "tasks",
      title: T.stepTasks,
      desc: T.stepTasksDesc,
      done: false,
      actions: [
        { label: T.stepTasksAction, to: `${base}/wbs`, primary: true },
        { label: T.stepTasksAi, to: `${base}/wbs/draft` },
      ],
    },
    { key: "milestones", title: T.stepMilestones, desc: T.stepMilestonesDesc, done: done.milestones, actions: [{ label: T.stepMilestonesAction, to: `${base}/wbs` }] },
    { key: "members", title: T.stepMembers, desc: T.stepMembersDesc, done: done.members, actions: [{ label: T.stepMembersAction, to: `${base}/settings` }] },
    ...(calendarOn ? [{ key: "events", title: T.stepEvents, desc: T.stepEventsDesc, done: done.events, actions: [{ label: T.stepEventsAction, to: `${base}/calendar` }] }] : []),
  ];

  return (
    <section className="card" aria-labelledby="overview-start">
      <div className="border-b border-background-200 px-5 py-3.5">
        <h3 id="overview-start" className="text-[15px] font-semibold text-foreground-950">
          {T.startTitle}
        </h3>
        <p className="mt-0.5 text-[13px] text-foreground-600">{isPm ? T.startDesc : T.startMemberHint}</p>
      </div>
      <ol className="divide-y divide-background-200">
        {steps.map((step, index) => (
          <li key={step.key} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
                step.done ? "bg-emerald-500 text-background-50" : "bg-background-100 text-foreground-600"
              }`}
              aria-hidden="true"
            >
              {step.done ? <i className="ri-check-line" /> : index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block text-[14px] font-medium ${step.done ? "text-foreground-500" : "text-foreground-900"}`}>
                {step.title}
                {step.done && <span className="ml-2 text-[12px] font-normal text-emerald-700">{T.stepDone}</span>}
              </span>
              <span className="block text-[12.5px] text-foreground-500">{step.desc}</span>
            </span>
            {isPm && !step.done && (
              <span className="flex shrink-0 items-center gap-1.5">
                {step.actions.map((action) => (
                  <Link key={action.label} to={action.to} className={action.primary ? "btn-primary" : "btn-outline"}>
                    {action.label}
                  </Link>
                ))}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
