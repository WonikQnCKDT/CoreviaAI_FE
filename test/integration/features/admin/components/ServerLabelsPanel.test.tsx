import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerLabelsPanel from "@/features/admin/components/ServerLabelsPanel";
import { ADMIN_LABEL_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { I18nContext } from "@/shared/i18n/i18nContext";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 문구 칸(버튼 이름 = 문구 + '{key} {언어} 문구 수정')을 눌러 입력칸을 연다 */
const openCell = async (key: string, language: string) => {
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`${escape(formatLabel(ADMIN_LABEL_TEXT.cellAria, { key, language }))}$`) }));
  return screen.getByLabelText(formatLabel(ADMIN_LABEL_TEXT.cellInputAria, { key, language })) as HTMLInputElement;
};
const typeAndEnter = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
};

const labelDto = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  labelKey: "button.save",
  textKo: "저장",
  textEn: null,
  textZhTw: "儲存",
  version: 0,
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
  ...overrides,
});

const renderPanel = (reloadLabels = vi.fn(async () => undefined)) =>
  render(
    <I18nContext.Provider
      value={{
        language: "ko",
        canChangeLanguage: true,
        changeLanguage: vi.fn(async () => ({ ok: true as const })),
        reloadLabels,
      }}
    >
      <ServerLabelsPanel />
    </I18nContext.Provider>,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServerLabelsPanel 다국어 라벨 관리 (FR-ADM-06, NFR-20, SCRUM-169·171)", () => {
  it("번역 누락(null) 라벨을 표시하고 누락 필터(en) 선택 시 missing=en 쿼리로 재조회한다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/admin/i18n/labels": ({ url }) => {
        if (url.searchParams.get("missing") === "en") {
          return jsonOk({ items: [labelDto({ textEn: null })], nextCursor: null, hasNext: false });
        }
        return jsonOk({
          items: [labelDto({ textEn: null }), labelDto({ id: 2, labelKey: "button.cancel", textKo: "취소", textEn: "Cancel" })],
          nextCursor: null,
          hasNext: false,
        });
      },
    });

    renderPanel();
    expect(await screen.findByText("button.save")).toBeTruthy();
    expect(screen.getByText(ADMIN_LABEL_TEXT.missing)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(ADMIN_LABEL_TEXT.missingFilter), { target: { value: "en" } });

    await waitFor(() => expect(screen.queryByText("button.cancel")).toBeNull());
    expect(calls.some((c) => c.path.includes("missing=en"))).toBe(true);
    expect(unexpected).toEqual([]);
  });

  it("번역 누락 칸을 눌러 고치고 Enter로 저장한 뒤 '지금 화면에 적용'을 누르면 재배포 없이 reloadLabels()로 즉시 반영한다", async () => {
    const reloadLabels = vi.fn(async () => undefined);
    const { calls, unexpected } = stubFetch({
      "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/i18n/labels/1": () => jsonOk(labelDto({ textEn: "Save", version: 1 })),
    });

    renderPanel(reloadLabels);
    const input = await openCell("button.save", ADMIN_LABEL_TEXT.textEn);
    expect(input.value).toBe("");
    typeAndEnter(input, "Save");

    await waitFor(() => expect(screen.getByText("Save")).toBeTruthy());
    expect(calls.find((c) => c.method === "PATCH" && c.path === "/api/admin/i18n/labels/1")).toMatchObject({
      body: { textKo: "저장", textEn: "Save", textZhTw: "儲存", version: 0 },
    });
    expect(screen.queryByRole("textbox", { name: formatLabel(ADMIN_LABEL_TEXT.cellInputAria, { key: "button.save", language: ADMIN_LABEL_TEXT.textEn }) })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: ADMIN_LABEL_TEXT.applyNow }));
    await waitFor(() => expect(reloadLabels).toHaveBeenCalledTimes(1));
    expect(unexpected).toEqual([]);
  });

  it("[수정]을 누르면 그 줄의 세 언어 칸이 같은 크기의 입력칸으로 바뀌고(한국어에 포커스), [저장]은 세 문구를 한 번에 보낸다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto(), labelDto({ id: 2, labelKey: "button.cancel", textKo: "취소", textEn: "Cancel" })], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/i18n/labels/1": () => jsonOk(labelDto({ textEn: "Save", version: 1 })),
    });
    renderPanel();
    const row = (await screen.findByText("button.save")).closest("tr") as HTMLElement;
    const cellBox = within(row).getByRole("button", { name: new RegExp(`${escape(formatLabel(ADMIN_LABEL_TEXT.cellAria, { key: "button.save", language: ADMIN_LABEL_TEXT.textKo }))}$`) }).className;
    expect(screen.getByRole("button", { name: new RegExp(ADMIN_LABEL_TEXT.add) })).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.editAria, { key: "button.save" }) }));

    const inputs = within(row).getAllByRole("textbox") as HTMLInputElement[];
    expect(inputs.map((input) => input.value)).toEqual(["저장", "", "儲存"]);
    expect(document.activeElement).toBe(inputs[0]);
    // 읽기 칸과 같은 상자(높이·여백·글자 크기)를 쓰고, 크기를 바꾸는 입력칸 스타일(.field)은 쓰지 않는다
    const shared = ["-mx-1", "min-h-8", "px-1", "py-1.5", "text-xs", "leading-5"];
    shared.forEach((name) => {
      expect(cellBox.split(" ")).toContain(name);
      expect(inputs[0].className.split(" ")).toContain(name);
    });
    expect(inputs[0].className.split(" ")).not.toContain("field");
    // 다른 줄은 그대로 읽기 상태
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    expect(within(row).queryByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.historyButtonAria, { key: "button.save" }) })).toBeNull();

    fireEvent.change(inputs[1], { target: { value: "Save" } });
    fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.save }));
    await waitFor(() => expect(screen.queryAllByRole("textbox")).toHaveLength(0));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ textKo: "저장", textEn: "Save", textZhTw: "儲存", version: 0 });
    expect(within(row).getByText("Save")).toBeTruthy();
    // 저장 후 포커스는 그 줄의 [수정]으로 돌아온다
    await waitFor(() => expect(document.activeElement).toBe(within(row).getByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.editAria, { key: "button.save" }) })));
  });

  it("[취소]는 저장 없이 원래 문구로 돌아가고, 저장 중에는 다른 줄 수정을 시작하지 않는다", async () => {
    let release: () => void = () => {};
    const { calls } = stubFetch({
      "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto(), labelDto({ id: 2, labelKey: "button.cancel", textKo: "취소", textEn: "Cancel" })], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/i18n/labels/1": () => new Promise((resolve) => { release = () => resolve(jsonOk(labelDto({ textKo: "보관", version: 1 }))); }),
    });
    renderPanel();
    const row = (await screen.findByText("button.save")).closest("tr") as HTMLElement;
    const other = screen.getByText("button.cancel").closest("tr") as HTMLElement;
    const editOf = (tr: HTMLElement, key: string) => within(tr).getByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.editAria, { key }) });

    fireEvent.click(editOf(row, "button.save"));
    fireEvent.change(within(row).getAllByRole("textbox")[0], { target: { value: "바꿈" } });
    fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.cancel }));
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(within(row).getByText("저장")).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);

    fireEvent.click(editOf(row, "button.save"));
    fireEvent.change(within(row).getAllByRole("textbox")[0], { target: { value: "보관" } });
    fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.save }));
    expect(await within(row).findByRole("button", { name: ADMIN_TEXT.saving })).toBeTruthy();
    expect((editOf(other, "button.cancel") as HTMLButtonElement).disabled).toBe(true);
    release();
    await waitFor(() => expect(within(row).getByText("보관")).toBeTruthy());
    expect((editOf(other, "button.cancel") as HTMLButtonElement).disabled).toBe(false);
  });

  it("Esc는 저장 없이 닫고, 한글 조합 중 Enter는 저장하지 않으며, 바꾸지 않은 값은 요청하지 않는다", async () => {
    const { calls } = stubFetch({ "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto()], nextCursor: null, hasNext: false }) });
    renderPanel();
    const ko = await openCell("button.save", ADMIN_LABEL_TEXT.textKo);
    fireEvent.change(ko, { target: { value: "저장하기" } });
    fireEvent.keyDown(ko, { key: "Enter", isComposing: true });
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    fireEvent.keyDown(ko, { key: "Escape" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("저장")).toBeTruthy();
    typeAndEnter(await openCell("button.save", ADMIN_LABEL_TEXT.textKo), " 저장 ");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("제어 문자·501자는 보내지 않고 칸 아래에 이유를 보이며, 동시 수정(409)이면 안내하고 목록을 다시 받는다", async () => {
    let lists = 0;
    const { calls } = stubFetch({
      "GET /api/admin/i18n/labels": () => {
        lists += 1;
        return jsonOk({ items: [labelDto({ version: lists > 1 ? 1 : 0 })], nextCursor: null, hasNext: false });
      },
      "PATCH /api/admin/i18n/labels/1": () => jsonFail(409, "CONCURRENT_MODIFICATION"),
    });
    renderPanel();
    const zh = await openCell("button.save", ADMIN_LABEL_TEXT.textZhTw);
    typeAndEnter(zh, `儲${String.fromCharCode(9)}存`);
    expect(await screen.findByText(ADMIN_LABEL_TEXT.textControlCharacter)).toBeTruthy();
    // 잘못 넣은 칸만 표시하고 그 이유와 연결한다
    expect(zh.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(zh.getAttribute("aria-describedby") as string)?.textContent).toBe(ADMIN_LABEL_TEXT.textControlCharacter);
    expect(screen.getByLabelText(formatLabel(ADMIN_LABEL_TEXT.cellInputAria, { key: "button.save", language: ADMIN_LABEL_TEXT.textKo })).getAttribute("aria-invalid")).toBe("false");
    typeAndEnter(zh, "儲".repeat(501));
    expect(await screen.findByText(ADMIN_LABEL_TEXT.textTooLong)).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);

    typeAndEnter(zh, "存檔");
    expect(await screen.findByText(ADMIN_LABEL_TEXT.concurrentModification)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("라벨을 끝까지 받아 화면별로 묶고, 묶음마다 20개씩 쪽으로 넘긴다('더 보기' 없음)", async () => {
    const menus = Array.from({ length: 45 }, (_, index) => labelDto({ id: index + 1, labelKey: `menu.nav.k${String(index).padStart(2, "0")}`, textKo: `메뉴 ${index}` }));
    const rest = [labelDto({ id: 100, labelKey: "button.save" }), labelDto({ id: 101, labelKey: "custom.banner", textKo: "배너" })];
    const all = [...menus, ...rest];
    const { calls } = stubFetch({
      "GET /api/admin/i18n/labels": ({ url }) => {
        const cursor = Number(url.searchParams.get("cursor") ?? 0);
        const size = Number(url.searchParams.get("size"));
        const items = all.slice(cursor, cursor + size);
        const next = cursor + size < all.length ? String(cursor + size) : null;
        return jsonOk({ items, nextCursor: next, hasNext: next !== null });
      },
    });
    renderPanel();

    const groupNav = await screen.findByRole("group", { name: ADMIN_LABEL_TEXT.groupNav });
    expect(within(groupNav).getAllByRole("button").map((button) => button.textContent)).toEqual(["메뉴바 45개", "공통 1개", "기타 1개"]);
    expect(within(groupNav).getByRole("button", { name: "메뉴바 45개" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: ADMIN_TEXT.loadMore })).toBeNull();

    const rows = () => screen.getAllByText(/^menu\.nav\.k\d+$/).map((cell) => cell.textContent);
    expect(rows()).toHaveLength(20);
    expect(rows()[0]).toBe("menu.nav.k00");
    const pager = screen.getByRole("navigation", { name: formatLabel(ADMIN_LABEL_TEXT.pageNav, { name: "메뉴바" }) });
    expect(within(pager).getByText(formatLabel(ADMIN_LABEL_TEXT.pageStatus, { page: 1, total: 3, count: 45 }))).toBeTruthy();
    expect((within(pager).getByRole("button", { name: ADMIN_LABEL_TEXT.prevPage }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(pager).getByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.pageButton, { page: 3 }) }));
    expect(rows()).toEqual(["menu.nav.k40", "menu.nav.k41", "menu.nav.k42", "menu.nav.k43", "menu.nav.k44"]);
    expect((within(pager).getByRole("button", { name: ADMIN_LABEL_TEXT.nextPage }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(pager).getByRole("button", { name: ADMIN_LABEL_TEXT.prevPage }));
    expect(rows()[0]).toBe("menu.nav.k20");

    // 다른 묶음을 고르면 첫 쪽부터 보인다
    fireEvent.click(within(groupNav).getByRole("button", { name: "기타 1개" }));
    expect(screen.getByText("custom.banner")).toBeTruthy();
    expect(screen.queryByText("menu.nav.k00")).toBeNull();
    expect(screen.getByText(formatLabel(ADMIN_LABEL_TEXT.pageStatus, { page: 1, total: 1, count: 1 }))).toBeTruthy();
    expect(screen.queryByRole("button", { name: ADMIN_LABEL_TEXT.nextPage })).toBeNull();

    expect(calls.filter(({ method }) => method === "GET").map(({ path }) => new URL(path, "http://x").searchParams.get("size"))).toEqual(["100"]);
  });
});
