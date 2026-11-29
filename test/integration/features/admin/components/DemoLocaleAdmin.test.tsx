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
import { ADMIN_CODE_TEXT, ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";
import { DEMO_LABEL_STORAGE_KEY, readDemoLabelState } from "@/shared/i18n/demoLabels";
import { resetLabels, translate } from "@/shared/i18n/store";
import { setFallbackSortOrders, fallbackCommonCodes } from "@/shared/codes/codeStore";
import { fakeAuth, stubFetch } from "@test/support/appHarness";

/**
 * 데모 시스템 관리의 다국어 라벨·공통 코드(ERD 02. 관리, SCRUM-168·169): 시드(BE V8·V9·V24)로 시작하고,
 * 고친 문구·정렬 순서가 이 브라우저에 저장되어 화면에 바로 적용된다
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

const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name: new RegExp(name) }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLabels();
  setFallbackSortOrders({});
  stubFetch({});
});

afterEach(() => {
  cleanup();
  resetLabels();
  setFallbackSortOrders({});
  vi.unstubAllGlobals();
});

describe("데모 다국어 라벨", () => {
  /** 시드·데모 번역이 없는 라벨(V29~V32처럼 한국어만 있음) */
  const KEY = "menu.admin.hintLabels";
  const searchKey = (key: string) => fireEvent.change(screen.getByLabelText(DEMO_LABELS_TEXT.search), { target: { value: key } });
  const cellName = (key: string, language: string) => `${key} ${language} 문구`;
  const submit = (key: string, language: string, value: string, submitKey = "Enter") => {
    const input = screen.getByRole("textbox", { name: cellName(key, language) });
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: submitKey });
  };
  const editCell = (key: string, language: string, value: string, submitKey = "Enter") => {
    fireEvent.doubleClick(screen.getByRole("button", { name: cellName(key, language) }));
    submit(key, language, value, submitKey);
  };

  it("데모에도 다국어 라벨·공통 코드 탭이 있고, 시드 번역이 없는 라벨은 영어·번체가 미번역이다", async () => {
    renderAdmin();
    expect(await screen.findByRole("tab", { name: new RegExp(ADMIN_TAB_TEXT.labels) })).toBeTruthy();
    expect(screen.getByRole("tab", { name: new RegExp(ADMIN_TAB_TEXT.codes) })).toBeTruthy();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey(KEY);
    expect(screen.getByText(KEY)).toBeTruthy();
    expect(screen.getAllByText(DEMO_LABELS_TEXT.untranslated)).toHaveLength(2);
  });

  it("공통 코드·메뉴 라벨은 BE 시드(V9·V24)의 영어·번체 문구로 시작한다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey("code.TASK_STATUS.TODO");
    expect(screen.getByRole("button", { name: cellName("code.TASK_STATUS.TODO", "English") }).textContent).toContain("To do");
    expect(screen.getByRole("button", { name: cellName("code.TASK_STATUS.TODO", "繁體中文") }).textContent).toContain("待辦");
    searchKey("menu.nav.projects");
    expect(screen.getByRole("button", { name: cellName("menu.nav.projects", "English") }).textContent).toContain("Projects");
  });

  it("영어 칸을 두 번 눌러 고치고 Enter로 저장하면 저장소에 남고, 영어로 바꾸면 화면 문구가 그 값이 된다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey(KEY);
    editCell(KEY, "English", "Labels");
    await waitFor(() => expect(readDemoLabelState().texts.en[KEY]).toBe("Labels"));
    // 한국어 화면에서는 그대로 한국어
    expect(translate(KEY, ADMIN_TAB_TEXT.hintLabels)).toBe(ADMIN_TAB_TEXT.hintLabels);

    const switcher = await screen.findByRole("group", { name: DEMO_LABELS_TEXT.displayLanguage });
    fireEvent.click(within(switcher).getByRole("button", { name: "English" }));
    await waitFor(() => expect(translate(KEY, ADMIN_TAB_TEXT.hintLabels)).toBe("Labels"));
    // 시드 번역도 함께 적용된다
    expect(translate("menu.nav.projects", NAV_TEXT.projects)).toBe("Projects");
    expect(readDemoLabelState().language).toBe("en");
  });

  it("한국어를 비우고 저장하면 막고 안내한다(text_ko 필수)", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey(KEY);
    editCell(KEY, "한국어", "   ");
    expect(screen.getByRole("alert").textContent).toBe(ADMIN_LABEL_TEXT.textKoRequired);
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
  });

  it("501자 문구와 제어 문자는 막고, 500자는 저장한다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey(KEY);
    editCell(KEY, "English", "a".repeat(501));
    expect(screen.getByRole("alert").textContent).toBe(ADMIN_LABEL_TEXT.textTooLong);
    submit(KEY, "English", `a${String.fromCharCode(9)}b`);
    expect(screen.getByRole("alert").textContent).toBe(ADMIN_LABEL_TEXT.textControlCharacter);
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
    submit(KEY, "English", "a".repeat(500));
    await waitFor(() => expect(readDemoLabelState().texts.en[KEY]).toHaveLength(500));
  });

  it("Esc로 고치기를 취소하면 저장하지 않는다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey(KEY);
    editCell(KEY, "English", "Nope", "Escape");
    expect(screen.queryByRole("textbox", { name: cellName(KEY, "English") })).toBeNull();
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
  });

  it("검색 결과가 없으면 빈 안내와 필터 초기화를 보인다", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.labels);
    searchKey("없는-키-zzz");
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
    const koInput = within(panel).getByLabelText("한국어");
    fireEvent.change(keyInput, { target: { value: "1bad" } });
    fireEvent.change(koInput, { target: { value: "잘못" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    expect(within(panel).getByRole("alert")).toBeTruthy();
    expect(readDemoLabelState().custom["1bad"]).toBeUndefined();
    fireEvent.change(keyInput, { target: { value: "menu.nav.projects" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    expect(within(panel).getByRole("alert").textContent).toBe(DEMO_LABELS_TEXT.keyDuplicate);
    fireEvent.change(keyInput, { target: { value: "menu.NOTES" } });
    fireEvent.change(koInput, { target: { value: "노트" } });
    fireEvent.click(within(panel).getByRole("button", { name: DEMO_LABELS_TEXT.save }));
    await waitFor(() => expect(readDemoLabelState().custom["menu.NOTES"]).toBe("노트"));
  });
});

describe("데모 공통 코드 (ERD code_groups·codes)", () => {
  const openTaskStatus = () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(CODE_GROUP_LABEL.TASK_STATUS) }));
  };
  const sortInput = (code: string) => screen.getByLabelText(`${code} 정렬 순서`) as HTMLInputElement;
  const enterSort = (code: string, value: string) => {
    fireEvent.change(sortInput(code), { target: { value } });
    fireEvent.keyDown(sortInput(code), { key: "Enter" });
  };
  const order = () => fallbackCommonCodes("TASK_STATUS").codes.map((code) => code.code);

  it("그룹은 V8 시드 4개다(메뉴는 별도 menus 테이블이라 코드 그룹이 아니다)", async () => {
    renderAdmin();
    openTab(ADMIN_TAB_TEXT.codes);
    expect(within(screen.getByRole("tablist", { name: DEMO_CODES_TEXT.title })).getAllByRole("tab")).toHaveLength(4);
  });

  it("업무 진행 상태: 코드·라벨 키·표시 문구·사용·시드 정렬 순서(1~4)를 보인다", async () => {
    openTaskStatus();
    expect(screen.getByText("code.TASK_STATUS.TODO")).toBeTruthy();
    expect(screen.getByText(TASK_STATUS_LABEL.todo)).toBeTruthy();
    expect(screen.getAllByText(DEMO_CODES_TEXT.enabled)).toHaveLength(4);
    expect(["TODO", "IN_PROGRESS", "REVIEW", "DONE"].map((code) => sortInput(code).value)).toEqual(["1", "2", "3", "4"]);
  });

  it("정렬 순서를 바꿔 저장하면 폴백 코드 순서가 바뀌고 변경 이력(전·후)이 남는다", async () => {
    openTaskStatus();
    fireEvent.change(sortInput("TODO"), { target: { value: "5" } });
    fireEvent.click(screen.getAllByRole("button", { name: DEMO_CODES_TEXT.saveOrder })[0]);
    expect(order()).toEqual(["IN_PROGRESS", "REVIEW", "DONE", "TODO"]);
    const saved = readDemoLabelState();
    expect(saved.codeSortOrder.TASK_STATUS).toEqual({ TODO: 5 });
    expect(saved.codeHistory["TASK_STATUS.TODO"].map(({ before, after }) => [before, after])).toEqual([[1, 5]]);
    fireEvent.click(screen.getByRole("button", { name: "TODO 변경 이력" }));
    expect(within(screen.getByRole("dialog")).getByText("순서 1 → 5")).toBeTruthy();
  });

  it("범위를 벗어나거나 정수가 아니면 막고 안내한다(0~9999)", async () => {
    openTaskStatus();
    ["10000", "-1", "abc", "1.5"].forEach((value) => {
      enterSort("TODO", value);
      expect(screen.getByRole("alert").textContent).toBe(ADMIN_CODE_TEXT.sortOrderRange);
    });
    enterSort("TODO", "");
    expect(screen.getByRole("alert").textContent).toBe(ADMIN_CODE_TEXT.sortOrderRequired);
    expect(localStorage.getItem(DEMO_LABEL_STORAGE_KEY)).toBeNull();
    expect(order()).toEqual(["TODO", "IN_PROGRESS", "REVIEW", "DONE"]);
  });

  it("0과 9999는 저장되고, 값을 바꾸지 않으면 저장 버튼이 꺼져 있다", async () => {
    openTaskStatus();
    expect((screen.getAllByRole("button", { name: DEMO_CODES_TEXT.saveOrder })[0] as HTMLButtonElement).disabled).toBe(true);
    enterSort("DONE", "0");
    enterSort("TODO", "9999");
    expect(order()).toEqual(["DONE", "IN_PROGRESS", "REVIEW", "TODO"]);
  });
});
