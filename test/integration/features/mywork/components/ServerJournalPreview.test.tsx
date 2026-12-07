// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const TODAY = "2026-12-01";

afterEach(() => {
  cleanup();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("api 모드 업무일지 작성 경로", () => {
  it("날짜 기반 자유 입력 업무 노트 대신 태그 업무일지 목록과 작업 기록만 표시한다", async () => {
    stubFetch({
      "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/worklogs": () => jsonOk([]),
      "GET /api/me/notes": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerJournalTab today={TODAY} /> }] });
    expect(await screen.findByRole("heading", { name: "내 업무일지" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /템플릿으로 작성/ })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /업무 노트/ })).toBeNull();
    expect(screen.queryByRole("button", { name: WORKLOG_TEXT.saveNote })).toBeNull();
  });
});
