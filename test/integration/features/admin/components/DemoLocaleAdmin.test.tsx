// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminPage from "@/pages/admin/page";
import I18nProvider from "@/app/I18nProvider";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";
import { DEMO_CODES_TEXT, DEMO_LABELS_TEXT } from "@/features/admin/i18n/demoLocale";
import { ADMIN_TAB_TEXT, NAV_TEXT } from "@/shared/i18n/catalog/menu";
import { CODE_GROUP_LABEL, TASK_STATUS_LABEL } from "@/shared/i18n/catalog/status";
import { DEMO_LABEL_STORAGE_KEY, readDemoLabelState } from "@/shared/i18n/demoLabels";
import { resetLabels, translate } from "@/shared/i18n/store";
import { setFallbackCodeOrder, fallbackCommonCodes } from "@/shared/codes/codeStore";
import { fakeAuth, stubFetch } from "@test/support/appHarness";

/** 데모 시스템 관리의 다국어 라벨·공통 코드(Figma): 고친 문구·순서가 이 브라우저에 저장되고 화면에 바로 적용된다 */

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

const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name: new RegExp(name) }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLabels();
  setFallbackCodeOrder({});
  stubFetch({});
});

afterEach(() => {
  cleanup();
  resetLabels();
  setFallbackCodeOrder({});
  vi.unstubAllGlobals();
});

