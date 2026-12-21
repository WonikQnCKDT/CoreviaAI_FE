// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import ServerJournalTab from "@/features/mywork/components/ServerJournalTab";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { resetCodeCache } from "@/shared/codes/codeStore";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

vi.mock("@/features/note/components/NoteEditor", async () => ({ default: (await import("@test/support/MockNoteEditor")).default }));

const TODAY = "2026-12-01";

const calendarTask = (overrides: Record<string, unknown> = {}) => ({
  id: 7, source: "TASK", title: "API 설계", startAt: kstDayStart("2026-12-01"), endAt: kstDayStart("2026-12-04"), allDay: true,
  projectId: 77, taskStatus: "IN_PROGRESS", progress: 40, spentMinutes: 90, ...overrides,
});

const renderTab = (element: React.ReactNode) => renderApp({ mode: "api", route: "/", routes: [{ path: "/", element }] });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  resetCodeCache();
  vi.unstubAllGlobals();
});

describe("api 모드 업무일지", () => {
  const dayHandlers = (overrides: Record<string, Parameters<typeof stubFetch>[0][string]> = {}) => ({
    "GET /api/me/worklogs/2026-12-01": () => jsonOk({ logDate: TODAY, content: "# 오늘\n<script>x</script>", createdAt: "", updatedAt: "" }),
    "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
    "GET /api/me/calendar": () => jsonOk({ items: [calendarTask()], hasNext: false }),
    "GET /api/me/worklogs": () => jsonOk([{ logDate: "2026-11-28", content: "" }]),
    ...overrides,
  });

  it("자유 입력 업무 노트는 제거하고 작업 기록은 유지한다", async () => {
    const { calls } = stubFetch({
      ...dayHandlers(),
      "PUT /api/me/worklogs/2026-12-01": ({ body }) => jsonOk({ logDate: TODAY, content: (body as { content: string }).content, createdAt: "", updatedAt: "" }),
    });
    renderTab(<ServerJournalTab today={TODAY} />);
    await screen.findByRole("button", { name: WORKLOG_TEXT.today });
    expect(screen.queryByRole("textbox", { name: /업무 노트/ })).toBeNull();
    expect(screen.queryByRole("button", { name: WORKLOG_TEXT.saveNote })).toBeNull();
    expect(calls.some((c) => c.method === "PUT" && c.path === "/api/me/worklogs/2026-12-01")).toBe(false);
  });

  it("날짜 변경은 자유 입력 노트 확인 없이 동작한다", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    stubFetch(dayHandlers());
    renderTab(<ServerJournalTab today={TODAY} />);
    await screen.findByRole("button", { name: WORKLOG_TEXT.today });
    fireEvent.click(screen.getByRole("button", { name: WORKLOG_TEXT.prevDay }));
    expect(confirm).not.toHaveBeenCalled();
    expect((screen.getByLabelText(WORKLOG_TEXT.date) as HTMLInputElement).value).toBe("2026-11-30");
    confirm.mockRestore();
  });

  it("업무 기록: 저장 직전에 업무 version을 받아 보내고, 완료를 고르면 진척률 100으로 맞춘다", async () => {
    const { calls } = stubFetch({
      ...dayHandlers(),
      "GET /api/projects/77/tasks/7": () => jsonOk({ id: 7, projectId: 77, name: "API 설계", taskType: "TASK", priority: "MEDIUM", status: "IN_PROGRESS", version: 5 }),
      "PUT /api/me/worklogs/2026-12-01/tasks/7": () => jsonOk({ id: 3, taskId: 7, userId: 5, logDate: TODAY, content: null, progress: 100, spentMinutes: 45, completed: true, version: 1 }),
    });
    renderTab(<ServerJournalTab today={TODAY} />);
    fireEvent.change(await screen.findByRole("textbox", { name: `${WORKLOG_TEXT.spentMinutes}: API 설계` }), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("checkbox", { name: `${WORKLOG_TEXT.completed}: API 설계` }));
    expect((screen.getByRole("textbox", { name: `${WORKLOG_TEXT.progress}: API 설계` }) as HTMLInputElement).value).toBe("100");
    fireEvent.click(screen.getByRole("button", { name: `${WORKLOG_TEXT.saveTask}: API 설계` }));
    expect(await screen.findByText("'API 설계' 기록을 저장했습니다.")).toBeTruthy();
    expect(calls.find((c) => c.method === "PUT" && c.path.endsWith("/tasks/7"))?.body).toEqual({
      projectId: 77, content: null, progress: 100, spentMinutes: 45, completed: true, taskVersion: 5, version: 0,
    });
  });

  it("담당이 바뀌어 403이면 안내하고 그날을 다시 받는다", async () => {
    let dayCalls = 0;
    stubFetch({
      ...dayHandlers({
        "GET /api/me/calendar": () => {
          dayCalls += 1;
          return jsonOk({ items: [calendarTask()], hasNext: false });
        },
      }),
      "GET /api/projects/77/tasks/7": () => jsonOk({ id: 7, version: 5 }),
      "PUT /api/me/worklogs/2026-12-01/tasks/7": () => jsonFail(403, "본인이 담당한 작업만 수정하거나 하위작업을 추가할 수 있습니다"),
    });
    renderTab(<ServerJournalTab today={TODAY} />);
    fireEvent.click(await screen.findByRole("button", { name: `${WORKLOG_TEXT.saveTask}: API 설계` }));
    expect(await screen.findByText(WORKLOG_TEXT.notAssignee)).toBeTruthy();
    await waitFor(() => expect(dayCalls).toBe(2));
  });

  it("잘못된 소요 시간은 서버에 보내지 않고, 이미 완료된 업무는 완료 해제를 막는다", async () => {
    const { calls } = stubFetch(dayHandlers({ "GET /api/me/calendar": () => jsonOk({ items: [calendarTask({ taskStatus: "DONE", progress: 100 })], hasNext: false }) }));
    renderTab(<ServerJournalTab today={TODAY} />);
    expect(await screen.findByRole("checkbox", { name: `${WORKLOG_TEXT.completed}: API 설계` })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox", { name: `${WORKLOG_TEXT.spentMinutes}: API 설계` }), { target: { value: "1441" } });
    fireEvent.click(screen.getByRole("button", { name: `${WORKLOG_TEXT.saveTask}: API 설계` }));
    expect(await screen.findByText(WORKLOG_TEXT.minutesInvalid)).toBeTruthy();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("기존 날짜별 기록은 업무일지 노트 편집기에 표시하지 않는다", async () => {
    const { calls } = stubFetch({
      ...dayHandlers({ "GET /api/me/worklogs/2026-12-01": () => jsonFail(404, "업무일지를 찾을 수 없습니다") }),
      "GET /api/me/worklogs/2026-11-28": () => jsonOk({ logDate: "2026-11-28", content: "지난 기록", createdAt: "", updatedAt: "" }),
      "GET /api/me/worklogs/2026-11-28/tasks": () => jsonOk({ items: [], hasNext: false }),
    });
    renderTab(<ServerJournalTab today={TODAY} />);
    await screen.findByRole("button", { name: WORKLOG_TEXT.today });
    expect(screen.queryByRole("textbox", { name: /업무 노트/ })).toBeNull();
    // 날짜별 일지 본문·기간 목록은 더 받지 않는다(업무일지는 노트에서 쓴다)
    expect(calls.some((c) => c.path === "/api/me/worklogs/2026-12-01" || c.path.startsWith("/api/me/worklogs?"))).toBe(false);
  });

  it("업무일지의 캘린더 버튼은 선택 날짜를 확인 없이 넘긴다", async () => {
    stubFetch({
      "GET /api/me/worklogs/2026-12-01": () => jsonOk({ logDate: TODAY, content: "원래 내용", createdAt: "", updatedAt: "" }),
      "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/worklogs": () => jsonOk([]),
    });
    const onOpenCalendar = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderTab(<ServerJournalTab today={TODAY} onOpenCalendar={onOpenCalendar} />);
    await screen.findByRole("button", { name: WORKLOG_TEXT.today });
    fireEvent.click(screen.getByRole("button", { name: WORKLOG_TEXT.openCalendar }));
    expect(confirm).not.toHaveBeenCalled();
    expect(onOpenCalendar).toHaveBeenCalledWith(TODAY);
    confirm.mockRestore();
  });

  it("저장한 상태에서는 확인 없이 캘린더로 넘긴다", async () => {
    stubFetch({
      "GET /api/me/worklogs/2026-12-01": () => jsonOk({ logDate: TODAY, content: "원래 내용", createdAt: "", updatedAt: "" }),
      "GET /api/me/worklogs/2026-12-01/tasks": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/calendar": () => jsonOk({ items: [], hasNext: false }),
      "GET /api/me/worklogs": () => jsonOk([]),
    });
    const onOpenCalendar = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderTab(<ServerJournalTab today={TODAY} onOpenCalendar={onOpenCalendar} />);
    fireEvent.click(await screen.findByRole("button", { name: WORKLOG_TEXT.openCalendar }));
    expect(confirm).not.toHaveBeenCalled();
    expect(onOpenCalendar).toHaveBeenCalledWith(TODAY);
    confirm.mockRestore();
  });
});
