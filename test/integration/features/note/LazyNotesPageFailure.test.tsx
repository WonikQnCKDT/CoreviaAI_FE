// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import LazyNotesPage from "@/pages/notes/LazyNotesPage";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { renderApp } from "@test/support/appHarness";

/** 노트 화면 파일을 받지 못하면(네트워크 오류 등) 앱이 깨지지 않고 안내와 다시 시도를 보인다 */

vi.mock("@/pages/notes/page", () => {
  throw new Error("chunk load failed");
});

afterEach(cleanup);

describe("노트 화면 지연 로딩 실패", () => {
  it("안내와 다시 시도 버튼을 보인다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderApp({ mode: "demo", route: "/notes", routes: [{ path: "/notes", element: <LazyNotesPage /> }] });
    expect((await screen.findByRole("alert")).textContent).toContain(NOTE_TEXT.loadFailed);
    expect(screen.getByRole("button", { name: NOTE_TEXT.retry })).toBeTruthy();
  });
});
