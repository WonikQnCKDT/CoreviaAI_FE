// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { JOURNAL_SUMMARY_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

/**
 * api 모드 업무일지 AI 요약(Figma '업무일지 AI 요약 화면', Confluence 06-2 POST /api/me/worklogs/summary, SCRUM-126).
 * 기준 응답: BE develop WorklogSummaryResponse.
 */

const TODAY = "2026-12-01";

const worklog = (logDate: string, content: string) => ({ logDate, content, createdAt: "", updatedAt: "" });

const summaryDto = (overrides: Record<string, unknown> = {}) => ({
  aiDraftId: 31,
  completed: [{ text: "통합검색 API 2차 리뷰 진행", sourceWorklogIds: [11] }],
  inProgress: [{ text: "권한 체계 초안 설계", sourceWorklogIds: [12, 11] }],
  issues: [{ text: "11월 오픈 일정 리스크", sourceWorklogIds: [99] }],
  warnings: ["일부 일지가 짧아 요약 정확도가 낮을 수 있습니다."],
  sources: [
    { worklogId: 11, date: "2026-11-28", url: "/api/me/worklogs/2026-11-28" },
    { worklogId: 12, date: "2026-11-30", url: "/api/me/worklogs/2026-11-30" },
  ],
  missingDates: ["2026-11-25", "2026-11-26"],
  insufficientDates: ["2026-11-27"],
  ...overrides,
});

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

const renderTab = () => renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerJournalTab today={TODAY} /> }] });
const summarizeButton = () => screen.getByRole("button", { name: new RegExp(JOURNAL_SUMMARY_TEXT.summarize) });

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

  it("기간은 양끝 포함 366일까지 되고, 367일이면 막고 요약 버튼을 끈다(목록도 요청하지 않는다)", async () => {
    const { calls } = stubFetch(baseHandlers());
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2025-12-01" } });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/me/worklogs?from=2025-12-01&to=2026-12-01")).toBe(true));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2025-11-30" } });
    expect(await screen.findByText(formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: 366 }))).toBeTruthy();
    expect((summarizeButton() as HTMLButtonElement).disabled).toBe(true);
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
    expect((summarizeButton() as HTMLButtonElement).disabled).toBe(true);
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

describe("api 모드 업무일지 — AI 요약", () => {
  it("AI 요약을 누르면 기간을 POST로 보내고 완료·진행·이슈 카드와 근거 일지 링크·확인할 점·AI 초안 안내를 보인다", async () => {
    const { calls } = stubFetch(baseHandlers({ "POST /api/me/worklogs/summary": () => jsonOk(summaryDto()) }));
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.click(summarizeButton());

    const done = await screen.findByRole("region", { name: JOURNAL_SUMMARY_TEXT.done });
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ from: "2026-11-25", to: "2026-12-01" });
    expect(within(done).getByText("통합검색 API 2차 리뷰 진행")).toBeTruthy();
    const progress = screen.getByRole("region", { name: JOURNAL_SUMMARY_TEXT.progress });
    // 근거 일지는 날짜 오름차순, 중복 없이
    expect(within(progress).getAllByRole("button", { name: /근거 일지 열기$/ }).map((b) => b.textContent)).toEqual(["2026-11-28", "2026-11-30"]);
    // 모르는 일지 ID(99)는 링크로 만들지 않는다
    const issue = screen.getByRole("region", { name: JOURNAL_SUMMARY_TEXT.issue });
    expect(within(issue).queryByRole("button", { name: /근거 일지 열기$/ })).toBeNull();

    const notes = screen.getByRole("region", { name: JOURNAL_SUMMARY_TEXT.warningsTitle });
    expect(within(notes).getByText("일부 일지가 짧아 요약 정확도가 낮을 수 있습니다.")).toBeTruthy();
    expect(within(notes).getByText(formatLabel(JOURNAL_SUMMARY_TEXT.missingDates, { count: 2, dates: "2026-11-25, 2026-11-26" }))).toBeTruthy();
    expect(within(notes).getByText(formatLabel(JOURNAL_SUMMARY_TEXT.insufficientDates, { count: 1, dates: "2026-11-27" }))).toBeTruthy();
    expect(screen.getByText(JOURNAL_SUMMARY_TEXT.aiNotice)).toBeTruthy();
  });

  it("근거 일지 링크를 누르면 날짜별 작업 기록 날짜를 연다", async () => {
    stubFetch(baseHandlers({ "POST /api/me/worklogs/summary": () => jsonOk(summaryDto()) }));
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.click(summarizeButton());
    const done = await screen.findByRole("region", { name: JOURNAL_SUMMARY_TEXT.done });
    fireEvent.click(within(done).getByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openSource, { date: "2026-11-28" }) }));
    expect((screen.getByLabelText(WORKLOG_TEXT.date) as HTMLInputElement).value).toBe("2026-11-28");
  });

  it("요약할 본문이 없으면(aiDraftId=null) 카드 대신 안내를 보이고, 일지 목록으로 돌아갈 수 있다", async () => {
    stubFetch(
      baseHandlers({
        "POST /api/me/worklogs/summary": () =>
          jsonOk(summaryDto({ aiDraftId: null, completed: [], inProgress: [], issues: [], warnings: [], sources: [], insufficientDates: [] })),
      }),
    );
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.click(summarizeButton());
    expect(await screen.findByText(JOURNAL_SUMMARY_TEXT.noContent)).toBeTruthy();
    expect(screen.queryByRole("region", { name: JOURNAL_SUMMARY_TEXT.done })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(JOURNAL_SUMMARY_TEXT.backToList) }));
    expect(await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) })).toBeTruthy();
  });

  it.each([
    [504, JOURNAL_SUMMARY_TEXT.aiTimeout],
    [503, JOURNAL_SUMMARY_TEXT.aiUnavailable],
    [502, JOURNAL_SUMMARY_TEXT.aiFailed],
    [422, JOURNAL_SUMMARY_TEXT.sourceBlocked],
  ])("요약이 %i로 실패하면 이유를 보이고 다시 시도할 수 있다(목록은 그대로)", async (status, message) => {
    let fail = true;
    const { calls } = stubFetch(
      baseHandlers({ "POST /api/me/worklogs/summary": () => (fail ? jsonFail(status, "server") : jsonOk(summaryDto())) }),
    );
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.click(summarizeButton());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) })).toBeTruthy();
    fail = false;
    const alert = screen.getAllByRole("alert").find((el) => el.textContent?.includes(message)) as HTMLElement;
    fireEvent.click(within(alert).getByRole("button", { name: WORKLOG_TEXT.retry }));
    expect(await screen.findByRole("region", { name: JOURNAL_SUMMARY_TEXT.done })).toBeTruthy();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
  });

  it("기간을 바꾸면 이전 기간의 요약을 닫는다", async () => {
    stubFetch(baseHandlers({ "POST /api/me/worklogs/summary": () => jsonOk(summaryDto()) }));
    renderTab();
    await screen.findByRole("button", { name: formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: "2026-11-28" }) });
    fireEvent.click(summarizeButton());
    await screen.findByRole("region", { name: JOURNAL_SUMMARY_TEXT.done });
    fireEvent.change(screen.getByLabelText(JOURNAL_SUMMARY_TEXT.rangeStart), { target: { value: "2026-11-20" } });
    await waitFor(() => expect(screen.queryByRole("region", { name: JOURNAL_SUMMARY_TEXT.done })).toBeNull());
  });
});
