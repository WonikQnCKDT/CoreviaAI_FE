import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import OverviewSectionStatus from "@/features/project/components/overview/OverviewSectionStatus";
import type { SectionState } from "@/features/project/hooks/useProjectOverviewData";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import type { LateTask, NotStartedTask, PlainTask } from "@/features/project/utils/overviewRules";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/** 누락 의심 한 줄(api: 서버 누락 의심, 데모: 화면 데이터로 모은 항목을 같은 모양으로 바꾼 것) */
export interface MissingRow {
  key: string;
  title: string;
  reason: string;
  assignee: string | null;
  dueDate: string | null;
  to: string;
}

interface Props {
  projectId: string;
  late: SectionState<LateTask[]>;
  missing: SectionState<MissingRow[]>;
  unassigned: SectionState<PlainTask[]>;
  notStarted: SectionState<NotStartedTask[]>;
  /** 누락 의심을 일부만 받아 실제로는 더 있는지(api 모드 첫 페이지 상한) */
  missingHasMore?: boolean;
  /** 지연·담당자 없음·시작 안 됨(모두 WBS 업무 트리) 다시 시도 */
  onRetryLate: () => void;
  onRetryMissing: () => void;
}

/** 개요에 보일 줄 수. 나머지는 전체 보기로 */
export const ATTENTION_ROWS = 5;

type Tab = "late" | "missing" | "unassigned" | "notStarted";

/**
 * ④ 막혀 있는 것: 지연(종료일이 지난 미완료 최하위 업무)·누락 의심·담당자 없음·시작 안 됨(시작일이 지났는데 할 일·0%)을 탭으로.
 * 담당자와 지난 일수를 보여 누구와 얘기해야 하는지 바로 보이게 한다.
 */
