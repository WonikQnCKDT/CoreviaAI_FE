// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import AdminPage from "@/pages/admin/page";
import { ADMIN_PATHS } from "@/features/admin/adminSections";
import I18nProvider from "@/app/I18nProvider";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";
import { ADMIN_TAB_TEXT, NAV_TEXT } from "@/shared/i18n/catalog/menu";
import { ADMIN_LABEL_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { fetchAdminLabels, updateAdminLabel } from "@/features/admin/api/adminLabelApi";
import { resetLabels, translate } from "@/shared/i18n/store";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { fakeAuth, installTestDemoApi, stubFetch } from "@test/support/appHarness";

/**
 * 데모 모드 시스템 관리·프로젝트 관리: api 모드와 같은 탭(시스템 8개, 프로젝트 3개, SCRUM-192)·같은 화면(Server*Panel)을 쓰고,
 * 요청은 데모 API(Confluence 02 관리 API 명세·ERD 02 시드 형식)가 받아 서버로 나가지 않는다.
 */

const AsSystemAdmin = ({ children }: { children: ReactNode }) => {
  const { updateUser, currentUser } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    updateUser(currentUser.id, { systemRole: "admin" });
    setReady(true);
    // 처음 한 번만 바꾼다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

/** 지금 주소를 화면에 적어 탭 이동을 확인한다 */
const PathProbe = () => <output data-testid="path">{useLocation().pathname}</output>;

const renderAdmin = (path = "/admin") =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth("demo")}>
        <I18nProvider>
          <MemoryRouter initialEntries={[path]}>
            <AsSystemAdmin>
              <Routes>
                {ADMIN_PATHS.map((adminPath) => (
                  <Route key={adminPath} path={adminPath} element={<AdminPage />} />
                ))}
              </Routes>
              <PathProbe />
            </AsSystemAdmin>
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </DemoStoreProvider>,
  );

/** 탭 이름은 라벨 + 설명이라 앞부분으로 찾는다. 라벨 묶음을 적용하면 화면을 다시 그리므로 나타날 때까지 기다린다 */
const openTab = async (name: string) => fireEvent.click(await screen.findByRole("tab", { name: new RegExp(`^${name}`) }));

let calls: { method: string; path: string }[];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLabels();
  resetCodeCache();
  calls = stubFetch({}).calls;
  installTestDemoApi();
});

