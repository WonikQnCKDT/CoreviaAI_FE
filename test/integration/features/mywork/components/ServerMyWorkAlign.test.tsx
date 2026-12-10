// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MyWorkPage from "@/pages/mywork/page";
import ServerScheduleDialog from "@/features/mywork/components/ServerScheduleDialog";
import { SCHEDULE_TEXT, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

/**
 * api 모드 내 업무를 데모 화면과 맞춘 부분(2026-11-30 결정): 필터 기준 안내, 완료 처리 버튼, 상단 [업무일지 작성],
 * 개인 일정 삭제 버튼(서버 삭제 API가 정책 보류라 api 모드는 끄고 안내, 삭제 함수를 받으면 동작).
 */

const page = (items: unknown[]) => ({ items, nextCursor: null, hasNext: false });
const todoHandlers = {
  "GET /api/me/todos": () => jsonOk(page([])),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("api 모드 내 업무 — 데모 화면과 맞춘 상단 버튼", () => {
  it("업무일지 화면에서는 템플릿 작성만 제공하고 자유 작성 진입 버튼은 없다", async () => {
    stubFetch({
      ...todoHandlers,
      "GET /api/me/worklogs": () => jsonOk([]),
      "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
    });
    // 업무일지 날짜 노트·업무 기록은 모든 날짜를 같은 응답으로 받는다
    vi.stubGlobal(
      "fetch",
      ((original: typeof fetch) => async (...[input, init]: Parameters<typeof fetch>) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (/^\/api\/me\/worklogs\/\d{4}-\d{2}-\d{2}$/.test(path)) return jsonFail(404, "업무일지를 찾을 수 없습니다");
        if (/^\/api\/me\/worklogs\/\d{4}-\d{2}-\d{2}\/tasks$/.test(path)) return jsonOk({ items: [], hasNext: false });
        return original(input, init);
      })(globalThis.fetch),
    );
    renderApp({ mode: "api", route: "/?tab=todo", routes: [{ path: "/", element: <MyWorkPage /> }] });
    expect(await screen.findByRole("button", { name: TODO_TEXT.filterGuide })).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(BUTTON_TEXT.writeJournal) })).toBeNull();
    expect(screen.getByRole("button", { name: new RegExp(TODO_TEXT.add) })).toBeTruthy();
  });
});

describe("내 업무 첫 탭(전체 현황 통합, 2026-12-09)", () => {
  it("처음 들어오면 현황 탭을 열고, 할 일 KPI 카드는 할 일 탭에서만 보인다", async () => {
    sessionStorage.clear();
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    const overview = await screen.findByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.overview) });
    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("button", { name: TODO_TEXT.filterGuide })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.todo) }));
    expect(await screen.findByRole("button", { name: TODO_TEXT.filterGuide })).toBeTruthy();
  });

  it("캘린더는 사이드바 메뉴로 옮겨 내 업무 탭 목록에 없다", async () => {
    sessionStorage.clear();
    stubFetch({ ...todoHandlers });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <MyWorkPage /> }] });
    await screen.findByRole("tab", { name: new RegExp(MYWORK_TAB_TEXT.overview) });
    expect(screen.getAllByRole("tab").map((t) => t.textContent?.trim())).not.toContain("캘린더");
  });
});

describe("개인 일정 수정 창 — 삭제 버튼", () => {
  const initial = { title: "치과", allDay: false, startDate: "2026-12-01", startTime: "09:00", endDate: "2026-12-01", endTime: "10:00", memo: "" };

  it("삭제 함수를 받으면 버튼이 켜지고 누르면 부른다(데모 API가 삭제를 맡을 때)", () => {
    const onDelete = vi.fn();
    render(<ServerScheduleDialog mode="edit" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} onDelete={onDelete} />);
    const remove = screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement;
    expect(remove.disabled).toBe(false);
    fireEvent.click(remove);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(SCHEDULE_TEXT.noDelete)).toBeNull();
  });

  it("삭제 함수가 없으면(api 모드) 버튼은 보이되 꺼지고 정책 보류 안내와 연결된다, 저장 중에는 삭제도 꺼진다", () => {
    const { rerender } = render(<ServerScheduleDialog mode="edit" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} />);
    const remove = screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement;
    expect(remove.disabled).toBe(true);
    expect(document.getElementById(remove.getAttribute("aria-describedby") ?? "")?.textContent).toBe(SCHEDULE_TEXT.noDelete);
    rerender(<ServerScheduleDialog mode="edit" initial={initial} submitting error="" onClose={vi.fn()} onSubmit={vi.fn()} onDelete={vi.fn()} />);
    expect((screen.getByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("새 일정 등록 창에는 삭제 버튼이 없다", () => {
    render(<ServerScheduleDialog mode="create" initial={initial} submitting={false} error="" onClose={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: new RegExp(SCHEDULE_TEXT.delete) })).toBeNull();
  });
});
