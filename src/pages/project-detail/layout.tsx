import { Link, Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { fromDemoNumber } from "@/shared/demo/demoIds";
import EmptyState from "@/components/ui/EmptyState";
import { canEditProject, canViewProject, isProjectMember, isProjectPm } from "@/utils/permission";
import { PROJECT_TEXT, useServerProjectDetail } from "@/features/project/hooks/useServerProjects";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { COMMON_UI_TEXT } from "@/shared/i18n/catalog/common";
import { formatLabel } from "@/shared/i18n/store";
import type { ProjectOutletContext } from "@/features/project/hooks/useProjectOutlet";
import { PROJECT_FEATURE_LABEL, PROJECT_FEATURE_OFF_TEXT, PROJECT_INACTIVITY_TEXT } from "@/features/project/i18n/ko";
import { featureOfPath, firstEnabledPath, isPathEnabled } from "@/features/project/utils/projectMenu";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";
import { keepProjectActive, restoreInactiveProject } from "@/features/project/api/projectApi";
import { isPastInactivityThreshold } from "@/features/project/utils/serverProject";

interface TabItem {
  readonly label: string;
  basePath: string;
  children?: { readonly label: string; path: string }[];
}

/** 메뉴 항목. 문구는 읽을 때마다 현재 언어로 바꾼다(모듈을 불러올 때 고정하지 않는다). */
const item = (name: keyof typeof PROJECT_MENU_TEXT, path: string) => ({
  path,
  get label() {
    return PROJECT_MENU_TEXT[name];
  },
});

const group = (name: keyof typeof PROJECT_MENU_TEXT, basePath: string, children?: { readonly label: string; path: string }[]): TabItem => ({
  basePath,
  children,
  get label() {
    return PROJECT_MENU_TEXT[name];
  },
});

const OVERVIEW_BASE = "";
const COLLAB_BASE = "collab";
const NOTES_BASE = "notes";

const TABS: TabItem[] = [
  group("overview", OVERVIEW_BASE, [item("overview", ""), item("missing", "missing")]),
  group("workPlan", "wbs", [item("wbs", "wbs"), item("gantt", "gantt"), item("kanban", "kanban"), item("wbsDraft", "wbs/draft")]),
  group("issues", "issues"),
  group("files", "files"),
  // 노트는 노트 화면에서 그 프로젝트의 문서를 연다(아래 NOTES_BASE). 업무일지는 프로젝트에 두지 않는다
  group("projectNotes", NOTES_BASE),
  // 회의록은 협업 문서에서 쓰고 관리한다
  group("collab", COLLAB_BASE, [
    item("board", "collab/board"),
    item("meeting", "collab/meetings"),
    item("deliverables", "collab/deliverables"),
  ]),
  group("risk", "risk"),
  group("report", "report"),
  group("settings", "settings"),
];

export default function ProjectDetailLayout() {
  const { projectId } = useParams();
  const location = useLocation();
  const { projects, currentUser } = useDemoStore();
  const { mode } = useAuth();
  const navRef = useRef<HTMLElement | null>(null);
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const [inactivityError, setInactivityError] = useState(false);
  const [inactivityBusy, setInactivityBusy] = useState(false);

  // api 모드: 들어올 때마다 서버 상세·폭포수 단계를 받아 화면 프로젝트에 반영한다.
  const { state: serverState, reload: reloadServer } = useServerProjectDetail(projectId);
  const found = projects.find((p) => p.id === projectId);
  // 볼 수 없는 프로젝트(공개 범위 밖·시스템 관리자)는 없는 것처럼 보인다(03: 404, 존재 비노출)
  const project = serverState.phase === "notFound" || !canViewProject(found, currentUser) ? undefined : found;

  const suffix = location.pathname.split(`/projects/${projectId}`)[1]?.replace(/^\//, "") || "";
  const activeGroup =
    TABS.find((tab) => tab.children?.some((child) => child.path === suffix)) ||
    TABS.find((tab) => tab.basePath === suffix);

  // 작은 화면에서 메뉴를 가로로 넘겨도 선택된 메뉴가 항상 보이도록 합니다.
  useEffect(() => {
    const nav = navRef.current;
    const active = activeRef.current;
    if (!nav || !active) return;
    const left = active.offsetLeft - nav.clientWidth / 2 + active.clientWidth / 2;
    nav.scrollTo({ left: Math.max(left, 0), behavior: "smooth" });
  }, [suffix]);

  // 데모 모드의 api 화면은 숫자 ID로 링크한다(/projects/1). 데모 프로젝트 ID(p1)로 바꿔 같은 화면을 연다.
  const demoAlias = !found && mode !== "api" && projectId && /^\d+$/.test(projectId) ? fromDemoNumber("project", Number(projectId)) : null;
  if (demoAlias && projects.some((p) => p.id === demoAlias)) {
    return <Navigate replace to={`${location.pathname.replace(`/projects/${projectId}`, `/projects/${demoAlias}`)}${location.search}`} />;
  }

  if (!project && serverState.phase === "loading") {
    return (
      <p role="status" className="card px-4 py-12 text-center text-sm text-foreground-500">
        {PROJECT_TEXT.loading}
      </p>
    );
  }

  if (!project && serverState.phase === "error") {
    return (
      <div role="alert" className="card px-4 py-12 text-center">
        <p className="text-sm font-medium text-foreground-900">{PROJECT_TEXT.loadDetailFailed}</p>
        <p className="mt-1 text-xs text-foreground-600">{serverState.message}</p>
        <button type="button" className="btn-outline mt-3" onClick={reloadServer}>
          {PROJECT_TEXT.retry}
        </button>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="card">
        <EmptyState
          icon="ri-lock-2-line"
          title={PROJECT_TEXT.notFoundTitle}
          description={PROJECT_TEXT.notFoundDescription}
          tone="danger"
          action={
            <Link to="/projects" className="btn-outline">
              {COMMON_UI_TEXT.goToProjectsBack}
            </Link>
          }
        />
      </div>
    );
  }

  const canSeeSettings =
    canEditProject(project, currentUser) ||
    isProjectMember(project, currentUser.id);
  const projectPm = mode === "api" && isProjectPm(project, currentUser.id) && project.serverId !== undefined;
  const archived = project.archivedAt != null;
  const inactiveWarning = isPastInactivityThreshold(project.lastActivityAt, project.inactiveProjectDays ?? 90);
  const updateInactivity = async (restore: boolean) => {
    if (!project.serverId) return;
    setInactivityBusy(true);
    setInactivityError(false);
    const result = restore
      ? await restoreInactiveProject({ projectId: project.serverId })
      : await keepProjectActive({ projectId: project.serverId });
    setInactivityBusy(false);
    if (result.ok !== true) {
      setInactivityError(true);
      return;
    }
    reloadServer();
  };
  // 기능 구성(FR-PRJ-06)에서 끈 모듈은 메뉴에 보이지 않는다. 묶음 메뉴는 켜진 첫 화면으로 연다.
  const { features } = project;
  const visibleTabs = TABS.filter((tab) => tab.basePath !== "settings" || canSeeSettings)
    .map((tab) => ({ tab, linkPath: firstEnabledPath(features, tab.children ? tab.children.map((child) => child.path) : [tab.basePath]) }))
    .filter((entry): entry is { tab: TabItem; linkPath: string } => entry.linkPath !== null);
  // 업무 계획의 세부 보기는 각 화면 안의 보기 전환으로 옮겼습니다.
  // 나머지 그룹은 큰 박스 없이 얇은 선만 있는 짧은 링크 줄로 구분합니다.
  // 표시 문구는 언어마다 달라지므로 그룹은 경로로 구분한다.
  const subItems = (
    activeGroup?.basePath === OVERVIEW_BASE
      ? activeGroup.children?.filter((child) => child.path !== "")
      : activeGroup?.basePath === COLLAB_BASE
        ? activeGroup.children
        : undefined
  )?.filter((child) => isPathEnabled(features, child.path));
  // 주소로 꺼진 모듈에 들어오면 화면 대신 안내를 보인다(데이터는 서버에 그대로 있다)
  const disabledFeature = isPathEnabled(features, suffix) ? null : featureOfPath(suffix);

  return (
    <div className="space-y-3">
      {mode === "api" && (archived || inactiveWarning) && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950" aria-live="polite">
          <p>{formatLabel(archived ? PROJECT_INACTIVITY_TEXT.archived : PROJECT_INACTIVITY_TEXT.approachingArchive, {})}</p>
          {projectPm && (
            <button type="button" className="btn-outline" disabled={inactivityBusy} onClick={() => void updateInactivity(archived)}>
              {formatLabel(archived ? PROJECT_INACTIVITY_TEXT.restore : PROJECT_INACTIVITY_TEXT.keepActive, {})}
            </button>
          )}
          {inactivityError && <p role="alert" className="basis-full text-rose-700">{formatLabel(PROJECT_INACTIVITY_TEXT.updateFailed, {})}</p>}
        </section>
      )}
      <div className="border-b border-background-300">
        <nav
          ref={navRef}
          aria-label={PROJECT_MENU_TEXT.nav}
          className="relative flex items-center gap-0.5 overflow-x-auto px-0.5"
        >
          {visibleTabs.map(({ tab, linkPath }) => {
            const active = activeGroup?.basePath === tab.basePath;
            return (
              <Link
                key={tab.basePath || "overview"}
                ref={active ? activeRef : undefined}
                to={
                  tab.basePath === NOTES_BASE
                    ? PROJECT_NOTES_PATH
                    : linkPath
                      ? `/projects/${project.id}/${linkPath}`
                      : `/projects/${project.id}`
                }
                aria-current={active ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap px-3 py-2.5 text-[12.5px] font-medium transition ${
                  active ? "text-primary-700" : "text-foreground-600 hover:text-foreground-950"
                }`}
              >
                {tab.label}
                {active && <span className="absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-primary-500" />}
              </Link>
            );
          })}
        </nav>
      </div>

      {serverState.phase === "error" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <span>
            {formatLabel(PROJECT_TEXT.staleDetailBanner, { message: serverState.message })}
          </span>
          <button type="button" className="shrink-0 font-medium underline underline-offset-2" onClick={reloadServer}>
            {PROJECT_TEXT.retry}
          </button>
        </div>
      )}

      {subItems && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {subItems.map((child) => {
            const active = suffix === child.path;
            return (
              <Link
                key={child.path || "base"}
                to={child.path ? `/projects/${project.id}/${child.path}` : `/projects/${project.id}`}
                aria-current={active ? "page" : undefined}
                className={`border-b py-0.5 text-[11.5px] transition ${
                  active
                    ? "border-primary-500 font-medium text-primary-700"
                    : "border-transparent text-foreground-600 hover:text-foreground-950"
                }`}
              >
                {child.label}
              </Link>
            );
          })}
        </div>
      )}

      {disabledFeature ? (
        <div className="card">
          <EmptyState
            icon="ri-toggle-line"
            title={PROJECT_FEATURE_OFF_TEXT.title}
            description={formatLabel(PROJECT_FEATURE_OFF_TEXT.description, { feature: PROJECT_FEATURE_LABEL[disabledFeature] })}
            action={
              <Link to={`/projects/${project.id}`} className="btn-outline">
                {PROJECT_FEATURE_OFF_TEXT.goOverview}
              </Link>
            }
          />
        </div>
      ) : (
        <Outlet context={{ reloadServer } satisfies ProjectOutletContext} />
      )}
    </div>
  );
}
