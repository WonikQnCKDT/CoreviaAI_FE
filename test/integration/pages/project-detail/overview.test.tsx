// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import OverviewPage from "@/pages/project-detail/overview";
import { useDemoStore } from "@/stores/DemoStore";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";
import { MISSING_REASON_LABEL } from "@/features/project/i18n/literal/projectDetailMissing";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail, ServerProjectPhase } from "@/features/project/api/projectApi";

/**
 * 프로젝트 개요(FR-DSH-01, SCRUM-155, 2026-12-12 개편)
 * - api 모드는 서버 값(WBS 업무·마일스톤·누락 의심·이슈·인력 편중)으로 보인다. 데모 업무로 계산한 0건을 보이지 않는다
 * - 단계가 없는 프로젝트도 일정 흐름 자리에 마일스톤 타임라인을 보인다
 * - 영역마다 따로 불러와 하나가 실패해도 나머지는 보인다
 * 기준일 2026-12-12(한국 날짜)
 */

const detail: ServerProjectDetail = {
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "inProgress",
  template: "itProject",
  methodology: "none",
  visibility: "company",
  departments: [],
  pms: [{ id: 1, name: "김피엠" }],
  startDate: "2026-12-01",
  endDate: "2026-12-21",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: 1,
  actors: ["pm", "dev"],
  features: ["wbs", "issue"],
  progress: 20,
  version: 0,
};

const phase = (id: number, name: string, stage: ServerProjectPhase["stage"], order: number, progress: number): ServerProjectPhase => ({
  id, name, stage, order, progress, status: "inProgress", gateStatus: "pending", gateApproverActor: null,
});

let seed: { detail: ServerProjectDetail; phases: ServerProjectPhase[] } = { detail, phases: [] };

