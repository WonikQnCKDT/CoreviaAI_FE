// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { WORKLOG_NOTES_SHOWN } from "@/features/mywork/components/WorklogNotesCard";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 업무일지 탭 구성: 위 날짜 이동, 왼쪽 그날 업무 기록, 오른쪽 업무일지 노트 카드(SCRUM-126). 템플릿 작성·AI 요약·날짜별 일지 목록은 없다 */

const TODAY = "2026-12-01";

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};

const note = (id: number, title: string, updatedAt: string) => ({ id, folderId: 1, title, updatedAt, tags: ["WORKLOG"] });

const handlers = (notes: () => Response) => ({
  "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
  "GET /api/me/notes": notes,
});

const renderTab = () =>
  renderApp({
    mode: "api",
    route: "/",
    routes: [
      { path: "/", element: <ServerJournalTab today={TODAY} /> },
      { path: "/notes", element: <Where /> },
    ],
  });

const notesCard = () => screen.getByRole("region", { name: WORKLOG_TEXT.notesTitle });

afterEach(() => {
  cleanup();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("업무일지 탭 구성", () => {
  it("업무일지 노트를 최근 수정순으로 보이고(한국 날짜·요일), 제목이 없으면 '제목 없음'이다. 템플릿 작성·요약·일지 목록은 없다", async () => {
    const { calls } = stubFetch(
      handlers(() =>
        jsonOk({
          items: [note(1, "11월 마지막 주", "2026-11-28T03:00:00Z"), note(2, "  ", "2026-11-30T15:30:00Z"), note(3, "12월 첫날", "2026-12-01T01:00:00Z")],
          nextCursor: null,
          hasNext: false,
        }),
      ),
    );
    renderTab();
    await screen.findByText("12월 첫날");
    const links = within(notesCard()).getAllByRole("link").slice(0, 3);
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining("12월 첫날"),
      // 2026-11-30T15:30Z는 한국 날짜로 12월 1일
      expect.stringContaining(WORKLOG_TEXT.untitled),
      expect.stringContaining("11월 마지막 주"),
    ]);
    expect(links[1].textContent).toContain(formatLabel(WORKLOG_TEXT.notesUpdated, { date: "2026.12.01", weekday: "화" }));
    expect(links[0].getAttribute("href")).toBe("/notes?note=3");
    expect(calls.find((c) => c.path.startsWith("/api/me/notes"))?.path).toContain("tag=WORKLOG");

    expect(screen.queryByRole("button", { name: /템플릿으로 작성/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /AI 요약/ })).toBeNull();
    expect(calls.some((c) => c.path.startsWith("/api/me/worklogs?"))).toBe(false);
    expect(calls.some((c) => c.path.includes("/summary"))).toBe(false);
  });

  it(`노트가 ${WORKLOG_NOTES_SHOWN}개를 넘으면 최근 ${WORKLOG_NOTES_SHOWN}개와 전체 수를 보이고, '노트에서 모두 보기'로 #업무일지 검색을 연다`, async () => {
    const many = Array.from({ length: WORKLOG_NOTES_SHOWN + 1 }, (_, i) => note(i + 1, `일지 ${i + 1}`, `2026-11-${String(i + 10).padStart(2, "0")}T00:00:00Z`));
    stubFetch(handlers(() => jsonOk({ items: many, nextCursor: null, hasNext: false })));
    renderTab();
    await screen.findByText(`일지 ${WORKLOG_NOTES_SHOWN + 1}`);
    // 가장 오래된 '일지 1'은 카드에 없다
    expect(screen.queryByText("일지 1")).toBeNull();
    expect(screen.getByText(formatLabel(WORKLOG_TEXT.notesCount, { shown: WORKLOG_NOTES_SHOWN, total: WORKLOG_NOTES_SHOWN + 1 }))).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: new RegExp(WORKLOG_TEXT.notesAll) }));
    expect((await screen.findByTestId("where")).textContent).toBe(`/notes?q=${encodeURIComponent("#업무일지")}`);
  });

  it(`노트가 딱 ${WORKLOG_NOTES_SHOWN}개면 전체 수 안내 없이 모두 보인다`, async () => {
    const exact = Array.from({ length: WORKLOG_NOTES_SHOWN }, (_, i) => note(i + 1, `일지 ${i + 1}`, `2026-11-${String(i + 10).padStart(2, "0")}T00:00:00Z`));
    stubFetch(handlers(() => jsonOk({ items: exact, nextCursor: null, hasNext: false })));
    renderTab();
    await screen.findByText("일지 1");
    expect(screen.queryByText(/전체 \d+개/)).toBeNull();
  });

  it("서버가 업무일지 태그가 없는 노트를 섞어 보내도 업무일지 태그 노트만 보인다", async () => {
    stubFetch(
      handlers(() =>
        jsonOk({
          items: [note(1, "업무일지 노트", "2026-11-28T03:00:00Z"), { ...note(2, "회의 메모", "2026-11-29T03:00:00Z"), tags: ["MEETING"] }, { ...note(3, "태그 없는 메모", "2026-11-30T03:00:00Z"), tags: [] }],
          nextCursor: null,
          hasNext: false,
        }),
      ),
    );
    renderTab();
    await screen.findByText("업무일지 노트");
    expect(screen.queryByText("회의 메모")).toBeNull();
    expect(screen.queryByText("태그 없는 메모")).toBeNull();
  });

  it("데모 모드도 업무일지 태그 노트만 보인다(데모 API가 tag로 거른다)", async () => {
    renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: <ServerJournalTab today={TODAY} /> }] });
    const card = await screen.findByRole("region", { name: WORKLOG_TEXT.notesTitle });
    await within(card).findByText("이번 주 개인 할 일");
    // 업무일지 태그가 없는 시드 노트(회의록 태그 노트 등)는 보이지 않는다
    expect(within(card).queryByText("업무포털 요구사항 정리")).toBeNull();
    expect(within(card).queryByText("권한 체계 회의 메모")).toBeNull();
  });

  it("노트가 없으면 빈 안내, 불러오기에 실패하면 다시 시도로 받는다", async () => {
    let fail = true;
    stubFetch(handlers(() => (fail ? jsonFail(500, "오류") : jsonOk({ items: [], nextCursor: null, hasNext: false }))));
    renderTab();
    expect(await screen.findByText(WORKLOG_TEXT.notesLoadFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(within(notesCard()).getByRole("button", { name: WORKLOG_TEXT.retry }));
    expect(await screen.findByText(WORKLOG_TEXT.notesEmpty)).toBeTruthy();
  });

  it("오늘이면 '오늘' 버튼이 꺼지고, 다른 날로 가면 켜진다", async () => {
    stubFetch({ ...handlers(() => jsonOk({ items: [], nextCursor: null, hasNext: false })), "GET /api/me/worklogs/2026-11-30/tasks": () => jsonOk({ items: [], hasNext: false }) });
    renderTab();
    const todayButton = (await screen.findByRole("button", { name: WORKLOG_TEXT.today })) as HTMLButtonElement;
    expect(todayButton.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: WORKLOG_TEXT.prevDay }));
    expect(((await screen.findByRole("button", { name: WORKLOG_TEXT.today })) as HTMLButtonElement).disabled).toBe(false);
  });
});
