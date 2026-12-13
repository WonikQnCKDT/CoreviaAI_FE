// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectsPage from "@/pages/projects/page";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_TEXT } from "@/features/project/hooks/useServerProjects";
import { PORTFOLIO_TEXT, PROJECT_LIST_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_DASHBOARD_TEXT } from "@/features/dashboard/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_FOCUS_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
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
const other = (dto: object) => ({ ...dto, pms: [{ id: 9, name: "다른피엠" }] });
const member = (userId: number) => ({ userId, name: "멤버", actor: "DEVELOPER", actors: ["DEVELOPER"], assignedTaskCount: 0 });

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

/** 프로젝트 목록·현황을 한 화면으로 합쳤다(2026-12-12, SCRUM-185). 보는 범위(내 프로젝트 / 볼 수 있는 전체)로 나눈다 */
const ROUTES = [{ path: "/projects", element: <ProjectsPage /> }];
const renderApi = (systemRole: SystemRole = "user", route = "/projects") =>
  renderApp({ mode: "api", route, routes: ROUTES, wrap: (tree) => <SignedIn systemRole={systemRole}>{tree}</SignedIn> });
const renderDemo = (loginId: string, systemRole: SystemRole = "user") =>
  renderApp({ mode: "demo", route: "/projects", routes: ROUTES, wrap: (tree) => <SignedIn systemRole={systemRole} loginId={loginId}>{tree}</SignedIn> });

