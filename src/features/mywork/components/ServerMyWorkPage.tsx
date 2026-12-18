import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import InfoTip from "@/components/ui/InfoTip";
import TabBar from "@/components/ui/TabBar";
import KpiCard from "@/features/mywork/components/KpiCard";
import { useAuth } from "@/features/auth/authContext";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import MyWorkBanner from "@/features/dashboard/components/MyWorkBanner";
import MyWorkSidePanels from "@/features/dashboard/components/MyWorkSidePanels";
import MyWorkStartCard from "@/features/dashboard/components/MyWorkStartCard";
import { summarizeMyWork } from "@/features/dashboard/utils/myWorkDashboard";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import ServerTodoDialog from "@/features/mywork/components/ServerTodoDialog";
import MyWeeklyLoad from "@/features/mywork/components/MyWeeklyLoad";
import { useMyWeeklyLoad } from "@/features/mywork/hooks/useMyWeeklyLoad";
import { TodoJudgmentLink, TodoProgress } from "@/features/mywork/components/TodoRiskParts";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { useTodoMutations } from "@/features/mywork/hooks/useTodoMutations";
import { useServerTodos } from "@/features/mywork/hooks/useServerTodos";
import { MY_RISK_TEXT, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { MYWORK_APPROVALTAB_TEXT } from "@/features/mywork/i18n/literal/approvalTab";
import { isTaskFilter, loadTaskFilter, saveTaskFilter, TASK_FILTERS, type TaskFilter } from "@/features/mywork/utils/filters";
import { riskLineOf } from "@/features/mywork/utils/riskLine";
import { isFirstTodo, matchesFilter, orderTodos, todoStats } from "@/features/mywork/utils/todoRules";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

type TabKey = "todo" | "approval" | "journal";

const TAB_STORAGE_KEY = "corevia-mywork-tab";
/** 예전 현황 탭(overview)은 할 일 탭으로 합쳤다(2026-12-12). 예전 주소·저장값은 할 일 탭으로 연다 */
const tabOf = (value: string | null): TabKey | null =>
  value === "todo" || value === "overview" ? "todo" : value === "approval" || value === "journal" ? value : null;

/** 마지막으로 본 탭(다른 화면에서 돌아왔을 때 그대로 연다). 처음에는 할 일(로그인 후 첫 화면) */
const loadTab = (): TabKey => {
  try {
    return tabOf(sessionStorage.getItem(TAB_STORAGE_KEY)) ?? "todo";
  } catch {
    return "todo";
  }
};

/** 주소의 날짜(YYYY-MM-DD, 실제 있는 날짜만) */
const validDate = (value: string | null): string | undefined => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : undefined;
};
// 캘린더는 사이드바 메뉴(/calendar)로 옮겼다(2026-12-09). 현황은 할 일 탭에 합쳤다(2026-12-12)
const TABS: { key: TabKey; icon: string; label: () => string }[] = [
  { key: "todo", icon: "ri-checkbox-multiple-line", label: () => MYWORK_TAB_TEXT.todo },
  { key: "journal", icon: "ri-file-text-line", label: () => MYWORK_TAB_TEXT.journal },
  { key: "approval", icon: "ri-shield-check-line", label: () => MYWORK_TAB_TEXT.approval },
];

const dueBadge = function (item: TodoItem) {
  if (!item.dueDate) return <span className="text-[12px] text-foreground-500">{TODO_TEXT.noDue}</span>;
  const tone = item.done
    ? "border-background-300 text-foreground-500"
    : item.overdue
      ? "border-rose-200 bg-rose-50 text-rose-600"
      : item.urgency === 0
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-background-300 text-foreground-600";
  const label = !item.done && item.overdue ? ` · ${TODO_TEXT.overdue}` : !item.done && item.urgency === 0 ? ` · ${TODO_TEXT.dueToday}` : "";
  return <Badge className={tone}>{item.dueDate}{label}</Badge>;
};

/**
 * 내 업무(FR-PSN-01). 데모·api 모드가 같은 화면을 쓴다(데모 모드는 데모 API가 명세 형식으로 답한다).
 * 할 일 탭(현황 통합, 2026-12-12): 배너 → 요약 카드 → 개인 TODO + 배정 업무 통합 목록(먼저 할 순서) + 옆 영역(오늘·상태·이번 주·프로젝트).
 * 변경은 성공 응답 뒤에 목록을 다시 받아 반영한다. 배정 업무는 이 화면에서 상태를 바꾸지 않는다. 업무일지 탭은 06-2 API로 그린다. 캘린더는 /calendar로 옮겼다. 산출물 승인 요청은 내 TODO에 함께 오고, 승인 요청 탭은 두 모드 모두 그 항목만 보여 준다(2026-12-12).
 * 오늘은 api 모드는 실제 한국 날짜, 데모 모드는 데모 기준일이다.
 */
