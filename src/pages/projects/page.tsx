import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge, HealthBadge } from "@/components/ui/Badge";
import ProgressBar from "@/components/ui/ProgressBar";
import EmptyState from "@/components/ui/EmptyState";
import Avatar from "@/components/ui/Avatar";
import ProjectBanner from "@/features/dashboard/components/ProjectBanner";
import ProjectOverloadLine from "@/features/dashboard/components/ProjectOverloadLine";
import { useProjectMemberships, type MembershipTarget } from "@/features/dashboard/hooks/useProjectMemberships";
import { useProjectRiskSummary, type ProjectRiskReason } from "@/features/dashboard/hooks/useProjectRiskSummary";
import { SCHEDULE_PROJECT_MAX } from "@/features/dashboard/hooks/useProjectSchedules";
import { PROJECT_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { monthDay } from "@/features/dashboard/utils/dateText";
import { SCHEDULE_WINDOW_DAYS } from "@/features/dashboard/utils/projectDashboard";
import { useAuth } from "@/features/auth/authContext";
import { addDays, formatDate, TODAY, today } from "@/utils/date";
import { HEALTH_LABEL, HEALTH_SEVERITY } from "@/utils/ui";
import { projectStages, stageLabelIn } from "@/utils/stages";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { canCreateProject, canViewPortfolio, canViewProject, isExecutive, isRelatedProject, isSystemAdmin, projectDepts } from "@/utils/permission";
import { PROJECT_TEXT, useServerProjectList } from "@/features/project/hooks/useServerProjects";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { RiskScoreCell, RiskSummaryCell } from "@/features/risk/components/ProjectRiskCells";
import { RISK_BRIEF_TEXT } from "@/features/risk/i18n/ko";
import type { Health } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_SORT_LABEL } from "@/shared/i18n/catalog/status";
import { PROJECT_FOCUS_LABEL } from "@/shared/i18n/catalog/status";
import type { ProjectCreatedState } from "@/features/project/components/create/ServerProjectCreateWizard";
import { PORTFOLIO_TEXT, PROJECT_CREATE_TEXT, PROJECT_LIST_TEXT } from "@/features/project/i18n/ko";
import { VISIBILITY_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import { RISK_LEVEL_TO_HEALTH } from "@/shared/codes/codeStore";

type SortKey = "risk" | "progressDesc" | "progressAsc" | "endDate" | "name";
type FocusKey = "ongoing" | "risk" | "done" | "upcoming";
/** 보는 범위: 내가 PM·멤버인 프로젝트 / 볼 수 있는 전체 */
type Scope = "mine" | "all";

const FOCUS_KEYS: FocusKey[] = ["ongoing", "risk", "done", "upcoming"];

/** 예전 목록의 ?focus=late(종료일 경과)는 '일정 위험'에 합쳤다 */
const readFocus = (value: string | null): FocusKey | null =>
  value === "late" ? "risk" : FOCUS_KEYS.find((key) => key === value) ?? null;
const readScope = (value: string | null): Scope | null => (value === "mine" || value === "all" ? value : null);

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "risk", get label() { return PROJECT_SORT_LABEL.risk; } },
  { key: "endDate", get label() { return PROJECT_SORT_LABEL.endDate; } },
  { key: "progressDesc", get label() { return PROJECT_SORT_LABEL.progressDesc; } },
  { key: "progressAsc", get label() { return PROJECT_SORT_LABEL.progressAsc; } },
  { key: "name", get label() { return PROJECT_SORT_LABEL.name; } },
];

const reasonText = (reason: ProjectRiskReason) => {
  if (reason.kind === "endOverdue") return formatLabel(PROJECT_LIST_TEXT.reasonEndOverdue, { days: reason.days });
  if (reason.kind === "milestoneOverdue") return formatLabel(PROJECT_LIST_TEXT.reasonMilestoneOverdue, { milestone: reason.milestone, days: reason.days });
  return reason.days === 0
    ? formatLabel(PROJECT_LIST_TEXT.reasonMilestoneToday, { milestone: reason.milestone })
    : formatLabel(PROJECT_LIST_TEXT.reasonMilestoneSoon, { milestone: reason.milestone, days: reason.days });
};

