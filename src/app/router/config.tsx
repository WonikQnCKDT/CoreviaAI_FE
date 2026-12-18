import { Navigate, type RouteObject } from "react-router-dom";
import NotFound from "@/pages/NotFound";
import LoginPage from "@/pages/login/page";
import AppLayout from "@/layouts/AppLayout";
import MyWorkPage from "@/pages/mywork/page";
import ProjectsPage from "@/pages/projects/page";
import ProjectCreatePage from "@/pages/project-create/page";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import ProjectOverviewPage from "@/pages/project-detail/overview";
import WbsPage from "@/pages/project-detail/wbs";
import GanttPage from "@/pages/project-detail/gantt";
import KanbanPage from "@/pages/project-detail/kanban";
import IssuesPage from "@/pages/project-detail/issues";
import BoardPage from "@/pages/project-detail/board";
import DeliverablesPage from "@/pages/project-detail/deliverables";
import ProjectFilesPage from "@/pages/project-detail/files";
import ProjectNotesRedirect from "@/pages/project-detail/notes";
import LegacyCollabRedirect from "@/pages/project-detail/collab-redirect";
import MeetingsPage from "@/pages/project-detail/meetings";
import MissingPage from "@/pages/project-detail/missing";
import RiskPage from "@/pages/project-detail/risk";
import WbsDraftPage from "@/pages/project-detail/wbs-draft";
import ReportPage from "@/pages/project-detail/report";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import KnowledgePage from "@/pages/knowledge/page";
import LazyNotesPage from "@/pages/notes/LazyNotesPage";
import CalendarPage from "@/pages/calendar/page";
import FilesPage from "@/pages/files/page";
import ProjectCalendarPage from "@/pages/project-detail/calendar";
import AdminPage from "@/pages/admin/page";
import { ADMIN_PATHS } from "@/features/admin/adminSections";
import DemoSettingsPage from "@/pages/demo-settings/page";

const routes: RouteObject[] = [
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <MyWorkPage /> },
      { path: "projects", element: <ProjectsPage /> },
      { path: "projects/new", element: <ProjectCreatePage /> },
      {
        path: "projects/:projectId",
        element: <ProjectDetailLayout />,
        children: [
          { index: true, element: <ProjectOverviewPage /> },
          { path: "missing", element: <MissingPage /> },
          { path: "wbs", element: <WbsPage /> },
          { path: "wbs/draft", element: <WbsDraftPage /> },
          { path: "gantt", element: <GanttPage /> },
          { path: "calendar", element: <ProjectCalendarPage /> },
          { path: "kanban", element: <KanbanPage /> },
          { path: "issues", element: <IssuesPage /> },
          { path: "board", element: <BoardPage /> },
          { path: "meetings", element: <MeetingsPage /> },
          { path: "deliverables", element: <DeliverablesPage /> },
          { path: "collab/:page?", element: <LegacyCollabRedirect /> },
          { path: "files", element: <ProjectFilesPage /> },
          { path: "notes", element: <ProjectNotesRedirect /> },
          { path: "risk", element: <RiskPage /> },
          { path: "report", element: <ReportPage /> },
          { path: "settings", element: <ProjectSettingsPage /> },
        ],
      },
      { path: "knowledge", element: <KnowledgePage /> },
      { path: "notes", element: <LazyNotesPage /> },
      { path: "calendar", element: <CalendarPage /> },
      { path: "files", element: <FilesPage /> },
      // 전체 현황은 없앴다(2026-12-09). 예전 주소는 내 업무로 보낸다
      { path: "portfolio", element: <Navigate replace to="/" /> },
      // 시스템 관리·프로젝트 관리 묶음과 탭 경로(SCRUM-192). 같은 화면이 경로로 묶음·탭을 고른다
      ...ADMIN_PATHS.map((path) => ({ path: path.slice(1), element: <AdminPage /> })),
      { path: "demo-settings", element: <DemoSettingsPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
];

export default routes;
