// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ReportPage from "@/pages/project-detail/report";
import { useDemoStore } from "@/stores/DemoStore";
import { REPORT_EDITOR_TEXT, REPORT_GEN_TEXT, REPORT_KIND_TEXT, REPORT_LIST_TEXT, REPORT_RISK_TEXT, REPORT_TEXT } from "@/features/report/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

/**
 * 프로젝트 상세 > 보고서(SCRUM-154, FR-RPT-01). 데모 모드는 데모 API(noteReports.ts)로, api 모드는 서버 응답 흉내로 같은 화면을 본다.
 * 데모 시드 p1: 로그인 김서연(u1, PM). 발행 보고서 12건, 진행보고서 태그 노트(공유 1·개인 1).
 */

const ROUTES = [{ path: "/projects/:projectId/report", element: <ReportPage /> }];
const renderDemo = () => renderApp({ mode: "demo", route: "/projects/p1/report", routes: ROUTES });

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
/** 생성 중 창이 닫히고 편집 창이 열릴 때까지 기다려 그 창을 준다 */
const readyEditor = async () => (await screen.findByRole("button", { name: REPORT_EDITOR_TEXT.save })).closest('[role="dialog"]') as HTMLElement;
/** 저장된 보고서를 제목으로 찾는다(데모 시계가 시드보다 이르면 새 보고서가 첫 쪽에 없을 수 있다) */
const searchSaved = async (title: string) => {
  fireEvent.change(screen.getByLabelText(REPORT_LIST_TEXT.searchLabel), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: REPORT_LIST_TEXT.search }));
  await waitFor(() => expect(rows()).toHaveLength(1));
  return rows()[0];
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

