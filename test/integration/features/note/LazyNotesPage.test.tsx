// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import LazyNotesPage from "@/pages/notes/LazyNotesPage";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { renderApp } from "@test/support/appHarness";

/** 노트 화면은 들어갈 때 내려받는다: 불러오는 중 → 화면 */

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("노트 화면 지연 로딩", () => {
  it("불러오는 중 상태를 보인 뒤 노트 화면을 그린다", async () => {
    renderApp({ mode: "demo", route: "/notes", routes: [{ path: "/notes", element: <LazyNotesPage /> }] });
    expect(screen.getByText(NOTE_TEXT.loading)).toBeTruthy();
    expect(await screen.findByLabelText(NOTE_TEXT.titleLabel, {}, { timeout: 5000 })).toBeTruthy();
  });
});
