// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { useAssistantNote } from "@/features/assistant/assistantContext";
import AssistantProvider from "@/features/assistant/components/AssistantProvider";
import AssistantPanel from "@/features/assistant/components/AssistantPanel";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { WBS_DRAFT_TEXT } from "@/features/wbs/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 모든 화면의 AI 도우미(SCRUM-203). 데모는 데모 API(POST /ai/assistant)가, api 모드는 서버 SSE 응답 흉내(stubFetch)가 답한다.
 * 두 모드가 같은 패널·같은 요청을 쓴다.
 */
const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
};
/** 노트 화면처럼 열린 노트를 알린다 */
const NoteScreen = () => {
  useAssistantNote(5, "회의 메모");
  return null;
};

const renderPanel = (mode: "demo" | "api", withNote = false) =>
  renderApp({
    mode,
    route: "/",
    routes: [
      {
        path: "*",
        element: (
          <AssistantProvider>
            {withNote && <NoteScreen />}
            <AssistantPanel />
            <LocationProbe />
          </AssistantProvider>
        ),
      },
    ],
  });

const sseOk = (answer = "외부 반출은 금지예요.") => new Response([
  'event: start\ndata: {"requestId":"r1","sessionId":1,"userMessageId":2}\n\n',
  'event: progress\ndata: {"stage":"GENERATING","message":"답변 생성 중"}\n\n',
  `event: delta\ndata: ${JSON.stringify({ text: answer })}\n\n`,
  `event: result\ndata: ${JSON.stringify({ outcome: "ANSWERED", answer, aiGenerated: true, intent: "KB_SEARCH", sources: [{ type: "KB", sourceId: 3, title: "정보보안 지침" }], pendingAction: null })}\n\n`,
  'event: done\ndata: {"requestId":"r1","sessionId":1}\n\n',
].join(""), { status: 200, headers: { "Content-Type": "text/event-stream" } });

