import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import InfoTip from "@/components/ui/InfoTip";
import TabBar from "@/components/ui/TabBar";
import ApprovalTab from "@/features/mywork/components/ApprovalTab";
import KpiCard from "@/features/mywork/components/KpiCard";
import { useAuth } from "@/features/auth/authContext";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import MyWorkDashboard from "@/features/dashboard/components/MyWorkDashboard";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import ServerTodoDialog from "@/features/mywork/components/ServerTodoDialog";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { useTodoMutations } from "@/features/mywork/hooks/useTodoMutations";
import { useServerTodos } from "@/features/mywork/hooks/useServerTodos";
import { TODO_TEXT } from "@/features/mywork/i18n/ko";
import { MYWORK_APPROVALTAB_TEXT } from "@/features/mywork/i18n/literal/approvalTab";
import { isTaskFilter, loadTaskFilter, saveTaskFilter, TASK_FILTERS, type TaskFilter } from "@/features/mywork/utils/filters";
import { matchesFilter, todoStats } from "@/features/mywork/utils/todoRules";
import { TASK_STATUS_TO_CODE } from "@/shared/codes/codeStore";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

type TabKey = "overview" | "todo" | "approval" | "journal";

const TAB_STORAGE_KEY = "corevia-mywork-tab";
const isTabKey = (value: string | null): value is TabKey => value === "overview" || value === "todo" || value === "approval" || value === "journal";

/** 마지막으로 본 탭(다른 화면에서 돌아왔을 때 그대로 연다). 처음에는 현황(로그인 후 첫 화면) */
const loadTab = (): TabKey => {
  try {
    const saved = sessionStorage.getItem(TAB_STORAGE_KEY);
    return isTabKey(saved) ? saved : "overview";
  } catch {
    return "overview";
  }
};

/** 주소의 날짜(YYYY-MM-DD, 실제 있는 날짜만) */
const validDate = (value: string | null): string | undefined => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : undefined;
};
// 캘린더는 사이드바 메뉴(/calendar)로 옮겼다. 현황은 없앤 전체 현황의 '내 업무 현황'이다(2026-12-09)
const TABS: { key: TabKey; icon: string; label: () => string }[] = [
  { key: "overview", icon: "ri-dashboard-line", label: () => MYWORK_TAB_TEXT.overview },
  { key: "todo", icon: "ri-checkbox-multiple-line", label: () => MYWORK_TAB_TEXT.todo },
  { key: "approval", icon: "ri-shield-check-line", label: () => MYWORK_TAB_TEXT.approval },
  { key: "journal", icon: "ri-file-text-line", label: () => MYWORK_TAB_TEXT.journal },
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
 * 할 일 탭은 개인 TODO + 배정 업무 통합 목록을 그린다. 변경은 성공 응답 뒤에 목록을 다시 받아 반영한다. 배정 업무는 이 화면에서 상태를 바꾸지 않는다.
 * 현황 탭은 없앤 전체 현황의 내 업무 현황(MyWorkDashboard), 업무일지 탭은 06-2 API로 그린다. 캘린더는 /calendar로 옮겼다. 산출물 승인 요청은 내 TODO에 함께 오고, api 모드 검수 탭도 그 항목만 보여 준다.
 * 오늘은 api 모드는 실제 한국 날짜, 데모 모드는 데모 기준일이다.
 */
export default function ServerMyWorkPage() {
  const { projects } = useDemoStore();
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
  const [tab, setTab] = useState<TabKey>(() => {
    const requested = searchParams.get("tab");
    return isTabKey(requested) ? requested : loadTab();
  });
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
  // 현황의 "지연 업무 보기" 등은 ?filter=로 목록 필터를 정해 연다
  const [filter, setFilterState] = useState<TaskFilter>(() => {
    const requested = searchParams.get("filter");
    return requested !== null && isTaskFilter(requested) ? requested : loadTaskFilter();
  });
  const { dialog, dialogError, busy, notice, submitDialog, toggleDone, remove, closeDialog, openCreate, openEdit } = useTodoMutations(reload);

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
  const stats = ready ? todoStats(ready.active, ready.done) : { today: 0, soon: 0, late: 0, open: 0, done: 0 };
  const all = ready ? [...ready.active, ...ready.done] : [];
  const visible = all.filter((item) => matchesFilter(item, filter));
  const counts: Record<TaskFilter, number> = {
    open: stats.open,
    today: stats.today,
    soon: stats.soon,
    late: stats.late,
    done: stats.done,
    all: all.length,
  };
  const projectName = (projectId: number) => findProjectByNumber(projects, projectId, mode)?.name ?? `#${projectId}`;

  const applyKpi = (next: TaskFilter) => {
    setFilter(next);
    setTab("todo");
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
          <ul className="card divide-y divide-background-200">
            {visible.map((item) => (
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
                    <Badge className={item.source === "personal" ? "border-background-300 text-foreground-600" : "border-primary-200 bg-primary-50 text-primary-700"}>
                      {item.source === "task" ? TODO_TEXT.sourceTask : item.source === "deliverableApproval" ? TODO_TEXT.sourceApproval : TODO_TEXT.sourcePersonal}
                    </Badge>
                    {item.projectId !== null && <span>{projectName(item.projectId)}</span>}
                    {item.taskStatus && <StatusBadge status={item.taskStatus} label={taskStatusLabelOf(TASK_STATUS_TO_CODE[item.taskStatus])} />}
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
                    <Link className="btn-ghost px-2 py-1 text-[12px]" to={`/projects/${item.projectId}/collab/deliverables`} aria-label={`${MYWORK_APPROVALTAB_TEXT.geomsuhagi}: ${item.title}`}>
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
        )}
      </div>
    );
  };

  if (legacyCalendar) {
    const params = new URLSearchParams();
    if (linkedDate) params.set("date", linkedDate);
    const schedule = searchParams.get("schedule");
    if (schedule) params.set("schedule", schedule);
    return <Navigate replace to={`/calendar${params.size > 0 ? `?${params.toString()}` : ""}`} />;
  }

  // 요약 카드는 할 일 탭에만 둔다(현황 탭의 카드와 겹치지 않게)
  const kpiCards = (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon="ri-calendar-check-line" label={TODO_TEXT.kpiToday} value={stats.today} hint={TODO_TEXT.kpiTodayHint} tone="warning" active={filter === "today"} onClick={() => applyKpi("today")} />
        <KpiCard icon="ri-time-line" label={TODO_TEXT.kpiSoon} value={stats.soon} hint={TODO_TEXT.kpiSoonHint} tone="primary" active={filter === "soon"} onClick={() => applyKpi("soon")} />
        <KpiCard icon="ri-alarm-warning-line" label={TODO_TEXT.kpiLate} value={stats.late} hint={TODO_TEXT.kpiLateHint} tone="danger" active={filter === "late"} onClick={() => applyKpi("late")} />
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

      {tab === "overview" && <MyWorkDashboard today={today ?? kstToday()} />}
      {tab === "todo" && kpiCards}
      {tab === "todo" && todoBody()}
      {tab === "approval" && mode !== "api" && <ApprovalTab />}
      {tab === "approval" && mode === "api" && (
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
            <Link className="btn-ghost px-2 py-1 text-[12px]" to={`/projects/${item.projectId}/collab/deliverables`} aria-label={`${MYWORK_APPROVALTAB_TEXT.geomsuhagi}: ${item.title}`}>
              {MYWORK_APPROVALTAB_TEXT.geomsuhagi}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
