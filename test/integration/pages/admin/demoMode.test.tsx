// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminPage from "@/pages/admin/page";
import I18nProvider from "@/app/I18nProvider";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";
import { ADMIN_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { fetchAdminLabels, updateAdminLabel } from "@/features/admin/api/adminLabelApi";
import { resetLabels, translate } from "@/shared/i18n/store";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { fakeAuth, installTestDemoApi, stubFetch } from "@test/support/appHarness";

/**
 * 데모 모드 시스템 관리: api 모드와 같은 11개 탭·같은 화면(Server*Panel)을 쓰고,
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

const renderAdmin = () =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth("demo")}>
        <I18nProvider>
          <MemoryRouter initialEntries={["/admin"]}>
            <AsSystemAdmin>
              <Routes>
                <Route path="/admin" element={<AdminPage />} />
              </Routes>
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
  it("api 모드와 같은 11개 탭을 같은 순서로 보이고, 데모 모드 안내를 띄운다", async () => {
    renderAdmin();
    await screen.findByText(ADMIN_TEXT.demoHeaderNote);
    const tabs = (await screen.findAllByRole("tab")).map((tab) => tab.textContent ?? "");
    const expected = [
      ADMIN_TAB_TEXT.users,
      ADMIN_TAB_TEXT.departments,
      ADMIN_TAB_TEXT.codes,
      ADMIN_TAB_TEXT.labels,
      ADMIN_TAB_TEXT.menus,
      ADMIN_TAB_TEXT.templates,
      ADMIN_TAB_TEXT.errorLogs,
      ADMIN_TAB_TEXT.pmReassign,
      ADMIN_TAB_TEXT.accountRequests,
      ADMIN_TAB_TEXT.risk,
      ADMIN_TAB_TEXT.audit,
    ];
    expect(tabs).toHaveLength(11);
    // 탭에는 이름만 보인다(옆의 작은 회색 설명 글씨 없음)
    expect(tabs.map((text) => text.trim())).toEqual(expected);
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

  it("공통 코드·메뉴·템플릿·에러 로그 탭도 데모 API 시드(V8 코드 그룹, 대문자 메뉴 키, 명세 템플릿)를 보인다", async () => {
    renderAdmin();
    await screen.findByText("seoyeon.kim");

    await openTab(ADMIN_TAB_TEXT.codes);
    expect((await screen.findAllByText(/TASK_STATUS/)).length).toBeGreaterThan(0);

    await openTab(ADMIN_TAB_TEXT.menus);
    expect((await screen.findAllByText(/MY_WORK/)).length).toBeGreaterThan(0);

    await openTab(ADMIN_TAB_TEXT.templates);
    expect((await screen.findAllByText("빈 프로젝트")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("IT 프로젝트").length).toBeGreaterThan(0);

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
    expect((await screen.findAllByText("codeGroup.RISK_LEVEL")).length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });
});
