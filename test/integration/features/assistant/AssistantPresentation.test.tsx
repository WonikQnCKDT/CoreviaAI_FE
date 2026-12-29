// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import AssistantProvider from "@/features/assistant/components/AssistantProvider";
import AssistantPanel from "@/features/assistant/components/AssistantPanel";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { PRESENTATION_VIDEO_SLIDE } from "@/features/assistant/utils/presentation";
import { formatLabel } from "@/shared/i18n/store";
import { renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 채팅창 이스터 에그: /coreviaaipjt를 보내면 서버에 묻지 않고 발표자료 창을 연다.
 * api 모드에서 fetch 호출을 세어 서버로 아무것도 가지 않음을 확인한다.
 */
const sseOk = (answer: string) => new Response([
  'event: start\ndata: {"requestId":"r1","sessionId":1,"userMessageId":2}\n\n',
  `event: delta\ndata: ${JSON.stringify({ text: answer })}\n\n`,
  `event: result\ndata: ${JSON.stringify({ outcome: "ANSWERED", answer, aiGenerated: true, intent: "KB_SEARCH", sources: [], pendingAction: null })}\n\n`,
  'event: done\ndata: {"requestId":"r1","sessionId":1}\n\n',
].join(""), { status: 200, headers: { "Content-Type": "text/event-stream" } });

const renderPanel = () =>
  renderApp({ mode: "api", route: "/", routes: [{ path: "*", element: <AssistantProvider><AssistantPanel /></AssistantProvider> }] });

const panel = () => screen.getByRole("complementary", { name: T.panelTitle });
const input = () => within(panel()).getByLabelText(T.placeholder) as HTMLTextAreaElement;
const sendText = (text: string) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.keyDown(input(), { key: "Enter" });
};
const viewer = () => screen.queryByRole("dialog", { name: T.presentationTitle });
const pageText = (page: number) => formatLabel(T.presentationPage, { page: String(page), total: "27" });
const press = (key: string) => fireEvent.keyDown(viewer() as HTMLElement, { key });
const askCalls = (calls: { path: string; body: unknown }[]) => calls.filter((call) => call.path === "/api/ai/assistant/stream");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("채팅창 발표자료 이스터 에그", () => {
  it("명령을 보내면 서버에 묻지 않고 대화에도 남기지 않은 채 첫 쪽을 연다", () => {
    const { calls } = stubFetch({});
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("  /CoreviaAIpjt ");

    const dialog = viewer();
    expect(dialog).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText(pageText(1))).toBeTruthy();
    expect((within(dialog as HTMLElement).getByRole("img") as HTMLImageElement).getAttribute("src")).toBe("/presentation/coreviaaipjt/slide-01.webp");
    expect(document.activeElement).toBe(dialog);
    expect(askCalls(calls)).toHaveLength(0);
    expect(input().value).toBe("");
    expect(within(panel()).queryByText(/coreviaaipjt/i)).toBeNull();
    expect(within(panel()).getByText(T.greeting)).toBeTruthy();
  });

  it("비슷하지만 다른 입력은 평소처럼 질문으로 보낸다", async () => {
    const { calls } = stubFetch({ "POST /api/ai/assistant/stream": () => sseOk("답입니다.") });
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt 보여줘");
    await within(panel()).findByText("답입니다.");
    expect(viewer()).toBeNull();
    expect(askCalls(calls).map((call) => (call.body as { question: string }).question)).toEqual(["/coreviaaipjt 보여줘"]);
  });

  it("화살표·Home·End로 넘기고 첫 쪽과 마지막 쪽에서 멈추며, 영상 쪽은 영상을 보인다", () => {
    stubFetch({});
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt");

    press("ArrowLeft");
    expect(screen.getByText(pageText(1))).toBeTruthy();
    press("ArrowRight");
    expect(screen.getByText(pageText(2))).toBeTruthy();
    press("End");
    expect(screen.getByText(pageText(27))).toBeTruthy();
    press("ArrowRight");
    expect(screen.getByText(pageText(27))).toBeTruthy();
    press("Home");
    expect(screen.getByText(pageText(1))).toBeTruthy();

    for (let page = 1; page < PRESENTATION_VIDEO_SLIDE; page += 1) fireEvent.click(screen.getByRole("button", { name: T.presentationNext }));
    expect(screen.getByText(pageText(PRESENTATION_VIDEO_SLIDE))).toBeTruthy();
    const video = screen.getByLabelText(T.presentationVideo) as HTMLVideoElement;
    expect(video.tagName).toBe("VIDEO");
    expect(video.getAttribute("src")).toBe("/presentation/coreviaaipjt/demo.mp4");
    expect(video.getAttribute("poster")).toBe("/presentation/coreviaaipjt/slide-24.webp");
    // 영상 위의 화살표·Home·End는 영상 탐색에 양보하고, PageDown만 쪽을 넘긴다
    for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) fireEvent.keyDown(video, { key });
    expect(screen.getByText(pageText(PRESENTATION_VIDEO_SLIDE))).toBeTruthy();
    video.focus();
    fireEvent.keyDown(video, { key: "PageDown" });
    expect(screen.getByText(pageText(PRESENTATION_VIDEO_SLIDE + 1))).toBeTruthy();
    // 초점을 가진 영상이 사라져도 초점이 창에 남아 계속 키로 넘길 수 있다
    expect(document.activeElement).toBe(viewer());
    press("ArrowLeft");
    expect(screen.getByText(pageText(PRESENTATION_VIDEO_SLIDE))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.presentationPrev }));
    expect(screen.getByText(pageText(PRESENTATION_VIDEO_SLIDE - 1))).toBeTruthy();
  });

  it("첫 쪽의 이전 버튼은 눌러도 그대로이고 초점을 잃지 않는다", () => {
    stubFetch({});
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt");
    const prev = screen.getByRole("button", { name: T.presentationPrev });
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    prev.focus();
    fireEvent.click(prev);
    expect(screen.getByText(pageText(1))).toBeTruthy();
    expect(document.activeElement).toBe(prev);
  });

  it("이미지를 불러오지 못하면 그 쪽에 안내를 보이고, 다른 쪽으로 넘기면 다시 이미지를 보인다", () => {
    stubFetch({});
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt");
    fireEvent.error(within(viewer() as HTMLElement).getByRole("img"));
    expect(screen.getByRole("alert").textContent).toBe(T.presentationLoadFailed);
    press("ArrowRight");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(within(viewer() as HTMLElement).getByRole("img")).toBeTruthy();
  });

  it("데모 모드에서도 같은 명령으로 열리고, 데모 답변을 만들지 않는다", () => {
    renderApp({ mode: "demo", route: "/", routes: [{ path: "*", element: <AssistantProvider><AssistantPanel /></AssistantProvider> }] });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt");
    expect(viewer()).toBeTruthy();
    expect(screen.getByText(pageText(1))).toBeTruthy();
    expect(within(panel()).getByText(T.greeting)).toBeTruthy();
    press("Escape");
    expect(viewer()).toBeNull();
  });

  it("Esc는 발표자료만 닫고 AI 패널은 그대로 두며, 입력칸으로 초점을 돌린다. 다시 열면 첫 쪽부터 보인다", async () => {
    stubFetch({});
    renderPanel();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    sendText("/coreviaaipjt");
    press("End");
    press("Escape");
    expect(viewer()).toBeNull();
    expect(panel()).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(input()));

    sendText("/coreviaaipjt");
    expect(screen.getByText(pageText(1))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.presentationClose }));
    expect(viewer()).toBeNull();
    expect(panel()).toBeTruthy();
  });
});
