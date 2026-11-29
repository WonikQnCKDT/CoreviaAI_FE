// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import JournalTab from "@/features/mywork/components/JournalTab";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { renderApp, stubFetch } from "@test/support/appHarness";

/** 데모 업무일지: 조회 기간과 AI 요약 세 카드 틀 (FR-PSN-03·04). 오늘은 2026-11-08, 데모 일지는 11-02~11-06 5건과 10-31 1건 */

const renderTab = () => renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: <JournalTab focusRequest={0} /> }] });

const countLabel = (n: number) => formatLabel(JOURNAL_SUMMARY_TEXT.journalCount, { count: n });
/** 건수 문장은 숫자만 굵게 나뉘어 있어 문단 전체 글자로 찾는다 */
const count = (n: number) => (_: string, element: Element | null) => element?.tagName === "P" && element.textContent === countLabel(n);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  stubFetch({});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("데모 업무일지 조회 기간", () => {
  it("처음에는 오늘을 포함한 최근 7일(11-02~11-08)을 보여 준다", () => {
    renderTab();
    expect((screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart) as HTMLInputElement).value).toBe("2026-11-02");
    expect((screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd) as HTMLInputElement).value).toBe("2026-11-08");
    expect(screen.getByText(count(5))).toBeTruthy();
  });

  it("시작일을 넓히면 그 기간의 일지가 더 보인다(경계일 포함)", () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-10-31" } });
    expect(screen.getByText(count(6))).toBeTruthy();
  });

  it("시작일을 종료일보다 늦게 고르면 종료일도 같이 옮긴다", () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-11-10" } });
    expect((screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd) as HTMLInputElement).value).toBe("2026-11-10");
  });

  it("종료일을 시작일보다 앞으로 고르면 시작일도 같이 옮긴다", () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd), { target: { value: "2026-11-01" } });
    expect((screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart) as HTMLInputElement).value).toBe("2026-11-01");
  });

  it("날짜를 지운 값(빈 값)은 무시한다", () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "" } });
    expect(screen.getByText(count(5))).toBeTruthy();
  });

  it("기간에 일지가 없으면 빈 안내를 보인다", () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd), { target: { value: "2026-10-01" } });
    expect(screen.getByText(count(0))).toBeTruthy();
    expect(screen.getByText(JOURNAL_SUMMARY_TEXT.emptyHint)).toBeTruthy();
  });
});

describe("데모 업무일지 AI 요약 틀", () => {
  it("요약하면 분석 중을 보인 뒤, 일지 목록 대신 완료·진행·이슈 세 카드를 보인다", () => {
    vi.useFakeTimers();
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.summarize }));
    expect(screen.getByRole("status").textContent).toContain(JOURNAL_SUMMARY_TEXT.analyzing);
    expect((screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.summarizing }) as HTMLButtonElement).disabled).toBe(true);

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByText(JOURNAL_SUMMARY_TEXT.resultTitle)).toBeTruthy();
    [JOURNAL_SUMMARY_TEXT.done, JOURNAL_SUMMARY_TEXT.progress, JOURNAL_SUMMARY_TEXT.issue].forEach((name) =>
      expect(screen.getByRole("region", { name })).toBeTruthy(),
    );
    expect(screen.getByText(JOURNAL_SUMMARY_TEXT.aiNotice)).toBeTruthy();
    // 기간 안의 일지는 어느 카드에든 한 줄 요약으로 들어간다
    const allItems = ["done", "progress", "issue"].flatMap((key) =>
      within(screen.getByRole("region", { name: JOURNAL_SUMMARY_TEXT[key as "done"] })).queryAllByRole("listitem"),
    );
    expect(allItems.length).toBeGreaterThan(0);
  });

  it("'일지 목록으로'를 누르면 요약을 닫고 일지 목록으로 돌아간다", () => {
    vi.useFakeTimers();
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.summarize }));
    act(() => {
      vi.advanceTimersByTime(700);
    });
    fireEvent.click(screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.backToList }));
    expect(screen.queryByText(JOURNAL_SUMMARY_TEXT.resultTitle)).toBeNull();
    expect(screen.queryByRole("region", { name: JOURNAL_SUMMARY_TEXT.done })).toBeNull();
  });

  it("분석 중에 기간을 바꾸면 요약을 취소하고 결과를 띄우지 않는다", () => {
    vi.useFakeTimers();
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.summarize }));
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-10-31" } });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText(JOURNAL_SUMMARY_TEXT.resultTitle)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("일지가 없는 기간도 요약하면 세 카드에 '해당 업무 없음'을 보인다", () => {
    vi.useFakeTimers();
    renderTab();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd), { target: { value: "2026-10-01" } });
    fireEvent.click(screen.getByRole("button", { name: JOURNAL_SUMMARY_TEXT.summarize }));
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getAllByText(JOURNAL_SUMMARY_TEXT.sectionEmpty)).toHaveLength(3);
  });
});
