// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import MeetingsPage from "@/pages/project-detail/meetings";
import { useDemoStore } from "@/stores/DemoStore";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import { apiRequest } from "@/shared/api/client";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/**
 * 회의록 탭(SCRUM-191: 회의록은 노트로 작성). 프로젝트에 공유된 노트 중 '회의록' 태그 노트만 보이고,
 * 고른 노트 본문을 읽기 전용으로 보인다. 회의록 API(/meetings)는 부르지 않는다.
 */
const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: 2, methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["meeting", "note"], progress: 0, version: 0,
};

const SeedServerProject = ({ children }: { children: ReactNode }) => {
  const { syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    syncServerProjectDetail({ detail, phases: [], members: [] });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const summary = (id: number, title: string, updatedAt: string, tags: string[] = ["MEETING"]) => ({ id, folderId: 3, title, updatedAt, tags });
const noteDto = (id: number, title: string, content: string, overrides: Record<string, unknown> = {}) => ({
  id, folderId: 3, title, content, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-18T05:00:00Z", tags: ["MEETING"], readOnly: false, ...overrides,
});

const LIST = [
  summary(1, "1차 킥오프", "2026-12-10T01:00:00Z"),
  summary(2, "업무일지 12/18", "2026-12-19T01:00:00Z", ["WORKLOG"]),
  // KST 12/18 23:30 → 목록 날짜는 12/18(금)
  summary(3, "2차 스프린트 회의", "2026-12-18T14:30:00Z"),
  summary(4, "태그 없는 메모", "2026-12-20T01:00:00Z", []),
];

const Where = () => {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
};
const ROUTES = [
  { path: "/projects/:projectId/meetings", element: <MeetingsPage /> },
  { path: "/notes", element: <Where /> },
];
/** 서버 ProjectNoteFolderInitializer가 만드는 기본 폴더(루트 아래 업무일지·회의록·주간보고서) */
const FOLDERS = [
  { id: 10, parentId: null, name: "서버 프로젝트", sortOrder: 0, defaultFolder: true },
  { id: 11, parentId: 10, name: "업무일지", sortOrder: 1, defaultFolder: true },
  { id: 12, parentId: 10, name: "회의록", sortOrder: 2, defaultFolder: true },
  { id: 13, parentId: 10, name: "주간보고서", sortOrder: 3, defaultFolder: true },
];
const openCreate = async () => {
  fireEvent.click(await screen.findByRole("button", { name: MEETING_TEXT.newMeeting }));
  return screen.getByRole("dialog", { name: MEETING_TEXT.newMeeting });
};
const submitTitle = (dialog: HTMLElement, value: string) => {
  fireEvent.change(within(dialog).getByLabelText(MEETING_TEXT.titleLabel), { target: { value } });
  fireEvent.click(within(dialog).getByRole("button", { name: MEETING_TEXT.create }));
};
const renderServerWith = (handlers: Parameters<typeof stubFetch>[0]) => {
  const stub = stubFetch(handlers);
  const view = renderApp({ mode: "api", route: "/projects/77/meetings", routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });
  return { ...stub, ...view };
};
const listOf = () => screen.getByRole("complementary");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api 모드 회의록 탭", () => {
  it("회의록 태그 노트만 최근 수정순으로 보이고, 가장 최근 회의록 본문을 Markdown으로 연다", async () => {
    const { calls } = renderServerWith({
      "GET /api/projects/77/project-notes": () => jsonOk(LIST),
      "GET /api/me/notes/3": () => jsonOk(noteDto(3, "2차 스프린트 회의", "## 결정사항\n\n1. 배포일 확정\n\n<b>굵게</b>")),
    });
    const article = await screen.findByRole("article", { name: "2차 스프린트 회의" });
    const items = within(listOf()).getAllByRole("button");
    expect(items.map((item) => item.textContent)).toEqual(["2차 스프린트 회의2026.12.18 (금) 수정", "1차 킥오프2026.12.10 (목) 수정"]);
    expect(items[0].getAttribute("aria-pressed")).toBe("true");
    expect(within(listOf()).getByText("회의록 2개")).toBeTruthy();
    expect(screen.queryByText("업무일지 12/18")).toBeNull();
    expect(screen.queryByText("태그 없는 메모")).toBeNull();
    expect(within(article).getByRole("heading", { name: "결정사항" })).toBeTruthy();
    // HTML은 태그로 그리지 않고 글자로 보인다
    expect(article.querySelector("b")).toBeNull();
    expect(within(article).getByRole("link", { name: MEETING_TEXT.openInNotes }).getAttribute("href")).toBe("/notes?note=3");
    expect(calls.some((call) => call.path.includes("/meetings"))).toBe(false);
    // 화면에서 뺀 기능
    expect(screen.queryByRole("button", { name: /KB에 저장/ })).toBeNull();
  });

  it("다른 회의록을 누르면 그 본문을 불러오고, 다른 멤버가 쓴 회의록은 노트에서 열기 대신 읽기 전용 안내를 보인다", async () => {
    renderServerWith({
      "GET /api/projects/77/project-notes": () => jsonOk(LIST),
      "GET /api/me/notes/3": () => jsonOk(noteDto(3, "2차 스프린트 회의", "본문")),
      "GET /api/me/notes/1": () => jsonOk(noteDto(1, "1차 킥오프", "킥오프 본문", { readOnly: true })),
    });
    await screen.findByRole("article", { name: "2차 스프린트 회의" });
    fireEvent.click(within(listOf()).getByRole("button", { name: /1차 킥오프/ }));
    const article = await screen.findByRole("article", { name: "1차 킥오프" });
    expect(within(article).getByText("킥오프 본문")).toBeTruthy();
    expect(within(article).getByText(MEETING_TEXT.readOnlyNote)).toBeTruthy();
    expect(within(article).queryByRole("link", { name: MEETING_TEXT.openInNotes })).toBeNull();
  });

  it("제목 검색으로 목록을 거르고, 맞는 것이 없으면 안내하며 오른쪽을 비운다", async () => {
    renderServerWith({
      "GET /api/projects/77/project-notes": () => jsonOk(LIST),
      "GET /api/me/notes/3": () => jsonOk(noteDto(3, "2차 스프린트 회의", "본문")),
    });
    await screen.findByRole("article", { name: "2차 스프린트 회의" });
    const search = screen.getByRole("searchbox", { name: MEETING_TEXT.searchLabel });
    fireEvent.change(search, { target: { value: "  킥오프 " } });
    expect(within(listOf()).getAllByRole("button").map((item) => item.textContent)).toEqual(["1차 킥오프2026.12.10 (목) 수정"]);
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByText(MEETING_TEXT.select)).toBeTruthy();
    fireEvent.change(search, { target: { value: "없는 제목" } });
    expect(screen.getByText(MEETING_TEXT.emptySearch)).toBeTruthy();
    expect(within(listOf()).getByText("회의록 0개")).toBeTruthy();
  });

  it("회의록 태그 노트가 없으면 만드는 방법을 안내하고 본문을 부르지 않는다", async () => {
    const { calls } = renderServerWith({ "GET /api/projects/77/project-notes": () => jsonOk([summary(2, "업무일지", "2026-12-19T01:00:00Z", ["WORKLOG"])]) });
    expect(await screen.findByText(MEETING_TEXT.empty)).toBeTruthy();
    expect(screen.getByText(MEETING_TEXT.emptyHint)).toBeTruthy();
    expect(screen.getByRole("button", { name: MEETING_TEXT.newMeeting })).toBeTruthy();
    expect(calls.some((call) => call.path.startsWith("/api/me/notes/"))).toBe(false);
  });

  it("목록을 못 받으면 오류와 다시 시도를 보이고, 다시 시도하면 목록을 보인다", async () => {
    let fail = true;
    renderServerWith({
      "GET /api/projects/77/project-notes": () => (fail ? jsonFail(500, "오류") : jsonOk(LIST)),
      "GET /api/me/notes/3": () => jsonOk(noteDto(3, "2차 스프린트 회의", "본문")),
    });
    expect(await screen.findByText(MEETING_TEXT.loadFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: MEETING_TEXT.retry }));
    expect(await screen.findByRole("article", { name: "2차 스프린트 회의" })).toBeTruthy();
  });

  it("노트 기능이 꺼진 프로젝트(404)는 다시 시도 없이 사용할 수 없다고 안내한다", async () => {
    renderServerWith({ "GET /api/projects/77/project-notes": () => jsonFail(404, "없음") });
    expect(await screen.findByText(MEETING_TEXT.unavailable)).toBeTruthy();
    expect(screen.queryByRole("button", { name: MEETING_TEXT.newMeeting })).toBeNull();
    expect(screen.queryByRole("button", { name: MEETING_TEXT.retry })).toBeNull();
  });

  it("본문만 못 받으면 오른쪽에 오류를 보이고, 다시 시도하면 본문을 보인다. 본문이 비면 안내한다", async () => {
    let fail = true;
    renderServerWith({
      "GET /api/projects/77/project-notes": () => jsonOk(LIST),
      "GET /api/me/notes/3": () => (fail ? jsonFail(500, "오류") : jsonOk(noteDto(3, "  ", ""))),
    });
    expect(await screen.findByText(MEETING_TEXT.detailFailed)).toBeTruthy();
    expect(within(listOf()).getAllByRole("button").length).toBe(2);
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: MEETING_TEXT.retry }));
    const article = await screen.findByRole("article", { name: MEETING_TEXT.untitled });
    expect(within(article).getByText(MEETING_TEXT.emptyBody)).toBeTruthy();
  });
});

