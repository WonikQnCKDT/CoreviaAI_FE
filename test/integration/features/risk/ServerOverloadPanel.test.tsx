// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import ServerOverloadPanel from "@/features/risk/components/ServerOverloadPanel";
import { OVERLOAD_TEXT } from "@/features/risk/i18n/ko";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import RiskPage from "@/pages/project-detail/risk";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const ME = 5;
const overloadDto = (overrides: Record<string, unknown> = {}) => ({
  scope: "ASSIGNEES",
  thresholdPercent: 120,
  runDate: "2026-11-28",
  assignees: [
    { userId: 12, name: "박QA", allocationPercent: 125.5, allocatedEffort: 12.5, availableDays: 10 },
    { userId: 11, name: "이개발", allocationPercent: 150, allocatedEffort: 15, availableDays: 10 },
  ],
  departments: [],
  ...overrides,
});
const renderPanel = (viewerIsPm = true) =>
  renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerOverloadPanel projectId={77} viewerIsPm={viewerIsPm} /> }] });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServerOverloadPanel 인력 편중 (FR-AIR-03, SCRUM-137)", () => {
  it("PM: 임계값을 넘은 담당자를 많이 넘친 순으로 할당률·초과분·할당 공수·가용 인일과 함께 보이고, 기준일을 알린다", async () => {
    const { calls } = stubFetch({ "GET /api/projects/77/risk-overloads": () => jsonOk(overloadDto()) });
    renderPanel();
    const section = await screen.findByRole("region", { name: OVERLOAD_TEXT.title });
    expect(calls[0].path).toBe("/api/projects/77/risk-overloads");
    const rows = within(section).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toContain("이개발");
    expect(rows[1].textContent).toContain("박QA");
    expect(within(rows[0]).getByText("150%")).toBeTruthy();
    expect(within(rows[0]).getByText(formatLabel(OVERLOAD_TEXT.overBy, { over: "30" }))).toBeTruthy();
    expect(within(rows[1]).getByText("125.5%")).toBeTruthy();
    expect(within(rows[0]).getByText("15인일")).toBeTruthy();
    expect(within(rows[0]).getByText("10일")).toBeTruthy();
    expect(within(section).getByText(formatLabel(OVERLOAD_TEXT.description, { threshold: 120 }))).toBeTruthy();
    expect(within(section).getByText(formatLabel(OVERLOAD_TEXT.runDate, { date: "2026-11-28" }))).toBeTruthy();
  });

  it("개발자·QA(PM 아님): 본인 결과만 본다고 알리고, 본인이 임계값 이내면 그렇게 안내한다", async () => {
    stubFetch({ "GET /api/projects/77/risk-overloads": () => jsonOk(overloadDto({ assignees: [] })) });
    renderPanel(false);
    expect(await screen.findByText(OVERLOAD_TEXT.emptySelf)).toBeTruthy();
    expect(screen.getByText(OVERLOAD_TEXT.selfOnly)).toBeTruthy();
  });

  it("PM: 넘은 사람이 없거나 아직 계산 전이면 각각 안내한다", async () => {
    stubFetch({ "GET /api/projects/77/risk-overloads": () => jsonOk(overloadDto({ assignees: [], runDate: null })) });
    renderPanel();
    expect(await screen.findByText(OVERLOAD_TEXT.emptyPm)).toBeTruthy();
    expect(screen.getByText(OVERLOAD_TEXT.notRunYet)).toBeTruthy();
  });

  it("경영진(부서 범위): 부서별 인원 수만 보이고, 응답에 사람이 섞여 와도 이름을 그리지 않는다", async () => {
    stubFetch({
      "GET /api/projects/77/risk-overloads": () =>
        jsonOk(overloadDto({ scope: "DEPARTMENTS", departments: [{ departmentId: 3, name: "개발팀", overloadedCount: 2 }, { departmentId: null, name: "소속 없음", overloadedCount: 1 }] })),
    });
    renderPanel(false);
    const section = await screen.findByRole("region", { name: OVERLOAD_TEXT.title });
    expect(within(section).getByText("개발팀")).toBeTruthy();
    expect(within(section).getByText("2명")).toBeTruthy();
    expect(within(section).getByText("소속 없음")).toBeTruthy();
    expect(screen.queryByText("이개발")).toBeNull();
    expect(screen.queryByText("150%")).toBeNull();
    expect(within(section).getByText(formatLabel(OVERLOAD_TEXT.descriptionDepartments, { threshold: 120 }))).toBeTruthy();
  });

  it("403(볼 수 없는 역할)이면 데이터 없이 권한 안내만 보인다", async () => {
    stubFetch({ "GET /api/projects/77/risk-overloads": () => jsonFail(403, "인력 편중은 PM, 본인 담당 개발자·QA, 소속 범위의 경영진만 조회할 수 있습니다") });
    renderPanel(false);
    expect(await screen.findByText(OVERLOAD_TEXT.forbidden)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("서버 오류(500)는 다시 시도로 회복하고, 응답 형식이 깨졌으면 실패로 본다", async () => {
    let mode: "fail" | "broken" | "ok" = "fail";
    stubFetch({
      "GET /api/projects/77/risk-overloads": () => (mode === "fail" ? jsonFail(500, "x") : mode === "broken" ? jsonOk({ scope: "PEOPLE" }) : jsonOk(overloadDto())),
    });
    renderPanel();
    expect(await screen.findByText(OVERLOAD_TEXT.serverError)).toBeTruthy();
    mode = "broken";
    fireEvent.click(screen.getByRole("button", { name: OVERLOAD_TEXT.retry }));
    expect(await screen.findByText(OVERLOAD_TEXT.loadFailed)).toBeTruthy();
    mode = "ok";
    fireEvent.click(screen.getByRole("button", { name: OVERLOAD_TEXT.retry }));
    expect(await screen.findByText("이개발")).toBeTruthy();
  });
});

const serverDetail = (pm: boolean): ServerProjectDetail => ({
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: "itProject", methodology: "waterfall", visibility: "company",
  departments: [], pms: pm ? [{ id: ME, name: "홍길동" }] : [{ id: 7, name: "김피엠" }], startDate: null, endDate: null, createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw", createdBy: pm ? ME : 7, actors: ["pm", "dev"], features: ["wbs"], progress: 0, version: 0,
});
const SeedServerProject = ({ children, pm }: { children: ReactNode; pm: boolean }) => {
  const { syncServerProjectDetail, updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { serverUserId: ME });
    syncServerProjectDetail({
      detail: serverDetail(pm),
      phases: [],
      members: pm ? [{ userId: ME, name: "홍길동", actor: "pm", assignedTaskCount: 0 }] : [{ userId: 7, name: "김피엠", actor: "pm", assignedTaskCount: 0 }, { userId: ME, name: "홍길동", actor: "dev", assignedTaskCount: 0 }],
    });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

describe("프로젝트 > AI 리스크 화면", () => {
  it("api 모드 서버 프로젝트는 데모 계산 대신 서버 인력 편중을 보인다(PM이 아니면 본인만 안내)", async () => {
    const { calls } = stubFetch({ "GET /api/projects/77/risk-overloads": () => jsonOk(overloadDto({ assignees: [] })) });
    renderApp({
      mode: "api",
      route: "/projects/77/risk",
      routes: [{ path: "/projects/:projectId/risk", element: <RiskPage /> }],
      wrap: (tree) => <SeedServerProject pm={false}>{tree}</SeedServerProject>,
    });
    expect(await screen.findByRole("heading", { name: OVERLOAD_TEXT.pageTitle })).toBeTruthy();
    expect(await screen.findByText(OVERLOAD_TEXT.emptySelf)).toBeTruthy();
    expect(calls.map((c) => c.path)).toEqual(["/api/projects/77/risk-overloads"]);
  });

  it("데모 모드는 기존 데모 리스크 화면 그대로이며 서버를 부르지 않는다", () => {
    const { calls } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/risk", routes: [{ path: "/projects/:projectId/risk", element: <RiskPage /> }] });
    // 데모 화면에도 'AI 리스크' 제목은 있으므로 서버 화면에만 있는 안내·영역이 없는지로 확인한다
    expect(screen.queryByText(OVERLOAD_TEXT.pageDescription)).toBeNull();
    expect(screen.queryByRole("region", { name: OVERLOAD_TEXT.title })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
