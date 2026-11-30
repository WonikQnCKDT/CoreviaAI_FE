// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ProjectDetailLayout from "@/pages/project-detail/layout";
import ProjectSettingsPage from "@/pages/project-detail/settings";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 데모 '멤버·설정'의 사용 기능 카드(FR-PRJ-06·14). 데모도 api 화면(ServerFeaturesCard)을 쓰고 데모 API(03 설정 변경)가 답한다.
 * 켜고 끄면 저장 뒤 프로젝트 메뉴에 바로 반영되고, 끈 기능 데이터는 남는다. 첫 데모 사용자 u1이 p1의 PM이다.
 */

const renderSettings = () => {
  const stub = stubFetch({});
  renderApp({
    mode: "demo",
    route: "/projects/p1/settings",
    routes: [{ path: "/projects/:projectId", element: <ProjectDetailLayout />, children: [{ path: "settings", element: <ProjectSettingsPage /> }] }],
  });
  return stub;
};

const nav = () => screen.getByRole("navigation", { name: PROJECT_MENU_TEXT.nav });
const card = () => screen.findByRole("region", { name: DEMO_FEATURES_TEXT.title });
const featureBox = async (name: string) => within(await card()).findByRole("checkbox", { name: new RegExp(`^${name}`) }) as Promise<HTMLInputElement>;
/** 체크하면 저장(PATCH)하고, 응답 뒤 체크 상태가 바뀐다 */
const toggle = async (name: string, checked: boolean) => {
  const box = await featureBox(name);
  await waitFor(() => expect(box.disabled).toBe(false));
  fireEvent.click(box);
  await waitFor(async () => expect((await featureBox(name)).checked).toBe(checked));
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: () => {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("데모 멤버·설정 사용 기능 카드 (데모 API)", () => {
  it("기능 구성이 없던 예전 프로젝트는 준비 중(Git)을 뺀 7개가 모두 켜져 있고, 서버를 부르지 않는다", async () => {
    const { fetchMock } = renderSettings();
    const region = await card();
    await waitFor(() => expect(within(region).getAllByRole("checkbox").length).toBeGreaterThanOrEqual(7));
    const boxes = within(region).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.filter((box) => box.checked)).toHaveLength(7);
    expect(within(region).queryByRole("checkbox", { name: /^Git/, checked: true })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("이슈를 끄면 상단 '이슈·결함' 메뉴가 사라지고, 다시 켜면 돌아온다", async () => {
    renderSettings();
    await card();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
    await toggle(PROJECT_FEATURE_LABEL.issue, false);
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeNull());
    await toggle(PROJECT_FEATURE_LABEL.issue, true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy());
  });

  it("WBS·칸반을 모두 끄면 '업무 계획' 메뉴가 사라지고, 칸반만 켜면 칸반으로 열린다", async () => {
    renderSettings();
    await toggle(PROJECT_FEATURE_LABEL.wbs, false);
    await toggle(PROJECT_FEATURE_LABEL.kanban, false);
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.workPlan })).toBeNull());
    await toggle(PROJECT_FEATURE_LABEL.kanban, true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.workPlan }).getAttribute("href")).toBe("/projects/p1/kanban"));
  });
});
