// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { BOARD_POST_FILE_MAX } from "@/features/board/api/boardPostApi";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import type { ServerProjectDetail, ServerProjectMember } from "@/features/project/api/projectApi";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import BoardPage from "@/pages/project-detail/board";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** api 모드 게시글 첨부는 파일 id를 적지 않고, 데모처럼 파일을 고른 뒤 프로젝트 파일로 올린다(FR-DOC-04). */

const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: "itProject", methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["board", "file"], progress: 0, version: 0,
};
const ME: ServerProjectMember = { userId: 5, name: "홍길동", actor: "dev", actors: ["dev"], assignedTaskCount: 0 };

const Session = ({ children }: { children: ReactNode }) => {
  const { signInWithAccount, syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    signInWithAccount({ name: "홍길동", systemRole: "user", mustChangePassword: false, userId: 5, loginId: "hong.gd" });
    syncServerProjectDetail({ detail, phases: [], members: [ME] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const page = (items: unknown[]) => jsonOk({ items, nextCursor: null, hasNext: false });
const postDto = (overrides: Record<string, unknown> = {}) => ({
  id: 3, title: "기존 글", body: "본문", pinned: false, authorUserId: 5, fileIds: [21], version: 1, ...overrides,
});
const fileDto = () => ({ id: 21, originalName: "회의록.txt", contentType: "text/plain", sizeBytes: 6, uploaderId: 5, createdAt: "2026-12-09T00:00:00Z" });

const ROUTES = [{ path: "/projects/:projectId/board", element: <BoardPage /> }];
const renderBoard = (handlers: Parameters<typeof stubFetch>[0]) => {
  const stub = stubFetch({
    "GET /api/projects/77/posts": () => page([]),
    "GET /api/projects/77/members": () => page([{ userId: 5, name: "홍길동", actor: "DEVELOPER", actors: ["DEVELOPER"], assignedTaskCount: 0 }]),
    "GET /api/projects/77/files": () => page([fileDto()]),
    ...handlers,
  });
  const view = renderApp({ mode: "api", route: "/projects/77/board", routes: ROUTES, wrap: (tree) => <Session>{tree}</Session> });
  return { ...stub, ...view };
};

const textFile = (name: string) => new File(["내용"], name, { type: "text/plain" });
const openComposer = async () => {
  const [button] = await screen.findAllByRole("button", { name: BUTTON_TEXT.writePost });
  fireEvent.click(button);
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 게시글 첨부 (FR-DOC-04, SCRUM-131)", () => {
  it("파일 id 칸 대신 파일을 고르고, 저장하면 올린 파일 id로 글을 만든다", async () => {
    const { calls, unexpected } = renderBoard({
      "POST /api/projects/77/files": () => jsonOk(fileDto()),
      "POST /api/projects/77/posts": () => jsonOk(postDto({ title: "퇴근하고싶다", body: "퇴근", fileIds: [21], version: 0 })),
    });
    await openComposer();
    const picker = screen.getByLabelText(PROJECT_FILE_TEXT.uploadInput);
    expect(picker).toHaveProperty("type", "file");
    expect(screen.queryByRole("textbox", { name: TEXT.cheombuPail })).toBeNull();

    fireEvent.change(picker, { target: { files: [textFile("회의록.txt")] } });
    expect(await screen.findByText("회의록.txt")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /제목/ }), { target: { value: "퇴근하고싶다" } });
    fireEvent.change(screen.getByRole("textbox", { name: "내용" }), { target: { value: "퇴근" } });
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.save }));

    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.path === "/api/projects/77/posts")).toBe(true));
    const upload = calls.find((call) => call.method === "POST" && call.path === "/api/projects/77/files");
    const saved = calls.find((call) => call.method === "POST" && call.path === "/api/projects/77/posts");
    expect((upload?.body as FormData).get("file")).toBeInstanceOf(File);
    expect((upload?.body as FormData).get("file")).toMatchObject({ name: "회의록.txt" });
    expect(saved?.body).toMatchObject({ title: "퇴근하고싶다", body: "퇴근", pinned: false, fileIds: [21] });
    expect(unexpected).toEqual([]);
  });

  it("11개째는 올리지 않고, 이미 붙은 파일은 이름이 보인다", async () => {
    renderBoard({ "GET /api/projects/77/posts": () => page([postDto()]) });
    await openComposer();
    fireEvent.change(screen.getByLabelText(PROJECT_FILE_TEXT.uploadInput), {
      target: { files: Array.from({ length: BOARD_POST_FILE_MAX + 1 }, (_, index) => textFile(`자료${index}.txt`)) },
    });
    expect(await screen.findByText(formatLabel(TEXT.cheombuPaileunP1GaekkajiSeontaekhalSuIsseupnida, { p1: BOARD_POST_FILE_MAX }))).toBeTruthy();
    expect(screen.queryByText("자료0.txt")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.cancel }));

    fireEvent.click(await screen.findByRole("button", { name: BUTTON_TEXT.edit }));
    expect(await screen.findByText("회의록.txt")).toBeTruthy();
    expect(screen.queryByDisplayValue("21")).toBeNull();
  });
});