describe("데모 다국어 라벨", () => {
  it("데모에도 다국어 라벨·공통 코드 탭이 있고, 앱의 실제 라벨을 보여 준다", async () => {
    renderAdmin();
    expect(await screen.findByRole("tab", { name: new RegExp(ADMIN_TAB_TEXT.labels) })).toBeTruthy();
    expect(screen.getByRole("tab", { name: new RegExp(ADMIN_TAB_TEXT.codes) })).toBeTruthy();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: "menu.nav.projects" } });
    expect(screen.getByText("menu.nav.projects")).toBeTruthy();
    // 번역이 없으니 영어·번체는 미번역
    expect(screen.getAllByText(DEMO_LABELS_TEXT.untranslated).length).toBeGreaterThanOrEqual(2);
  });

  it("영어 칸을 두 번 눌러 고치고 Enter로 저장하면 저장소에 남고, 영어로 바꾸면 화면 문구가 그 값이 된다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: "menu.nav.projects" } });
    fireEvent.doubleClick(screen.getByRole("button", { name: "menu.nav.projects English 문구" }));
    const input = screen.getByRole("textbox", { name: "menu.nav.projects English 문구" });
    fireEvent.change(input, { target: { value: "Projects" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(readDemoLabelState().texts.en["menu.nav.projects"]).toBe("Projects"));
    // 한국어 화면에서는 그대로 한국어
    expect(translate("menu.nav.projects", NAV_TEXT.projects)).toBe("프로젝트");

    const switcher = await screen.findByRole("group", { name: DEMO_LABELS_TEXT.displayLanguage });
    fireEvent.click(within(switcher).getByRole("button", { name: "English" }));
    await waitFor(() => expect(translate("menu.nav.projects", "프로젝트")).toBe("Projects"));
    expect(readDemoLabelState().language).toBe("en");
  });

  it("한국어를 비우고 저장하면 막고 안내한다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: "menu.nav.projects" } });
    fireEvent.doubleClick(screen.getByRole("button", { name: "menu.nav.projects 한국어 문구" }));
    const input = screen.getByRole("textbox", { name: "menu.nav.projects 한국어 문구" });
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("alert").textContent).toBe(DEMO_LABELS_TEXT.koRequired);
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
  });

  it("Esc로 고치기를 취소하면 저장하지 않는다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: "menu.nav.projects" } });
    fireEvent.doubleClick(screen.getByRole("button", { name: "menu.nav.projects English 문구" }));
    const input = screen.getByRole("textbox", { name: "menu.nav.projects English 문구" });
    fireEvent.change(input, { target: { value: "Nope" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "menu.nav.projects English 문구" })).toBeNull();
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
  });

  it("검색 결과가 없으면 빈 안내와 필터 초기화를 보인다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: "없는-키-zzz" } });
    expect(screen.getByText(DEMO_LABELS_TEXT.emptyTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: DEMO_LABELS_TEXT.resetFilter }));
    expect((screen.getByLabelText(DEMO_LABELS_TEXT.search) as HTMLInputElement).value).toBe("");
  });

  it("라벨 등록: 잘못된 키·중복 키는 막고, 올바르면 등록한다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(DEMO_LABELS_TEXT.register) }));
    const panel = screen.getByRole("dialog", { name: DEMO_LABELS_TEXT.createTitle });
    const keyInput = within(panel).getByLabelText(new RegExp(DEMO_LABELS_TEXT.keyLabel));
    fireEvent.change(keyInput, { target: { value: "1bad" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    expect(within(panel).getByRole("alert").textContent).toBe(DEMO_LABELS_TEXT.keyInvalid);
    fireEvent.change(keyInput, { target: { value: "menu.nav.projects" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    expect(within(panel).getByRole("alert").textContent).toBe(DEMO_LABELS_TEXT.keyDuplicate);
    fireEvent.change(keyInput, { target: { value: "menu.NOTES" } });
    fireEvent.change(within(panel).getByLabelText("한국어"), { target: { value: "노트" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    await waitFor(() => expect(readDemoLabelState().custom["menu.NOTES"]).toBe("노트"));
  });
});

describe("데모 공통 코드", () => {
  it("업무 진행 상태 그룹: 코드·라벨 키·표시 이름·순서(10 단위)·사용을 보인다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(CODE_GROUP_LABEL.TASK_STATUS) }));
    expect(screen.getByText("code.TASK_STATUS.TODO")).toBeTruthy();
    expect(screen.getByRole("button", { name: "TODO 표시 이름" }).textContent).toBe(TASK_STATUS_LABEL.todo);
    expect(screen.getAllByText(DEMO_CODES_TEXT.enabled)).toHaveLength(4);
    expect(screen.getByText("40")).toBeTruthy();
  });

  it("표시 이름을 고치면 그 코드 라벨이 바뀌어 화면 곳곳에 적용된다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(CODE_GROUP_LABEL.TASK_STATUS) }));
    fireEvent.doubleClick(screen.getByRole("button", { name: "TODO 표시 이름" }));
    const input = screen.getByRole("textbox", { name: "TODO 표시 이름" });
    fireEvent.change(input, { target: { value: "할 일" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(translate("code.TASK_STATUS.TODO", "대기")).toBe("할 일"));
  });

  it("순서를 바꿔 저장하면 폴백 코드 목록 순서도 바뀐다(첫 항목을 아래로)", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(CODE_GROUP_LABEL.TASK_STATUS) }));
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(DEMO_CODES_TEXT.editOrder) })[0]);
    const panel = screen.getByRole("dialog");
    fireEvent.click(within(panel).getByRole("button", { name: `${TASK_STATUS_LABEL.todo} 아래로` }));
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    expect(fallbackCommonCodes("TASK_STATUS").codes.map((code) => code.code)).toEqual(["IN_PROGRESS", "TODO", "REVIEW", "DONE"]);
    expect(readDemoLabelState().codeOrder.TASK_STATUS).toEqual(["IN_PROGRESS", "TODO", "REVIEW", "DONE"]);
  });

  it("메뉴 이름 그룹은 사이드바 메뉴 라벨이고 순서는 바꿀 수 없다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(DEMO_CODES_TEXT.groupMenu) }));
    expect(screen.getByText("menu.nav.projects")).toBeTruthy();
    screen.getAllByRole("button", { name: new RegExp(DEMO_CODES_TEXT.editOrder) }).forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
  });
});