describe("api 모드 새 회의록", () => {
  const base = {
    "GET /api/projects/77/project-notes": () => jsonOk([]),
    "GET /api/projects/77/note-folders": () => jsonOk(FOLDERS),
  };

  it("제목을 넣으면 프로젝트 '회의록' 폴더에 회의록 태그 노트를 만들고 노트 편집기 주소로 간다", async () => {
    const { calls } = renderServerWith({ ...base, "POST /api/projects/77/project-notes": () => jsonOk(55) });
    submitTitle(await openCreate(), "  2차 스프린트 회의  ");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/notes?note=55"));
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toMatchObject({ folderId: 12, title: "2차 스프린트 회의", content: "", tag: "MEETING" });
    expect(typeof (posts[0].body as { requestId: unknown }).requestId).toBe("string");
  });

  it("빈 제목(공백만)은 막고 서버를 부르지 않는다", async () => {
    const { calls } = renderServerWith(base);
    const dialog = await openCreate();
    submitTitle(dialog, "   ");
    expect(within(dialog).getByRole("alert").textContent).toBe(MEETING_TEXT.titleRequired);
    expect(calls.some((call) => call.method === "POST" || call.path.includes("note-folders"))).toBe(false);
  });

  it("'회의록' 폴더가 없으면(이름 바꿈·삭제) 만들지 않고 안내한다", async () => {
    const { calls } = renderServerWith({ ...base, "GET /api/projects/77/note-folders": () => jsonOk(FOLDERS.filter((folder) => folder.name !== "회의록")) });
    const dialog = await openCreate();
    submitTitle(dialog, "회의");
    expect((await within(dialog).findByRole("alert")).textContent).toBe(MEETING_TEXT.folderMissing);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it.each([
    [403, "FORBIDDEN", MEETING_TEXT.createForbidden],
    [404, "PROJECT_NOT_FOUND", MEETING_TEXT.createForbidden],
    [404, "NOTE_FOLDER_NOT_FOUND", MEETING_TEXT.folderMissing],
  ])("만들기가 %i %s로 실패하면 맞는 안내를 보이고 창은 열린 채로 둔다", async (status, code, message) => {
    renderServerWith({ ...base, "POST /api/projects/77/project-notes": () => new Response(JSON.stringify({ success: false, response: null, error: { code, message: "서버 문구", status } }), { status }) });
    const dialog = await openCreate();
    submitTitle(dialog, "회의");
    expect((await within(dialog).findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByTestId("where")).toBeNull();
  });

  it("응답 전에 두 번 눌러도 한 번만 만들고, 실패 후 같은 제목으로 다시 보내면 같은 요청 ID를 쓴다", async () => {
    let fail = true;
    const { calls } = renderServerWith({ ...base, "POST /api/projects/77/project-notes": () => (fail ? jsonFail(500, "오류") : jsonOk(56)) });
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByLabelText(MEETING_TEXT.titleLabel), { target: { value: "회의" } });
    const form = dialog.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await within(dialog).findByRole("alert");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    fail = false;
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/notes?note=56"));
    const ids = calls.filter((call) => call.method === "POST").map((call) => (call.body as { requestId: string }).requestId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });
});

describe("데모 모드 회의록 탭 (api 화면 + 데모 API)", () => {
  it("데모 프로젝트 p1의 회의록 태그 노트만 보이고 서버를 부르지 않는다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/meetings", routes: ROUTES });
    const article = await screen.findByRole("article", { name: "권한 체계 회의 메모" });
    expect(within(article).getByRole("heading", { name: "권한 체계 설계 회의 (12/29)" })).toBeTruthy();
    await waitFor(() => expect(within(listOf()).getAllByRole("button").length).toBe(1));
    expect(screen.queryByText("업무포털 요구사항 정리")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("새 회의록을 만들면 데모 프로젝트 회의록 폴더에 회의록 태그 노트가 생기고 노트 편집기 주소로 간다", async () => {
    const { fetchMock } = stubFetch({});
    renderApp({ mode: "demo", route: "/projects/p1/meetings", routes: ROUTES });
    submitTitle(await openCreate(), "데모 회의");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toMatch(/^\/notes\?note=\d+$/));
    const noteId = Number(new URLSearchParams(screen.getByTestId("where").textContent?.split("?")[1]).get("note"));
    const listed = await apiRequest<{ id: number; folderId: number; title: string; tags: string[] }[]>({ path: `/projects/${toDemoNumber("project", "p1")}/project-notes` });
    expect(listed.ok && listed.data.find((note) => note.id === noteId)).toMatchObject({ title: "데모 회의", tags: ["MEETING"], folderId: toDemoNumber("noteFolder", "nf-project-p1-meeting") });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