describe("데모 모드 보고서", () => {
  it("보고서 종류 4개, 진행 보고서 참조 자료(프로젝트 노트는 선택됨·개인 노트는 해제), 저장된 보고서 12건을 보여 준다", async () => {
    renderDemo();
    expect(await screen.findByRole("heading", { name: REPORT_TEXT.title })).toBeTruthy();
    const kinds = within(screen.getByRole("group", { name: REPORT_TEXT.kindGroup })).getAllByRole("button");
    expect(kinds.map((b) => b.textContent)).toEqual([
      `${REPORT_KIND_TEXT.RISK}${REPORT_KIND_TEXT.RISK_hint}`,
      `${REPORT_KIND_TEXT.PROGRESS}${REPORT_KIND_TEXT.PROGRESS_hint}`,
      `${REPORT_KIND_TEXT.WEEKLY}${REPORT_KIND_TEXT.WEEKLY_hint}`,
      `${REPORT_KIND_TEXT.MEETING}${REPORT_KIND_TEXT.MEETING_hint}`,
    ]);
    expect(kinds[1].getAttribute("aria-pressed")).toBe("true");

    const shared = await screen.findByRole("checkbox", { name: /업무포털 요구사항 정리/ });
    const personal = screen.getByRole("checkbox", { name: /AI 리스크 지표 아이디어/ });
    expect((shared as HTMLInputElement).checked).toBe(true);
    expect((personal as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(formatLabel(REPORT_GEN_TEXT.selectedCount, { selected: 1, total: 2 }))).toBeTruthy();

    await screen.findByRole("table");
    expect(rows()).toHaveLength(10);
    expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.count, { count: 12 }))).toBeTruthy();
    expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.footer, { total: 12, from: 1, to: 10 }))).toBeTruthy();
  });

  it("AI로 생성하면 초안 창이 뜨고, 제목을 고쳐 저장하면 목록 맨 위에 나온다", async () => {
    renderDemo();
    await screen.findByRole("checkbox", { name: /업무포털 요구사항 정리/ });
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_GEN_TEXT.generate) }));

    const dialog = await readyEditor();
    expect(within(dialog).getByText(REPORT_EDITOR_TEXT.doneSubtitle)).toBeTruthy();
    expect(within(dialog).getByRole("heading", { name: /주요 수행 실적/ })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(REPORT_EDITOR_TEXT.titleLabel), { target: { value: "12월 누적 진행 보고" } });
    fireEvent.click(within(dialog).getByRole("button", { name: REPORT_EDITOR_TEXT.save }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.count, { count: 13 }))).toBeTruthy());
    expect(within(await searchSaved("12월 누적 진행 보고")).getByText(REPORT_KIND_TEXT.PROGRESS)).toBeTruthy();
  });

  it("본문을 눌러 Markdown을 고칠 수 있다. 저장하지 않고 취소하면 확인 후 초안을 버린다", async () => {
    renderDemo();
    await screen.findByRole("checkbox", { name: /업무포털 요구사항 정리/ });
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_GEN_TEXT.generate) }));
    const dialog = await readyEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: REPORT_EDITOR_TEXT.editBody }));
    const body = within(dialog).getByLabelText(REPORT_EDITOR_TEXT.bodyLabel) as HTMLTextAreaElement;
    expect(body.value).toContain("## 누적 진행 현황");
    fireEvent.change(body, { target: { value: "## 바꾼 본문" } });
    fireEvent.click(within(dialog).getByRole("button", { name: REPORT_EDITOR_TEXT.cancel }));

    const confirm = await screen.findByRole("dialog", { name: REPORT_EDITOR_TEXT.confirmCancelTitle });
    fireEvent.click(within(confirm).getByRole("button", { name: REPORT_EDITOR_TEXT.discard }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.count, { count: 12 }))).toBeTruthy();
  });

  it("2쪽으로 넘기면 남은 2건, 오래된 저장순이면 가장 오래된 보고서가 먼저다", async () => {
    renderDemo();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: formatLabel(REPORT_LIST_TEXT.pageLabel, { page: 2 }) }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(screen.getByRole("button", { name: REPORT_LIST_TEXT.nextPage }).hasAttribute("disabled")).toBe(true);

    fireEvent.change(screen.getByLabelText(REPORT_LIST_TEXT.sortLabel), { target: { value: "oldest" } });
    await waitFor(() => expect(within(rows()[0]).getByText("설계 단계 진행 보고")).toBeTruthy());
  });

  it("유형·제목으로 찾고, 맞는 것이 없으면 빈 상태를 보여 준다", async () => {
    renderDemo();
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText(REPORT_LIST_TEXT.kindLabel), { target: { value: "MEETING" } });
    fireEvent.click(screen.getByRole("button", { name: REPORT_LIST_TEXT.search }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.change(screen.getByLabelText(REPORT_LIST_TEXT.searchLabel), { target: { value: "없는 제목" } });
    fireEvent.click(screen.getByRole("button", { name: REPORT_LIST_TEXT.search }));
    expect(await screen.findByText(REPORT_LIST_TEXT.emptySearch)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: REPORT_LIST_TEXT.reset }));
    await waitFor(() => expect(rows()).toHaveLength(10));
  });

  it("내 보고서를 노트에 반영하면 '반영 완료'와 노트 보기가 나온다. 남의 보고서에는 반영 버튼이 없다", async () => {
    renderDemo();
    await screen.findByRole("table");
    const mine = rows()[0];
    expect(within(mine).getByText(REPORT_LIST_TEXT.noteNone)).toBeTruthy();
    fireEvent.click(within(mine).getByRole("button", { name: REPORT_LIST_TEXT.copyToNote }));
    expect(await screen.findByText(REPORT_LIST_TEXT.copied)).toBeTruthy();
    await waitFor(() => expect(within(rows()[0]).getByText(REPORT_LIST_TEXT.noteDone)).toBeTruthy());
    expect(within(rows()[0]).getByRole("link", { name: REPORT_LIST_TEXT.viewNote }).getAttribute("href")).toMatch(/^\/notes\?note=\d+$/);
    // 4번째 행은 박지훈(u2)이 저장한 리스크 보고서
    expect(within(rows()[3]).queryByRole("button", { name: REPORT_LIST_TEXT.copyToNote })).toBeNull();
  });

  it("더보기 메뉴에서 삭제하면 확인 후 목록에서 빠진다", async () => {
    renderDemo();
    await screen.findByRole("table");
    const first = rows()[0];
    fireEvent.click(within(first).getByRole("button", { name: formatLabel(REPORT_LIST_TEXT.more, { title: "통합 테스트 준비 및 AI 개발 주간 보고" }) }));
    fireEvent.click(screen.getByRole("menuitem", { name: REPORT_LIST_TEXT.delete }));
    const confirm = await screen.findByRole("dialog", { name: REPORT_LIST_TEXT.deleteTitle });
    expect(within(confirm).getByText(REPORT_LIST_TEXT.deleteBody)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: REPORT_LIST_TEXT.deleteConfirm }));
    expect(await screen.findByText(REPORT_LIST_TEXT.deleted)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("통합 테스트 준비 및 AI 개발 주간 보고")).toBeNull());
  });

  it("리스크 보고서: 기준일·시작일은 고정, 보고서 생성은 분석 후 PDF로 저장해 목록에 올린다", async () => {
    renderDemo();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_KIND_TEXT.RISK) }));
    const asOf = (await screen.findByLabelText(REPORT_RISK_TEXT.asOf)) as HTMLInputElement;
    expect(asOf.value).toBe("2026-12-17");
    expect(asOf.readOnly).toBe(true);
    expect((screen.getByLabelText(REPORT_RISK_TEXT.start) as HTMLInputElement).value).toBe("2026-12-18");
    fireEvent.change(screen.getByLabelText(REPORT_RISK_TEXT.end), { target: { value: "2026-12-24" } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_RISK_TEXT.generate) }));
    expect(await screen.findByText(REPORT_RISK_TEXT.created)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.count, { count: 13 }))).toBeTruthy());
    const saved = await searchSaved("AI 리스크 분석 · ");
    expect(within(saved).getByText(REPORT_KIND_TEXT.RISK)).toBeTruthy();
    // 제목(기본 제목에 기간이 들어간다)과 보고 기간 칸
    expect(within(saved).getAllByText(/2026\D+12\D+18\D+~\D+2026\D+12\D+24/)).toHaveLength(2);
  });

  it("리스크 [기존 분석 보고서 보기]는 저장된 목록을 리스크 유형으로 좁힌다", async () => {
    renderDemo();
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_KIND_TEXT.RISK) }));
    fireEvent.click(await screen.findByRole("button", { name: REPORT_RISK_TEXT.showSaved }));
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect((screen.getByLabelText(REPORT_LIST_TEXT.kindLabel) as HTMLSelectElement).value).toBe("RISK");
  });
});

