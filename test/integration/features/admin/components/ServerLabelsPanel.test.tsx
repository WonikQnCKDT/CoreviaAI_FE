import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerLabelsPanel from "@/features/admin/components/ServerLabelsPanel";
import { ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";
import { I18nContext } from "@/shared/i18n/i18nContext";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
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

  it("오른쪽 '수정' 버튼은 없고, 라벨 등록·변경 이력 버튼은 남는다", async () => {
    stubFetch({ "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto()], nextCursor: null, hasNext: false }) });
    renderPanel();
    const row = (await screen.findByText("button.save")).closest("tr") as HTMLElement;
    expect(within(row).queryByRole("button", { name: BUTTON_TEXT.edit })).toBeNull();
    expect(within(row).getByRole("button", { name: formatLabel(ADMIN_LABEL_TEXT.historyButtonAria, { key: "button.save" }) })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(ADMIN_LABEL_TEXT.add) })).toBeTruthy();
  });

  it("Esc는 저장 없이 닫고, 한글 조합 중 Enter는 저장하지 않으며, 바꾸지 않은 값은 요청하지 않는다", async () => {
    const { calls } = stubFetch({ "GET /api/admin/i18n/labels": () => jsonOk({ items: [labelDto()], nextCursor: null, hasNext: false }) });
    renderPanel();
    const ko = await openCell("button.save", ADMIN_LABEL_TEXT.textKo);
    fireEvent.change(ko, { target: { value: "저장하기" } });
    fireEvent.keyDown(ko, { key: "Enter", isComposing: true });
    expect(screen.getByRole("textbox")).toBeTruthy();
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
    typeAndEnter(zh, "儲".repeat(501));
    expect(await screen.findByText(ADMIN_LABEL_TEXT.textTooLong)).toBeTruthy();
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);

    typeAndEnter(zh, "存檔");
    expect(await screen.findByText(ADMIN_LABEL_TEXT.concurrentModification)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