const panel = () => screen.getByRole("complementary", { name: T.panelTitle });
/** 닫힌(hidden) 패널은 접근성 트리에 없으므로 요소로 찾는다 */
const isOpen = () => {
  const aside = document.querySelector(`aside[aria-label="${T.panelTitle}"]`) as HTMLElement;
  const classes = aside.className.split(/\s+/);
  // jsdom은 CSS를 계산하지 않으므로 화면에서 실제로 숨기는 클래스까지 함께 확인한다(display 클래스가 hidden 속성을 덮을 수 있다)
  expect(aside.hidden).toBe(classes.includes("hidden"));
  expect(classes.includes("flex")).toBe(!aside.hidden);
  return !aside.hidden;
};
const openWithShortcut = () => fireEvent.keyDown(window, { key: "k", ctrlKey: true });
const location = () => screen.getByTestId("location").textContent;
const askText = (text: string) => {
  fireEvent.change(within(panel()).getByLabelText(T.placeholder), { target: { value: text } });
  fireEvent.click(within(panel()).getByRole("button", { name: T.send }));
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AI 도우미 패널 (데모)", () => {
  it("Ctrl+K로 열고 닫으며, 열면 입력칸에 초점이 가고 Esc로도 닫는다", async () => {
    renderPanel("demo");
    await waitFor(() => expect(document.querySelector(`aside[aria-label="${T.panelTitle}"]`)).toBeTruthy());
    expect(isOpen()).toBe(false);
    expect(screen.queryByRole("complementary", { name: T.panelTitle })).toBeNull();
    openWithShortcut();
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(within(panel()).getByLabelText(T.placeholder));
    fireEvent.keyDown(within(panel()).getByLabelText(T.placeholder), { key: "Escape" });
    expect(isOpen()).toBe(false);
    openWithShortcut();
    openWithShortcut();
    expect(isOpen()).toBe(false);
    // 닫기(X) 버튼으로도 닫는다
    openWithShortcut();
    fireEvent.click(within(panel()).getByRole("button", { name: T.close }));
    expect(isOpen()).toBe(false);
    // 다른 조합키는 무시한다
    fireEvent.keyDown(window, { key: "k", ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "k" });
    expect(isOpen()).toBe(false);
  });

  it("왼쪽 가장자리를 끌거나 화살표로 폭을 바꾸고, 두 번 누르면 기본 폭이 되며, 바꾼 폭을 기억한다", async () => {
    vi.stubGlobal("innerWidth", 1440);
    renderPanel("demo");
    openWithShortcut();
    const handle = within(panel()).getByRole("separator", { name: T.resize });
    expect(handle.getAttribute("aria-valuenow")).toBe("420");
    fireEvent.pointerDown(handle, { clientX: 1020 });
    fireEvent.pointerMove(window, { clientX: 840 });
    fireEvent.pointerUp(window);
    expect(handle.getAttribute("aria-valuenow")).toBe("600");
    expect(panel().style.getPropertyValue("--assistant-w")).toBe("600px");
    // 끈 뒤에는 포인터를 움직여도 바뀌지 않는다
    fireEvent.pointerMove(window, { clientX: 1000 });
    expect(handle.getAttribute("aria-valuenow")).toBe("600");
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle.getAttribute("aria-valuenow")).toBe("624");
    fireEvent.keyDown(handle, { key: "Home" });
    expect(handle.getAttribute("aria-valuenow")).toBe("360");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(handle.getAttribute("aria-valuenow")).toBe("360");
    fireEvent.keyDown(handle, { key: "End" });
    expect(handle.getAttribute("aria-valuenow")).toBe("800");
    await waitFor(() => expect(localStorage.getItem("corevia-assistant-width")).toBe("800"));
    fireEvent.doubleClick(handle);
    expect(handle.getAttribute("aria-valuenow")).toBe("420");
    // 창을 줄이면 본문이 남도록 줄인다
    fireEvent.keyDown(handle, { key: "End" });
    vi.stubGlobal("innerWidth", 1000);
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(handle.getAttribute("aria-valuenow")).toBe("520");
  });

  it("추천 질문으로 파일을 찾으면 찾아본 곳과 파일 카드를 보이고, 카드를 누르면 그 프로젝트의 파일 화면으로 간다", async () => {
    renderPanel("demo");
    openWithShortcut();
    fireEvent.click(within(panel()).getByRole("button", { name: new RegExp(T.suggestFile) }));
    const card = await within(panel()).findByRole("button", { name: `통합검색_요구사항_초안.txt · ${T.openFile}` });
    expect(within(panel()).getByRole("list", { name: T.steps })).toBeTruthy();
    expect(within(panel()).getByText(T.ruleBased)).toBeTruthy();
    // AI가 쓰지 않은 답에는 'AI 초안'을 붙이지 않는다(NFR-10)
    expect(within(panel()).queryByText(WBS_DRAFT_TEXT.aiBadge)).toBeNull();
    fireEvent.click(card);
    expect(location()).toMatch(/^\/projects\/[^/]+\/files$/);
  });

  it("일정 질문은 날짜별 일정 목록을 보인다", async () => {
    renderPanel("demo");
    openWithShortcut();
    fireEvent.click(within(panel()).getByRole("button", { name: new RegExp(T.suggestSchedule) }));
    expect(await within(panel()).findByText(/^이번 주 일정은 \d+건이에요\.$/)).toBeTruthy();
    expect(within(panel()).getAllByText(T.eventTask).length).toBeGreaterThan(0);
  });

  it("답을 노트로 저장하면 노트 열기로 바뀌고, 누르면 그 노트로 간다", async () => {
    renderPanel("demo");
    openWithShortcut();
    askText("출장 경비 정산 기준 알려줘");
    fireEvent.click(await within(panel()).findByRole("button", { name: new RegExp(T.saveNote) }));
    const open = await within(panel()).findByRole("button", { name: new RegExp(T.openSaved) });
    expect(within(panel()).getByRole("status", { hidden: true }).textContent).toBe(T.saved);
    fireEvent.click(open);
    expect(location()).toMatch(/^\/notes\?note=\d+$/);
  });

  it("새 대화 버튼은 없고, 닫았다 다시 열어도 대화가 그대로 남는다", async () => {
    renderPanel("demo");
    openWithShortcut();
    askText("냉장고 청소 당번");
    expect(await within(panel()).findByText(/관련 자료를 찾지 못했어요/)).toBeTruthy();
    expect(within(panel()).queryByRole("button", { name: /새 대화/ })).toBeNull();
    fireEvent.click(within(panel()).getByRole("button", { name: T.close }));
    openWithShortcut();
    expect(within(panel()).getByText("냉장고 청소 당번")).toBeTruthy();
  });

  it("창을 640px 아래로 줄이면 패널을 닫아 보던 화면만 남기고, 그보다 넓으면 그대로 둔다", () => {
    const original = window.innerWidth;
    renderPanel("demo");
    openWithShortcut();
    try {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 900 });
      fireEvent(window, new Event("resize"));
      expect(isOpen()).toBe(true);
      // 경계: 640은 나란히 둘 수 있는 폭, 639부터 닫는다
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 640 });
      fireEvent(window, new Event("resize"));
      expect(isOpen()).toBe(true);
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 639 });
      fireEvent(window, new Event("resize"));
      expect(isOpen()).toBe(false);
      // 이미 좁은 화면에서 다시 연 뒤 오는 resize(휴대폰 키보드 등)로는 닫지 않는다
      openWithShortcut();
      fireEvent(window, new Event("resize"));
      expect(isOpen()).toBe(true);
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: original });
    }
  });

  it("500자를 넘는 질문은 보내지 않고 안내한다. 빈 질문은 보내기 버튼이 꺼진다", () => {
    renderPanel("demo");
    openWithShortcut();
    expect((within(panel()).getByRole("button", { name: T.send }) as HTMLButtonElement).disabled).toBe(true);
    askText("가".repeat(501));
    expect(within(panel()).getByRole("status", { hidden: true }).textContent).toBe(T.questionTooLong);
    expect(within(panel()).getByText(T.greeting)).toBeTruthy();
  });
});