afterEach(() => {
  cleanup();
  resetLabels();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("데모 모드 시스템 관리", () => {
  it("시스템 관리는 8개 탭(보안·접속 로그 포함)을 BE 메뉴 순서로 보이고, 데모 모드 안내를 띄운다", async () => {
    renderAdmin();
    await screen.findByText(ADMIN_TEXT.demoHeaderNote);
    const tablist = await screen.findByRole("tablist", { name: NAV_TEXT.admin });
    const tabs = (await screen.findAllByRole("tab")).map((tab) => (tab.textContent ?? "").trim());
    expect(tablist).toBeTruthy();
    // 탭에는 이름만 보인다(옆의 작은 회색 설명 글씨 없음)
    expect(tabs).toEqual([
      ADMIN_TAB_TEXT.users,
      ADMIN_TAB_TEXT.departments,
      ADMIN_TAB_TEXT.codes,
      ADMIN_TAB_TEXT.labels,
      ADMIN_TAB_TEXT.menus,
      ADMIN_TAB_TEXT.accountRequests,
      ADMIN_TAB_TEXT.errorLogs,
      ADMIN_TAB_TEXT.audit,
    ]);
    expect(screen.getByRole("tab", { name: new RegExp(`^${ADMIN_TAB_TEXT.users}`) }).getAttribute("aria-selected")).toBe("true");
  });

  it("프로젝트 관리는 템플릿·PM 재지정·AI 리스크 설정 3개 탭이고, 첫 화면은 템플릿이다", async () => {
    renderAdmin("/admin/projects");
    const tablist = await screen.findByRole("tablist", { name: NAV_TEXT.projectAdmin });
    expect(tablist).toBeTruthy();
    expect((await screen.findAllByRole("tab")).map((tab) => (tab.textContent ?? "").trim())).toEqual([
      ADMIN_TAB_TEXT.templates,
      ADMIN_TAB_TEXT.pmReassign,
      ADMIN_TAB_TEXT.risk,
    ]);
    expect((await screen.findAllByText("빈 템플릿")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("IT 프로젝트 템플릿").length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });

  it("탭을 누르면 그 탭 주소로 바뀌고, 탭 주소로 바로 들어오면 그 탭이 선택된다", async () => {
    renderAdmin("/admin/projects/pm");
    expect((await screen.findByRole("tab", { name: new RegExp(`^${ADMIN_TAB_TEXT.pmReassign}`) })).getAttribute("aria-selected")).toBe("true");

    await openTab(ADMIN_TAB_TEXT.risk);
    expect(screen.getByTestId("path").textContent).toBe("/admin/projects/risk");
    expect(screen.getByRole("tab", { name: new RegExp(`^${ADMIN_TAB_TEXT.risk}`) }).getAttribute("aria-selected")).toBe("true");

    cleanup();
    renderAdmin("/admin/audit/");
    expect((await screen.findByRole("tab", { name: new RegExp(`^${ADMIN_TAB_TEXT.audit}`) })).getAttribute("aria-selected")).toBe("true");
  });

  it("사용자·부서·계정 신청 탭은 데모 API의 시드(ERD 02 users·departments·account_requests)를 보이고 서버로 보내지 않는다", async () => {
    renderAdmin();
    expect(await screen.findByText("seoyeon.kim")).toBeTruthy();
    expect(screen.getAllByText("백준호").length).toBeGreaterThan(0);

    await openTab(ADMIN_TAB_TEXT.departments);
    expect((await screen.findAllByText("DX개발팀")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("구 운영지원팀").length).toBeGreaterThan(0);

    await openTab(ADMIN_TAB_TEXT.accountRequests);
    expect(await screen.findByText("이현우 · hyunwoo.lee")).toBeTruthy();
    expect(screen.getByText("김소라 · sora.kim")).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("공통 코드·메뉴·에러 로그 탭도 데모 API 시드(V8 코드 그룹, 대문자 메뉴 키·V36 하위 메뉴)를 보인다", async () => {
    renderAdmin();
    await screen.findByText("seoyeon.kim");

    await openTab(ADMIN_TAB_TEXT.codes);
    expect((await screen.findAllByText(/TASK_STATUS/)).length).toBeGreaterThan(0);

    await openTab(ADMIN_TAB_TEXT.menus);
    expect((await screen.findAllByText(/MY_WORK/)).length).toBeGreaterThan(0);
    expect(screen.getByText("PROJECT_PM")).toBeTruthy();

    await openTab(ADMIN_TAB_TEXT.errorLogs);
    expect((await screen.findAllByText("NullPointerException")).length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });

  it("다국어 라벨 탭은 ERD 시드 라벨을 보이고, 데모 API에서 고친 문구는 화면 문구(I18nProvider)에도 반영된다", async () => {
    const done = await fetchAdminLabels({ keyword: "code.TASK_STATUS.DONE" });
    if (!done.ok) throw new Error("라벨 조회 실패");
    await updateAdminLabel({ labelId: done.data.items[0].id, version: 0, texts: { textKo: "끝남", textEn: "Done", textZhTw: "已完成" } });

    renderAdmin();
    await waitFor(() => expect(translate("code.TASK_STATUS.DONE", "")).toBe("끝남"));
    await openTab(ADMIN_TAB_TEXT.labels);
    // 라벨은 화면별 묶음·쪽으로 나뉘어 있어 검색으로 찾는다(SCRUM-169)
    fireEvent.change(await screen.findByRole("searchbox", { name: ADMIN_LABEL_TEXT.searchPlaceholder }), { target: { value: "codeGroup.RISK_LEVEL" } });
    expect((await screen.findAllByText("codeGroup.RISK_LEVEL")).length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });
});
