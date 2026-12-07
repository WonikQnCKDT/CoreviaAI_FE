import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import MyWorkDashboard from "@/features/dashboard/components/MyWorkDashboard";
import ProjectDashboard from "@/features/dashboard/components/ProjectDashboard";
import { DASHBOARD_TAB_TEXT, PROJECT_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import RiskScoreBadge from "@/components/ui/RiskScoreBadge";
import ProgressBar from "@/components/ui/ProgressBar";
import EmptyState from "@/components/ui/EmptyState";
import NoAccess from "@/components/ui/NoAccess";
import Avatar from "@/components/ui/Avatar";
import { formatDate, TODAY, diffDays } from "@/utils/date";
import { HEALTH_LABEL, STAGES, riskLevel } from "@/utils/ui";
import { isBuiltInStage, stageLabel, stageLabelIn } from "@/utils/stages";
import { displayProjectProgress } from "@/features/task/utils/taskTree";
import { canViewPortfolio, canViewProject, isRelatedProject } from "@/utils/permission";
import { useProjectMemberships, type MembershipTarget } from "@/features/dashboard/hooks/useProjectMemberships";
import { SCHEDULE_PROJECT_MAX } from "@/features/dashboard/hooks/useProjectSchedules";
import { NO_DEPARTMENT } from "@/features/project/utils/serverProject";
import type { Health, Project, StageKey } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { COMMON_UI_TEXT } from "@/shared/i18n/catalog/common";
import { PORTFOLIO_TEXT, PROJECT_LIST_TEXT } from "@/features/project/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { useCommonCodes } from "@/shared/codes/useCommonCodes";
import { RISK_LEVEL_TO_HEALTH } from "@/shared/codes/codeStore";
import { PROJECT_TEXT, useServerProjectList } from "@/features/project/hooks/useServerProjects";

type DashboardTab = "mywork" | "projects";
const isDashboardTab = (value: string | null): value is DashboardTab => value === "mywork" || value === "projects";

/** 완료되지 않았는데 종료일이 지난 프로젝트. 렌더링 값에 의존하지 않아 컴포넌트 밖에 둔다 */
const isLateProject = (project: Project) => project.status !== "done" && project.endDate < TODAY;

export default function PortfolioPage() {
  const navigate = useNavigate();
  const { currentUser, projects: allProjects, tasks, users } = useDemoStore();
  // api 모드는 서버 목록을 직접 받고(진척률은 상세에서 채운다) 서버 프로젝트만 보인다. 데모 프로젝트를 섞지 않는다
  const { isApi, state: listState, reload: reloadList } = useServerProjectList();
  const projects = useMemo(
    () => (isApi ? allProjects.filter((project) => project.serverId !== undefined) : allProjects),
    [isApi, allProjects],
  );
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
  const [status, setStatus] = useState<"all" | Health>("all");
  const [stage, setStage] = useState<"all" | StageKey>("all");
  const [dept, setDept] = useState("all");
  const [pm, setPm] = useState("all");
  const [risk, setRisk] = useState<"all" | Health>("all");
  const listRef = useRef<HTMLDivElement | null>(null);
  const { mode } = useAuth();
  // 데모 모드는 데모 기준일, api 모드는 한국 날짜(내 업무 화면과 같다)
  const today = mode === "api" ? kstToday() : TODAY;
  // 탭은 주소(?tab=)에 둔다. 기본은 프로젝트 현황(전체 현황의 원래 내용)
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const tab: DashboardTab = isDashboardTab(requestedTab) ? requestedTab : "projects";

  const allowed = canViewPortfolio(currentUser);

  const visible = useMemo(() => (allowed ? projects.filter((project) => canViewProject(project, currentUser)) : []), [allowed, projects, currentUser]);
  // 목록만으로 본인 관련인지 모르는 서버 프로젝트(전사 공개, PM 아님)는 멤버 API로 참여 여부를 확인한다
  const membershipTargets = useMemo<MembershipTarget[]>(
    () =>
      isApi
        ? visible
            .filter((project) => project.serverId !== undefined && !isRelatedProject(project, currentUser))
            .map((project) => ({ id: project.id, number: project.serverId as number }))
        : [],
    [isApi, visible, currentUser],
  );
  const { state: membership, reload: reloadMembership } = useProjectMemberships(membershipTargets, currentUser.serverUserId);

  // 전체 현황은 본인 관련 프로젝트만 보인다(데모·api 같은 기준, isRelatedProject)
  const scoped = useMemo(() => {
    if (membership.phase !== "ready") return [];
    // 주관 부서 없이 만든 데모 프로젝트도 서버 프로젝트처럼 '-'로 보인다
    return visible
      .filter((project) => isRelatedProject(project, currentUser) || membership.memberIds.has(project.id))
      .map((project) => (project.dept ? project : { ...project, dept: NO_DEPARTMENT }));
  }, [visible, membership, currentUser]);

  // 기본 단계 + 볼 수 있는 프로젝트가 지금 있는 사용자 정의 단계
  const stageOptions = useMemo<StageKey[]>(
    () => [...STAGES.map(({ key }) => key), ...new Set(scoped.filter((p) => stageLabelIn(p, p.stage) !== null && !isBuiltInStage(p.stage)).map((p) => p.stage))],
    [scoped],
  );

  const rows = useMemo(() => {
    return scoped
      .filter((project) => {
        const matchesStatus = status === "all" || project.status === status;
        const matchesStage = stage === "all" || (project.stage === stage && stageLabelIn(project, stage) !== null);
        const matchesDept = dept === "all" || project.dept === dept;
        const matchesPm = pm === "all" || project.pmId === pm;
        const matchesRisk = risk === "all" || riskLevel(project.riskScore) === risk;
        return matchesStatus && matchesStage && matchesDept && matchesPm && matchesRisk;
      })
      .map((project) => ({
        project,
        progress: displayProjectProgress(tasks, project),
        pmUser: users.find((u) => u.id === project.pmId),
        level: riskLevel(project.riskScore),
        late: isLateProject(project),
      }))
      .sort((a, b) => {
        if (a.late !== b.late) return a.late ? -1 : 1;
        return b.project.riskScore - a.project.riskScore;
      });
  }, [scoped, status, stage, dept, pm, risk, tasks, users]);

  const gradeCounts = useMemo(() => {
    const base = { danger: 0, caution: 0, normal: 0, done: 0 };
    scoped.forEach((project) => {
      base[riskLevel(project.riskScore)] += 1;
    });
    return base;
  }, [scoped]);

  const depts = Array.from(new Set(scoped.map((p) => p.dept)));
  const pmList = users.filter((u) => scoped.some((p) => p.pmId === u.id));
  // 위쪽 대시보드는 필터와 관계없이 볼 수 있는 프로젝트 전체 기준
  const dashboardProjects = useMemo(() => scoped.map((project) => ({ project, progress: displayProjectProgress(tasks, project) })), [scoped, tasks]);

  if (!allowed) {
    return (
      <NoAccess
        title={PORTFOLIO_TEXT.noAccessTitle}
        description={PORTFOLIO_TEXT.noAccessDescription}
        requiredRole={PORTFOLIO_TEXT.requiredRole}
      />
    );
  }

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

  const resetFilters = () => {
    setStatus("all");
    setStage("all");
    setDept("all");
    setPm("all");
    setRisk("all");
  };

  const showList = () => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const selectTab = (next: DashboardTab) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", next);
        return params;
      },
      { replace: true },
    );
  const tabButton = (key: DashboardTab, label: string) => (
    <button
      key={key}
      type="button"
      role="tab"
      id={`portfolio-tab-${key}`}
      aria-selected={tab === key}
      aria-controls={`portfolio-panel-${key}`}
      tabIndex={tab === key ? 0 : -1}
      onClick={() => selectTab(key)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const next = key === "mywork" ? "projects" : "mywork";
        selectTab(next);
        document.getElementById(`portfolio-tab-${next}`)?.focus();
      }}
      className={`relative min-h-11 flex-1 cursor-pointer rounded-xl border text-[14px] font-semibold transition ${
        tab === key ? "border-info-line bg-action-soft text-fg-selected" : "border-line bg-surface text-fg-muted hover:bg-surface-hover"
      }`}
    >
      {label}
      {tab === key && <span className="absolute bottom-1 left-1/2 h-[3px] w-28 -translate-x-1/2 rounded-full bg-action" aria-hidden="true" />}
    </button>
  );

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={DASHBOARD_TAB_TEXT.tabsLabel} className="flex gap-3">
        {tabButton("mywork", DASHBOARD_TAB_TEXT.myWork)}
        {tabButton("projects", DASHBOARD_TAB_TEXT.projects)}
      </div>

      {tab === "mywork" ? (
        <div role="tabpanel" id="portfolio-panel-mywork" aria-labelledby="portfolio-tab-mywork">
          <MyWorkDashboard today={today} />
        </div>
      ) : (
      <div role="tabpanel" id="portfolio-panel-projects" aria-labelledby="portfolio-tab-projects" className="space-y-4">
      {membership.phase === "ready" && (membership.failed > 0 || membership.truncated) && (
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
      {membership.phase === "loading" ? (
        <p role="status" className="px-4 py-12 text-center text-sm text-foreground-500">
          {PORTFOLIO_TEXT.membershipChecking}
        </p>
      ) : scoped.length === 0 ? (
        <EmptyState icon="ri-inbox-line" title={PORTFOLIO_TEXT.emptyProjectsTitle} description={PORTFOLIO_TEXT.emptyProjectsDescription} />
      ) : (
        <ProjectDashboard projects={dashboardProjects} today={today} onShowList={showList} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground-950">{PROJECT_DASHBOARD_TEXT.tableTitle}</h2>
          <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-foreground-500">
            <span className="inline-flex items-center gap-1 rounded border border-background-300 bg-background-50 px-1.5 py-[1px] text-[10px] font-medium text-foreground-600">
              <i className="ri-eye-line" /> {PORTFOLIO_TEXT.readOnly}
            </span>
            {PORTFOLIO_TEXT.scopeViewable} {scoped.length}{COMMON_UI_TEXT.countUnit}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-outline" onClick={resetFilters}>
            <i className="ri-refresh-line" /> {BUTTON_TEXT.resetFilters}
          </button>
          <Link to="/projects" className="btn-primary">
            <i className="ri-folder-line" /> {COMMON_UI_TEXT.goToProjects}
          </Link>
        </div>
      </div>

      <div ref={listRef} className="scroll-mt-20">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-4 py-3">
            <select className="field w-auto min-w-[104px] text-[12.5px]" value={status} onChange={(e) => setStatus(e.target.value as "all" | Health)}>
              <option value="all">{PROJECT_LIST_TEXT.allStatuses}</option>
              {statusOptions.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[104px] text-[12.5px]" value={stage} onChange={(e) => setStage(e.target.value as "all" | StageKey)}>
              <option value="all">{PORTFOLIO_TEXT.allStages}</option>
              {stageOptions.map((key) => (
                <option key={key} value={key}>
                  {stageLabel(key)}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[116px] text-[12.5px]" value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="all">{PROJECT_LIST_TEXT.allDepartments}</option>
              {depts.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[110px] text-[12.5px]" value={pm} onChange={(e) => setPm(e.target.value)}>
              <option value="all">{PROJECT_LIST_TEXT.allPms}</option>
              {pmList.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <select className="field w-auto min-w-[112px] text-[12.5px]" value={risk} onChange={(e) => setRisk(e.target.value as "all" | Health)}>
              <option value="all">{PORTFOLIO_TEXT.allGrades}</option>
              {riskOptions.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-1">
              {riskOptions.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRisk(risk === key ? "all" : key)}
                  className={`flex cursor-pointer items-center gap-1 rounded-full border px-2 py-[2px] text-[10.5px] font-medium transition ${
                    risk === key
                      ? "border-primary-300 bg-primary-50 text-primary-700"
                      : "border-background-300 bg-background-50 text-foreground-600 hover:bg-background-100"
                  }`}
                >
                  {label} <span className="tabular-nums">{gradeCounts[key]}</span>
                </button>
              ))}
            </div>
            <span className="ml-auto text-[11.5px] text-foreground-500">
              {formatLabel(PORTFOLIO_TEXT.filteredCount, { total: scoped.length, shown: rows.length })}
            </span>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon="ri-search-eye-line"
              title={PORTFOLIO_TEXT.noMatchTitle}
              description={PORTFOLIO_TEXT.noMatchDescription}
              action={
                <button type="button" className="btn-outline" onClick={resetFilters}>
                  {BUTTON_TEXT.resetFilters}
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse">
                <thead>
                  <tr>
                    <th className="th">{PROJECT_LIST_TEXT.colNameCode}</th>
                    <th className="th w-[122px]">{PROJECT_LIST_TEXT.colDepartment}</th>
                    <th className="th w-[104px]">{PROJECT_LIST_TEXT.colPm}</th>
                    <th className="th w-[84px]">{PORTFOLIO_TEXT.colStageShort}</th>
                    <th className="th w-[184px]">{PROJECT_LIST_TEXT.colPeriod}</th>
                    <th className="th w-[148px]">{PROJECT_LIST_TEXT.colProgress}</th>
                    <th className="th w-[86px]">{PROJECT_LIST_TEXT.colStatus}</th>
                    <th className="th w-[98px]">{PORTFOLIO_TEXT.colDeadline}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ project, progress, pmUser, late }) => {
                    const dday = diffDays(TODAY, project.endDate);
                    return (
                      <tr
                        key={project.id}
                        onClick={() => navigate(`/projects/${project.id}`)}
                        className="cursor-pointer border-b border-background-200 last:border-0 hover:bg-background-100"
                      >
                        <td className="td">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium text-foreground-950">
                            <span className="truncate">{project.name}</span>
                            {late && <Badge className="border-rose-200 bg-rose-50 text-rose-600">{PORTFOLIO_TEXT.lateBadge}</Badge>}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-foreground-500">{project.code}</p>
                        </td>
                        <td className="td text-[12px]">{project.dept}</td>
                        <td className="td">
                          <span className="flex items-center gap-1.5">
                            <Avatar name={pmUser?.name || "?"} size="xs" />
                            <span className="text-[12px]">{pmUser?.name}</span>
                          </span>
                        </td>
                        <td className="td">
                          {stageLabelIn(project, project.stage) ? (
                            <Badge className="border-primary-200 bg-primary-50 text-primary-700">{stageLabelIn(project, project.stage)}</Badge>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="td text-[11.5px] text-foreground-600">
                          {formatDate(project.startDate)} ~ {formatDate(project.endDate)}
                        </td>
                        <td className="td">
                          <ProgressBar value={progress} showLabel color={late ? "bg-rose-500" : "bg-primary-500"} />
                        </td>
                        <td className="td">
                          <RiskScoreBadge score={project.riskScore} health={project.status} />
                        </td>
                        <td className="td">
                          <span
                            className={`text-[11.5px] font-medium ${
                              dday < 0 ? "text-rose-600" : dday <= 14 ? "text-amber-600" : "text-foreground-600"
                            }`}
                          >
                            {project.status === "done"
                              ? PORTFOLIO_TEXT.ended
                              : dday < 0
                                ? formatLabel(PORTFOLIO_TEXT.overdueDays, { days: Math.abs(dday) })
                                : `D-${dday}`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-background-200 bg-background-100 px-4 py-2.5 text-[11px] text-foreground-500">
            <span>{PORTFOLIO_TEXT.footerRowHint}</span>
            <Link to="/projects" className="flex items-center gap-1 font-medium text-primary-600 hover:text-primary-700">
              <i className="ri-folder-line" /> {PORTFOLIO_TEXT.viewSameInProjects}
            </Link>
          </div>
        </section>
      </div>
      </div>
      )}
    </div>
  );
}