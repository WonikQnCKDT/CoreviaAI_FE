// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import TopBar from "@/layouts/TopBar";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { renderApp, stubFetch } from "@test/support/appHarness";

/** 오른쪽 위 사용자 메뉴: 표시 언어·비밀번호 변경·로그아웃만 둔다. 데모 계정 전환은 없앴다(2026-12-10), api·데모 모드가 같다 */

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

describe("사용자 메뉴", () => {
  it.each(["api", "demo"] as const)("%s 모드: 비밀번호 변경·로그아웃이 있고 데모 계정 전환은 없다", async (mode) => {
    stubFetch({});
    renderApp({ mode, route: "/", routes: [{ path: "/", element: <TopBar onOpenMenu={() => undefined} /> }] });
    const trigger = screen.getAllByRole("button").find((button) => button.querySelector("[class*='ri-arrow-down-s-line']"));
    fireEvent.click(trigger as HTMLElement);
    const menu = screen.getByRole("button", { name: BUTTON_TEXT.closeUserMenu }).nextElementSibling as HTMLElement;
    expect(within(menu).getByRole("button", { name: new RegExp(BUTTON_TEXT.changePassword) })).toBeTruthy();
    expect(within(menu).getByRole("button", { name: new RegExp(BUTTON_TEXT.logout) })).toBeTruthy();
    expect(within(menu).queryByText("데모 계정 전환")).toBeNull();
    expect(menu.querySelector("a[href='/demo-settings']")).toBeNull();
  });
});