export default function ServerMyWorkPage() {
  const { projects, currentUser } = useDemoStore();
  const listRef = useRef<HTMLDivElement | null>(null);
  const { mode } = useAuth();
  /** 데모 모드는 데모 데이터의 기준일, api 모드는 각 탭이 실제 한국 날짜를 쓴다 */
  const today = mode === "api" ? undefined : TODAY;
  // 주소로 탭·날짜를 지정할 수 있다(?tab=journal&date=YYYY-MM-DD). 예전 캘린더 탭 주소는 /calendar로 보낸다
  const [searchParams] = useSearchParams();
  const linkedDate = validDate(searchParams.get("date"));
  const legacyCalendar = searchParams.get("tab") === "calendar";
  useScrollMemory("/");
  const { state, reload } = useServerTodos();
  const { labelOf: taskStatusLabelOf } = useCommonCodes("TASK_STATUS");
  const [tab, setTab] = useState<TabKey>(() => tabOf(searchParams.get("tab")) ?? loadTab());
  useEffect(() => {
    try {
      sessionStorage.setItem(TAB_STORAGE_KEY, tab);
    } catch {
      // 저장하지 못해도 화면 동작에는 영향이 없다
    }
  }, [tab]);
  /** 업무일지를 열 날짜(캘린더의 '업무일지 열기'가 ?tab=journal&date=로 보낸다) */
  const journalDate = searchParams.get("tab") === "journal" ? linkedDate : undefined;
  const navigate = useNavigate();
  const openCalendar = (date: string) => navigate(`/calendar?date=${date}`);
  // 다른 화면의 "지연 업무 보기" 등은 ?filter=로 목록 필터를 정해 연다
  const [filter, setFilterState] = useState<TaskFilter>(() => {
    const requested = searchParams.get("filter");
    return requested !== null && isTaskFilter(requested) ? requested : loadTaskFilter();
  });
  const { dialog, dialogError, busy, notice, submitDialog, toggleDone, remove, closeDialog, openCreate, openEdit } = useTodoMutations(reload);
  /** 진척률 저장 결과 안내. 저장하면 목록과 내 공수 카드를 다시 받는다 */
  const [progressNotice, setProgressNotice] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const onProgressSaved = (message: string) => {
    setProgressNotice(message);
    setLoadKey((n) => n + 1);
    reload();
  };

  const setFilter = (next: TaskFilter) => {
    setFilterState(next);
    saveTaskFilter(next);
  };

  const ready = state.phase === "ready" ? state : null;
  /** 주소로 고른 할 일(?tab=todo&todo=KEY). 할 일 탭에서 그 줄로 스크롤하고 강조한다 */
  const focusTodoKey = searchParams.get("todo");
  const focusRowRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (tab === "todo" && focusTodoKey) focusRowRef.current?.scrollIntoView?.({ block: "center" });
  }, [tab, focusTodoKey, state.phase]);
  const stats = ready ? todoStats(ready.active, ready.done) : { today: 0, soon: 0, late: 0, risk: 0, open: 0, done: 0 };
  const all = ready ? [...ready.active, ...ready.done] : [];
  const visible = orderTodos(all.filter((item) => matchesFilter(item, filter)));
  const firstItems = visible.filter(isFirstTodo);
  const restItems = visible.filter((item) => !isFirstTodo(item));
  const todayText = today ?? kstToday();
  const summary = useMemo(() => (ready ? summarizeMyWork(ready.active, ready.done, todayText) : null), [ready, todayText]);
  /** 진행 중·완료가 모두 0건(신입·미배정)이면 0만 늘어선 카드·필터 대신 시작하기 안내를 보인다. 배너·옆 영역과 같은 기준(summary)을 쓴다 */
  const nothingYet = summary !== null && summary.status.total === 0;
  const counts: Record<TaskFilter, number> = {
    open: stats.open,
    today: stats.today,
    soon: stats.soon,
    late: stats.late,
    risk: stats.risk,
    done: stats.done,
  };
  // 내 공수는 한 번 받아 위쪽 경고 줄과 옆 '이번 주' 패널이 함께 쓴다
  const weeklyLoad = useMyWeeklyLoad(tab === "todo" && ready !== null && !nothingYet, loadKey);
  // 내 공수의 업무 번호로 내 할 일 목록에서 업무 이름을 찾는다(같은 번호 체계)
  const taskTitles = useMemo(() => new Map((ready?.active ?? []).filter((item) => item.source === "task").map((item) => [`${item.projectId}:${item.id}`, item.title])), [ready]);
  // 배너 아래 AI 리스크 문장(위험·이상 없음·분석 전). 할 일이 없으면(시작하기 안내) 두지 않는다
  const riskLine = ready && !nothingYet ? riskLineOf(ready.active, weeklyLoad.state) : null;
  const projectName = (projectId: number) => findProjectByNumber(projects, projectId, mode)?.name ?? `#${projectId}`;

  /** 카드는 같은 화면의 목록을 거르고 목록으로 스크롤한다 */
  const applyKpi = (next: TaskFilter) => {
    setFilter(next);
    listRef.current?.scrollIntoView?.({ block: "start" });
  };

  const todoBody = () => {
    if (state.phase === "loading") return <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{TODO_TEXT.loading}</p>;
    if (state.phase === "error") {
      return (
        <EmptyState
          tone="danger"
          icon="ri-error-warning-line"
          title={TODO_TEXT.loadFailed}
          description={state.message}
          action={<button type="button" className="btn-outline" onClick={() => reload()}>{TODO_TEXT.retry}</button>}
        />
      );
    }
    if (nothingYet) return <MyWorkStartCard onAddTodo={() => openCreate()} onOpenJournal={() => setTab("journal")} />;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-background-300 bg-background-50 p-1">
          {TASK_FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={filter === item.key}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${filter === item.key ? "bg-primary-500 text-background-50" : "text-foreground-600 hover:bg-background-100"}`}
            >
              {item.label}
              <span className="text-[11px] opacity-80">{counts[item.key]}</span>
            </button>
          ))}
        </div>
        {/* 데모 화면과 같이 필터마다 어떤 항목이 보이는지 설명한다 */}
        <InfoTip text={TODO_TEXT.filterHelp} label={TODO_TEXT.filterGuide} />
        </div>
        <p className="text-[11px] text-foreground-500">{TODO_TEXT.taskNote} · {TODO_TEXT.refreshNote}</p>
        {state.truncated && <p className="text-[11.5px] text-amber-700">{TODO_TEXT.truncated}</p>}

        {visible.length === 0 ? (
          <EmptyState icon="ri-checkbox-circle-line" title={TODO_TEXT.empty} description={TODO_TEXT.emptyHint} />
        ) : (
          <div className="space-y-3">
            {/* 지연·오늘 마감·AI 위험이 있으면 '먼저 할 일'과 '그 밖의 할 일'로 나눠 보인다(따로 상자를 두지 않는다) */}
            {[
              { key: "first", items: firstItems, title: formatLabel(TODO_TEXT.firstGroup, { count: firstItems.length }) },
              { key: "rest", items: restItems, title: formatLabel(TODO_TEXT.restGroup, { count: restItems.length }) },
            ]
              .filter((group) => group.items.length > 0)
              .map((group, _index, groups) => (
                <section key={group.key} aria-label={groups.length > 1 ? group.title : TODO_TEXT.listLabel}>
                  {groups.length > 1 && <h3 className="mb-1.5 text-[12.5px] font-semibold text-foreground-700">{group.title}</h3>}
                  {todoList(group.items)}
                </section>
              ))}
          </div>
        )}
      </div>
    );
  };

  const todoList = (items: TodoItem[]) => (
          <ul className="card divide-y divide-background-200">
            {items.map((item) => (
              <li
                key={item.key}
                ref={item.key === focusTodoKey ? focusRowRef : undefined}
                aria-current={item.key === focusTodoKey ? "true" : undefined}
                className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${item.key === focusTodoKey ? "bg-primary-50" : ""}`}
              >
                {item.source === "personal" ? (
                  // 데모 화면과 같은 완료 처리 버튼(누르면 완료 처리·완료 취소)
                  <button
                    type="button"
                    aria-pressed={item.done}
                    disabled={busy}
                    aria-label={`${item.done ? TODO_TEXT.markOpen : TODO_TEXT.markDone}: ${item.title}`}
                    title={item.done ? TODO_TEXT.markOpen : TODO_TEXT.markDone}
                    onClick={() => toggleDone(item)}
                    className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border disabled:cursor-wait disabled:opacity-60 ${
                      item.done ? "border-emerald-500 bg-emerald-500 text-background-50" : "border-background-400 text-transparent hover:border-primary-400 hover:text-primary-400"
                    }`}
                  >
                    <i className="ri-check-line text-[12px]" aria-hidden="true" />
                  </button>
                ) : (
                  <i className="ri-briefcase-4-line w-4 text-foreground-400" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`break-words text-[13px] ${item.done ? "text-foreground-500 line-through" : "text-foreground-950"}`}>{item.title}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-foreground-500">
                    {/* 배정 업무·개인은 아이콘·프로젝트 이름·업무 상태로 구분돼 배지를 두지 않는다. 하는 일이 다른 산출물 승인만 배지로 알린다 */}
                    {item.source === "deliverableApproval" ? (
                      <Badge className="border-primary-200 bg-primary-50 text-primary-700">{TODO_TEXT.sourceApproval}</Badge>
                    ) : (
                      <span className="sr-only">{item.source === "task" ? TODO_TEXT.sourceTask : TODO_TEXT.sourcePersonal}</span>
                    )}
                    {item.projectId !== null && <span>{projectName(item.projectId)}</span>}
                    {item.taskStatus && <StatusBadge status={item.taskStatus} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[item.taskStatus])} />}
                    <TodoJudgmentLink item={item} />
                    <TodoProgress item={item} onSaved={onProgressSaved} onReload={() => reload()} />
                  </div>
                </div>
                {dueBadge(item)}
                <div className="flex gap-1">
                  {item.source === "personal" ? (
                    <>
                      <button type="button" className="btn-ghost px-2 py-1 text-[12px]" disabled={busy} aria-label={`${TODO_TEXT.edit}: ${item.title}`} onClick={() => openEdit(item)}>
                        {TODO_TEXT.edit}
                      </button>
                      <button type="button" className="btn-ghost px-2 py-1 text-[12px] text-rose-600" disabled={busy} aria-label={`${TODO_TEXT.delete}: ${item.title}`} onClick={() => remove(item)}>
                        {TODO_TEXT.delete}
                      </button>
                    </>
                  ) : item.source === "deliverableApproval" && item.projectId !== null ? (
                    <Link className="btn-ghost px-2 py-1 text-[12px]" to={`/projects/${item.projectId}/deliverables`} aria-label={`${MYWORK_APPROVALTAB_TEXT.geomsuhagi}: ${item.title}`}>
                      {MYWORK_APPROVALTAB_TEXT.geomsuhagi}
                    </Link>
                  ) : (
                    item.projectId !== null && (
                      <Link className="btn-ghost px-2 py-1 text-[12px]" to={`/projects/${item.projectId}/kanban`} aria-label={`${TODO_TEXT.openProject}: ${item.title}`}>
                        {TODO_TEXT.openProject}
                      </Link>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
  );

  if (legacyCalendar) {
    const params = new URLSearchParams();
    if (linkedDate) params.set("date", linkedDate);
    const schedule = searchParams.get("schedule");
    if (schedule) params.set("schedule", schedule);
    return <Navigate replace to={`/calendar${params.size > 0 ? `?${params.toString()}` : ""}`} />;
  }

  // 요약 카드는 목록 정렬과 같은 순서(지연 → 오늘 → 임박)로 둔다
  const kpiCards = (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon="ri-alarm-warning-line" label={TODO_TEXT.kpiLate} value={stats.late} hint={TODO_TEXT.kpiLateHint} tone="danger" active={filter === "late"} onClick={() => applyKpi("late")} />
        <KpiCard icon="ri-calendar-check-line" label={TODO_TEXT.kpiToday} value={stats.today} hint={TODO_TEXT.kpiTodayHint} tone="warning" active={filter === "today"} onClick={() => applyKpi("today")} />
        <KpiCard icon="ri-time-line" label={TODO_TEXT.kpiSoon} value={stats.soon} hint={TODO_TEXT.kpiSoonHint} tone="primary" active={filter === "soon"} onClick={() => applyKpi("soon")} />
        <KpiCard icon="ri-checkbox-circle-line" label={TODO_TEXT.kpiDone} value={stats.done} hint={TODO_TEXT.kpiDoneHint} tone="success" active={filter === "done"} onClick={() => applyKpi("done")} />
      </div>
  );

  return (
    <div className="space-y-4">
      <TabBar
        items={TABS.map((t) => ({ key: t.key, label: t.label(), icon: t.icon, count: t.key === "todo" ? stats.open : undefined }))}
        activeKey={tab}
        onChange={(key) => setTab(key as TabKey)}
        ariaLabel={MYWORK_TAB_TEXT.views}
        meta={
          // 데모 화면과 같은 상단 버튼 두 개
          <>
            <button type="button" className="btn-primary whitespace-nowrap" onClick={() => openCreate()}>
              <i className="ri-add-line" aria-hidden="true" /> {TODO_TEXT.add}
            </button>
          </>
        }
      />

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}

      {tab === "todo" && summary && (
        <MyWorkBanner
          name={currentUser.name}
          summary={summary}
          extra={
            riskLine && (
              <p className={`mt-2.5 flex items-start gap-1.5 text-[13px] ${riskLine.tone === "risk" ? "font-semibold" : "opacity-80"}`}>
                <i className={`${riskLine.tone === "risk" ? "ri-alarm-warning-line" : riskLine.tone === "calm" ? "ri-shield-check-line" : "ri-information-line"} mt-px text-[15px]`} aria-hidden="true" />
                {riskLine.text}
              </p>
            )
          }
          action={
            riskLine?.canShowRisk && (
              <button type="button" className="btn-outline whitespace-nowrap bg-surface" onClick={() => applyKpi("risk")}>
                {MY_RISK_TEXT.riskShow}
              </button>
            )
          }
        />
      )}
      {tab === "todo" && progressNotice && (
        <p role="status" className="rounded-md bg-success-soft px-3 py-2 text-caption text-success">
          {progressNotice}
        </p>
      )}
      {tab === "todo" && !nothingYet && kpiCards}
      {tab === "todo" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div ref={listRef} className="scroll-mt-4 xl:col-span-2">
            {todoBody()}
          </div>
          {summary && (
            <MyWorkSidePanels
              summary={summary}
              today={todayText}
              onOpenJournal={() => setTab("journal")}
              weekLoad={ready && !nothingYet ? <MyWeeklyLoad state={weeklyLoad.state} onRetry={weeklyLoad.retry} taskTitle={(projectId, taskId) => taskTitles.get(`${projectId}:${taskId}`) ?? null} /> : undefined}
            />
          )}
        </div>
      )}
      {tab === "approval" && (
        <ServerApprovalList
          items={ready ? ready.active.filter((item) => item.source === "deliverableApproval") : []}
          loading={state.phase === "loading"}
          projectName={projectName}
        />
      )}
      {tab === "journal" && <ServerJournalTab today={today} initialDate={journalDate} onOpenCalendar={openCalendar} />}

      {dialog && (
        <ServerTodoDialog
          mode={dialog.kind}
          initial={dialog.kind === "edit" ? { title: dialog.item.title, dueDate: dialog.item.dueDate } : { title: "", dueDate: dialog.dueDate ?? null }}
          submitting={busy}
          error={dialogError}
          onClose={closeDialog}
          onSubmit={submitDialog}
        />
      )}
    </div>
  );
}

function ServerApprovalList({
  items,
  loading,
  projectName,
}: {
  items: TodoItem[];
  loading: boolean;
  projectName: (projectId: number) => string;
}) {
  if (loading) return <p role="status" className="py-10 text-center text-[13px] text-foreground-500">{TODO_TEXT.loading}</p>;
  if (items.length === 0) {
    return (
      <EmptyState
        icon="ri-shield-check-line"
        title={MYWORK_APPROVALTAB_TEXT.naegeJijeongdoenSeunginYocheongiEopsseup}
        description={MYWORK_APPROVALTAB_TEXT.peurojekteuPmiGeiteuSeunginjaroJijeongha}
      />
    );
  }
  return (
    <ul className="card divide-y divide-background-200">
      {items.map((item) => (
        <li key={item.key} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <i className="ri-shield-check-line w-4 text-primary-500" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="break-words text-[13px] text-foreground-950">{item.title}</p>
            {item.projectId !== null && <p className="mt-0.5 text-[11px] text-foreground-500">{projectName(item.projectId)}</p>}
          </div>
          {item.projectId !== null && (
            <Link className="btn-ghost px-2 py-1 text-[12px]" to={`/projects/${item.projectId}/deliverables`} aria-label={`${MYWORK_APPROVALTAB_TEXT.geomsuhagi}: ${item.title}`}>
              {MYWORK_APPROVALTAB_TEXT.geomsuhagi}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
