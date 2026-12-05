// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

const TODAY = "2026-12-01";
const XSS_NOTE = [
  "# 오늘 <script>alert(1)</script>",
  "**굵게** 와 `<img src=x onerror=alert(1)>`",
  "- [나쁜 링크](javascript:alert(1))",
  "- [좋은 링크](https://example.com/doc)",
  "<img src=x onerror=alert(2)>",
].join("\n");

const calendarTask = () => ({
  id: 7, source: "TASK", title: "API 설계", startAt: kstDayStart(TODAY), endAt: kstDayStart("2026-12-02"), allDay: true,
  projectId: 77, taskStatus: "IN_PROGRESS", progress: 40, spentMinutes: 90,
});

const renderTab = () =>
  renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerJournalTab today={TODAY} /> }] });

const handlers = (content: string) =>
  stubFetch({
    "GET /api/me/worklogs/2026-12-01": () => jsonOk({ logDate: TODAY, content, createdAt: "", updatedAt: "" }),
    "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
    "GET /api/me/calendar": () => jsonOk({ items: [calendarTask()], hasNext: false }),
    "GET /api/me/worklogs": () => jsonOk([]),
  });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("api 모드 업무일지 Markdown 미리보기", () => {
  it("입력 탭과 미리보기 탭을 오가고, 미리보기는 저장하지 않은 현재 입력을 그린다", async () => {
    handlers("");
    renderTab();
    const note = await screen.findByRole("textbox", { name: "2026-12-01 업무 노트" });
    fireEvent.change(note, { target: { value: "## 진행\n**완료** 항목" } });

    const previewTab = screen.getByRole("tab", { name: WORKLOG_TEXT.previewTab });
    fireEvent.click(previewTab);
    expect(previewTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("textbox", { name: "2026-12-01 업무 노트" })).toBeNull();
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByRole("heading", { level: 5, name: "진행" })).toBeTruthy();
    expect(panel.querySelector("strong")?.textContent).toBe("완료");

    // 입력 탭으로 돌아가면 입력한 내용이 그대로 남아 있다
    fireEvent.click(screen.getByRole("tab", { name: WORKLOG_TEXT.editTab }));
    expect(((screen.getByRole("textbox", { name: "2026-12-01 업무 노트" })) as HTMLTextAreaElement).value).toBe("## 진행\n**완료** 항목");
    expect(screen.getByText(WORKLOG_TEXT.unsaved)).toBeTruthy();
  });

  it("빈 노트는 미리볼 내용이 없다는 안내를 보여 준다", async () => {
    handlers("");
    renderTab();
    await screen.findByRole("textbox", { name: "2026-12-01 업무 노트" });
    fireEvent.click(screen.getByRole("tab", { name: WORKLOG_TEXT.previewTab }));
    expect(screen.getByText(WORKLOG_TEXT.previewEmpty)).toBeTruthy();
  });

  it("XSS 입력은 실행 요소를 만들지 않고, 안전한 https 링크만 rel을 붙여 남는다", async () => {
    handlers(XSS_NOTE);
    const { container } = renderTab();
    await screen.findByRole("textbox", { name: "2026-12-01 업무 노트" });
    fireEvent.click(screen.getByRole("tab", { name: WORKLOG_TEXT.previewTab }));

    const panel = screen.getByRole("tabpanel");
    expect(panel.querySelector("script")).toBeNull();
    expect(panel.querySelector("img")).toBeNull();
    expect(container.querySelector("img[onerror]")).toBeNull();
    // 텍스트로 그려진 태그는 그대로 보인다
    expect(panel.textContent).toContain("<script>alert(1)</script>");
    expect(panel.textContent).toContain("<img src=x onerror=alert(2)>");
    // javascript: 링크는 a 태그가 되지 않는다
    expect(panel.textContent).toContain("[나쁜 링크](javascript:alert(1))");
    expect(Array.from(panel.querySelectorAll("a"), (a) => a.getAttribute("href"))).toEqual(["https://example.com/doc"]);
    const link = panel.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("기존 노트(저장된 HTML 문자열)도 입력칸에 텍스트로만 있고, 미리보기에서도 실행되지 않는다", async () => {
    handlers(XSS_NOTE);
    const { container } = renderTab();
    const note = (await screen.findByRole("textbox", { name: "2026-12-01 업무 노트" })) as HTMLTextAreaElement;
    expect(note.value).toBe(XSS_NOTE);
    expect(container.querySelector("script")).toBeNull();
  });
});