const SeedServerProject = ({ children }: { children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail: seed.detail, phases: seed.phases, members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const task = (id: number, name: string, endDate: string, status = "IN_PROGRESS", subtasks: unknown[] = [], assignee: { id: number; name: string } | null = { id: 11, name: "이개발" }) => ({
  id, phaseId: null, parentTaskId: null, sortOrder: id, name, description: null, assignee, startDate: "2026-12-01", endDate,
  scheduleDerived: false, estimatedEffort: 1, taskType: "TASK", priority: "MEDIUM", progress: 0, status, source: "MANUAL", version: 0, subtasks,
});
const milestone = (id: number, name: string, targetDate: string, incomplete: number, delayed = false) => ({
  id, name, targetDate, source: "MANUAL", dDay: 0, delayed, linkedTaskCount: 2, incompleteTaskCount: incomplete, tasks: [], version: 0,
});
const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const issue = (id: number, status: string) => ({ id, projectId: 77, issueType: "BUG", severity: "MAJOR", title: `이슈 ${id}`, status, version: 0 });

const handlers = {
  "GET /api/projects/77/wbs/tasks": () =>
    jsonOk({
      tasks: [
        task(101, "요구사항 정리", "2026-12-10"),
        task(102, "화면 설계", "2026-12-20"),
        task(103, "상위 작업", "2026-12-05", "IN_PROGRESS", [task(104, "완료된 하위", "2026-12-05", "DONE"), task(105, "늦은 하위", "2026-12-11", "TODO", [], null)]),
      ],
    }),
  "GET /api/projects/77/wbs/milestones": () =>
    jsonOk({ milestones: [milestone(1, "킥오프", "2026-12-02", 0), milestone(2, "설계 완료", "2026-12-09", 1), milestone(3, "오픈", "2026-12-21", 3)] }),
  "GET /api/projects/77/missing-tasks": () =>
    jsonOk(page([{ id: 9, projectId: 77, reason: "MISSING_ASSIGNEE_OR_DUE", targetType: "TASK", targetId: 105, assigneeUserId: null, detectedOn: "2026-12-12", meetingId: null }])),
  "GET /api/projects/77/issues": () => jsonOk(page([issue(1, "REGISTERED"), issue(2, "CLOSED"), issue(3, "RESOLVING")])),
  "GET /api/projects/77/risk-overloads": () =>
    jsonOk({ scope: "ASSIGNEES", thresholdPercent: 100, runDate: "2026-12-11", assignees: [{ userId: 11, name: "이개발", allocationPercent: 130, allocatedEffort: 6.5, availableDays: 5 }], departments: [] }),
};

const ROUTES = [{ path: "/projects/:projectId", element: <OverviewPage /> }];
const renderServer = (overrides: Record<string, Parameters<typeof stubFetch>[0][string]> = {}) => {
  const stub = stubFetch({ ...handlers, ...overrides });
  renderApp({ mode: "api", route: "/projects/77", routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });
  return stub;
};
const section = (name: string) => screen.getByRole("heading", { name }).closest("section") as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seed = { detail, phases: [] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T03:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("프로젝트 개요 (api 모드)", () => {
  it("단계가 없어도 일정 흐름에 마일스톤 타임라인을 보이고, 단계 띠는 없다", async () => {
    renderServer();
    const timeline = await screen.findByRole("list", { name: T.milestones });
    const items = within(timeline).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("킥오프"),
      expect.stringContaining("설계 완료"),
      expect.stringContaining("오픈"),
    ]);
    expect(items[0].textContent).toContain(T.milestoneDone);
    expect(items[1].textContent).toContain(formatLabel(T.milestoneLate, { count: 1 }));
    expect(items[2].textContent).toContain("D-9");
    expect(screen.queryByRole("link", { name: /단계 WBS 열기/ })).toBeNull();
  });

  it("단계가 있으면 단계 띠와 서버 단계 진척률을 보이고, 마일스톤이 없으면 등록 안내를 둔다", async () => {
    seed = { detail: { ...detail, methodology: "waterfall" }, phases: [phase(1, "분석", "analysis", 1, 100), phase(2, "설계", "design", 2, 40)] };
    renderServer({ "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [] }) });
    expect(await screen.findByText(T.milestoneEmpty)).toBeTruthy();
    const analysis = screen.getByRole("link", { name: formatLabel(T.stageOpen, { stage: "분석" }) });
    expect(analysis.textContent).toContain("100%");
    expect(screen.getByRole("link", { name: formatLabel(T.stageOpen, { stage: "설계" }) }).textContent).toContain("40%");
  });

  it("머리에 진척률과 기간 경과율을 나란히 보이고, 10%p 이상 뒤처지면 알린다", async () => {
    renderServer();
    // 12/01~12/21 중 12/12: 11/20 = 55% 경과, 진척 20% → 35%p 뒤처짐
    expect(await screen.findByText(formatLabel(T.elapsed, { percent: 55 }))).toBeTruthy();
    expect(screen.getByText(formatLabel(T.behind, { gap: 35 }), { exact: false })).toBeTruthy();
    expect(screen.getByText(formatLabel(T.remaining, { days: 9 }))).toBeTruthy();
    // 서버 프로젝트는 설명·고정 공지가 없어 빈 칸을 두지 않는다
    expect(screen.queryByText(T.pinnedNotice)).toBeNull();
  });

  it("지연은 완료되지 않은 최하위 업무 중 종료일이 지난 것만, 많이 지난 순으로 담당자와 함께 보인다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    expect(await within(attention).findByText("요구사항 정리")).toBeTruthy();
    const rows = within(attention).getAllByRole("link").filter((link) => link.getAttribute("href")?.includes("kanban?task="));
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining("요구사항 정리"), expect.stringContaining("늦은 하위")]);
    expect(rows[0].textContent).toContain("이개발");
    expect(rows[0].textContent).toContain(formatLabel(T.daysLate, { days: 2 }));
    expect(rows[1].textContent).toContain(T.unassigned);
    // 오늘 마감(경계)·미래·완료·상위 작업은 지연이 아니다
    expect(within(attention).queryByText("화면 설계")).toBeNull();
    expect(within(attention).queryByText("완료된 하위")).toBeNull();
    expect(within(attention).queryByText("상위 작업")).toBeNull();
  });

  it("누락 의심 탭은 서버 누락 의심을 업무 이름과 사유로 보인다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    await within(attention).findByText("요구사항 정리");
    fireEvent.click(within(attention).getByRole("tab", { name: new RegExp(T.tabMissing) }));
    expect(await within(attention).findByText("늦은 하위")).toBeTruthy();
    expect(within(attention).getByText(MISSING_REASON_LABEL.MISSING_ASSIGNEE_OR_DUE)).toBeTruthy();
  });

  it("누락 의심을 첫 페이지만 받았는데 더 있으면 탭 숫자와 아래 안내에 '이상'을 붙인다", async () => {
    const finding = (id: number) => ({ id, projectId: 77, reason: "MISSING_ASSIGNEE_OR_DUE", targetType: "TASK", targetId: 105, assigneeUserId: null, detectedOn: "2026-12-12", meetingId: null });
    renderServer({
      "GET /api/projects/77/missing-tasks": () => jsonOk({ items: Array.from({ length: 6 }, (_, index) => finding(index + 1)), nextCursor: "next", hasNext: true }),
    });
    const attention = section(T.attentionTitle);
    const missingTab = await within(attention).findByRole("tab", { name: new RegExp(`${T.tabMissing}\\s*6\\+`) });
    fireEvent.click(missingTab);
    expect(missingTab.getAttribute("aria-selected")).toBe("true");
    expect(await within(attention).findByText("외 1건 이상")).toBeTruthy();
  });

  it("주의할 업무 탭은 좌우 방향키로 옮기고 선택한 탭만 Tab 순서에 둔다", async () => {
    renderServer();
    const attention = section(T.attentionTitle);
    await within(attention).findByText("요구사항 정리");
    const lateTab = within(attention).getByRole("tab", { name: new RegExp(T.tabLate) });
    const missingTab = within(attention).getByRole("tab", { name: new RegExp(T.tabMissing) });
    expect(lateTab.getAttribute("tabindex")).toBe("0");
    expect(missingTab.getAttribute("tabindex")).toBe("-1");
    fireEvent.keyDown(lateTab, { key: "ArrowRight" });
    expect(missingTab.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(missingTab);
    fireEvent.keyDown(missingTab, { key: "ArrowRight" });
    expect(lateTab.getAttribute("aria-selected")).toBe("true");
    expect(within(attention).getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(lateTab.id);
  });

  it("이슈는 미해결 수를 세고, 등록일이 없는 서버 응답이라 추이 대신 안내를 보인다. 인력 편중은 배정률로 보인다", async () => {
    renderServer();
    const issues = section(T.issuesTitle);
    expect(await within(issues).findByText(formatLabel(T.countValue, { count: 2 }))).toBeTruthy();
    expect(within(issues).getByText(T.issuesTrendUnsupported)).toBeTruthy();
    const overload = section(T.overloadTitle);
    expect(await within(overload).findByText("이개발")).toBeTruthy();
    expect(within(overload).getByText("130%")).toBeTruthy();
  });

  it("한 영역이 실패해도 다른 영역은 보이고, 다시 시도하면 회복한다", async () => {
    let fail = true;
    renderServer({ "GET /api/projects/77/wbs/milestones": () => (fail ? jsonFail(500, "오류") : jsonOk({ milestones: [milestone(3, "오픈", "2026-12-21", 3)] })) });
    const schedule = section(T.scheduleTitle);
    const retry = await within(schedule).findByRole("button", { name: T.retry });
    expect(await within(section(T.attentionTitle)).findByText("요구사항 정리")).toBeTruthy();
    fail = false;
    fireEvent.click(retry);
    expect(await within(schedule).findByText("오픈")).toBeTruthy();
  });

  it("WBS를 끈 프로젝트는 업무·마일스톤 API를 부르지 않고 이유를 보인다", async () => {
    seed = { detail: { ...detail, features: ["issue"] }, phases: [] };
    const { calls } = renderServer();
    expect((await screen.findAllByText(T.wbsOff)).length).toBeGreaterThan(0);
    await waitFor(() => expect(within(section(T.issuesTitle)).getByText(formatLabel(T.countValue, { count: 2 }))).toBeTruthy());
    expect(calls.some((c) => c.path.includes("/wbs/"))).toBe(false);
  });
});

describe("프로젝트 개요 (데모 모드)", () => {
  it("데모 API로 같은 화면을 보이고, 이슈 추이는 데모 등록일로 그린다", async () => {
    stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1", routes: ROUTES });
    expect(await screen.findByRole("heading", { name: T.attentionTitle })).toBeTruthy();
    expect(await screen.findByRole("list", { name: T.issuesTrend })).toBeTruthy();
    expect(screen.getByRole("heading", { name: T.scheduleTitle })).toBeTruthy();
  });
});