describe("AI 도우미 패널 (api)", () => {
  const answer = { mode: "KB_ANSWER", found: true, answer: "외부 반출은 금지예요.", aiGenerated: true, sources: [{ registrationId: 3, versionNo: 2, title: "정보보안 지침" }] };

  it("지금 서버 응답(sources만)도 지식 허브 카드로 보이고, 누르면 노트 화면에서 그 문서를 연다", async () => {
    const { calls } = stubFetch({ "POST /api/ai/assistant/stream": () => sseOk(answer.answer) });
    renderPanel("api");
    openWithShortcut();
    askText("보안 지침 알려줘");
    const card = await within(panel()).findByRole("button", { name: `정보보안 지침 · ${T.cardKb}` });
    expect(within(panel()).getByText(T.aiGenerated)).toBeTruthy();
    expect(within(panel()).getByText(WBS_DRAFT_TEXT.aiBadge)).toBeTruthy();
    expect(calls.find((call) => call.path === "/api/ai/assistant/stream")?.body).toEqual({ question: "보안 지침 알려줘", currentNoteId: null, currentProjectId: null });
    fireEvent.click(card);
    expect(location()).toBe("/notes?entry=3");
  });

  it("답이 끝나기 전에 progress와 delta를 즉시 표시한다", async () => {
    let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
    const encoder = new TextEncoder();
    const response = () => new Response(new ReadableStream<Uint8Array>({ start(value) { controller = value; } }), { status: 200, headers: { "Content-Type": "text/event-stream" } });
    stubFetch({ "POST /api/ai/assistant/stream": response });
    renderPanel("api");
    openWithShortcut();
    askText("보안 지침 알려줘");
    await waitFor(() => expect(controller).not.toBeNull());
    await act(async () => controller?.enqueue(encoder.encode('event: progress\ndata: {"message":"관련 자료 검색 중"}\n\nevent: delta\ndata: {"text":"검색 중간 답"}\n\n')));
    expect((await within(panel()).findByText("관련 자료 검색 중")).closest("li")?.getAttribute("aria-current")).toBe("step");
    expect(within(panel()).getByRole("button", { name: T.send }).getAttribute("aria-busy")).toBe("true");
    expect(within(panel()).getByText("검색 중간 답")).toBeTruthy();
    await act(async () => {
      controller?.enqueue(encoder.encode(`event: result\ndata: ${JSON.stringify({ outcome: "ANSWERED", answer: "검색 중간 답", aiGenerated: true, intent: "KB_SEARCH", sources: [], pendingAction: null })}\n\nevent: done\ndata: {}\n\n`));
      controller?.close();
    });
    expect(await within(panel()).findByText("검색 중간 답")).toBeTruthy();
    expect(within(panel()).queryByText("관련 자료 검색 중")).toBeNull();
    expect(within(panel()).getByRole("button", { name: T.send }).getAttribute("aria-busy")).toBe("false");
  });

  it("실패하면 안내와 다시 묻기를 보이고, 다시 물으면 같은 질문을 보낸다. 기다리는 동안은 보내기가 꺼진다", async () => {
    let reply: (response: Response) => void = () => undefined;
    let attempt = 0;
    const { calls } = stubFetch({
      "POST /api/ai/assistant/stream": () => {
        attempt += 1;
        return attempt === 1 ? jsonFail(500, "서버 오류") : new Promise<Response>((resolve) => (reply = resolve));
      },
    });
    renderPanel("api");
    openWithShortcut();
    askText("보안 지침 알려줘");
    fireEvent.click(await within(panel()).findByRole("button", { name: new RegExp(T.retry) }));
    expect(within(panel()).getByText(T.askFailed)).toBeTruthy();
    await within(panel()).findByText(T.thinking);
    fireEvent.change(within(panel()).getByLabelText(T.placeholder), { target: { value: "다른 질문" } });
    expect((within(panel()).getByRole("button", { name: T.send }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => reply(sseOk(answer.answer)));
    expect(await within(panel()).findByText("외부 반출은 금지예요.")).toBeTruthy();
    expect(calls.filter((call) => call.path === "/api/ai/assistant/stream").map((call) => call.body)).toEqual([
      { question: "보안 지침 알려줘", currentNoteId: null, currentProjectId: null },
      { question: "보안 지침 알려줘", currentNoteId: null, currentProjectId: null },
    ]);
  });

  it("같은 순간에 두 번 보내도 질문은 한 번만 간다", async () => {
    const { calls } = stubFetch({ "POST /api/ai/assistant/stream": () => sseOk(answer.answer) });
    renderPanel("api");
    openWithShortcut();
    const suggestion = within(panel()).getByRole("button", { name: new RegExp(T.suggestKb) });
    fireEvent.click(suggestion);
    fireEvent.click(suggestion);
    expect(await within(panel()).findByText("외부 반출은 금지예요.")).toBeTruthy();
    expect(calls.filter((call) => call.path === "/api/ai/assistant/stream")).toHaveLength(1);
  });

  it("응답 모양이 어긋나면 실패로 보인다", async () => {
    stubFetch({ "POST /api/ai/assistant/stream": () => new Response("", { status: 200, headers: { "Content-Type": "text/event-stream" } }) });
    renderPanel("api");
    openWithShortcut();
    askText("질문");
    expect(await within(panel()).findByText(T.askFailed)).toBeTruthy();
  });

  it("노트 화면에서는 열린 노트를 맥락으로 보내고 요약 추천을 맨 앞에 둔다. 맥락을 빼면 보내지 않는다", async () => {
    const { calls } = stubFetch({ "POST /api/ai/assistant/stream": () => sseOk("열린 노트 요약입니다.") });
    renderPanel("api", true);
    openWithShortcut();
    expect(within(panel()).getByText(formatLabel(T.contextNote, { title: "회의 메모" }))).toBeTruthy();
    const suggestions = within(panel()).getAllByRole("listitem");
    expect(suggestions[0].textContent).toContain(T.suggestSummary);
    fireEvent.click(within(panel()).getByRole("button", { name: new RegExp(T.suggestSummary) }));
    await waitFor(() => expect(calls.some((call) => call.path === "/api/ai/assistant/stream")).toBe(true));
    fireEvent.click(within(panel()).getByRole("button", { name: T.contextRemove }));
    await within(panel()).findByText("열린 노트 요약입니다.");
    askText("다시 정리해 줘");
    await waitFor(() => expect(calls.filter((call) => call.path === "/api/ai/assistant/stream")).toHaveLength(2));
    expect(calls.filter((call) => call.path === "/api/ai/assistant/stream").map((call) => (call.body as { currentNoteId: number | null }).currentNoteId)).toEqual([5, null]);
  });
});
