// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import LegacyCollabRedirect from "@/pages/project-detail/collab-redirect";
import WorkPlanTabs from "@/features/task/components/WorkPlanTabs";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider } from "@/stores/DemoStore";
import { PROJECT_FEATURE_OFF_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { fakeAuth, jsonOk, stubFetch } from "@test/support/appHarness";

/** 기능 구성(FR-PRJ-06): 끈 모듈은 프로젝트 메뉴에 보이지 않고, 주소로 들어오면 안내한다 */

const ME = 5;

/** BE ProjectDetailResponse 형식 */
const detailDto = (features: string[]) => ({
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "PLANNED",
  template: "IT_PROJECT",
  methodology: "WATERFALL",
  visibility: "COMPANY",
  departments: [],
  pms: [{ id: ME, name: "홍길동" }],
  startDate: null,
  endDate: null,
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "SW",
  createdBy: ME,
  actors: ["PM", "DEVELOPER"],
  features,
  progress: 0,
  version: 1,
});

const handlers = (getFeatures: () => string[]) => ({
  "GET /api/projects/77": () => jsonOk(detailDto(getFeatures())),
  "GET /api/projects/77/phases": () => jsonOk([]),
  "GET /api/projects/77/members": () => jsonOk({ items: [{ userId: ME, name: "홍길동", actor: "PM", assignedTaskCount: 0 }], nextCursor: null, hasNext: false }),
});

const screenOf = (name: string) => <p>{name} 화면</p>;
const SearchProbe = () => <p>회의록 {useLocation().search}</p>;

const renderLayout = (route: string) =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth("api")}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path="/projects/:projectId" element={<ProjectDetailLayout />}>
              <Route index element={screenOf("개요")} />
              <Route path="wbs" element={<><WorkPlanTabs projectId="77" active="wbs" />{screenOf("WBS")}</>} />
              <Route path="gantt" element={screenOf("간트")} />
              <Route path="kanban" element={<><WorkPlanTabs projectId="77" active="kanban" />{screenOf("칸반")}</>} />
              <Route path="issues" element={screenOf("이슈")} />
      <Route path="notes" element={screenOf("노트")} />
              <Route path="board" element={screenOf("게시판")} />
              <Route path="meetings" element={screenOf("회의록")} />
              <Route path="deliverables" element={screenOf("산출물")} />
              <Route path="risk" element={screenOf("리스크")} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </DemoStoreProvider>,
  );

