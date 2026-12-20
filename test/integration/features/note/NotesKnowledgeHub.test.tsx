// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import NotesPage from "@/pages/notes/page";
import { HUB_TEXT } from "@/features/knowledge/i18n/serverHub";
import { NOTE_HUB_TEXT as H, NOTE_SECTION_TEXT as S, NOTE_TEMPLATE_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { formatLabel } from "@/shared/i18n/store";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { useLocation } from "react-router-dom";
import { apiRequest } from "@/shared/api/client";

/**
 * 노트에 합친 지식 허브(SCRUM-195, FR-KB-05): 왼쪽 패널 구역, 등록 신청·상태, 지식허브 관리, AI 도우미 카드로 문서 열기.
 * 데모는 데모 API, api 모드는 서버 응답 흉내(stubFetch)로 확인한다.
 */

const routes = [{ path: "/notes", element: <NotesPage /> }];
/** 지금 주소의 쿼리를 보여 준다 */
const LocationProbe = () => <output data-testid="location">{useLocation().search}</output>;
const noteNo = (id: string) => toDemoNumber("note", id);
const title = () => screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement;
/** 편집 영역(왼쪽 패널의 상태 표시와 구분) */
const main = () => screen.getByRole("region", { name: NOTE_TEXT.panelTitle });

const renderDemo = async (noteId = "nt-project-1") => {
  renderApp({ mode: "demo", route: `/notes?note=${noteNo(noteId)}`, routes });
  await screen.findByLabelText(NOTE_TEXT.titleLabel);
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("지식 허브 (데모)", () => {
  it("전사 공용에 회사 문서와 공개 문서가 보이고, 열면 읽기 전용으로 보며 닫을 수 있다", async () => {
    await renderDemo();
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: "출장·경비 정산 기준" }));
    expect(await screen.findByRole("heading", { level: 2, name: "출장·경비 정산 기준" })).toBeTruthy();
    expect(screen.queryByLabelText(NOTE_TEXT.titleLabel)).toBeNull();
    expect(screen.getByText(/숙박비 상한을 넘으면/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: S.close }));
    expect(await screen.findByLabelText(NOTE_TEXT.titleLabel)).toBeTruthy();
  });

  it("부서 문서는 전사 공용 안에서 부서 폴더(접힌 채)로 묶이고, 펼치면 부서명을 뺀 제목으로 보인다", async () => {
    await renderDemo();
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    const departments = ["DX기획팀", "DX개발팀", "DX품질팀", "시스템운영팀", "설비기술팀", "품질경영팀", "경영지원팀", "인사팀"];
    for (const department of departments) {
      const folder = await within(nav).findByRole("button", { name: formatLabel(S.toggle, { name: department }) });
      expect(folder.getAttribute("aria-expanded")).toBe("false");
    }
    expect(within(nav).queryByRole("button", { name: "코드 리뷰 가이드" })).toBeNull();
    expect(within(nav).queryByRole("button", { name: /^\[/ })).toBeNull();

    fireEvent.click(within(nav).getByRole("button", { name: formatLabel(S.toggle, { name: "DX개발팀" }) }));
    expect(within(nav).getByRole("button", { name: formatLabel(S.toggle, { name: "DX개발팀" }) }).getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(within(nav).getByRole("button", { name: "코드 리뷰 가이드" }));
    expect(await screen.findByRole("heading", { level: 2, name: "[DX개발팀] 코드 리뷰 가이드" })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "코드 리뷰 가이드" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("button", { name: "코드 리뷰 가이드" }).className).toContain("bg-surface-selected");

    fireEvent.click(within(nav).getByRole("button", { name: formatLabel(S.toggle, { name: "DX개발팀" }) }));
    expect(within(nav).queryByRole("button", { name: "코드 리뷰 가이드" })).toBeNull();
  });

  it("AI 도우미 카드(?company=)로 부서 문서를 열면 그 부서 폴더를 펼친다", async () => {
    await renderDemo();
    const companies = await apiRequest<{ id: number; title: string }[]>({ path: "/knowledge-hub/company-notes" });
    const card = companies.ok === true ? companies.data.find((note) => note.title === "[경영지원팀] 법인카드 사용 기준") : undefined;
    if (!card) throw new Error("데모 부서 문서가 없다");
    cleanup();
    renderApp({ mode: "demo", route: `/notes?company=${card.id}`, routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    await waitFor(() => expect(within(nav).getByRole("button", { name: formatLabel(S.toggle, { name: "경영지원팀" }) }).getAttribute("aria-expanded")).toBe("true"));
    expect(within(nav).getByRole("button", { name: "법인카드 사용 기준" }).getAttribute("aria-current")).toBe("page");
  });

  it("내 노트의 공개 문서는 버전 이력과 원본 노트 열기를 보인다", async () => {
    await renderDemo();
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: "AI 리스크 지표 아이디어" }));
    expect(await screen.findByText(S.versionHistory)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: S.openOriginal }));
    await waitFor(() => expect(title().value).toBe("AI 리스크 지표 아이디어"));
  });

  it("요청한 적 없는 노트는 확인 후 등록을 신청하고, 승인 대기로 바뀐다", async () => {
    await renderDemo("nt-project-1");
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(H.request) }));
    const confirm = screen.getByRole("dialog", { name: H.requestTitle });
    // 분류·공개 범위·대상 부서는 서버 API에 없어 묻지 않는다
    expect(within(confirm).queryByRole("combobox")).toBeNull();
    fireEvent.click(within(confirm).getByRole("button", { name: H.requestConfirm }));
    expect(await screen.findByText(H.requested)).toBeTruthy();
    expect(within(main()).getByText(H.statusPending)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(H.request) })).toBeNull();
  });

  it("반려된 노트는 사유와 다시 요청을, 공개 후 고친 노트는 재승인 대기 안내를 보인다", async () => {
    await renderDemo("nt-mentor-1");
    expect(await screen.findByText(H.rejectedBanner)).toBeTruthy();
    expect(screen.getByText(/공유할 내용만 남기고/)).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(H.requestAgain) })).toBeTruthy();
    cleanup();
    await renderDemo("nt-api-1");
    expect(await screen.findByText(H.changedBanner)).toBeTruthy();
    expect(screen.getAllByText(H.statusChanged).length).toBeGreaterThan(0);
  });

  it("노트 화면에는 AI 질문·요약 버튼이 없다(모든 화면의 AI 도우미로 옮김, SCRUM-203)", async () => {
    await renderDemo();
    expect(screen.queryByRole("button", { name: /AI 질문|AI 요약/ })).toBeNull();
  });

  it("주소의 ?entry=로 지식 허브 문서를 열고, 연 뒤 주소에서 지운다(AI 도우미 카드)", async () => {
    await renderDemo();
    const entries = await apiRequest<{ items: { registrationId: number; title: string }[] }>({ path: "/knowledge-hub/entries?size=100" });
    if (entries.ok !== true || !entries.data.items[0]) throw new Error("데모 지식 허브 문서가 없다");
    const entry = entries.data.items[0];
    cleanup();
    renderApp({ mode: "demo", route: `/notes?entry=${entry.registrationId}`, routes: [{ path: "/notes", element: <><NotesPage /><LocationProbe /></> }] });
    expect(await screen.findByRole("heading", { level: 2, name: entry.title })).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe(""));
  });

  it("데모에서 프로젝트 구역을 펼쳐도 개인 노트 주소는 바뀌지 않는다", async () => {
    renderApp({ mode: "demo", route: "/notes?project=1", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    const projects = within(nav).getByRole("button", { name: S.projects });
    expect(projects.getAttribute("aria-expanded")).toBe("true");
    expect(within(nav).queryByText(S.projectNotesPending)).toBeNull();
    expect(screen.getByLabelText(NOTE_TEXT.titleLabel)).toBeTruthy();
  });

  it("템플릿 구역에서 템플릿을 고르면 노트 자리(새 노트 탭)에 양식과 저장 위치·작성 버튼이 뜬다", async () => {
    await renderDemo();
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(within(nav).getByRole("button", { name: S.templates }));
    fireEvent.click(await within(nav).findByRole("button", { name: "빈 노트" }));
    expect(screen.getByRole("region", { name: formatLabel(NOTE_TEMPLATE_TEXT.previewOf, { name: "빈 노트" }) })).toBeTruthy();
    expect(screen.getByLabelText(NOTE_TEMPLATE_TEXT.saveLocation)).toBeTruthy();
    expect(screen.getByRole("button", { name: NOTE_TEMPLATE_TEXT.createNote })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "빈 노트" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("tab", { name: NOTE_TEMPLATE_TEXT.newNoteTab }).getAttribute("aria-selected")).toBe("true");
  });
});