const scopeButton = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`) });
const demoName = (id: string) => demoProjects.find((project) => project.id === id)?.name ?? "";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("프로젝트 화면 › 보는 범위 (api 모드)", () => {
  it("서버 목록과 상세 진척률을 보이고, 내 프로젝트가 있으면 내 프로젝트 범위로 연다(데모 프로젝트는 섞지 않는다)", async () => {
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
      "GET /api/projects/78": () => jsonOk(detailDto(78, "인사 개편", 30)),
    });
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(0));
    expect(screen.getAllByText("30%").length).toBeGreaterThan(0);
    expect(calls.some((c) => c.path.startsWith("/api/projects?"))).toBe(true);
    expect(scopeButton(PROJECT_LIST_TEXT.scopeMine).getAttribute("aria-pressed")).toBe("true");
    // 두 범위 모두 서버 프로젝트 2건만 센다
    expect(scopeButton(PROJECT_LIST_TEXT.scopeMine).textContent).toContain("2");
    expect(scopeButton(PROJECT_LIST_TEXT.scopeAll).textContent).toContain("2");
  });

  it("상세를 받지 못한 프로젝트의 진척률은 0%가 아니라 '-'이다", async () => {
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주"), summaryDto(78, "인사 개편")])),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
      "GET /api/projects/78": () => jsonFail(500, "서버 오류"),
    });
    renderApi();
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(0));
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
  });

  it("목록 조회가 실패하면 오류와 다시 시도를 보이고, 다시 시도하면 회복한다", async () => {
    let fail = true;
    stubFetch({
      "GET /api/projects": () => (fail ? jsonFail(500, "서버 오류") : jsonOk(listPage([summaryDto(77, "구매 발주")]))),
      "GET /api/projects/77": () => jsonOk(detailDto(77, "구매 발주", 70)),
    });
    renderApi();
    expect(await screen.findByText(PROJECT_TEXT.loadListFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: PROJECT_TEXT.retry }));
    await waitFor(() => expect(screen.getAllByText("70%").length).toBeGreaterThan(0));
  });

  it("PM이 아닌 전사 공개 프로젝트는 멤버일 때만 내 프로젝트에 들고, 볼 수 있는 전체로 바꾸면 모두 보인다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주")), other(summaryDto(78, "인사 개편"))])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/78": () => jsonOk(other(detailDto(78, "인사 개편", 10))),
      "GET /api/projects/77/members": () => jsonOk(listPage([member(9), member(5)])),
      "GET /api/projects/78/members": () => jsonOk(listPage([member(9), member(11)])),
    });
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(scopeButton(PROJECT_LIST_TEXT.scopeMine).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("인사 개편")).toBeNull();
    // 범위 밖 프로젝트의 일정은 부르지 않는다
    expect(calls.some((c) => c.path.startsWith("/api/projects/78/wbs/milestones"))).toBe(false);

    fireEvent.click(scopeButton(PROJECT_LIST_TEXT.scopeAll));
    expect(scopeButton(PROJECT_LIST_TEXT.scopeAll).getAttribute("aria-pressed")).toBe("true");
    expect((await screen.findAllByText("인사 개편")).length).toBeGreaterThan(0);
  });

  it("부서 공개 서버 프로젝트는 멤버 API로 확인해 멤버가 아니면 빼고, 보이는 멤버 전용은 확인 없이 내 프로젝트다", async () => {
    const withVisibility = (dto: object, visibility: string) => ({ ...other(dto), visibility });
    const { calls } = stubFetch({
      "GET /api/projects": () => jsonOk(listPage([withVisibility(summaryDto(77, "구매 발주"), "DEPARTMENT"), withVisibility(summaryDto(78, "인사 개편"), "MEMBERS_ONLY")])),
      "GET /api/projects/77": () => jsonOk(withVisibility(detailDto(77, "구매 발주", 70), "DEPARTMENT")),
      "GET /api/projects/78": () => jsonOk(withVisibility(detailDto(78, "인사 개편", 10), "MEMBERS_ONLY")),
      "GET /api/projects/77/members": () => jsonOk(listPage([member(9)])),
    });
    renderApi();
    expect((await screen.findAllByText("인사 개편")).length).toBeGreaterThan(0);
    expect(scopeButton(PROJECT_LIST_TEXT.scopeMine).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("구매 발주")).toBeNull();
    expect(calls.some((c) => c.path.includes("/77/members"))).toBe(true);
    expect(calls.some((c) => c.path.includes("/78/members"))).toBe(false);
  });

  it("멤버 확인이 실패한 프로젝트는 내 프로젝트에서 빼고 안내하며, 다시 시도해 확인되면 들어온다", async () => {
    let fail = true;
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([summaryDto(76, "내 프로젝트 A"), other(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/76": () => jsonOk(detailDto(76, "내 프로젝트 A", 30)),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/members": () =>
        fail ? jsonFail(500, "오류") : jsonOk(listPage([{ userId: 5, name: "홍길동", actor: "QA", actors: ["QA"], assignedTaskCount: 1 }])),
    });
    renderApi();
    expect(await screen.findByText(formatLabel(PORTFOLIO_TEXT.membershipFailed, { count: 1 }))).toBeTruthy();
    expect(screen.getAllByText("내 프로젝트 A").length).toBeGreaterThan(0);
    expect(screen.queryByText("구매 발주")).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: PROJECT_TEXT.retry }));
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(screen.queryByText(formatLabel(PORTFOLIO_TEXT.membershipFailed, { count: 1 }))).toBeNull();
  });

  it("배정받은 프로젝트가 없으면 요약 대신 안내를 크게 보이고 볼 수 있는 전체를 둘러보게 하며, 내 프로젝트를 고르면 빈 안내와 전체 보기 버튼을 보인다", async () => {
    const handlers = {
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/members": () => jsonOk(listPage([member(9)])),
    };
    const { calls } = stubFetch(handlers);
    renderApi();
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(scopeButton(PROJECT_LIST_TEXT.scopeAll).getAttribute("aria-pressed")).toBe("true");
    // 배정 전: 남의 프로젝트 요약(배너·카드·일정 띠) 대신 안내를 보이고, 그 일정은 부르지 않는다
    const guide = screen.getByRole("region", { name: PROJECT_LIST_TEXT.emptyMineTitle });
    expect(within(guide).getByText(PROJECT_LIST_TEXT.emptyMineCreateDescription)).toBeTruthy();
    expect(within(guide).getByRole("button", { name: new RegExp(BUTTON_TEXT.createProject) })).toBeTruthy();
    expect(screen.queryByRole("region", { name: PROJECT_DASHBOARD_TEXT.bannerLabel })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${PROJECT_FOCUS_LABEL.risk}`) })).toBeNull();
    expect(calls.some((c) => c.path.includes("/wbs/milestones"))).toBe(false);
    cleanup();

    stubFetch(handlers);
    renderApi("user", "/projects?scope=mine");
    expect(await screen.findByText(PROJECT_LIST_TEXT.emptyMineTitle)).toBeTruthy();
    expect(screen.queryByText("구매 발주")).toBeNull();
    expect(screen.queryByRole("region", { name: PROJECT_LIST_TEXT.emptyMineTitle })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_LIST_TEXT.showAll }));
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: PROJECT_LIST_TEXT.emptyMineTitle })).toBeTruthy();
  });

  it("배정 전에는 예전 ?focus=late 주소로 들어와도 표를 거르지 않는다", async () => {
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/members": () => jsonOk(listPage([member(9)])),
    });
    renderApi("user", "/projects?focus=late");
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
    // 거르기 안내(해제 버튼)가 없고 표가 그대로 보인다
    expect(screen.queryByRole("button", { name: BUTTON_TEXT.release })).toBeNull();
  });

  it("주소로 내 프로젝트를 골라도 참여 확인이 끝나기 전에는 빈 안내 대신 확인 중을 보인다", async () => {
    // 멤버 요청이 실제로 나간 뒤에만 응답한다. 확인 중 문구가 요청보다 먼저 뜰 수 있어(느린 CI) 그 전에 응답하면 버려진다
    let answer: ((response: Response) => void) | null = null;
    stubFetch({
      "GET /api/projects": () => jsonOk(listPage([other(summaryDto(77, "구매 발주"))])),
      "GET /api/projects/77": () => jsonOk(other(detailDto(77, "구매 발주", 70))),
      "GET /api/projects/77/members": () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    renderApi("user", "/projects?scope=mine");
    expect(await screen.findByText(PORTFOLIO_TEXT.membershipChecking)).toBeTruthy();
    expect(screen.queryByText(PROJECT_LIST_TEXT.emptyMineTitle)).toBeNull();
    await waitFor(() => expect(answer).not.toBeNull());
    answer!(jsonOk(listPage([member(5)])));
    expect((await screen.findAllByText("구매 발주")).length).toBeGreaterThan(0);
  });

  it("볼 수 있는 프로젝트가 없으면 빈 안내와 프로젝트 만들기 버튼을 보인다", async () => {
    stubFetch({ "GET /api/projects": () => jsonOk(listPage([])) });
    renderApi();
    expect(await screen.findByText(PROJECT_LIST_TEXT.emptyTitle)).toBeTruthy();
    expect(screen.getByText(PROJECT_LIST_TEXT.emptyUserDescription)).toBeTruthy();
    // 위쪽 버튼과 빈 안내 버튼 두 곳
    expect(screen.getAllByRole("button", { name: new RegExp(BUTTON_TEXT.createProject) })).toHaveLength(2);
  });

  it("시스템 관리자에게는 프로젝트를 보이지 않고 관리자 안내만 보인다(요약 배너·카드 없음)", async () => {
    stubFetch({ "GET /api/projects": () => jsonOk(listPage([summaryDto(77, "구매 발주")])) });
    renderApi("admin");
    expect(await screen.findByText(PROJECT_LIST_TEXT.emptyAdminDescription)).toBeTruthy();
    expect(screen.queryByText("구매 발주")).toBeNull();
    expect(screen.queryByRole("region", { name: PROJECT_DASHBOARD_TEXT.bannerLabel })).toBeNull();
  });
});