const nav = () => screen.getByRole("navigation", { name: PROJECT_MENU_TEXT.nav });
const menuLink = (name: string) => within(nav()).queryByRole("link", { name });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  // jsdom에는 scrollTo가 없다(레이아웃이 선택된 메뉴를 가로 스크롤로 보이게 한다)
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: () => {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("프로젝트 메뉴 기능 구성 (FR-PRJ-06)", () => {
  it("모든 모듈이 켜져 있으면 모든 메뉴가 보인다", async () => {
    stubFetch(handlers(() => ["WBS", "KANBAN", "BOARD", "MEETING", "DELIVERABLE", "ISSUE"]));
    renderLayout("/projects/77");
    await screen.findByText("개요 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.issues)).toBeTruthy());
    expect(menuLink(PROJECT_MENU_TEXT.workPlan)?.getAttribute("href")).toBe("/projects/77/wbs");
    // 협업 문서 묶음 없이 게시판·회의록·산출물 검수가 각자 상위 메뉴다
    expect(menuLink(PROJECT_MENU_TEXT.board)?.getAttribute("href")).toBe("/projects/77/board");
    expect(menuLink(PROJECT_MENU_TEXT.meeting)?.getAttribute("href")).toBe("/projects/77/meetings");
    expect(menuLink(PROJECT_MENU_TEXT.deliverables)?.getAttribute("href")).toBe("/projects/77/deliverables");
  });

  it("끈 모듈의 메뉴는 숨기고, 공통 메뉴(개요·리스크·리포트)는 남긴다", async () => {
    stubFetch(handlers(() => ["WBS"]));
    renderLayout("/projects/77");
    await screen.findByText("개요 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.issues)).toBeNull());
    expect(menuLink(PROJECT_MENU_TEXT.board)).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.meeting)).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.deliverables)).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.workPlan)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.overview)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.risk)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.report)).toBeTruthy();
  });

  it("WBS를 끄고 칸반만 켜면 업무 계획 메뉴가 칸반으로 열리고, 보기 전환에 WBS·간트가 없다", async () => {
    stubFetch(handlers(() => ["KANBAN"]));
    renderLayout("/projects/77/kanban");
    await screen.findByText("칸반 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.workPlan)?.getAttribute("href")).toBe("/projects/77/kanban"));
    const switcher = screen.getByRole("tablist");
    expect(within(switcher).queryByRole("tab", { name: PROJECT_MENU_TEXT.wbs })).toBeNull();
    expect(within(switcher).queryByRole("tab", { name: PROJECT_MENU_TEXT.gantt })).toBeNull();
    expect(within(switcher).getByRole("tab", { name: PROJECT_MENU_TEXT.kanban })).toBeTruthy();
  });

  it("WBS·칸반을 모두 끄면 업무 계획 메뉴가 없다", async () => {
    stubFetch(handlers(() => ["ISSUE"]));
    renderLayout("/projects/77");
    await screen.findByText("개요 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.workPlan)).toBeNull());
    expect(menuLink(PROJECT_MENU_TEXT.issues)).toBeTruthy();
  });

  it("회의록을 끄면 회의록 메뉴만 없고 게시판·산출물 검수는 남는다. 하위 메뉴 줄은 없다", async () => {
    stubFetch(handlers(() => ["BOARD", "DELIVERABLE"]));
    renderLayout("/projects/77/board");
    await screen.findByText("게시판 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.board)?.getAttribute("href")).toBe("/projects/77/board"));
    expect(screen.queryByRole("link", { name: PROJECT_MENU_TEXT.meeting })).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.deliverables)).toBeTruthy();
    // 같은 이름 링크가 하위 메뉴 줄에 또 생기지 않는다
    expect(screen.getAllByRole("link", { name: PROJECT_MENU_TEXT.deliverables })).toHaveLength(1);
  });

  it("회의록은 상위 메뉴이고, 노트 메뉴는 노트 화면으로 간다", async () => {
    stubFetch(handlers(() => ["BOARD", "MEETING", "DELIVERABLE", "NOTE"]));
    renderLayout("/projects/77/meetings");
    await screen.findByText("회의록 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.meeting)?.getAttribute("href")).toBe("/projects/77/meetings"));
    expect(menuLink(PROJECT_MENU_TEXT.meeting)?.getAttribute("aria-current")).toBe("page");
    expect(menuLink(PROJECT_MENU_TEXT.projectNotes)?.getAttribute("href")).toBe("/notes");
  });

  it("노트 기능을 끄면 노트 메뉴가 없다", async () => {
    stubFetch(handlers(() => ["BOARD", "MEETING"]));
    renderLayout("/projects/77/board");
    await screen.findByText("게시판 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.board)).toBeTruthy());
    expect(menuLink(PROJECT_MENU_TEXT.projectNotes)).toBeNull();
  });

  it("회의록 주소도 회의록 기능을 따른다(끄면 막는다)", async () => {
    stubFetch(handlers(() => ["BOARD"]));
    renderLayout("/projects/77/meetings");
    expect(await screen.findByText(PROJECT_FEATURE_OFF_TEXT.title)).toBeTruthy();
  });

  it("모든 모듈을 끈 프로젝트(빈 배열)도 공통 메뉴는 보인다", async () => {
    stubFetch(handlers(() => []));
    renderLayout("/projects/77");
    await screen.findByText("개요 화면");
    await waitFor(() => expect(menuLink(PROJECT_MENU_TEXT.workPlan)).toBeNull());
    expect(menuLink(PROJECT_MENU_TEXT.issues)).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.board)).toBeNull();
    expect(menuLink(PROJECT_MENU_TEXT.overview)).toBeTruthy();
  });

  it("끈 모듈 주소로 들어오면 화면 대신 '사용하지 않는 기능' 안내와 개요 링크를 보인다", async () => {
    stubFetch(handlers(() => ["KANBAN"]));
    renderLayout("/projects/77/issues");
    expect(await screen.findByText(PROJECT_FEATURE_OFF_TEXT.title)).toBeTruthy();
    expect(screen.getByText("'이슈' 기능이 꺼져 있습니다. PM이 설정에서 다시 켜면 기존 데이터가 그대로 보입니다.")).toBeTruthy();
    expect(screen.queryByText("이슈 화면")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: PROJECT_FEATURE_OFF_TEXT.goOverview }));
    expect(await screen.findByText("개요 화면")).toBeTruthy();
  });

  it("주소 끝에 '/'를 붙여도 끈 모듈은 막는다", async () => {
    stubFetch(handlers(() => ["KANBAN"]));
    renderLayout("/projects/77/issues/");
    expect(await screen.findByText(PROJECT_FEATURE_OFF_TEXT.title)).toBeTruthy();
    expect(screen.queryByText("이슈 화면")).toBeNull();
  });

  it("간트 주소는 WBS 모듈을 따른다(WBS를 끄면 간트도 막는다)", async () => {
    stubFetch(handlers(() => ["KANBAN"]));
    renderLayout("/projects/77/gantt");
    expect(await screen.findByText(PROJECT_FEATURE_OFF_TEXT.title)).toBeTruthy();
    expect(screen.queryByText("간트 화면")).toBeNull();
  });

  it("공통 화면(AI 리스크)은 모든 모듈을 꺼도 열린다", async () => {
    stubFetch(handlers(() => []));
    renderLayout("/projects/77/risk");
    expect(await screen.findByText("리스크 화면")).toBeTruthy();
    expect(screen.queryByText(PROJECT_FEATURE_OFF_TEXT.title)).toBeNull();
  });

  it("데모 프로젝트(기능 구성 없음)는 메뉴를 모두 보인다", async () => {
    stubFetch({});
    render(
      <DemoStoreProvider>
        <AuthContext.Provider value={fakeAuth("demo")}>
          <MemoryRouter initialEntries={["/projects/p1/issues"]}>
            <Routes>
              <Route path="/projects/:projectId" element={<ProjectDetailLayout />}>
                <Route path="issues" element={screenOf("이슈")} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </DemoStoreProvider>,
    );
    expect(await screen.findByText("이슈 화면")).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.workPlan)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.board)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.meeting)).toBeTruthy();
    expect(menuLink(PROJECT_MENU_TEXT.deliverables)).toBeTruthy();
  });

  it("예전 협업 문서 주소는 같은 화면의 새 주소로 보낸다(쿼리 유지)", async () => {
    stubFetch(handlers(() => ["BOARD", "MEETING", "DELIVERABLE"]));
    render(
      <DemoStoreProvider>
        <AuthContext.Provider value={fakeAuth("api")}>
          <MemoryRouter initialEntries={["/projects/77/collab/meetings?meeting=5"]}>
            <Routes>
              <Route path="/projects/:projectId" element={<ProjectDetailLayout />}>
                <Route path="meetings" element={<SearchProbe />} />
                <Route path="collab/:page?" element={<LegacyCollabRedirect />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </DemoStoreProvider>,
    );
    expect(await screen.findByText("회의록 ?meeting=5")).toBeTruthy();
  });
});
