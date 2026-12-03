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
 * 데모 '멤버·설정'의 사용 기능 카드(FR-PRJ-06·14).
 * 생성 후 기능 구성은 비활성이고, 켜진 기능만 메뉴에 나온다. 칸을 눌러도 저장 요청을 보내지 않는다.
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
  it("기능 구성이 없던 예전 프로젝트는 준비 중(Git·캘린더)을 뺀 8개가 모두 켜져 있고, 서버를 부르지 않는다", async () => {
    const { fetchMock } = renderSettings();
    const region = await card();
    await waitFor(() => expect(within(region).getAllByRole("checkbox").length).toBeGreaterThanOrEqual(8));
    const boxes = within(region).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.filter((box) => box.checked)).toHaveLength(8);
    expect(boxes.every((box) => box.disabled)).toBe(true);
    expect(within(region).queryByRole("checkbox", { name: /^Git/, checked: true })).toBeNull();
    expect(within(region).getByText(DEMO_FEATURES_TEXT.hint)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("켜진 기능만 메뉴에 나오고, 칸을 눌러도 기능과 메뉴는 그대로다", async () => {
    renderSettings();
    const issue = await featureBox(PROJECT_FEATURE_LABEL.issue);
    expect(issue.checked).toBe(true);
    expect(issue.disabled).toBe(true);
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.workPlan })).toBeTruthy();
    fireEvent.click(issue);
    expect((await featureBox(PROJECT_FEATURE_LABEL.issue)).checked).toBe(true);
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
  });
});
