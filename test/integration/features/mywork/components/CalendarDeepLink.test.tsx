// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import CalendarPage from "@/pages/calendar/page";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { renderApp } from "@test/support/appHarness";

/**
 * 노트의 일정 연결에서 오는 주소로 캘린더가 그 날짜의 달을 연다(SCRUM-178).
 * 캘린더는 사이드바 메뉴(/calendar?date=)로 옮겼고, 예전 내 업무 주소(?tab=calendar&date=)는 그쪽으로 보낸다.
 */

const renderAt = (route: string) =>
  renderApp({
    mode: "demo",
    route,
    routes: [
      { path: "/", element: <MyWorkPage /> },
      { path: "/calendar", element: <CalendarPage /> },
    ],
  });
const monthTitle = (year: number, month: number) => formatLabel(SCHEDULE_TEXT.monthTitle, { year, month });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = () => undefined;
});

afterEach(cleanup);

describe("캘린더 주소 이동", () => {
  it("/calendar?date=로 오면 그 달을 연다", async () => {
    renderAt("/calendar?date=2026-12-15");
    expect(await screen.findByText(monthTitle(2026, 12))).toBeTruthy();
  });

  it("예전 내 업무 주소(?tab=calendar&date=)도 캘린더 화면의 그 달을 연다", async () => {
    renderAt("/?tab=calendar&date=2026-12-15");
    expect(await screen.findByText(monthTitle(2026, 12))).toBeTruthy();
  });

  it.each(["2026-13-99x", "2026-02-31", "2026-00-10", ""])("날짜가 틀리면(%s) 기준일의 달을 연다", async (date) => {
    renderAt(`/calendar?date=${date}`);
    expect(await screen.findByText(monthTitle(2026, 11))).toBeTruthy();
  });

  it("달의 마지막 날(2026-02-28)도 그 달을 연다", async () => {
    renderAt("/calendar?date=2026-02-28");
    expect(await screen.findByText(monthTitle(2026, 2))).toBeTruthy();
  });

  it("모르는 탭 이름은 무시하고 내 업무 기본 탭을 연다(캘린더로 보내지 않는다)", () => {
    renderAt("/?tab=evil");
    expect(screen.queryByText(monthTitle(2026, 11))).toBeNull();
  });

  it("?schedule=로 오면 그 일정의 상세(수정 창)를 연다", async () => {
    renderAt("/calendar?date=2026-12-07&schedule=s9");
    // 데모 모드도 api 화면이라 일정을 데모 API에서 받은 뒤 연다
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByDisplayValue("12월 주간회의") as HTMLInputElement).value).toBe("12월 주간회의");
    expect(screen.getByText(monthTitle(2026, 12))).toBeTruthy();
  });

  it("없는 일정이나 다른 사람 일정이면 상세를 열지 않는다", async () => {
    renderAt("/calendar?schedule=nope");
    await screen.findByText(monthTitle(2026, 11));
    // 일정 목록을 다 받은 뒤에도 창이 열리지 않는다
    await waitFor(() => expect(screen.queryByText(SCHEDULE_TEXT.loading)).toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
