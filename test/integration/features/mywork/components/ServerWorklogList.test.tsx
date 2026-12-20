// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { JOURNAL_SUMMARY_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

/**
 * 업무일지 오른쪽 영역: 조회 기간·일지 목록(GET /api/me/worklogs)과 노트로 가는 버튼.
 * AI 요약은 보고서 탭으로 옮겨 이 화면에서 뺐다(SCRUM-126). 요약 API를 부르지 않는지도 확인한다.
 */

const TODAY = "2026-12-01";

const worklog = (logDate: string, content: string) => ({ logDate, content, createdAt: "", updatedAt: "" });

/** 왼쪽(그날 노트·업무 기록)과 오른쪽(기간 목록) 기본 응답 */
const baseHandlers = (overrides: Parameters<typeof stubFetch>[0] = {}): Parameters<typeof stubFetch>[0] => ({
  "GET /api/me/worklogs/2026-12-01": () => jsonOk(worklog(TODAY, "오늘 노트")),
  "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/worklogs/2026-11-28": () => jsonOk(worklog("2026-11-28", "지난 기록")),
  "GET /api/me/worklogs/2026-11-28/tasks": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/worklogs": () => jsonOk([worklog("2026-11-28", "지난 기록"), worklog("2026-11-30", ""), worklog(TODAY, "오늘 노트")]),
  ...overrides,
});

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};

const renderTab = () =>
  renderApp({
    mode: "api",
    route: "/",
    routes: [
      { path: "/", element: <ServerJournalTab today={TODAY} /> },
      { path: "/notes", element: <Where /> },
    ],
  });

beforeEach(() => {
  resetCodeCache();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드 업무일지 — 조회 기간·일지 목록", () => {
  it("처음은 오늘을 포함한 최근 7일이고, 기간의 일지 건수와 최신순 목록(빈 본문은 '내용 없음')을 보인다", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    expect(await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) })).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/me/worklogs?from=2026-11-25&to=2026-12-01")).toBe(true);
    const counter = screen.getByText((_, element) => element?.tagName === "P" && element.textContent === formatLabel(JOURNAL_SUMMARY_TEXT.journalCount, { count: 3 }));
    expect(counter).toBeTruthy();
    const items = screen.getAllByRole("button", { name: /업무일지 열기$/ }).map((b) => b.getAttribute("aria-label"));
    expect(items).toEqual(["2026-12-01", "2026-11-30", "2026-11-28"].map((date) => formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date })));
    expect(screen.getByText(JOURNAL_SUMMARY_TEXT.emptyContent)).toBeTruthy();
  });

  it("기간에 일지가 없으면 빈 안내, 목록 조회가 실패하면 다시 시도를 보인다", async () => {
    let fail = true;
    stubFetch(baseHandlers({ "GET /api/me/worklogs": () => (fail ? jsonFail(500, "오류") : jsonOk([])) }));
    renderTab();
    expect(await screen.findByText(JOURNAL_SUMMARY_TEXT.listLoadFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getAllByRole("button", { name: WORKLOG_TEXT.retry }).at(-1) as HTMLElement);
    expect(await screen.findByText(JOURNAL_SUMMARY_TEXT.listEmpty)).toBeTruthy();
  });

  it("기간은 양끝 포함 366일까지 되고, 367일이면 막는다(목록도 요청하지 않는다)", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2025-12-01" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/me/worklogs?from=2025-12-01&to=2026-12-01")).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2025-11-30" } });
    expect(await screen.findByText(formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: 366 }))).toBeTruthy();
    expect(calls.some((c) => c.path.includes("from=2025-11-30"))).toBe(false);
  });

  it("시작일·종료일을 직접 골라 그 기간(양끝 포함)을 조회한다. 기본 7일보다 긴 기간도 된다", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-09-01" } });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd), { target: { value: "2026-11-30" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/me/worklogs?from=2026-09-01&to=2026-11-30")).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();
    // 날짜 칸이 서로를 제한하지 않는다(시작일을 종료일 뒤로도 고를 수 있고, 그때는 안내로 막는다)
    expect(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart).getAttribute("max")).toBeNull();
    expect(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd).getAttribute("min")).toBeNull();
  });

  it.each([
    ["같은 날", "2026-12-01"],
    ["종료일보다 늦은 날", "2026-12-05"],
  ])("시작일이 %s이면 종료일을 바꾸지 않고 조회를 막은 채 안내한다", async (_, start) => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    const listCalls = () => calls.filter((c) => c.path.startsWith("/api/me/worklogs?")).length;
    const before = listCalls();
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: start } });
    expect((await screen.findByRole("alert")).textContent).toBe(JOURNAL_SUMMARY_TEXT.rangeOrder);
    expect((screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeEnd) as HTMLInputElement).value).toBe("2026-12-01");
    expect(screen.queryByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) })).toBeNull();
    expect(listCalls()).toBe(before);
  });

  it("오른쪽 업무일지 목록과 작성 영역을 분리한다", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    const lists = () => calls.filter((c) => c.path.startsWith("/api/me/worklogs?")).length;
    await waitFor(() => expect(lists()).toBe(1));
    expect(screen.queryByRole("textbox", { name: /업무 노트/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "내 업무일지" })).toBeTruthy();
  });
});

describe("api 모드 업무일지 — AI 요약 없음, 노트로 가기", () => {
  it("AI 요약 버튼이 없고 요약 API도 부르지 않는다", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    expect(screen.queryByRole("button", { name: /AI 요약/ })).toBeNull();
    expect(calls.some((c) => c.path.includes("/summary"))).toBe(false);
  });

  it("'노트에서 업무일지 보기'를 누르면 노트 화면을 #업무일지 검색으로 연다(기간 오류여도 쓸 수 있다)", async () => {
    stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-12-05" } });
    fireEvent.click(screen.getByRole("link", { name: JOURNAL_SUMMARY_TEXT.openNotes }));
    expect(await screen.findByTestId("where")).toHaveProperty("textContent", `/notes?q=${encodeURIComponent("#업무일지")}`);
  });
});
