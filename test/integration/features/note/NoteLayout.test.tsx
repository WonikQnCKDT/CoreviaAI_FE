// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import NoteToolbar, { type SaveStatus } from "@/features/note/components/NoteToolbar";
import NoteAssistantPanel from "@/features/note/components/NoteAssistantPanel";
import { NOTE_ASSISTANT_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";

afterEach(cleanup);

/*
 * jsdom은 레이아웃을 계산하지 않아 실제 위치·폭은 브라우저에서 확인했다(1280·900·390px).
 * 여기서는 그 배치를 만드는 규칙(고정 폭·하단 고정 클래스)이 빠지지 않게 지킨다.
 */
describe("노트 화면 배치", () => {
  const toolbar = (saveStatus: SaveStatus) => (
    <NoteToolbar editor={null} saveStatus={saveStatus} onExport={() => undefined} onImport={() => undefined} onOpenNewWindow={() => undefined} onSaveAsTemplate={() => undefined} />
  );

  it("저장 상태는 문구가 바뀌어도 같은 고정 폭 칸에 보여 뒤 버튼이 움직이지 않는다", () => {
    const { rerender } = render(toolbar("saving"));
    const saving = screen.getByRole("status");
    expect(saving.textContent).toBe(NOTE_TEXT.saving);
    const widthClass = saving.className.split(" ").find((name) => name.startsWith("w-["));
    expect(widthClass).toBeTruthy();
    rerender(toolbar("saved"));
    expect(screen.getByRole("status").textContent).toBe(NOTE_TEXT.saved);
    expect(screen.getByRole("status").className).toContain(widthClass);
    rerender(toolbar("failed"));
    expect(screen.getByRole("status").className).toContain(widthClass);
    expect(screen.getByRole("status").getAttribute("title")).toBe(NOTE_TEXT.saveFailed);
  });

  it("AI 도우미는 좁은 화면(lg 미만)에서 위가 아니라 화면 아래에 붙는다", () => {
    render(<NoteAssistantPanel tab="ask" onTabChange={() => undefined} onClose={() => undefined} hubDocuments={[]} current={null} onOpenSource={() => undefined} notify={() => undefined} />);
    const panel = screen.getByRole("complementary", { name: NOTE_ASSISTANT_TEXT.panelTitle });
    const classes = panel.className.split(" ");
    expect(classes).toEqual(expect.arrayContaining(["max-lg:fixed", "max-lg:bottom-0", "max-lg:inset-x-0"]));
    expect(classes.some((name) => name.startsWith("max-lg:inset-y") || name.startsWith("max-lg:top-"))).toBe(false);
  });
});