export default function OverviewAttention({ projectId, late, missing, unassigned, notStarted, missingHasMore = false, onRetryLate, onRetryMissing }: Props) {
  const [tab, setTab] = useState<Tab>("late");
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const countOf = (state: SectionState<unknown[]>) => (state.phase === "ready" ? state.data.length : null);
  const tabs: { key: Tab; label: string; count: number | null; more: boolean }[] = [
    { key: "late", label: T.tabLate, count: countOf(late), more: false },
    { key: "missing", label: T.tabMissing, count: countOf(missing), more: missingHasMore },
    { key: "unassigned", label: T.tabUnassigned, count: countOf(unassigned), more: false },
    { key: "notStarted", label: T.tabNotStarted, count: countOf(notStarted), more: false },
  ];
  /** 탭 사이는 좌우 방향키·Home·End로 옮긴다(WAI-ARIA 탭 패턴) */
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys = tabs.map((item) => item.key);
    const index = keys.indexOf(tab);
    const next =
      event.key === "ArrowRight" ? keys[(index + 1) % keys.length]
      : event.key === "ArrowLeft" ? keys[(index - 1 + keys.length) % keys.length]
      : event.key === "Home" ? keys[0]
      : event.key === "End" ? keys[keys.length - 1]
      : null;
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section className="card" aria-labelledby="overview-attention">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-background-200 px-4 py-2.5">
        <h3 id="overview-attention" className="text-[13.5px] font-semibold text-foreground-950">
          {T.attentionTitle}
        </h3>
        <div role="tablist" aria-label={T.attentionTitle} className="flex flex-wrap items-center gap-1">
          {tabs.map((item) => (
            <button
              key={item.key}
              ref={(node) => {
                tabRefs.current[item.key] = node;
              }}
              type="button"
              role="tab"
              id={`overview-attention-tab-${item.key}`}
              aria-selected={tab === item.key}
              aria-controls="overview-attention-panel"
              tabIndex={tab === item.key ? 0 : -1}
              onClick={() => setTab(item.key)}
              onKeyDown={onTabKey}
              className={`flex min-h-[28px] items-center gap-1 rounded-md px-2.5 text-[12px] font-medium ${
                tab === item.key ? "bg-primary-50 text-primary-700" : "text-foreground-600 hover:bg-background-100"
              }`}
            >
              {item.label}
              {item.count !== null && (
                <span className={`tabular-nums ${item.count > 0 && tab !== item.key ? "text-rose-600" : ""}`}>
                  {item.count}
                  {item.more && "+"}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id="overview-attention-panel" aria-labelledby={`overview-attention-tab-${tab}`}>
        {tab === "late" && <LateList projectId={projectId} state={late} onRetry={onRetryLate} />}
        {tab === "missing" && <MissingList projectId={projectId} state={missing} more={missingHasMore} onRetry={onRetryMissing} />}
        {tab === "unassigned" && (
          <TaskList
            projectId={projectId}
            state={unassigned}
            empty={T.unassignedEmpty}
            onRetry={onRetryLate}
            icon="ri-user-unfollow-line bg-amber-50 text-amber-600"
            detail={(task) => (task.endDate ? formatLabel(T.dueOn, { date: formatShort(task.endDate) }) : T.noDue)}
            side={() => null}
          />
        )}
        {tab === "notStarted" && (
          <TaskList
            projectId={projectId}
            state={notStarted}
            empty={T.notStartedEmpty}
            onRetry={onRetryLate}
            icon="ri-pause-circle-line bg-amber-50 text-amber-600"
            detail={(task) => `${assigneeText(task.assignees)} · ${formatLabel(T.startOn, { date: formatShort(task.startDate) })}`}
            side={(task) => <span className="shrink-0 text-[11.5px] font-semibold text-amber-700">{formatLabel(T.notStartedSince, { days: task.daysSinceStart })}</span>}
          />
        )}
      </div>
    </section>
  );
}

const assigneeText = (assignees: { name: string }[]) => (assignees.length > 0 ? assignees.map((person) => person.name).join(", ") : T.unassigned);

/** 업무 목록(담당자 없음·시작 안 됨). 줄을 누르면 칸반에서 그 업무를 연다 */
function TaskList<R extends PlainTask>({
  projectId,
  state,
  empty,
  onRetry,
  icon,
  detail,
  side,
}: {
  projectId: string;
  state: SectionState<R[]>;
  empty: string;
  onRetry: () => void;
  icon: string;
  detail: (task: R) => string;
  side: (task: R) => ReactNode;
}) {
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  if (state.data.length === 0) return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-background-200">
        {state.data.slice(0, ATTENTION_ROWS).map((task) => (
          <li key={task.id}>
            <Link to={`/projects/${projectId}/kanban?task=${task.id}`} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-background-100">
              <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${icon}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-foreground-900">{task.name}</span>
                <span className="mt-0.5 block truncate text-[10.5px] text-foreground-500">{detail(task)}</span>
              </span>
              {side(task)}
            </Link>
          </li>
        ))}
      </ul>
      <Footer to={`/projects/${projectId}/wbs`} label={T.viewAllLate} rest={state.data.length - ATTENTION_ROWS} />
    </>
  );
}

function LateList({ projectId, state, onRetry }: { projectId: string; state: SectionState<LateTask[]>; onRetry: () => void }) {
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.wbsOff}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  if (state.data.length === 0) return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.lateEmpty}</p>;
  const rest = state.data.length - ATTENTION_ROWS;
  return (
    <>
      <ul className="divide-y divide-background-200">
        {state.data.slice(0, ATTENTION_ROWS).map((task) => (
          <li key={task.id}>
            <Link to={`/projects/${projectId}/kanban?task=${task.id}`} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-background-100">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-50 text-[10px] text-rose-600" aria-hidden="true">
                <i className="ri-alarm-warning-line" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-foreground-900">{task.name}</span>
                <span className="mt-0.5 block truncate text-[10.5px] text-foreground-500">
                  {assigneeText(task.assignees)}
                  {" · "}
                  {formatLabel(T.dueOn, { date: formatShort(task.endDate) })}
                </span>
              </span>
              <span className="shrink-0 text-[11.5px] font-semibold text-rose-600">{formatLabel(T.daysLate, { days: task.daysLate })}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Footer to={`/projects/${projectId}/wbs`} label={T.viewAllLate} rest={rest} />
    </>
  );
}

function MissingList({ projectId, state, more, onRetry }: { projectId: string; state: SectionState<MissingRow[]>; more: boolean; onRetry: () => void }) {
  if (state.phase === "off" || state.phase === "forbidden") return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.missingEmpty}</p>;
  if (state.phase === "loading") return <OverviewSectionStatus phase="loading" />;
  if (state.phase === "error") return <OverviewSectionStatus phase="error" message={state.message} onRetry={onRetry} />;
  if (state.data.length === 0) return <p className="px-4 py-8 text-center text-[12px] text-foreground-500">{T.missingEmpty}</p>;
  const rest = state.data.length - ATTENTION_ROWS;
  return (
    <>
      <ul className="divide-y divide-background-200">
        {state.data.slice(0, ATTENTION_ROWS).map((row) => (
          <li key={row.key}>
            <Link to={row.to} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-background-100">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-50 text-[10px] text-amber-600" aria-hidden="true">
                <i className="ri-question-mark" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-foreground-900">{row.title}</span>
                <span className="mt-0.5 block truncate text-[10.5px] text-foreground-500">
                  {row.assignee ?? T.unassigned}
                  {row.dueDate && ` · ${formatLabel(T.dueOn, { date: formatShort(row.dueDate) })}`}
                </span>
              </span>
              <Badge className="shrink-0 border-background-300 bg-background-100 text-foreground-600">{row.reason}</Badge>
            </Link>
          </li>
        ))}
      </ul>
      <Footer to={`/projects/${projectId}/missing`} label={T.viewAllMissing} rest={rest} more={more} />
    </>
  );
}

function Footer({ to, label, rest, more = false }: { to: string; label: string; rest: number; more?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-background-200 px-4 py-2 text-[11.5px]">
      <span className="text-foreground-500">{rest > 0 ? formatLabel(more ? T.moreCountAtLeast : T.moreCount, { count: rest }) : ""}</span>
      <Link to={to} className="font-medium text-primary-600 hover:text-primary-700">
        {label}
        <i className="ri-arrow-right-s-line" aria-hidden="true" />
      </Link>
    </div>
  );
}
