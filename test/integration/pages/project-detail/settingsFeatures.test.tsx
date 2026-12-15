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
 * 데모 API가 저장하고 프로젝트 메뉴에 바로 반영된다. 첫 데모 사용자 u1이 p1의 PM이다.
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
/** 누르면 저장하고, 응답 뒤 체크 상태가 바뀐다 */
const toggle = async (name: string, checked: boolean) => {
  fireEvent.click(await featureBox(name));
  await waitFor(async () => expect((await featureBox(name)).checked).toBe(checked));
  await waitFor(async () => expect((await card()).getAttribute("aria-busy")).toBe("false"));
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
  it("기능 구성이 없던 예전 프로젝트는 준비 중(Git)을 뺀 9개가 모두 켜져 있고, 서버를 부르지 않는다", async () => {
    const { fetchMock } = renderSettings();
    const region = await card();
    await waitFor(() => expect(within(region).getAllByRole("checkbox").length).toBeGreaterThanOrEqual(9));
    const boxes = within(region).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.filter((box) => box.checked)).toHaveLength(9);
    expect(boxes.filter((box) => box.disabled)).toHaveLength(1);
    expect(within(region).queryByRole("checkbox", { name: /^Git/, checked: true })).toBeNull();
    expect(within(region).getByText(DEMO_FEATURES_TEXT.hint)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("캘린더는 WBS·간트 바로 다음 칸에 있다(프로젝트 메뉴 순서와 같다)", async () => {
    renderSettings();
    const region = await card();
    await waitFor(() => expect(within(region).getAllByRole("checkbox").length).toBeGreaterThanOrEqual(2));
    const names = within(region).getAllByRole("checkbox").map((box) => box.getAttribute("aria-describedby"));
    expect(names.slice(0, 2)).toEqual(["project-feature-wbs-desc", "project-feature-calendar-desc"]);
  });

  it("이슈를 끄면 상단 메뉴에서 사라지고, 다시 켜면 돌아온다", async () => {
    renderSettings();
    await card();
    expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy();
    await toggle(PROJECT_FEATURE_LABEL.issue, false);
    expect(await screen.findByText(DEMO_FEATURES_TEXT.saved)).toBeTruthy();
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeNull());
    await toggle(PROJECT_FEATURE_LABEL.issue, true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.issues })).toBeTruthy());
  });

  it("칸반이 켜져 있으면 WBS를 끌 수 없고, WBS 없이 칸반을 켤 수 없다", async () => {
    renderSettings();
    expect((await screen.findByRole("checkbox", { name: new RegExp(PROJECT_FEATURE_LABEL.wbs) }) as HTMLInputElement).disabled).toBe(true);
    await toggle(PROJECT_FEATURE_LABEL.kanban, false);
    // 캘린더도 업무 계획 묶음에 있어 함께 꺼야 묶음 메뉴가 사라진다
    await toggle(PROJECT_FEATURE_LABEL.calendar, false);
    await toggle(PROJECT_FEATURE_LABEL.wbs, false);
    await waitFor(() => expect(within(nav()).queryByRole("link", { name: PROJECT_MENU_TEXT.workPlan })).toBeNull());
    expect((screen.getByRole("checkbox", { name: new RegExp(PROJECT_FEATURE_LABEL.kanban) }) as HTMLInputElement).disabled).toBe(true);
    await toggle(PROJECT_FEATURE_LABEL.wbs, true);
    await toggle(PROJECT_FEATURE_LABEL.kanban, true);
    await waitFor(() => expect(within(nav()).getByRole("link", { name: PROJECT_MENU_TEXT.workPlan })).toBeTruthy());
  });
});