/**
 * 프로젝트(2026-12-12 목록·현황 통합, SCRUM-185). 탭 없이 한 화면: 배너(+ 경영진 업무 편중 한 줄) → 보는 범위 → 프로젝트 표(위에 요약 필터 칩).
 * 보는 범위(?scope=mine|all)에 따라 배너·칩·표가 같이 바뀐다. 처음에는 내 프로젝트가 있으면 내 프로젝트, 없으면 볼 수 있는 전체로 연다.
 * 배정받은 프로젝트가 없으면 요약 대신 '참여 중인 프로젝트가 없습니다' 안내를 크게 보이고 표는 둘러보기로 둔다.
 * '일정 위험'은 예전 목록의 지연(종료일 경과)과 현황의 주요 일정 위험(마일스톤)을 합친 것이다. 예전 ?view=status 주소도 이 화면을 연다.
 */
export default function ProjectsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode } = useAuth();
  const { projects: allProjects, tasks, users, currentUser } = useDemoStore();
  // api 모드 생성 화면이 서버 생성 성공 뒤에만 넘겨 주는 안내. 이 화면은 들어올 때 서버 목록을 다시 받는다.
  const created = (location.state as Partial<ProjectCreatedState> | null)?.projectCreated ?? null;
  const dismissCreated = () => navigate(location.pathname + location.search, { replace: true, state: null });
  // api 모드: 서버 목록(GET /api/projects)을 받아 화면 프로젝트로 연결하고, 서버 프로젝트만 보여준다.
  const [archivedOnly, setArchivedOnly] = useState(false);
  const { isApi, state: listState, risk: riskState, reload: reloadList } = useServerProjectList(archivedOnly);
  const { codes: riskCodes } = useCommonCodes("RISK_LEVEL");
  const riskOptions = useMemo(
    () =>
      riskCodes
        .map((item) => {
          const health = RISK_LEVEL_TO_HEALTH[item.code];
          return health ? { key: health as Health, label: item.label } : null;
        })
        .filter((item): item is { key: Health; label: string } => item !== null),
    [riskCodes],
  );
  const statusOptions = useMemo(
    () => [...riskOptions, { key: "done" as Health, label: HEALTH_LABEL.done }],
    [riskOptions],
  );
  const baseToday = isApi ? today() : TODAY;
  const visible = useMemo(
    // api: 서버가 볼 수 있는 프로젝트만 준다. 데모: 같은 공개 범위 규칙(03)으로 거른다. 시스템 관리자는 둘 다 없음
    () => (isApi ? allProjects.filter((project) => project.serverId !== undefined) : allProjects).filter((project) => canViewProject(project, currentUser)),
    [isApi, allProjects, currentUser],
  );
  const allowCreate = canCreateProject(currentUser);
  // 경영진의 '내 프로젝트'는 담당 부서(본인 부서·하위 부서) 프로젝트다(요구사항 3.1). 경영진은 만들 수 없다(3.3 PRJ-01 R, 서버 403)
  const exec = isExecutive(currentUser);
  const mineText = exec
    ? { scope: PROJECT_LIST_TEXT.scopeMineExec, title: PROJECT_LIST_TEXT.emptyMineExecTitle, description: PROJECT_LIST_TEXT.emptyMineExecDescription }
    : { scope: PROJECT_LIST_TEXT.scopeMine, title: PROJECT_LIST_TEXT.emptyMineTitle, description: PROJECT_LIST_TEXT.emptyMineDescription };
  // 배너·요약 칩·업무 편중은 예전 현황 탭과 같은 권한(시스템 관리자 제외)
  const allowSummary = canViewPortfolio(currentUser);

  // 목록만으로 멤버인지 모르는 서버 프로젝트(전사·부서 공개이고 PM 아님)는 멤버 API로 확인한다. 경영진은 멤버가 될 수 없어 확인하지 않는다
  const membershipTargets = useMemo<MembershipTarget[]>(
    () =>
      isApi && !exec
        ? visible
            .filter((project) => project.serverId !== undefined && !isRelatedProject(project, currentUser))
            .map((project) => ({ id: project.id, number: project.serverId as number }))
        : [],
    [isApi, exec, visible, currentUser],
  );
  const { state: membership, reload: reloadMembership } = useProjectMemberships(membershipTargets, currentUser.serverUserId);
  const mine = useMemo(
    () => (membership.phase === "ready" ? visible.filter((project) => isRelatedProject(project, currentUser) || membership.memberIds.has(project.id)) : []),
    [membership, visible, currentUser],
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedScope = readScope(searchParams.get("scope"));
  // 주소에 범위가 없으면: 참여 확인이 끝난 뒤 내 프로젝트가 있으면 내 프로젝트, 없으면(신입·미배정) 볼 수 있는 전체
  const scope: Scope | null = requestedScope ?? (membership.phase === "ready" ? (mine.length > 0 ? "mine" : "all") : null);
  // 주소로 내 프로젝트를 골랐어도 참여 확인이 끝나기 전에는 비어 있다고 하지 않는다
  const scopeReady = scope === "all" || (scope === "mine" && membership.phase === "ready");
  const scoped = useMemo(() => (scope === "all" ? visible : scope === "mine" ? mine : []), [scope, visible, mine]);
  // 배정받은 프로젝트가 없는 사람: 남의 프로젝트 요약(배너·칩·업무 편중) 대신 안내를 크게 보이고, 표는 둘러보기로 둔다
  const unassigned = membership.phase === "ready" && mine.length === 0 && visible.length > 0;
  // 보관 보기는 끝난 프로젝트를 찾아보는 용도라 요약(배너·칩·업무 편중)과 배정 안내를 계산하지도 보이지도 않는다
  const summaryOff = unassigned || archivedOnly;
  const changeScope = (next: Scope) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("scope", next);
        params.delete("view");
        return params;
      },
      { replace: true },
    );

  const summary = useProjectRiskSummary(allowSummary && !summaryOff ? scoped : [], baseToday, mode);

  const [search, setSearch] = useState("");
  const [requestedFocus, setFocus] = useState<FocusKey | null>(() => readFocus(searchParams.get("focus")));
  // 칩이 없으면(배정 전·보관 보기) 칩 거르기도 쓰지 않는다
  const focus = summaryOff ? null : requestedFocus;
  const [status, setStatus] = useState<"all" | Health>("all");
  const [dept, setDept] = useState("all");
  const [pm, setPm] = useState("all");
  const [sort, setSort] = useState<SortKey>("risk");

  const depts = Array.from(new Set(scoped.flatMap((p) => projectDepts(p))));
  const pmList = users.filter((u) => scoped.some((p) => p.pmId === u.id));
  const ongoing = useMemo(() => scoped.filter((project) => project.status !== "done"), [scoped]);

  const rows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const filtered = scoped.filter((project) => {
      const matchesKeyword =
        !keyword ||
        project.name.toLowerCase().includes(keyword) ||
        project.code.toLowerCase().includes(keyword) ||
        projectDepts(project).some((name) => name.toLowerCase().includes(keyword));
      const matchesStatus = status === "all" || project.status === status;
      const matchesDept = dept === "all" || projectDepts(project).includes(dept);
      const matchesPm = pm === "all" || project.pmId === pm;
      const matchesFocus =
        focus === null ||
        (focus === "done" && project.status === "done") ||
        (focus === "ongoing" && project.status !== "done") ||
        (focus === "risk" && summary.reasons.has(project.id)) ||
        (focus === "upcoming" && summary.upcomingIds.has(project.id));
      return matchesKeyword && matchesStatus && matchesDept && matchesPm && matchesFocus;
    });

    const riskIndex = new Map(summary.riskOrder.map((id, index) => [id, index]));
    const withProgress = filtered.map((project) => {
      const number = projectNumberOf(project, mode);
      return {
        project,
        progress: displayProjectProgress(tasks, project),
        pmUser: users.find((u) => u.id === project.pmId),
        reason: summary.reasons.get(project.id),
        // 목록 API의 AI 리스크 요약. 모르는 값(받는 중·실패·미분석)은 undefined/null로 두고 정상으로 보지 않는다
        risk: riskState.phase === "ready" && number !== undefined ? riskState.risks.get(number) : undefined,
      };
    });
    // AI 위험 점수가 없으면(미분석·미산정·조회 전) 점수 있는 프로젝트 뒤로 보낸다
    const aiScore = (row: (typeof withProgress)[number]) => row.risk?.riskScore ?? -1;

    withProgress.sort((a, b) => {
      // 일정 위험 순: 위험 사유가 급한 프로젝트 → AI 위험 점수가 높은 순 → 위험 등급(위험 → 주의 → 정상 → 완료) → 종료일이 이른 순
      if (sort === "risk") {
        return (
          (riskIndex.get(a.project.id) ?? Infinity) - (riskIndex.get(b.project.id) ?? Infinity) ||
          aiScore(b) - aiScore(a) ||
          HEALTH_SEVERITY[a.project.status] - HEALTH_SEVERITY[b.project.status] ||
          a.project.endDate.localeCompare(b.project.endDate)
        );
      }
      // 진척률을 아직 모르는 서버 프로젝트(null)는 어느 정렬에서든 뒤로 보낸다
      if ((sort === "progressDesc" || sort === "progressAsc") && (a.progress === null || b.progress === null)) {
        return a.progress === null ? (b.progress === null ? 0 : 1) : -1;
      }
      if (sort === "progressDesc") return (b.progress ?? 0) - (a.progress ?? 0);
      if (sort === "progressAsc") return (a.progress ?? 0) - (b.progress ?? 0);
      if (sort === "endDate") return a.project.endDate < b.project.endDate ? -1 : 1;
      return a.project.name.localeCompare(b.project.name, "ko");
    });
    return withProgress;
  }, [scoped, tasks, users, search, status, dept, pm, focus, sort, summary, riskState, mode]);

  const counts = {
    ongoing: ongoing.length,
    risk: ongoing.filter((project) => summary.reasons.has(project.id)).length,
    done: scoped.length - ongoing.length,
    upcoming: summary.upcoming.length,
  };

  /** 칩은 표를 거른다. 이미 걸린 칩을 다시 누르면 푼다 */
  const applyFocus = (next: FocusKey) => {
    setFocus((current) => (current === next ? null : next));
  };

  const resetFilters = () => {
    setSearch("");
    setStatus("all");
    setDept("all");
    setPm("all");
    setSort("risk");
    setFocus(null);
    setArchivedOnly(false);
  };

  const pending = summary.loading ? "…" : undefined;
  // 요약 필터 칩. 큰 숫자 카드 대신 표 위에 작게 두어 표가 화면의 중심이 되게 한다(요약 문장은 배너가 맡는다)
  const chips: { key: FocusKey; value: number | string; hint: string; alert: boolean }[] = [
    { key: "ongoing", value: counts.ongoing, hint: PROJECT_LIST_TEXT.hintOngoing, alert: false },
    // 종료일 경과는 바로 알지만 마일스톤 위험은 일정을 받아야 알아 받는 동안은 '…'
    { key: "risk", value: pending ?? counts.risk, hint: PROJECT_LIST_TEXT.hintRisk, alert: !pending && counts.risk > 0 },
    { key: "done", value: counts.done, hint: PROJECT_LIST_TEXT.hintDone, alert: false },
    {
      key: "upcoming",
      value: pending ?? counts.upcoming,
      hint: formatLabel(PROJECT_DASHBOARD_TEXT.cardUpcomingHint, { from: monthDay(baseToday), to: monthDay(addDays(baseToday, SCHEDULE_WINDOW_DAYS)) }),
      alert: false,
    },
  ];

  const table = () => {
    if (listState.phase === "loading") {
      return (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {PROJECT_TEXT.loading}
        </p>
      );
    }
    if (listState.phase === "error") {
      return (
        <div role="alert" className="px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{PROJECT_TEXT.loadListFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{listState.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={reloadList}>
            {PROJECT_TEXT.retry}
          </button>
        </div>
      );
    }
    if (visible.length === 0) {
      return (
        <EmptyState
          icon="ri-folder-open-line"
          title={PROJECT_LIST_TEXT.emptyTitle}
          description={isSystemAdmin(currentUser) ? PROJECT_LIST_TEXT.emptyAdminDescription : PROJECT_LIST_TEXT.emptyUserDescription}
          action={
            allowCreate ? (
              <button type="button" className="btn-primary" onClick={() => navigate("/projects/new")}>
                <i className="ri-add-line" aria-hidden="true" /> {BUTTON_TEXT.createProject}
              </button>
            ) : undefined
          }
        />
      );
    }
    if (!scopeReady) {
      return (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {PORTFOLIO_TEXT.membershipChecking}
        </p>
      );
    }
    if (scoped.length === 0) {
      return (
        <EmptyState
          icon="ri-user-search-line"
          title={mineText.title}
          description={mineText.description}
          action={
            <button type="button" className="btn-outline" onClick={() => changeScope("all")}>
              {PROJECT_LIST_TEXT.showAll}
            </button>
          }
        />
      );
    }
    if (rows.length === 0) {
      return (
        <EmptyState
          icon="ri-search-eye-line"
          title={PROJECT_LIST_TEXT.noMatchTitle}
          description={PROJECT_LIST_TEXT.noMatchDescription}
          action={
            <button type="button" className="btn-outline" onClick={resetFilters}>
              {BUTTON_TEXT.resetFilters}
            </button>
          }
        />
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1260px] border-collapse">
          <thead>
            <tr>
              <th className="th">{PROJECT_LIST_TEXT.colNameCode}</th>
              <th className="th w-[116px]">{PROJECT_LIST_TEXT.colDepartment}</th>
              <th className="th w-[102px]">{PROJECT_LIST_TEXT.colPm}</th>
              <th className="th w-[82px]">{PROJECT_LIST_TEXT.colStage}</th>
              <th className="th w-[176px]">{PROJECT_LIST_TEXT.colPeriod}</th>
              <th className="th w-[140px]">{PROJECT_LIST_TEXT.colProgress}</th>
              <th className="th w-[168px]">{PROJECT_LIST_TEXT.colStatus}</th>
              <th className="th w-[84px]">{RISK_BRIEF_TEXT.colScore}</th>
              <th className="th w-[176px]">{RISK_BRIEF_TEXT.colSummary}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ project, progress, pmUser, reason, risk }) => (
              <tr
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                className="cursor-pointer border-b border-background-200 last:border-0 hover:bg-background-100"
              >
                <td className="td">
                  <Link to={`/projects/${project.id}`} className="font-medium text-foreground-950 hover:underline" onClick={(event) => event.stopPropagation()}>
                    {project.name}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-foreground-500">
                    <span className="font-mono">{project.code}</span>
                    {project.visibility === "members" && <Badge className="border-background-300 bg-background-100 text-foreground-500">{VISIBILITY_LABEL.members}</Badge>}
                  </p>
                </td>
                <td className="td text-[12px]">{projectDepts(project).join(", ") || "-"}</td>
                <td className="td">
                  <span className="flex items-center gap-1.5">
                    <Avatar name={pmUser?.name || "?"} size="xs" />
                    <span className="text-[12px]">{pmUser?.name}</span>
                  </span>
                </td>
                <td className="td">
                  {project.serverId !== undefined && !project.serverStageKnown ? (
                    // 목록 API에는 단계 정보가 없어, 상세에서 단계를 받기 전에는 표시하지 않는다.
                    <span className="text-[12px] text-foreground-400" title={PROJECT_LIST_TEXT.stageUnknownHint}>
                      -
                    </span>
                  ) : projectStages(project).length === 0 ? (
                    // 단계를 쓰지 않는 프로젝트(빈 템플릿 등)는 '-'(모름)와 구분해 글로 적는다
                    <span className="text-[12px] text-foreground-500">{PROJECT_LIST_TEXT.stageNone}</span>
                  ) : stageLabelIn(project, project.stage) ? (
                    <Badge className="border-primary-200 bg-primary-50 text-primary-700">{stageLabelIn(project, project.stage)}</Badge>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="td text-[11.5px] text-foreground-600">
                  {formatDate(project.startDate)} ~ {formatDate(project.endDate)}
                </td>
                <td className="td">
                  <ProgressBar value={progress} showLabel />
                </td>
                <td className="td">
                  <HealthBadge health={project.status} />
                  {/* 일정 위험 사유 한 줄(예전 현황 탭의 위험 프로젝트 표를 대신한다) */}
                  {reason && <p className={`mt-1 text-[11px] font-medium ${reason.kind === "milestoneSoon" ? "text-warning" : "text-danger"}`}>{reasonText(reason)}</p>}
                </td>
                <td className="td">
                  <RiskScoreCell state={riskState.phase} risk={risk} />
                </td>
                <td className="td">
                  <RiskSummaryCell state={riskState.phase} risk={risk} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const showSummary = allowSummary && scopeReady && scoped.length > 0 && !summaryOff;

  return (
    <div className="space-y-4">
      {created && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12px] text-emerald-800">
          <span>
            <i className="ri-checkbox-circle-line mr-1" aria-hidden="true" />
            {formatLabel(PROJECT_CREATE_TEXT.created, { name: created.name })}
          </span>
          <span className="flex items-center gap-3">
            <Link to={`/projects/${created.id}`} className="font-medium underline underline-offset-2">
              {PROJECT_CREATE_TEXT.openCreated}
            </Link>
            <button type="button" className="underline underline-offset-2" onClick={dismissCreated}>
              {BUTTON_TEXT.close}
            </button>
          </span>
        </div>
      )}

      {showSummary && <ProjectBanner ongoing={ongoing} summary={summary} />}
      {showSummary && <ProjectOverloadLine summary={summary} />}
      {unassigned && !archivedOnly && scope === "all" && (
        <section aria-label={mineText.title} className="card">
          <EmptyState
            icon="ri-user-add-line"
            title={mineText.title}
            description={allowCreate ? PROJECT_LIST_TEXT.emptyMineCreateDescription : mineText.description}
            action={
              allowCreate ? (
                <button type="button" className="btn-primary" onClick={() => navigate("/projects/new")}>
                  <i className="ri-add-line" aria-hidden="true" /> {BUTTON_TEXT.createProject}
                </button>
              ) : undefined
            }
          />
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* 보는 범위: 배너·칩·표가 같이 바뀐다 */}
        <div role="group" aria-label={PROJECT_LIST_TEXT.scopeLabel} className="flex items-center gap-1 rounded-lg border border-background-300 bg-background-50 p-1">
          {(
            [
              { key: "mine", label: mineText.scope, count: membership.phase === "ready" ? mine.length : "…" },
              { key: "all", label: PROJECT_LIST_TEXT.scopeAll, count: visible.length },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={scope === item.key}
              onClick={() => changeScope(item.key)}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 text-[12.5px] font-medium ${scope === item.key ? "bg-primary-500 text-background-50" : "text-foreground-600 hover:bg-background-100"}`}
            >
              {item.label}
              <span className="text-[11px] tabular-nums opacity-80">{item.count}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isApi && (
            <button type="button" className={archivedOnly ? "btn-primary" : "btn-outline"} aria-pressed={archivedOnly} onClick={() => setArchivedOnly((current) => !current)}>
              <i className="ri-archive-line" />
              {PROJECT_LIST_TEXT.archiveOnly}
            </button>
          )}
          <button type="button" className="btn-outline" onClick={resetFilters}>
            <i className="ri-refresh-line" />
            {BUTTON_TEXT.resetFilters}
          </button>
          {/* 만들 수 없는 사람(경영진·시스템 관리자)에게는 버튼을 두지 않는다 */}
          {allowCreate && (
            <button type="button" className="btn-primary" onClick={() => navigate("/projects/new")}>
              <i className="ri-add-line" />
              {BUTTON_TEXT.createProject}
            </button>
          )}
        </div>
      </div>

      {scope === "mine" && membership.phase === "ready" && (membership.failed > 0 || membership.truncated) && (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[12px] text-warning">
          <i className="ri-error-warning-line" aria-hidden="true" />
          {membership.failed > 0 && <span>{formatLabel(PORTFOLIO_TEXT.membershipFailed, { count: membership.failed })}</span>}
          {membership.truncated && <span>{formatLabel(PORTFOLIO_TEXT.membershipTruncated, { max: SCHEDULE_PROJECT_MAX })}</span>}
          {membership.failed > 0 && (
            <button type="button" className="cursor-pointer font-semibold underline" onClick={reloadMembership}>
              {PROJECT_TEXT.retry}
            </button>
          )}
        </p>
      )}
      {showSummary && (summary.failed > 0 || summary.truncated) && (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[12px] text-warning">
          <i className="ri-error-warning-line" aria-hidden="true" />
          {summary.failed > 0 && <span>{formatLabel(PROJECT_DASHBOARD_TEXT.partialFailed, { count: summary.failed })}</span>}
          {summary.truncated && <span>{formatLabel(PROJECT_DASHBOARD_TEXT.truncated, { count: SCHEDULE_PROJECT_MAX })}</span>}
          {summary.failed > 0 && (
            <button type="button" className="cursor-pointer font-semibold underline" onClick={summary.reload}>
              {PROJECT_DASHBOARD_TEXT.retry}
            </button>
          )}
        </p>
      )}

      <div>
        <section className="card overflow-hidden">
          {showSummary && (
            // 누르면 표를 거르고, 이미 눌린 칩을 다시 누르면 푼다
            <div role="group" aria-label={PROJECT_LIST_TEXT.focusGroupLabel} className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 pt-3 pb-2.5">
              {chips.map((chip) => {
                const pressed = focus === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={pressed}
                    title={chip.hint}
                    onClick={() => applyFocus(chip.key)}
                    className={`flex min-h-[28px] items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-medium ${pressed ? "border-primary-500 bg-primary-500 text-background-50" : "border-background-300 bg-background-50 text-foreground-700 hover:border-primary-300"}`}
                  >
                    {PROJECT_FOCUS_LABEL[chip.key]}
                    <span className={`tabular-nums font-semibold ${!pressed && chip.alert ? "text-danger" : ""}`}>{chip.value}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
            <div className="relative min-w-[220px] flex-1">
              <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-foreground-400" />
              <input className="field pl-8 text-[12.5px]" placeholder={PROJECT_LIST_TEXT.searchPlaceholder} aria-label={PROJECT_LIST_TEXT.searchPlaceholder} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <select className="field w-auto min-w-[104px] text-[12.5px]" aria-label={PROJECT_LIST_TEXT.allStatuses} value={status} onChange={(e) => setStatus(e.target.value as "all" | Health)}>
              <option value="all">{PROJECT_LIST_TEXT.allStatuses}</option>
              {statusOptions.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[116px] text-[12.5px]" aria-label={PROJECT_LIST_TEXT.allDepartments} value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="all">{PROJECT_LIST_TEXT.allDepartments}</option>
              {depts.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[110px] text-[12.5px]" aria-label={PROJECT_LIST_TEXT.allPms} value={pm} onChange={(e) => setPm(e.target.value)}>
              <option value="all">{PROJECT_LIST_TEXT.allPms}</option>
              {pmList.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[130px] text-[12.5px]" aria-label={PROJECT_LIST_TEXT.sortLabel} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {table()}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-background-200 bg-background-100 px-4 py-2.5 text-[11.5px] text-foreground-500">
            <span>{formatLabel(PROJECT_LIST_TEXT.footerCount, { total: scoped.length, shown: rows.length })}</span>
            <span>
              {PROJECT_LIST_TEXT.progressFormulaNote} · {PROJECT_LIST_TEXT.footerRowHint}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
