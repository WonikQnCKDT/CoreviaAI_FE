// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { fakeAuth, stubFetch } from "@test/support/appHarness";

/** 데모 '멤버·설정'의 사용 기능 카드(FR-PRJ-06·14): 켜고 끄면 프로젝트 메뉴에 바로 반영되고, 끈 기능 데이터는 남는다 */

/** 현재 데모 사용자 표시(첫 사용자 u1이 p1의 PM) */
const AsUser = ({ userId }: { userId: string }) => {
  const { currentUser } = useDemoStore();
  return <span data-testid="me">{currentUser.id === userId ? "pm" : currentUser.id}</span>;
};

const renderSettings = () =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth("demo")}>
        <MemoryRouter initialEntries={["/projects/p1/settings"]}>
          <AsUser userId="u1" />
          <Routes>
            <Route path="/projects/:projectId" element={<ProjectDetailLayout />}>
              <Route path="settings" element={<ProjectSettingsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </DemoStoreProvider>,
  );

const nav = () => screen.getByRole("navigation", { name: PROJECT_MENU_TEXT.nav });
const card = () => screen.getByRole("region", { name: DEMO_FEATURES_TEXT.title });
const featureBox = (name: string) => within(card()).getByRole("checkbox", { name: new RegExp(`^${name}`) }) as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  stubFetch({});
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: () => {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("데모 멤버·설정 사용 기능 카드", () => {
  it("기능 구성이 없던 예전 프로젝트는 준비 중(Git)을 뺀 7개가 모두 켜져 있고 안내 문구가 보인다", () => {
    renderSettings();
    expect(screen.getByTestId("me").textContent).toBe("pm");
    expect(within(card()).getAllByRole("checkbox")).toHaveLength(7);
    within(card())
      .getAllByRole("checkbox")
      .forEach((box) => expect((box as HTMLInputElement).checked).toBe(true));
    expect(within(card()).queryByRole("checkbox", { name: /^Git/ })).toBeNull();
    expect(screen.getByText(DEMO_FEATURES_TEXT.hint)).toBeTruthy();
    expect(screen.getByText(DEMO_FEATURES_TEXT.keepData)).toBeTruthy();
  });

  it("이슈를 끄면 상단 '이슈·결함' 메뉴가 바로 사라지고, 다시 켜면 돌아온다", () => {
    renderSettings();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
    fireEvent.click(featureBox(PROJECT_FEATURE_LABEL.issue));
    expect(featureBox(PROJECT_FEATURE_LABEL.issue).checked).toBe(false);
    expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeNull();
    fireEvent.click(featureBox(PROJECT_FEATURE_LABEL.issue));
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
  });

  it("WBS·칸반을 모두 끄면 '업무 계획' 메뉴가 사라지고, 칸반만 켜면 칸반으로 열린다", () => {
    renderSettings();
    fireEvent.click(featureBox(PROJECT_FEATURE_LABEL.wbs));
    fireEvent.click(featureBox(PROJECT_FEATURE_LABEL.kanban));
    expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.workPlan })).toBeNull();
    fireEvent.click(featureBox(PROJECT_FEATURE_LABEL.kanban));
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.workPlan }).getAttribute("href")).toBe("/projects/p1/kanban");
  });

  it("모든 기능을 꺼도 공통 메뉴(개요·멤버·설정)는 남는다", () => {
    renderSettings();
    within(card())
      .getAllByRole("checkbox")
      .forEach((box) => fireEvent.click(box));
    expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.collab })).toBeNull();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.overview })).toBeTruthy();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.settings })).toBeTruthy();
  });
});