/* ----- api 모드 ----- */

const folderDtos = [{ id: 1, parentId: null, name: "수신함", sortOrder: 0, defaultFolder: true }];
const noteDto = { id: 101, folderId: 1, title: "주간 회의", content: "# 안건\n\n- 일정 공유", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-02T00:00:00Z", readOnly: false };
const registration = (patch: object) => ({ id: 7, noteId: 101, requesterUserId: 5, status: "PENDING", approvedVersionId: null, changedAfterApproval: false, rejectReason: null, reviewedByUserId: null, reviewedAt: null, ...patch });
const apiHandlers = (overrides: Parameters<typeof stubFetch>[0] = {}) =>
  stubFetch({
    "GET /api/me/note-folders": () => jsonOk(folderDtos),
    "GET /api/me/notes": () => jsonOk({ items: [{ id: 101, folderId: 1, title: "주간 회의", updatedAt: "2026-12-02T00:00:00Z" }], nextCursor: null, hasNext: false }),
    "GET /api/me/notes/101": () => jsonOk(noteDto),
    "GET /api/me/notes/101/links": () => jsonOk([]),
    "GET /api/me/calendar": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    "GET /api/me/events": () => jsonOk({ items: [], page: 0, size: 100, hasNext: false }),
    "GET /api/projects": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
    "GET /api/knowledge-hub/entries": () => jsonOk({ items: [{ registrationId: 3, noteId: 55, versionId: 9, versionNo: 2, title: "배포 체크리스트", content: "- 태그 확인" }], nextCursor: null, hasNext: false }),
    "GET /api/knowledge-hub/company-notes": () => jsonOk([]),
    "GET /api/me/knowledge-hub/registrations": () => jsonOk([]),
    ...overrides,
  });
const hubAdminAuth = { account: { userId: 5, loginId: "hub", name: "허브 관리자", systemRole: "user" as const, mustChangePassword: false, additionalRoles: ["KNOWLEDGE_HUB_ADMIN"] } };

describe("지식 허브 (api 모드)", () => {
  it("프로젝트 노트 API에서 프로젝트 폴더와 기본 세 분류, 해당 노트를 표시한다", async () => {
    const { calls, unexpected } = apiHandlers({
      "GET /api/projects": () => jsonOk({
        items: [
          { id: 77, code: "NOTE-77", name: "노트 프로젝트", status: "IN_PROGRESS", templateId: 2, methodology: "WATERFALL", visibility: "COMPANY", departments: [], pms: [{ id: 5, name: "PM" }], startDate: null, endDate: null, createdAt: "2026-12-01T00:00:00Z" },
          { id: 78, code: "NO-NOTE-78", name: "노트 기능 없는 프로젝트", status: "IN_PROGRESS", templateId: 2, methodology: "WATERFALL", visibility: "COMPANY", departments: [], pms: [{ id: 5, name: "PM" }], startDate: null, endDate: null, createdAt: "2026-12-01T00:00:00Z" },
        ],
        nextCursor: null,
        hasNext: false,
      }),
      "GET /api/projects/77": () => jsonOk({ features: ["NOTE"] }),
      "GET /api/projects/78": () => jsonOk({ features: ["WBS"] }),
      "GET /api/projects/77/note-folders": () => jsonOk([
        { id: 10, parentId: null, name: "노트 프로젝트", sortOrder: 0, defaultFolder: true },
        { id: 11, parentId: 10, name: "업무일지", sortOrder: 0, defaultFolder: true },
        { id: 12, parentId: 10, name: "회의록", sortOrder: 1, defaultFolder: true },
        { id: 13, parentId: 10, name: "주간보고서", sortOrder: 2, defaultFolder: true },
      ]),
      "GET /api/projects/77/project-notes": () => jsonOk([
        { id: 101, folderId: 11, title: "프로젝트 업무일지", updatedAt: "2026-12-06T00:00:00Z", authorName: "개발자" },
      ]),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    const project = await within(nav).findByRole("button", { name: formatLabel(S.toggle, { name: "노트 프로젝트" }) });
    expect(within(nav).queryByRole("button", { name: formatLabel(S.toggle, { name: "노트 기능 없는 프로젝트" }) })).toBeNull();
    fireEvent.click(project);
    expect(await within(nav).findByText("업무일지")).toBeTruthy();
    expect(within(nav).getByText("회의록")).toBeTruthy();
    expect(within(nav).getByText("주간보고서")).toBeTruthy();
    expect(within(nav).getByText("프로젝트 업무일지")).toBeTruthy();
    expect(calls.some((call) => call.path === "/api/projects/77/note-folders")).toBe(true);
    expect(calls.some((call) => call.path === "/api/projects/77/project-notes")).toBe(true);
    expect(unexpected).toEqual([]);
  });

  it("프로젝트 노트 폴더 이름을 바꾸고 비어 있는 폴더를 삭제한다", async () => {
    let folders = [
      { id: 10, parentId: null, name: "노트 프로젝트", sortOrder: 0, defaultFolder: true },
      { id: 11, parentId: 10, name: "업무일지", sortOrder: 0, defaultFolder: true },
    ];
    const { calls, unexpected } = apiHandlers({
      "GET /api/projects": () => jsonOk({
        items: [{ id: 77, code: "NOTE-77", name: "노트 프로젝트", status: "IN_PROGRESS", templateId: 2, methodology: "WATERFALL", visibility: "COMPANY", departments: [], pms: [{ id: 5, name: "PM" }], startDate: null, endDate: null, createdAt: "2026-12-01T00:00:00Z" }],
        nextCursor: null,
        hasNext: false,
      }),
      "GET /api/projects/77": () => jsonOk({ features: ["NOTE"] }),
      "GET /api/projects/77/note-folders": () => jsonOk(folders),
      "GET /api/projects/77/project-notes": () => jsonOk([]),
      "PATCH /api/projects/77/note-folders/11": ({ body }) => {
        folders = folders.map((folder) => folder.id === 11 ? { ...folder, name: (body as { name: string }).name } : folder);
        return jsonOk(folders[1]);
      },
      "DELETE /api/projects/77/note-folders/11": () => {
        folders = folders.filter((folder) => folder.id !== 11);
        return jsonOk(null);
      },
    });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: formatLabel(S.toggle, { name: "노트 프로젝트" }) }));
    await within(nav).findByText("업무일지");

    fireEvent.click(within(nav).getByRole("button", { name: NOTE_TEXT.rename }));
    const renameDialog = screen.getByRole("dialog", { name: NOTE_TEXT.dialogRenameFolder });
    fireEvent.change(within(renameDialog).getByLabelText(NOTE_TEXT.folderName), { target: { value: "  주간 회의  " } });
    fireEvent.click(within(renameDialog).getByRole("button", { name: NOTE_TEXT.save }));
    expect(await within(nav).findByText("주간 회의")).toBeTruthy();
    expect(calls.some((call) => call.method === "PATCH" && call.path === "/api/projects/77/note-folders/11" && (call.body as { name: string }).name === "주간 회의")).toBe(true);

    fireEvent.click(within(nav).getByRole("button", { name: NOTE_TEXT.delete }));
    const deleteDialog = screen.getByRole("dialog", { name: NOTE_TEXT.dialogDeleteFolder });
    fireEvent.click(within(deleteDialog).getByRole("button", { name: NOTE_TEXT.confirmDelete }));
    await waitFor(() => expect(within(nav).queryByText("주간 회의")).toBeNull());
    expect(calls.some((call) => call.method === "DELETE" && call.path === "/api/projects/77/note-folders/11")).toBe(true);
    expect(unexpected).toEqual([]);
  });

  it("예전 주소(?project=)로 와도 프로젝트 노트는 선택되지 않는다", async () => {
    const { calls, unexpected } = apiHandlers();
    renderApp({ mode: "api", route: "/notes?project=77", routes });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    const projects = within(nav).getByRole("button", { name: S.projects });
    expect(projects.getAttribute("aria-expanded")).toBe("true");
    expect(within(nav).queryByText(S.projectNotesPending)).toBeNull();
    expect(calls.some((call) => call.path === "/api/projects/77/project-notes" || call.path === "/api/projects/77/note-folders")).toBe(false);
    expect(unexpected).toEqual([]);
  });

  it("등록 신청은 noteId만 보내고 프로젝트 노트 API 지원 상태를 표시한다", async () => {
    const { calls, unexpected } = apiHandlers({ "POST /api/me/knowledge-hub/registrations": () => jsonOk(registration({})) });
    renderApp({ mode: "api", route: "/notes", routes });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    const nav = screen.getByRole("navigation", { name: NOTE_TEXT.panelTitle });
    expect(await within(nav).findByRole("button", { name: "배포 체크리스트" })).toBeTruthy();
    expect(within(nav).queryByText(S.projectNotesPending)).toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: new RegExp(H.request) }));
    fireEvent.click(within(screen.getByRole("dialog", { name: H.requestTitle })).getByRole("button", { name: H.requestConfirm }));
    await waitFor(() => expect(calls.find((call) => call.method === "POST")).toEqual({ method: "POST", path: "/api/me/knowledge-hub/registrations", body: { noteId: 101 } }));
    expect(await within(main()).findByText(H.statusPending)).toBeTruthy();
    // 관리자가 아니면 관리 버튼이 없다
    expect(screen.queryByRole("button", { name: S.hubManage })).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("이미 대기·공개 중이라 409면 안내하고 상태를 다시 받는다", async () => {
    let listed = 0;
    apiHandlers({
      "GET /api/me/knowledge-hub/registrations": () => {
        listed += 1;
        return jsonOk(listed > 1 ? [registration({})] : []);
      },
      "POST /api/me/knowledge-hub/registrations": () => jsonFail(409, "이미 등록 요청이 진행 중이거나 공개된 노트입니다"),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(H.request) }));
    fireEvent.click(within(screen.getByRole("dialog", { name: H.requestTitle })).getByRole("button", { name: H.requestConfirm }));
    expect(await screen.findByText(H.duplicated)).toBeTruthy();
    expect(await within(main()).findByText(H.statusPending)).toBeTruthy();
  });

  it("api 모드도 제목 앞 [부서명]으로 부서 폴더를 묶고, 부서 표시가 없는 문서는 그대로 둔다", async () => {
    const company = (id: number, title: string) => ({ id, folderId: null, title, content: `# ${title}`, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", readOnly: true });
    const { unexpected } = apiHandlers({
      "GET /api/knowledge-hub/company-notes": () => jsonOk([company(3, "[품질팀] 검사 기준"), company(2, "보안 지침"), company(1, "[] 이름 없는 부서")]),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    expect(await within(nav).findByRole("button", { name: "보안 지침" })).toBeTruthy();
    expect(within(nav).getByRole("button", { name: "[] 이름 없는 부서" })).toBeTruthy();
    fireEvent.click(within(nav).getByRole("button", { name: formatLabel(S.toggle, { name: "품질팀" }) }));
    fireEvent.click(within(nav).getByRole("button", { name: "검사 기준" }));
    expect(await screen.findByRole("heading", { level: 2, name: "[품질팀] 검사 기준" })).toBeTruthy();
    expect(unexpected).toEqual([]);
  });

  it("남이 쓴 회사 문서 본문의 HTML·javascript: 링크는 실행되지 않고 글자로만 보인다", async () => {
    apiHandlers({
      "GET /api/knowledge-hub/company-notes": () =>
        jsonOk([{ id: 4, folderId: null, title: "위험한 문서", content: "<img src=x onerror=alert(1)>\n\n[누르기](javascript:alert(1))", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", readOnly: true }]),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: "위험한 문서" }));
    expect(within(nav).queryByRole("button", { name: HUB_TEXT.companyCreate })).toBeNull();
    expect(within(main()).queryByRole("button", { name: HUB_TEXT.edit })).toBeNull();
    const article = (await screen.findByRole("heading", { level: 2, name: "위험한 문서" })).closest("article") as HTMLElement;
    expect(article.querySelector("img")).toBeNull();
    expect(within(article).queryByRole("link")).toBeNull();
    expect(article.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("일반 사용자도 회사 문서의 Markdown 표를 읽고 우클릭으로 선택한 내용만 내 노트에 저장한다", async () => {
    const company = {
      ...noteDto,
      id: 42,
      title: "검색 API",
      content: "요청 URL | 메서드 | 설명\n--- | :---: | ---\n`/검색` | GET | 뉴스 검색 결과",
      readOnly: true,
      versionId: 71,
      versionNo: 2,
    };
    const { calls, unexpected } = apiHandlers({
      "GET /api/knowledge-hub/company-notes": () => jsonOk([company]),
      "POST /api/me/notes/selections": () => jsonOk({ noteId: 202, folderId: 1 }),
      "GET /api/me/notes/202": () => jsonOk({ ...noteDto, id: 202, title: "뉴스 검색", content: "뉴스 검색" }),
      "GET /api/me/notes/202/links": () => jsonOk([]),
    });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: company.title }));
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("columnheader", { name: "요청 URL" })).toBeTruthy();
    expect(within(table).getByRole("cell", { name: "/검색" }).querySelector("code")).toBeTruthy();
    const cell = within(table).getByRole("cell", { name: "뉴스 검색 결과" });
    expect(fireEvent.contextMenu(cell)).toBe(true);
    expect(screen.queryByRole("menu", { name: NOTE_TEXT.copySelected })).toBeNull();

    const selection = window.getSelection()!;
    selection.removeAllRanges();
    const range = document.createRange();
    range.setStart(cell.firstChild!, 0);
    range.setEnd(cell.firstChild!, "뉴스 검색".length);
    selection.addRange(range);
    expect(fireEvent.contextMenu(cell, { clientX: 100, clientY: 100 })).toBe(false);
    const menu = screen.getByRole("menu", { name: NOTE_TEXT.copySelected });
    fireEvent.click(within(menu).getByRole("menuitem", { name: NOTE_TEXT.copySelected }));

    await waitFor(() => expect(title().value).toBe("뉴스 검색"));
    expect(calls.find((call) => call.path === "/api/me/notes/selections")?.body).toMatchObject({
      sourceType: "KNOWLEDGE", sourceId: company.id, sourceVersionId: company.versionId,
      selectedText: "뉴스 검색", wholeDocument: false,
    });
    expect(unexpected).toEqual([]);
    selection.removeAllRanges();
  });

  it("키보드로 선택 저장 메뉴를 열고 닫을 수 있으며 문서 밖까지 이어진 선택은 받지 않는다", async () => {
    const company = { ...noteDto, id: 43, title: "전사 문서", content: "선택할 문서 본문", readOnly: true };
    apiHandlers({ "GET /api/knowledge-hub/company-notes": () => jsonOk([company]) });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: company.title }));
    const heading = await screen.findByRole("heading", { name: company.title });
    const paragraph = screen.getByText(company.content);
    const content = paragraph.closest<HTMLElement>("[aria-haspopup='menu']")!;
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.setStart(heading.firstChild!, 0);
    range.setEnd(paragraph.firstChild!, 3);
    selection.addRange(range);
    expect(fireEvent.contextMenu(paragraph)).toBe(true);
    expect(screen.queryByRole("menu", { name: NOTE_TEXT.copySelected })).toBeNull();

    selection.removeAllRanges();
    range.selectNodeContents(paragraph);
    selection.addRange(range);
    fireEvent.keyDown(content, { key: "F10", shiftKey: true });
    const action = screen.getByRole("menuitem", { name: NOTE_TEXT.copySelected });
    expect(document.activeElement).toBe(action);
    fireEvent.keyDown(action, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: NOTE_TEXT.copySelected })).toBeNull();
    expect(document.activeElement).toBe(content);
    selection.removeAllRanges();
  });

  it("지식 허브를 받지 못하면 안내하고 다시 시도할 수 있다", async () => {
    let fail = true;
    apiHandlers({ "GET /api/knowledge-hub/company-notes": () => (fail ? jsonFail(500, "내부 오류") : jsonOk([])) });
    renderApp({ mode: "api", route: "/notes", routes });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    expect(await within(nav).findByText(S.hubFailed)).toBeTruthy();
    fail = false;
    fireEvent.click(within(nav).getByRole("button", { name: S.retry }));
    expect(await within(nav).findByRole("button", { name: "배포 체크리스트" })).toBeTruthy();
  });

  it("지식 허브 관리자는 관리 창에서 원본을 검토하고 승인·사유 반려를 보낸다", async () => {
    const { calls } = apiHandlers({
      "GET /api/knowledge-hub/registrations": () => jsonOk([registration({ id: 7, noteId: 88, requesterUserId: 9 }), registration({ id: 8, noteId: 89, requesterUserId: 9 })]),
      "GET /api/knowledge-hub/registrations/7/note": () => jsonOk({ id: 88, title: "검토할 노트", content: "- 내용" }),
      "POST /api/knowledge-hub/registrations/7/approve": () => jsonOk(registration({ id: 7, status: "APPROVED" })),
      "POST /api/knowledge-hub/registrations/8/reject": () => jsonOk(registration({ id: 8, status: "REJECTED" })),
    });
    renderApp({ mode: "api", route: "/notes", routes, auth: hubAdminAuth });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    fireEvent.click(screen.getByRole("button", { name: S.hubManage }));
    const dialog = screen.getByRole("dialog", { name: HUB_TEXT.manageTitle });
    fireEvent.click((await within(dialog).findAllByRole("button", { name: HUB_TEXT.viewSource }))[0]);
    expect(await within(dialog).findByText("검토할 노트")).toBeTruthy();
    fireEvent.click(within(dialog).getAllByRole("button", { name: HUB_TEXT.approve })[0]);
    await waitFor(() => expect(calls.some((call) => call.path === "/api/knowledge-hub/registrations/7/approve")).toBe(true));
    fireEvent.change(await within(dialog).findByLabelText(formatLabel(HUB_TEXT.reasonFor, { id: 89 })), { target: { value: "  중복 문서  " } });
    fireEvent.click(within(dialog).getAllByRole("button", { name: HUB_TEXT.reject })[1]);
    await waitFor(() => expect(calls.find((call) => call.path === "/api/knowledge-hub/registrations/8/reject")).toEqual({ method: "POST", path: "/api/knowledge-hub/registrations/8/reject", body: { reason: "중복 문서" } }));
  });

  it("전사 공용에서 노트 편집기로 작성하고, 공개 실패 뒤 입력을 유지하며 다시 공개할 수 있다", async () => {
    let company = { ...noteDto, id: 42, folderId: null, title: "운영 공지", content: "점검 일정을 확인해 주세요.", versionId: 71, versionNo: 1 };
    let created = false;
    let failFirst = true;
    const { calls, unexpected } = apiHandlers({
      "GET /api/knowledge-hub/company-notes": () => jsonOk(created ? [company] : []),
      "POST /api/knowledge-hub/company-notes": () => {
        if (failFirst) {
          failFirst = false;
          return jsonFail(503, "서버 연결 실패");
        }
        created = true;
        return jsonOk(company);
      },
      "PATCH /api/knowledge-hub/company-notes/42": () => {
        company = { ...company, title: "수정한 공지", versionId: 72, versionNo: 2 };
        return jsonOk(company);
      },
      "DELETE /api/knowledge-hub/company-notes/42": () => {
        created = false;
        return new Response(null, { status: 204 });
      },
    });
    renderApp({ mode: "api", route: "/notes", routes, auth: hubAdminAuth });
    const nav = await screen.findByRole("navigation", { name: NOTE_TEXT.panelTitle });
    fireEvent.click(await within(nav).findByRole("button", { name: HUB_TEXT.companyCreate }));
    const publish = await within(main()).findByRole("button", { name: HUB_TEXT.publishCompany });
    await waitFor(() => expect((publish as HTMLButtonElement).disabled).toBe(false));
    const body = within(main()).getByLabelText(NOTE_TEXT.bodyLabel) as HTMLElement & { editor: Editor };
    fireEvent.click(publish);
    expect(await within(main()).findByText(HUB_TEXT.titleInvalid)).toBeTruthy();
    expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/company-notes"))).toBe(false);
    fireEvent.change(within(main()).getByLabelText(NOTE_TEXT.titleLabel), { target: { value: company.title } });
    act(() => { body.editor.commands.insertContent(company.content); });
    fireEvent.click(publish);
    expect(await within(main()).findByText(HUB_TEXT.failed)).toBeTruthy();
    expect((within(main()).getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement).value).toBe(company.title);
    expect(body.textContent).toBe(company.content);
    fireEvent.click(publish);
    expect(await within(main()).findByRole("heading", { name: company.title })).toBeTruthy();
    expect(await within(nav).findByRole("button", { name: company.title })).toBeTruthy();
    expect(calls).toContainEqual({ method: "POST", path: "/api/knowledge-hub/company-notes", body: { title: company.title, content: company.content } });
    fireEvent.click(within(main()).getByRole("button", { name: HUB_TEXT.edit }));
    fireEvent.change(await within(main()).findByLabelText(NOTE_TEXT.titleLabel), { target: { value: "수정한 공지" } });
    const publishChanges = within(main()).getByRole("button", { name: HUB_TEXT.publishChanges });
    await waitFor(() => expect((publishChanges as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(publishChanges);
    expect(await within(main()).findByRole("heading", { name: "수정한 공지" })).toBeTruthy();
    expect(calls).toContainEqual({ method: "PATCH", path: "/api/knowledge-hub/company-notes/42", body: { title: "수정한 공지", content: company.content } });
    fireEvent.click(within(main()).getByRole("button", { name: HUB_TEXT.delete }));
    const confirm = screen.getByRole("dialog", { name: HUB_TEXT.confirmDelete });
    fireEvent.click(within(confirm).getByRole("button", { name: HUB_TEXT.delete }));
    await waitFor(() => expect(within(nav).queryByRole("button", { name: "수정한 공지" })).toBeNull());
    expect(calls.some((call) => call.method === "DELETE" && call.path.endsWith("/company-notes/42"))).toBe(true);
    expect(unexpected).toEqual([]);
  });

  it("관리자의 권한이 서버에서 거부되면(403) 안내만 하고 내부 내용은 보이지 않는다", async () => {
    apiHandlers({ "GET /api/knowledge-hub/registrations": () => jsonFail(403, "지식 허브 관리자 역할이 필요합니다") });
    renderApp({ mode: "api", route: "/notes", routes, auth: hubAdminAuth });
    await screen.findByLabelText(NOTE_TEXT.titleLabel);
    fireEvent.click(screen.getByRole("button", { name: S.hubManage }));
    const dialog = screen.getByRole("dialog", { name: HUB_TEXT.manageTitle });
    expect(await within(dialog).findByText(HUB_TEXT.failed)).toBeTruthy();
  });
});

describe("주소로 프로젝트 노트 열기 (api 모드, 회의록 탭의 노트에서 열기·새 회의록)", () => {
  it("내 노트 목록(/me/notes)에 없는 프로젝트 폴더 노트도 ?note=로 받아 편집기에 연다", async () => {
    const { calls } = apiHandlers({
      "GET /api/me/notes/202": () => jsonOk({ id: 202, folderId: 12, title: "2차 스프린트 회의", content: "", createdAt: "2026-12-20T00:00:00Z", updatedAt: "2026-12-20T00:00:00Z", tags: ["MEETING"], readOnly: false }),
      "GET /api/me/notes/202/links": () => jsonOk([]),
    });
    renderApp({ mode: "api", route: "/notes?note=202", routes });
    await waitFor(() => expect((screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement).value).toBe("2차 스프린트 회의"));
    expect(calls.some((call) => call.path === "/api/me/notes/202")).toBe(true);
  });

  it("없는 노트(404)면 알리지 않고 최근 노트를 그대로 둔다", async () => {
    apiHandlers({ "GET /api/me/notes/999": () => jsonFail(404, "노트를 찾을 수 없습니다") });
    renderApp({ mode: "api", route: "/notes?note=999", routes });
    await waitFor(() => expect((screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement).value).toBe("주간 회의"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText("노트를 찾을 수 없습니다")).toBeNull();
    expect((screen.getByLabelText(NOTE_TEXT.titleLabel) as HTMLInputElement).value).toBe("주간 회의");
  });
});
