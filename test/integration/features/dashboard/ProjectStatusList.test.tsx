// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import ProjectStatusPanel from "@/features/dashboard/components/ProjectStatusPanel";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_TEXT } from "@/features/project/hooks/useServerProjects";
import { PORTFOLIO_TEXT } from "@/features/project/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { PROJECT_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { projects as demoProjects } from "@/mocks/projects";
import type { SystemRole } from "@/types";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 목록 응답(ProjectSummaryResponse)에는 진척률이 없다. PM은 서버 사용자 5(로그인한 사람) */
const summaryDto = (id: number, name: string) => ({
  id, code: `PRJ-${id}`, name, status: "IN_PROGRESS", template: "IT_PROJECT", methodology: "WATERFALL", visibility: "COMPANY",
  departments: [], pms: [{ id: 5, name: "홍길동" }], startDate: "2026-11-01", endDate: "2099-03-31", createdAt: "2026-11-01T00:00:00Z",
});
const detailDto = (id: number, name: string, progress: number) => ({
  ...summaryDto(id, name), departmentType: "SW", createdBy: 5, actors: ["PM"], features: ["WBS"], progress, updatedAt: "2026-11-01T00:00:00Z", version: 0,
});
const listPage = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });

/** 서버 계정(5)을 화면 사용자로 연결한 뒤 화면을 그린다(실제 앱의 로그인 직후 상태) */
const SignedIn = ({ systemRole, loginId = "hong.gd", children }: { systemRole: SystemRole; loginId?: string; children: ReactNode }) => {
  const { signInWithAccount } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    signInWithAccount({ userId: 5, loginId, name: "홍길동", systemRole, mustChangePassword: false });
    setReady(true);
    // 처음 한 번만 연결한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

/** 전체 현황 메뉴를 없애고 프로젝트 목록의 '현황' 보기로 옮겼다(2026-12-09) */
const ROUTES = [{ path: "/projects", element: <ProjectStatusPanel /> }];
const renderApi = (systemRole: SystemRole = "user") =>
  renderApp({ mode: "api", route: "/projects", routes: ROUTES, wrap: (tree) => <SignedIn systemRole={systemRole}>{tree}</SignedIn> });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드 포트폴리오 — 서버 목록·진척률을 직접 불러온다", () => {
  it("목록을 받고 프로젝트마다 상세의 진척률을 채워, 부서 평균도 서버 값으로 계산한다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
      "GET /api/projects/78": () => jsonOk(detailDto(78, "인사 개편", 30)),
    });
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(0));
    expect(screen.getAllByText("30%").length).toBeGreaterThan(0);
    // 같은 부서 두 프로젝트의 평균 (70 + 30) / 2
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(calls.some((c) => c.path.startsWith("/api/projects?"))).toBe(true);
    // 데모 프로젝트는 섞지 않는다(서버 프로젝트 2건만)
    expect(screen.getByText(new RegExp(`${PORTFOLIO_TEXT.scopeViewable} 2건`))).toBeTruthy();
  });

  it("상세를 받지 못한 프로젝트는 '-'이고 부서 평균에서 빠진다(0%로 계산하지 않는다)", async () => {
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
      "GET /api/projects/78": () => jsonFail(500, "서버 오류"),
    });
    renderApi();
    // 77의 70%가 프로젝트 행과 부서 평균에 함께 나온다(평균이 35%가 아니다)
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(1));
    expect(screen.queryByText("35%")).toBeNull();
    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
  });

  it("목록 조회가 실패하면 '권한 없음' 대신 오류와 다시 시도를 보이고, 다시 시도하면 회복한다", async () => {
    let fail = true;
    stubFetch({
      "GET /api/projects": () => (fail ? jsonFail(500, "서버 오류") : jsonOk(listPage([summaryDto(77, "구매 발주")]))),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
    });
    renderApi();
    expect(await screen.findByText(PROJECT_TEXT.loadListFailed)).toBeTruthy();
    expect(screen.queryByText(PORTFOLIO_TEXT.noAccessTitle)).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: PROJECT_TEXT.retry }));
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(0));
  });

  it("PM이 아닌 전사 공개 프로젝트는 멤버 API에 본인이 있을 때만 보이고, 없으면 빠진다", async () => {
    const other = (dto: object) => ({ ...dto, pms: [{ id: 9, name: "다른피엠" }] });
    const member = (userId: number) => ({ userId, name: "멤버", actor: "DEVELOPER", actors: ["DEVELOPER"], assignedTaskCount: 0 });
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주")), other(summaryDto(78, "인사 개편"))])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/78": () => jsonOk(other(detailDto(78, "인사 개편", 10))),
      "GET /api/projects/77/members": () => jsonOk(listPage([member(9), member(5)])),
      "GET /api/projects/78/members": () => jsonOk(listPage([member(9), member(11)])),
    });
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(screen.queryByText("인사 개편")).toBeNull();
    expect(screen.queryByText(PORTFOLIO_TEXT.noAccessTitle)).toBeNull();
    // 빠진 프로젝트의 일정·편중은 부르지 않는다
    expect(calls.some((c) => c.path.startsWith("/api/projects/78/milestones"))).toBe(false);
  });

  it("부서 공개·멤버 전용 서버 프로젝트는 서버가 본인 부서·멤버에게만 주므로 멤버 확인 없이 보인다", async () => {
    const other = (dto: object, visibility: string) => ({ ...dto, visibility, pms: [{ id: 9, name: "다른피엠" }] });
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주"), "DEPARTMENT"), other(summaryDto(78, "인사 개편"), "MEMBERS")])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70), "DEPARTMENT")),
      "GET /api/projects/78": () => jsonOk(other(detailDto(78, "인사 개편", 10), "MEMBERS")),
    });
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("인사 개편").length).toBeGreaterThan(0);
    expect(calls.some((c) => c.path.includes("/members"))).toBe(false);
  });

  it("멤버 확인이 실패한 프로젝트는 빼고 안내하며, 다시 시도해 확인되면 보인다", async () => {
    const other = (dto: object) => ({ ...dto, pms: [{ id: 9, name: "다른피엠" }] });
    let fail = true;
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(76, "내 프로젝트"), other(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/76": () => jsonOk(detailDto(76, "내 프로젝트", 30)),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/members": () =>
        fail ? jsonFail(500, "오류") : jsonOk(listPage([{ userId: 5, name: "홍길동", actor: "QA", actors: ["QA"], assignedTaskCount: 1 }])),
    });
    renderApi();
    expect(await screen.findByText(formatLabel(PORTFOLIO_TEXT.membershipFailed, { count: 1 }))).toBeTruthy();
    expect(screen.getAllByText("내 프로젝트").length).toBeGreaterThan(0);
    expect(screen.queryByText("구매 발주")).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: PROJECT_TEXT.retry }));
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(screen.queryByText(formatLabel(PORTFOLIO_TEXT.membershipFailed, { count: 1 }))).toBeNull();
  });

  it("볼 수 있는 프로젝트가 없으면 '권한 없음' 대신 빈 화면을 보인다", async () => {
    stubFetch({ "GET /api/projects": () => jsonOk(listPage([])) });
    renderApi();
    expect((await screen.findAllByText(PORTFOLIO_TEXT.emptyProjectsTitle)).length).toBeGreaterThan(0);
    expect(screen.queryByText(PORTFOLIO_TEXT.noAccessTitle)).toBeNull();
  });

  it("시스템 관리자에게는 권한 없음 안내를 보인다", async () => {
    stubFetch({ "GET /api/projects": () => jsonFail(404, "없음") });
    renderApi("admin");
    expect(await screen.findByText(PORTFOLIO_TEXT.noAccessTitle)).toBeTruthy();
  });

  it("데모 모드는 서버를 부르지 않는다", async () => {
    const { calls } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects", routes: ROUTES });
    await screen.findByRole("heading", { name: PROJECT_DASHBOARD_TEXT.deptTitle });
    expect(calls).toHaveLength(0);
  });

  it("데모 모드: 멤버이거나 주관 부서가 본인 부서인 프로젝트만 보이고, 남의 부서 전사 공개·멤버 전용은 빠진다", async () => {
    // 서지혜(DX기획팀): p1은 멤버가 아니지만 주관 부서가 DX기획팀, p3는 남의 멤버 전용
    renderApp({
      mode: "demo", route: "/projects", routes: ROUTES,
      wrap: (tree) => <SignedIn systemRole="user" loginId="jihye.seo">{tree}</SignedIn>,
    });
    expect((await screen.findAllByText("사내 업무포털 고도화")).length).toBeGreaterThan(0);
    const hidden = demoProjects.find((project) => project.id === "p3");
    expect(hidden?.visibility).toBe("members");
    expect(screen.queryByText(hidden?.name ?? "")).toBeNull();
  });

  it("데모 모드: 볼 수는 있어도 멤버가 아닌 다른 부서의 전사 공개 프로젝트는 빠진다", async () => {
    // 한지원(DX품질팀): p2 멤버. p1(DX기획팀)·p4(재무팀)는 전사 공개지만 멤버가 아니다
    renderApp({
      mode: "demo", route: "/projects", routes: ROUTES,
      wrap: (tree) => <SignedIn systemRole="user" loginId="jiwon.han">{tree}</SignedIn>,
    });
    const name = (id: string) => demoProjects.find((project) => project.id === id)?.name ?? "";
    expect((await screen.findAllByText(name("p2"))).length).toBeGreaterThan(0);
    expect(screen.queryByText(name("p1"))).toBeNull();
    expect(screen.queryByText(name("p4"))).toBeNull();
  });

  it("데모 모드 경영진: 본인 부서·하위 부서 주관 프로젝트만 보이고 범위 밖 전사 공개는 빠진다", async () => {
    // 장민석(DX본부, 하위 DX기획팀·DX개발팀·DX품질팀): p1(DX기획팀)은 보이고 p4(재무팀 전사 공개)는 빠진다
    renderApp({
      mode: "demo", route: "/projects", routes: ROUTES,
      wrap: (tree) => <SignedIn systemRole="exec" loginId="minseok.jang">{tree}</SignedIn>,
    });
    const name = (id: string) => demoProjects.find((project) => project.id === id)?.name ?? "";
    expect((await screen.findAllByText(name("p1"))).length).toBeGreaterThan(0);
    expect(screen.queryByText(name("p4"))).toBeNull();
  });
});
