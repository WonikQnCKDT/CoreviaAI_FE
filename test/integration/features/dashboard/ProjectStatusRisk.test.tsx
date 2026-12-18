// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectsPage from "@/pages/projects/page";
import MyWorkPage from "@/pages/mywork/page";
import { useDemoStore } from "@/stores/DemoStore";
import { TODO_TEXT as MY_TODO_TEXT } from "@/features/mywork/i18n/ko";
import { MYWORK_DASHBOARD_TEXT, PROJECT_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { PROJECT_LIST_TEXT as L } from "@/features/project/i18n/ko";
import { PROJECT_FOCUS_LABEL } from "@/shared/i18n/catalog/status";
import type { SystemRole } from "@/types";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 프로젝트 화면(FR-DSH-02): 보는 범위의 진행 중 프로젝트마다 마일스톤·업무 편중을 받아 모은다 */
const summaryDto = (id: number, name: string) => ({
  id, code: `PRJ-${id}`, name, status: "IN_PROGRESS", templateId: 2, methodology: "WATERFALL", visibility: "COMPANY",
  departments: [], pms: [{ id: 5, name: "홍길동" }], startDate: "2026-11-01", endDate: "2099-03-31", createdAt: "2026-11-01T00:00:00Z",
});
const detailDto = (id: number, name: string, progress: number) => ({
  ...summaryDto(id, name), departmentType: "SW", createdBy: 5, actors: ["PM"], features: ["WBS"], progress, updatedAt: "2026-11-01T00:00:00Z", version: 0,
});
const milestoneDto = (id: number, name: string, targetDate: string, dDay: number, incomplete: number) => ({
  id, name, targetDate, source: "MANUAL", dDay, delayed: dDay <= 0 && incomplete > 0, linkedTaskCount: 2, incompleteTaskCount: incomplete, tasks: [], version: 0,
});
const departments = (rows: [string, number][]) => ({ scope: "DEPARTMENTS", thresholdPercent: 120, runDate: "2026-11-30", assignees: null, departments: rows.map(([name, overloadedCount], index) => ({ departmentId: index + 1, name, overloadedCount })) });
const listPage = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });

const SignedIn = ({ systemRole, children }: { systemRole: SystemRole; children: ReactNode }) => {
  const { signInWithAccount } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    signInWithAccount({ userId: 5, loginId: "hong.gd", name: "홍길동", systemRole, mustChangePassword: false });
    setReady(true);
    // 처음 한 번만 연결한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

/** 프로젝트 목록·현황을 한 화면으로 합쳤다(2026-12-12, SCRUM-185) */
const ROUTES = [{ path: "/projects", element: <ProjectsPage /> }];
const renderApi = (route = "/projects") => renderApp({ mode: "api", route, routes: ROUTES, wrap: (tree) => <SignedIn systemRole="user">{tree}</SignedIn> });

const baseHandlers = {
  "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
  "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
  "GET /api/projects/78": () => jsonOk(detailDto(78, "인사 개편", 30)),
};
/** 77: 목표일 2일 지난 일정(미완료 1). 78: 3일 남은 일정(미완료 0 → 위험 아님, 다가오는 일정) */
const scheduleHandlers = {
  "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestoneDto(1, "설계 완료", "2026-11-28", -2, 1), milestoneDto(2, "개발 완료", "2026-12-30", 28, 3)] }),
  "GET /api/projects/78/wbs/milestones": () => jsonOk({ milestones: [milestoneDto(3, "요구사항 확정", "2026-12-03", 3, 0)] }),
  "GET /api/projects/77/risk-overloads": () => jsonOk(departments([["개발팀", 2], ["기획팀", 0]])),
  "GET /api/projects/78/risk-overloads": () => jsonOk(departments([["개발팀", 1]])),
};

/** 표 위 요약 필터 칩 */
const card = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`) });
/** 표의 프로젝트 이름(행 순서대로) */
const rowNames = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("link")[0].textContent);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("프로젝트 화면 › 일정 위험·다가오는 일정 (api 모드)", () => {
  it("목표일이 지난 일정은 배너와 표의 위험 사유에, 7일 안 일정은 다가오는 일정 칩에, 부서 편중은 배너 아래 한 줄에 보인다", async () => {
    stubFetch({ ...baseHandlers, ...scheduleHandlers });
    renderApi();
    const banner = await screen.findByRole("region", { name: T.bannerLabel });
    expect(await within(banner).findByText(formatLabel(T.bannerRisk, { total: 2, risk: 1 }))).toBeTruthy();
    expect(within(banner).getByText(formatLabel(T.bannerOverdueDetail, { project: "구매 발주", milestone: "설계 완료", days: 2, count: 1 }))).toBeTruthy();
    expect(within(banner).queryAllByRole("button")).toHaveLength(0);

    // 위험 사유가 표의 상태 아래 한 줄로 보이고, 미완료 작업이 없는 일정은 위험이 아니다
    expect(screen.getByText(formatLabel(L.reasonMilestoneOverdue, { milestone: "설계 완료", days: 2 }))).toBeTruthy();
    expect(screen.getByRole("link", { name: "구매 발주" }).getAttribute("href")).toBe("/projects/77");
    expect(screen.queryByText(formatLabel(L.reasonMilestoneSoon, { milestone: "요구사항 확정", days: 3 }))).toBeNull();
    expect(card(PROJECT_FOCUS_LABEL.risk).textContent).toContain("1");

    // 7일 안 일정(요구사항 확정)만 다가오는 일정으로 센다(28일 뒤 개발 완료는 빠진다)
    expect(card(PROJECT_FOCUS_LABEL.upcoming).textContent).toContain("1");

    // 부서 편중은 배너 아래 한 줄: 편중 프로젝트가 있는 부서만, 프로젝트 수와 함께
    const overload = screen.getByRole("region", { name: T.overloadTitle });
    expect(within(overload).getByText(/개발팀/).textContent).toContain(formatLabel(T.overloadCount, { count: 2 }));
    expect(within(overload).queryByText(/기획팀/)).toBeNull();
  });

  it("기본 정렬은 일정 위험 순이라 위험 프로젝트가 맨 위에 온다", async () => {
    stubFetch({
      ...baseHandlers,
      ...scheduleHandlers,
      // 위험 프로젝트(77)를 목록 뒤에 둔다
      "GET /api/projects": () => jsonOk(listPage([summaryDto(78, "인사 개편"), summaryDto(77, "구매 발주")])),
    });
    renderApi();
    await screen.findByText(formatLabel(L.reasonMilestoneOverdue, { milestone: "설계 완료", days: 2 }));
    expect(rowNames()).toEqual(["구매 발주", "인사 개편"]);
  });

  it("요약 칩을 누르면 표를 거르고, 다시 누르면 푼다", async () => {
    stubFetch({ ...baseHandlers, ...scheduleHandlers });
    renderApi();
    await screen.findByText(formatLabel(L.reasonMilestoneOverdue, { milestone: "설계 완료", days: 2 }));
    fireEvent.click(card(PROJECT_FOCUS_LABEL.risk));
    expect(card(PROJECT_FOCUS_LABEL.risk).getAttribute("aria-pressed")).toBe("true");
    expect(rowNames()).toEqual(["구매 발주"]);
    fireEvent.click(card(PROJECT_FOCUS_LABEL.upcoming));
    expect(rowNames()).toEqual(["인사 개편"]);
    fireEvent.click(card(PROJECT_FOCUS_LABEL.upcoming));
    expect(card(PROJECT_FOCUS_LABEL.upcoming).getAttribute("aria-pressed")).toBe("false");
    expect(rowNames()).toHaveLength(2);
  });

  it("예전 주소: ?focus=late는 일정 위험으로 거르고, ?view=status도 같은 화면을 연다", async () => {
    stubFetch({ ...baseHandlers, ...scheduleHandlers });
    renderApi("/projects?focus=late");
    await screen.findByText(formatLabel(L.reasonMilestoneOverdue, { milestone: "설계 완료", days: 2 }));
    expect(card(PROJECT_FOCUS_LABEL.risk).getAttribute("aria-pressed")).toBe("true");
    expect(rowNames()).toEqual(["구매 발주"]);
    cleanup();

    stubFetch({ ...baseHandlers, ...scheduleHandlers });
    renderApi("/projects?view=status");
    expect(await screen.findByRole("region", { name: T.bannerLabel })).toBeTruthy();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect((await screen.findAllByText("인사 개편")).length).toBeGreaterThan(0);
  });

  it("종료일이 지난 진행 중 프로젝트도 일정 위험이고, 사유에 지난 날수를 보인다", async () => {
    const late = (dto: object) => ({ ...dto, endDate: "2020-01-01" });
    stubFetch({
      ...baseHandlers,
      "GET /api/projects": () => jsonOk(listPage([late(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/77": () => jsonOk(late(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/77/risk-overloads": () => jsonOk(departments([])),
    });
    renderApi();
    expect(await screen.findByText(/^종료일 \d+일 지남$/)).toBeTruthy();
    expect(card(PROJECT_FOCUS_LABEL.risk).textContent).toContain("1");
  });

  it("일부 프로젝트의 일정을 받지 못하면 알리고, 다시 받으면 회복한다", async () => {
    let fail = true;
    stubFetch({
      ...baseHandlers,
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/78/wbs/milestones": () => (fail ? jsonFail(500, "서버 오류") : jsonOk({ milestones: [milestoneDto(3, "요구사항 확정", "2026-12-03", 3, 1)] })),
      "GET /api/projects/77/risk-overloads": () => jsonOk(departments([])),
      "GET /api/projects/78/risk-overloads": () => jsonOk(departments([])),
    });
    renderApi();
    expect(await screen.findByText(formatLabel(T.partialFailed, { count: 1 }))).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: T.retry }));
    expect(await screen.findByText(formatLabel(L.reasonMilestoneSoon, { milestone: "요구사항 확정", days: 3 }))).toBeTruthy();
    expect(screen.queryByText(formatLabel(T.partialFailed, { count: 1 }))).toBeNull();
  });

  it("보관 보기에서는 보관된 프로젝트로 배너·요약 칩·업무 편중을 계산하지도 보이지도 않고, 돌아오면 다시 보인다", async () => {
    const { calls } = stubFetch({
      ...baseHandlers,
      ...scheduleHandlers,
      "GET /api/projects": ({ url }: { url: URL }) =>
        jsonOk(listPage(url.searchParams.get("archived") === "true" ? [{ ...summaryDto(90, "지난 사업"), endDate: "2026-01-31" }] : [summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
      "GET /api/projects/90": () => jsonOk({ ...detailDto(90, "지난 사업", 100), endDate: "2026-01-31" }),
    });
    renderApi();
    expect(await screen.findByRole("region", { name: T.bannerLabel })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: L.archiveOnly }));
    expect((await screen.findAllByText("지난 사업")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: T.bannerLabel })).toBeNull();
    expect(screen.queryByRole("group", { name: L.focusGroupLabel })).toBeNull();
    expect(screen.queryByRole("region", { name: T.overloadTitle })).toBeNull();
    expect(screen.queryByText(L.emptyMineTitle)).toBeNull();
    expect(calls.some((c) => c.path.startsWith("/api/projects/90/wbs/milestones") || c.path.startsWith("/api/projects/90/risk-overloads"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: L.archiveOnly }));
    expect(await screen.findByRole("region", { name: T.bannerLabel })).toBeTruthy();
  });

  it("권한이 없는 프로젝트(403)는 실패로 세지 않고, 사람 단위 응답뿐이면 부서 편중 줄을 두지 않는다", async () => {
    stubFetch({
      ...baseHandlers,
      "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }),
      "GET /api/projects/78/wbs/milestones": () => jsonFail(403, "권한 없음"),
      "GET /api/projects/77/risk-overloads": () => jsonOk({ scope: "ASSIGNEES", thresholdPercent: 120, runDate: null, assignees: [], departments: null }),
      "GET /api/projects/78/risk-overloads": () => jsonFail(403, "권한 없음"),
    });
    renderApi();
    expect(await screen.findByText(formatLabel(T.bannerCalm, { total: 2 }))).toBeTruthy();
    expect(screen.queryByText(formatLabel(T.partialFailed, { count: 1 }))).toBeNull();
    expect(screen.queryByRole("region", { name: T.overloadTitle })).toBeNull();
  });
});

/** 이동한 캘린더 주소를 보여 주는 자리표시 */
const CalendarProbe = () => <div data-testid="calendar-probe">{useLocation().search}</div>;

describe("프로젝트 화면과 내 업무 화면(전체 현황 통합)", () => {
  const PAGE_ROUTES = [
    { path: "/projects", element: <ProjectsPage /> },
    { path: "/", element: <MyWorkPage /> },
    { path: "/calendar", element: <CalendarProbe /> },
  ];

  it("프로젝트 화면은 탭 없이 한 화면이고, 내 업무 배너는 다시 보이지 않는다", async () => {
    renderApp({ mode: "demo", route: "/projects", routes: PAGE_ROUTES });
    expect(await screen.findByRole("group", { name: L.scopeLabel })).toBeTruthy();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.queryByRole("region", { name: MYWORK_DASHBOARD_TEXT.bannerLabel })).toBeNull();
  });

  it("예전 현황 주소는 할 일 탭을 열고, 배너에는 버튼이 없으며, 지연 카드는 같은 화면 목록을 지연으로 거르고, 이번 주 마감은 캘린더 이번 주로 이어진다", async () => {
    sessionStorage.setItem("corevia-mywork-task-filter", "all");
    renderApp({ mode: "demo", route: "/?tab=overview", routes: PAGE_ROUTES });
    expect(await screen.findByRole("heading", { name: /밀린 업무가 \d+건/ })).toBeTruthy();
    // 배너에는 AI 리스크 문장만 있고 버튼은 없다
    const banner = screen.getByRole("region", { name: MYWORK_DASHBOARD_TEXT.bannerLabel });
    expect(await within(banner).findByText(/AI 분석 결과/)).toBeTruthy();
    expect(within(banner).queryAllByRole("button")).toHaveLength(0);
    // 예전 '전체' 필터 값이 저장돼 있어도 '전체 할 일' 카드(진행 중)로 연다. 필터 버튼 줄은 없고 카드가 필터다
    const cards = screen.getByRole("group", { name: MY_TODO_TEXT.kpiGroup });
    expect(within(cards).getByRole("button", { name: new RegExp(`^${MY_TODO_TEXT.kpiOpen}`) }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryAllByRole("button", { name: /^진행 중/ })).toHaveLength(0);
    fireEvent.click(within(cards).getByRole("button", { name: /^지연/ }));
    expect(screen.getAllByRole("button", { name: /^지연/, pressed: true })).toHaveLength(1);
    // 프로젝트 요약 배너는 내 업무에 없다
    expect(screen.queryByRole("region", { name: T.bannerLabel })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: MYWORK_DASHBOARD_TEXT.weekCalendar }));
    expect((await screen.findByTestId("calendar-probe")).textContent).toBe("?focus=week");
  });

  it("데모 프로젝트 화면에 시드 마일스톤 위험 사유와 다가오는 일정이 보인다", async () => {
    renderApp({ mode: "demo", route: "/projects?scope=all", routes: ROUTES });
    expect((await screen.findAllByText(/목표일 \d+일 지남|종료일 \d+일 지남/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${PROJECT_FOCUS_LABEL.upcoming}`) }));
    expect(screen.getAllByRole("row").length).toBeGreaterThan(1);
  });
});
