// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import TopBar from "@/layouts/TopBar";
import OverviewPage from "@/pages/project-detail/overview";
import ReportPage from "@/pages/project-detail/report";
import ProjectsPage from "@/pages/projects/page";
import { PROJECT_LIST_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT } from "@/features/project/i18n/literal/projectDetailOverview";
import { METHODOLOGY_LABEL } from "@/shared/i18n/catalog/status";
import { HEALTH_LABEL } from "@/utils/ui";
import { renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 요구사항 명세 최종안에서 리스크 점수(FR-AIR-06)와 운영 방식 선택(FR-PRJ-01·14)이 빠졌다.
 * 점수 대신 프로젝트 상태(정상·주의·위험·완료)만 보이고, 운영 방식(폭포수 등)은 보이지 않는다.
 * 데모 p1 '사내 업무포털 고도화'는 위험, p2·p5는 주의, p3은 정상, p4는 완료.
 */

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  stubFetch({});
});
afterEach(cleanup);

const SCORE = /\d+\s*점|\/\s*100|리스크 점수/;

describe("리스크 점수를 보이지 않는다", () => {
  it("상단 요약은 상태만 보이고 점수가 없다", async () => {
    renderApp({ mode: "demo", route: "/projects/p1", routes: [{ path: "/projects/:projectId", element: <TopBar onOpenMenu={() => undefined} /> }] });
    const summary = (await screen.findByText(/진척률/)).closest("p") as HTMLElement;
    expect(summary.textContent).toContain(HEALTH_LABEL.danger);
    expect(summary.textContent).not.toMatch(SCORE);
  });

  it("개요는 '리스크 현황'으로 근거 건수만 보이고, 점수·업무 비중 %·운영 방식이 없다", async () => {
    renderApp({ mode: "demo", route: "/projects/p1", routes: [{ path: "/projects/:projectId", element: <OverviewPage /> }] });
    const heading = await screen.findByRole("heading", { name: PROJECT_PROJECTDETAILOVERVIEW_TEXT.riskStatus });
    const card = heading.closest("section") as HTMLElement;
    expect(within(card).getAllByRole("button")).toHaveLength(4);
    expect(card.textContent).not.toMatch(SCORE);
    expect(card.textContent).not.toContain("%");
    expect(screen.queryByText("수행 방식")).toBeNull();
    Object.values(METHODOLOGY_LABEL).forEach((label) => expect(screen.queryByText(label)).toBeNull());
  });

  it("주간 리포트(데모)는 'AI 초안 · 데모' 배지와 점수가 없다", async () => {
    renderApp({ mode: "demo", route: "/projects/p1/report", routes: [{ path: "/projects/:projectId/report", element: <ReportPage /> }] });
    await screen.findByRole("heading", { name: "주간 리포트" });
    expect(screen.queryByText(/AI 초안 · 데모/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/리스크 점수/);
  });
});

describe("프로젝트 목록은 상태로 정렬·필터한다", () => {
  it("기본 정렬 '위험 상태 순'은 위험 → 주의 → 정상 → 완료이고, 상태와 겹치던 리스크 필터는 없다", async () => {
    renderApp({ mode: "demo", route: "/projects", routes: [{ path: "/projects", element: <ProjectsPage /> }] });
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    const order = ["사내 업무포털 고도화", "설비 점검 이력 시스템", "협력사 계약 관리 자동화"].map((name) => rows.findIndex((row) => row.textContent?.includes(name)));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(rows[0].textContent).toContain(HEALTH_LABEL.danger);
    expect(table.textContent).not.toMatch(SCORE);
    expect(screen.queryByRole("option", { name: "리스크 전체" })).toBeNull();
    expect(screen.getByRole("option", { name: "위험 상태 순" })).toBeTruthy();
    expect(screen.getByRole("option", { name: PROJECT_LIST_TEXT.allStatuses })).toBeTruthy();
  });
});