describe("프로젝트 화면 › 보는 범위 (데모 모드)", () => {
  it("서버를 부르지 않는다", async () => {
    const { calls } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects", routes: ROUTES });
    await screen.findByRole("group", { name: PROJECT_LIST_TEXT.scopeLabel });
    expect(calls).toHaveLength(0);
  });

  it("주관 부서가 본인 부서여도 멤버가 아니면 내 프로젝트가 아니고(api와 같은 규칙), 남의 멤버 전용은 전체에도 없다", async () => {
    // 서지혜(DX기획팀): p1은 주관 부서가 DX기획팀이지만 멤버가 아니다. p3는 남의 멤버 전용
    renderDemo("jihye.seo");
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${PROJECT_LIST_TEXT.scopeMine}`) }));
    expect(screen.queryByText(demoName("p1"))).toBeNull();
    const hidden = demoProjects.find((project) => project.id === "p3");
    expect(hidden?.visibility).toBe("members");
    expect(screen.queryByText(hidden?.name ?? "")).toBeNull();
    fireEvent.click(scopeButton(PROJECT_LIST_TEXT.scopeAll));
    expect((await screen.findAllByText(demoName("p1"))).length).toBeGreaterThan(0);
    expect(screen.queryByText(hidden?.name ?? "")).toBeNull();
  });

  it("다른 부서의 전사 공개 프로젝트는 내 프로젝트에서 빠지고 볼 수 있는 전체에는 보인다", async () => {
    // 한지원(DX품질팀): p2 멤버. p1(DX기획팀)·p4(재무팀)는 전사 공개지만 멤버가 아니다
    renderDemo("jiwon.han");
    expect((await screen.findAllByText(demoName("p2"))).length).toBeGreaterThan(0);
    expect(screen.queryByText(demoName("p1"))).toBeNull();
    expect(screen.queryByText(demoName("p4"))).toBeNull();
    fireEvent.click(scopeButton(PROJECT_LIST_TEXT.scopeAll));
    expect((await screen.findAllByText(demoName("p1"))).length).toBeGreaterThan(0);
    expect(screen.getAllByText(demoName("p4")).length).toBeGreaterThan(0);
  });

  it("경영진의 담당 부서 프로젝트는 전사 공개가 아닌 범위 안 프로젝트이고(api와 같은 규칙), 전사 공개는 전체에서 보며, 생성 버튼이 없다", async () => {
    // 장민석(DX본부): 데모 프로젝트 중 범위 안(DX기획팀) 것은 전사 공개 p1뿐이라 담당 부서 프로젝트가 없다
    renderDemo("minseok.jang", "exec");
    expect(await screen.findByText(PROJECT_LIST_TEXT.emptyMineExecTitle)).toBeTruthy();
    expect(scopeButton(PROJECT_LIST_TEXT.scopeAll).getAttribute("aria-pressed")).toBe("true");
    expect((await screen.findAllByText(demoName("p1"))).length).toBeGreaterThan(0);
    fireEvent.click(scopeButton(PROJECT_LIST_TEXT.scopeMineExec));
    expect(screen.queryByText(demoName("p1"))).toBeNull();
    // 경영진은 '담당 부서 프로젝트'로 부르고, 만들 수 없어 생성 버튼을 두지 않는다(요구사항 3.1·3.3)
    expect(screen.queryByRole("button", { name: new RegExp(`^${PROJECT_LIST_TEXT.scopeMine}`) })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(BUTTON_TEXT.createProject) })).toBeNull();
  });
});