/* ===== api 모드 ===== */

const ME = 5;
const detail: ServerProjectDetail = {
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "inProgress",
  template: 2,
  methodology: "waterfall",
  visibility: "company",
  departments: [],
  pms: [{ id: 1, name: "김피엠" }],
  startDate: "2026-11-01",
  endDate: "2027-03-31",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: 1,
  actors: ["pm", "dev"],
  features: ["wbs", "note"],
  progress: 0,
  version: 0,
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

const view = (overrides: Record<string, unknown> = {}) => ({
  id: "6b0f1c2e-0000-4000-8000-000000000001",
  kind: "WEEKLY",
  title: "서버 주간 보고",
  body: null,
  start: "2026-12-14",
  end: "2026-12-20",
  authorId: ME,
  publishedAt: "2026-12-17T09:00:00Z",
  noteId: null,
  revision: 0,
  personalReview: false,
  ranked: true,
  serverMetrics: null,
  worklogReview: [],
  tag: "WEEKLY_REPORT",
  format: "HTML",
  snapshotId: null,
  baseDate: null,
  ...overrides,
});

const source = (id: number, personal: boolean) => ({ id, title: personal ? "내 진행 메모" : "공유 진행 노트", authorId: ME, date: "2026-12-10", updatedAt: "2026-12-10T00:00:00Z", personal, selectedByDefault: !personal });

const apiHandlers = () => ({
  "GET /api/projects/77/members": () => jsonOk({ items: [{ userId: ME, name: "홍길동", actor: "DEVELOPER", assignedTaskCount: 0 }], nextCursor: null, hasNext: false }),
  "GET /api/projects/77/note-reports/sources": ({ url }: { url: URL }) => jsonOk(url.searchParams.get("personal") === "true" ? [source(12, true)] : [source(35, false)]),
  // 명세(현재 BE)는 배열만 준다: 총건수 없이 보여 준다
  "GET /api/projects/77/note-reports": () => jsonOk([view(), view({ id: "6b0f1c2e-0000-4000-8000-000000000002", title: "남의 회의록", kind: "MEETING", authorId: 99 })]),
});

const renderServer = (handlers: Record<string, Parameters<typeof stubFetch>[0][string]>) => {
  const stub = stubFetch(handlers);
  renderApp({ mode: "api", route: "/projects/77/report", routes: ROUTES, wrap: (tree) => <SeedServerProject>{tree}</SeedServerProject> });
  return stub;
};

describe("api 모드 보고서", () => {
  it("참조 자료와 목록을 서버에서 받는다. 총건수가 없으면 표시 범위만 보여 주고, 쪽 크기·정렬을 보낸다", async () => {
    const { calls, unexpected } = renderServer(apiHandlers());
    expect(await screen.findByRole("checkbox", { name: /공유 진행 노트/ })).toBeTruthy();
    await screen.findByRole("table");
    expect(rows()).toHaveLength(2);
    expect(screen.getByText(formatLabel(REPORT_LIST_TEXT.footerUnknown, { from: 1, to: 2 }))).toBeTruthy();
    expect(within(rows()[0]).getByText("홍길동")).toBeTruthy();
    expect(within(rows()[1]).getByText(REPORT_LIST_TEXT.unknownAuthor)).toBeTruthy();
    expect(calls.some((c) => c.path === "/api/projects/77/note-reports?page=1&size=10&sort=latest")).toBe(true);
    expect(calls.some((c) => c.path === "/api/projects/77/note-reports/sources?kind=PROGRESS&personal=false")).toBe(true);
    expect(unexpected).toEqual([]);
  });

  it.each(["WEEKLY", "PROGRESS", "MEETING"] as const)("%s 보고서는 응답이 도착할 때까지 생성 중 상태를 유지한다", async (kind) => {
    let finish: (response: Response) => void = () => undefined;
    const draft = view({ kind, title: "생성된 초안", body: "## 실제 응답", publishedAt: null });
    const { calls } = renderServer({
      ...apiHandlers(),
      "POST /api/projects/77/note-reports/drafts": () => new Promise<Response>((resolve) => (finish = resolve)),
    });
    await screen.findByRole("table");
    const kindGroup = screen.getByRole("group", { name: REPORT_TEXT.kindGroup });
    fireEvent.click(within(kindGroup).getByRole("button", { name: new RegExp(REPORT_KIND_TEXT[kind]) }));
    await screen.findByRole("checkbox", { name: /공유 진행 노트/ });
    const button = screen.getByRole("button", { name: new RegExp(REPORT_GEN_TEXT.generate) }) as HTMLButtonElement;
    fireEvent.click(button);
    const loading = await screen.findByRole("dialog");
    expect(within(loading).getByRole("status").textContent).toContain(REPORT_EDITOR_TEXT.generatingTitle);
    const steps = within(within(loading).getByRole("status")).getAllByRole("listitem");
    expect(steps.map((item) => item.textContent)).toEqual([P.noteSelected + P.done, P.reportWriting + P.active, P.draftReview + P.waiting]);
    expect(steps[1].getAttribute("aria-current")).toBe("step");
    expect(within(loading).queryByText(REPORT_EDITOR_TEXT.stepCollect)).toBeNull();
    expect(within(loading).queryByRole("button", { name: REPORT_EDITOR_TEXT.save })).toBeNull();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(calls.filter((c) => c.path.endsWith("/drafts"))).toHaveLength(1);

    await act(async () => finish(jsonOk(draft)));
    const editor = await readyEditor();
    expect(within(editor).getByText(REPORT_EDITOR_TEXT.doneSubtitle)).toBeTruthy();
    expect(within(editor).queryByText(REPORT_EDITOR_TEXT.generatingHint)).toBeNull();
  });

  it("초안을 만들어 저장하면 PUT에 revision·confirmed를 보낸다", async () => {
    const draft = view({ id: "6b0f1c2e-0000-4000-8000-0000000000aa", kind: "PROGRESS", title: "진행 보고서 초안", body: "## 주요 수행 실적\n\n- 입고 검증", publishedAt: null, revision: 3 });
    const { calls } = renderServer({
      ...apiHandlers(),
      "POST /api/projects/77/note-reports/drafts": () => jsonOk(draft),
      "PUT /api/projects/77/note-reports/6b0f1c2e-0000-4000-8000-0000000000aa": () => jsonOk({ ...draft, publishedAt: "2026-12-17T10:00:00Z", revision: 4 }),
    });
    await screen.findByRole("checkbox", { name: /공유 진행 노트/ });
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_GEN_TEXT.generate) }));
    const dialog = await readyEditor();
    fireEvent.click(within(dialog).getByRole("button", { name: REPORT_EDITOR_TEXT.save }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ kind: "PROGRESS", noteIds: [35] });
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ title: "진행 보고서 초안", body: "## 주요 수행 실적\n\n- 입고 검증", revision: 3, confirmed: true });
  });

  it("고른 노트를 읽을 수 없으면(404 NOTE_NOT_FOUND) 알리고 참조 자료를 다시 받는다", async () => {
    const { calls } = renderServer({
      ...apiHandlers(),
      "POST /api/projects/77/note-reports/drafts": () => new Response(JSON.stringify({ success: false, response: null, error: { code: "NOTE_NOT_FOUND", message: "노트를 찾을 수 없습니다", status: 404 } }), { status: 404 }),
    });
    await screen.findByRole("checkbox", { name: /공유 진행 노트/ });
    const before = calls.filter((c) => c.path.includes("/sources")).length;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_GEN_TEXT.generate) }));
    expect(await screen.findByText(REPORT_GEN_TEXT.noteNotFound)).toBeTruthy();
    await waitFor(() => expect(calls.filter((c) => c.path.includes("/sources")).length).toBeGreaterThan(before));
  });

  it("목록을 받지 못하면 오류와 다시 시도를 보여 준다", async () => {
    renderServer({ ...apiHandlers(), "GET /api/projects/77/note-reports": () => new Response("", { status: 503 }) });
    expect(await screen.findByText(new RegExp(REPORT_LIST_TEXT.loadFailed))).toBeTruthy();
    expect(screen.getByRole("button", { name: REPORT_LIST_TEXT.retry })).toBeTruthy();
  });

  it("PM이 아니면 리스크 보고서 생성이 막히고 이유를 보여 준다", async () => {
    renderServer({ ...apiHandlers(), "GET /api/projects/77/note-reports/risk-period": () => jsonOk({ asOf: "2026-12-17", start: "2026-12-18", end: "2027-03-17", workdays: 64 }) });
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(REPORT_KIND_TEXT.RISK) }));
    expect(await screen.findByText(REPORT_TEXT.riskOnlyPm)).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(REPORT_RISK_TEXT.generate) }).hasAttribute("disabled")).toBe(true);
  });
});
