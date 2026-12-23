// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import AssistantProvider from "@/features/assistant/components/AssistantProvider";
import AssistantPanel from "@/features/assistant/components/AssistantPanel";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/**
 * 챗봇이 제안한 개인 노트 저장 승인 카드(SCRUM-204).
 * 서버는 저장 제안(pendingAction)만 주고, 사용자가 승인해야 노트가 만들어진다.
 * 승인·거절은 POST /ai/assistant/actions/{actionId}/confirm·reject.
 */
const ACTION_ID = "3f2c9a1e-8b4d-4c6a-9e1f-0a7d5b2c8e41";
const CONFIRM = `POST /api/ai/assistant/actions/${ACTION_ID}/confirm`;
const REJECT = `POST /api/ai/assistant/actions/${ACTION_ID}/reject`;
const proposal = { actionId: ACTION_ID, type: "SAVE_NOTE", title: "권한 회수 후 첫 검색 제안" };

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
};

const renderPanel = () =>
  renderApp({
    mode: "api",
    route: "/",
    routes: [
      {
        path: "*",
        element: (
          <AssistantProvider>
            <AssistantPanel />
            <LocationProbe />
          </AssistantProvider>
        ),
      },
    ],
  });

/** 서버 SSE 응답 흉내. pendingAction이 저장 제안이다 */
const sseWithAction = (pendingAction: unknown, answer = "노트 초안을 제안했어요.") =>
  new Response(
    [
      'event: start\ndata: {"requestId":"r1","sessionId":1,"userMessageId":2}\n\n',
      `event: delta\ndata: ${JSON.stringify({ text: answer })}\n\n`,
      `event: result\ndata: ${JSON.stringify({ outcome: "NEEDS_CONFIRMATION", answer, aiGenerated: true, intent: "NOTE_DRAFT", sources: [], pendingAction })}\n\n`,
      'event: done\ndata: {"requestId":"r1","sessionId":1}\n\n',
    ].join(""),
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );

const panel = () => screen.getByRole("complementary", { name: T.panelTitle });
const openWithShortcut = () => fireEvent.keyDown(window, { key: "k", ctrlKey: true });
const location = () => screen.getByTestId("location").textContent;
const askText = (text: string) => {
  fireEvent.change(within(panel()).getByLabelText(T.placeholder), { target: { value: text } });
  fireEvent.click(within(panel()).getByRole("button", { name: T.send }));
};
/** 질문을 보내고 저장 제안 승인 카드가 뜰 때까지 기다린다(stubFetch는 먼저 정해 둔다) */
const askForProposal = async () => {
  renderPanel();
  openWithShortcut();
  askText("노트 초안으로 정리해 줘");
  return within(panel()).findByRole("group", { name: T.actionTitle });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("챗봇이 제안한 노트 저장 승인 카드", () => {
  it("저장 제안이 있으면 카드를 보이고, 누르기 전에는 아무것도 보내지 않는다. 저장을 누르면 승인해 노트 열기로 바뀐다", async () => {
    const { calls } = stubFetch({
      "POST /api/ai/assistant/stream": () => sseWithAction(proposal),
      [CONFIRM]: () => jsonOk({ noteId: 9 }),
    });
    const card = await askForProposal();
    expect(within(card).getByText(formatLabel(T.actionQuestion, { title: proposal.title }))).toBeTruthy();
    expect(calls.filter((call) => call.path.includes("/actions/"))).toHaveLength(0);
    fireEvent.click(within(card).getByRole("button", { name: T.actionConfirm }));
    expect(await within(card).findByText(T.actionDone)).toBeTruthy();
    expect(calls.filter((call) => call.path === `/api/ai/assistant/actions/${ACTION_ID}/confirm`)).toHaveLength(1);
    expect(within(card).queryByRole("button", { name: T.actionConfirm })).toBeNull();
    expect(within(card).queryByRole("button", { name: T.actionReject })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: T.openSaved }));
    expect(location()).toBe("/notes?note=9");
  });

  it("저장 안 함을 누르면 거절만 보내고 노트는 만들지 않는다", async () => {
    const { calls } = stubFetch({
      "POST /api/ai/assistant/stream": () => sseWithAction(proposal),
      [REJECT]: () => jsonOk({ noteId: null }),
    });
    const card = await askForProposal();
    fireEvent.click(within(card).getByRole("button", { name: T.actionReject }));
    expect(await within(card).findByText(T.actionRejected)).toBeTruthy();
    expect(calls.filter((call) => call.path.endsWith("/reject"))).toHaveLength(1);
    expect(calls.filter((call) => call.path.endsWith("/confirm"))).toHaveLength(0);
    expect(within(card).queryByRole("button", { name: T.openSaved })).toBeNull();
  });

  it("시간이 지났거나 이미 처리된 제안(404)이면 만료 안내만 보이고 버튼은 사라진다", async () => {
    stubFetch({
      "POST /api/ai/assistant/stream": () => sseWithAction(proposal),
      [CONFIRM]: () => jsonFail(404, "제안을 찾을 수 없습니다"),
    });
    const card = await askForProposal();
    fireEvent.click(within(card).getByRole("button", { name: T.actionConfirm }));
    expect(await within(card).findByText(T.actionExpired)).toBeTruthy();
    expect(within(card).queryByRole("button", { name: T.actionConfirm })).toBeNull();
    expect(within(card).queryByRole("button", { name: T.actionReject })).toBeNull();
  });

  it("서버 오류면 실패 안내와 함께 버튼이 남아 다시 누를 수 있다", async () => {
    let attempt = 0;
    const { calls } = stubFetch({
      "POST /api/ai/assistant/stream": () => sseWithAction(proposal),
      [CONFIRM]: () => {
        attempt += 1;
        return attempt === 1 ? jsonFail(500, "서버 오류") : jsonOk({ noteId: 12 });
      },
    });
    const card = await askForProposal();
    fireEvent.click(within(card).getByRole("button", { name: T.actionConfirm }));
    expect(await within(card).findByText(T.actionFailed)).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: T.actionConfirm }));
    expect(await within(card).findByText(T.actionDone)).toBeTruthy();
    expect(calls.filter((call) => call.path.endsWith("/confirm"))).toHaveLength(2);
    fireEvent.click(within(card).getByRole("button", { name: T.openSaved }));
    expect(location()).toBe("/notes?note=12");
  });

  it("처리하는 동안에는 두 버튼이 꺼지고, 두 번 눌러도 승인은 한 번만 간다", async () => {
    let release: (response: Response) => void = () => undefined;
    const { calls } = stubFetch({
      "POST /api/ai/assistant/stream": () => sseWithAction(proposal),
      [CONFIRM]: () => new Promise<Response>((resolve) => (release = resolve)),
    });
    const card = await askForProposal();
    const confirm = within(card).getByRole("button", { name: T.actionConfirm });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    const working = await within(card).findByRole("button", { name: T.actionWorking });
    expect((working as HTMLButtonElement).disabled).toBe(true);
    expect((within(card).getByRole("button", { name: T.actionReject }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(calls.filter((call) => call.path.endsWith("/confirm"))).toHaveLength(1));
    await act(async () => release(jsonOk({ noteId: 9 })));
    expect(await within(card).findByText(T.actionDone)).toBeTruthy();
    expect(calls.filter((call) => call.path.endsWith("/confirm"))).toHaveLength(1);
  });

  it.each([
    { name: "번호가 UUID 모양이 아니다", pendingAction: { ...proposal, actionId: "../etc/passwd" } },
    { name: "종류가 개인 노트 저장이 아니다", pendingAction: { ...proposal, type: "SAVE_PROJECT_NOTE" } },
    { name: "제목이 비어 있다", pendingAction: { ...proposal, title: "   " } },
    { name: "제안이 없다", pendingAction: null },
  ])("저장 제안이 어긋나면($name) 승인 카드를 만들지 않는다", async ({ pendingAction }) => {
    const { calls } = stubFetch({ "POST /api/ai/assistant/stream": () => sseWithAction(pendingAction) });
    renderPanel();
    openWithShortcut();
    askText("노트 초안으로 정리해 줘");
    expect(await within(panel()).findByText(T.aiGenerated)).toBeTruthy();
    expect(within(panel()).queryByRole("group", { name: T.actionTitle })).toBeNull();
    expect(calls.filter((call) => call.path.includes("/actions/"))).toHaveLength(0);
  });
});