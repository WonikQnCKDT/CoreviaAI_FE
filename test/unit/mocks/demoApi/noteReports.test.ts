import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  copyReportToNote,
  createReportDraft,
  createRiskPdf,
  deleteReport,
  downloadReportFile,
  fetchReport,
  fetchReports,
  fetchReportSources,
  fetchRiskPeriod,
  resyncReportNote,
  saveReport,
  type NoteReport,
} from "@/features/report/api/noteReportApi";
import { fetchNote } from "@/features/note/api/noteApi";
import { fetchProjectNoteFolders } from "@/features/note/api/projectNoteApi";
import { runManualAnalysis } from "@/features/risk/api/riskScoreApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 프로젝트 노트 보고서 API(Confluence 11·11-1, SCRUM-154) + BE 확장(size·sort·total, noteOutdated, PUT /{id}/note).
 * 화면이 쓰는 API 함수를 그대로 불러 응답이 화면 변환과 맞는지도 확인한다.
 * 시드: p1 PM u1(김서연), 개발 u2. 데모 오늘 2026-12-17(목). 진행보고서 태그 노트: nt-project-1(공유)·nt-ai-1(u1 개인),
 * 주간보고서 태그 노트: nt-project-2(공유, 12-14). 발행된 보고서 12건(리스크 3건).
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;

const P1 = 1;
const note = (id: string) => toDemoNumber("note", id);
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const must = function <T>(result: ApiResult<T>): T {
  if (result.ok === false) throw new Error(`요청 실패: ${JSON.stringify(result.failure)}`);
  return result.data;
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? { status: result.failure.status, code: result.failure.code } : null);

const progressDraft = async (noteIds = [note("nt-project-1")]) => must(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds }));
const publish = async (report: NoteReport, title = "12월 진행 보고") => must(await saveReport({ projectId: P1, id: report.id, title, body: report.body ?? "", revision: report.revision }));

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-17T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("참조 노트(sources)", () => {
  it("프로젝트 노트는 기본 선택, 개인 노트는 따로 고른다. 종류의 태그가 붙은 노트만 준다", async () => {
    const project = must(await fetchReportSources({ projectId: P1, kind: "PROGRESS", personal: false }));
    const personal = must(await fetchReportSources({ projectId: P1, kind: "PROGRESS", personal: true }));
    expect(project.map((s) => s.id)).toEqual([note("nt-project-1")]);
    expect(project[0]).toMatchObject({ personal: false, selectedByDefault: true, date: "2026-12-11", authorId: toDemoNumber("user", "u1") });
    expect(personal.map((s) => s.id)).toEqual([note("nt-ai-1")]);
    expect(personal[0]).toMatchObject({ personal: true, selectedByDefault: false });
  });

  it("주간은 고른 주(월~일)에 쓴 노트만, 생략하면 이번 주다", async () => {
    expect(must(await fetchReportSources({ projectId: P1, kind: "WEEKLY", personal: false })).map((s) => s.id)).toEqual([note("nt-project-2")]);
    expect(must(await fetchReportSources({ projectId: P1, kind: "WEEKLY", personal: false, week: "2026-12-20" })).map((s) => s.id)).toEqual([note("nt-project-2")]);
    expect(must(await fetchReportSources({ projectId: P1, kind: "WEEKLY", personal: false, week: "2026-12-13" }))).toEqual([]);
  });

  it("미래 주는 400 INVALID_QUERY_RANGE, 비구성원은 404 PROJECT_NOT_FOUND", async () => {
    expect(failureOf(await fetchReportSources({ projectId: P1, kind: "WEEKLY", personal: false, week: "2026-12-21" }))).toEqual({ status: 400, code: "INVALID_QUERY_RANGE" });
    as("u9");
    expect(failureOf(await fetchReportSources({ projectId: P1, kind: "PROGRESS", personal: false }))).toEqual({ status: 404, code: "PROJECT_NOT_FOUND" });
  });
});

describe("초안(drafts)·발행(PUT)", () => {
  it("개인 노트를 넣은 초안은 personalReview이고, 출처에서 개인 노트 제목을 가린다. 발행 전에는 목록에 없다", async () => {
    const draft = await progressDraft([note("nt-project-1"), note("nt-ai-1")]);
    expect(draft).toMatchObject({ kind: "PROGRESS", publishedAt: null, personalReview: true, start: "2026-12-11", end: "2026-12-17", revision: 0, format: "HTML" });
    expect(draft.body).toContain("## 주요 수행 실적");
    expect(draft.body).toContain("업무포털 요구사항 정리");
    expect(draft.body).not.toContain("AI 리스크 지표 아이디어");
    expect(draft.body).toContain("개인 노트 · 2026-12-17");
    const list = must(await fetchReports({ projectId: P1, page: 1, size: 50, sort: "latest" }));
    expect(list.items.some((r) => r.id === draft.id)).toBe(false);
  });

  it("주간 초안의 기간은 고른 주의 월~일이다", async () => {
    const draft = must(await createReportDraft({ projectId: P1, kind: "WEEKLY", week: "2026-12-16", noteIds: [note("nt-project-2")] }));
    expect(draft).toMatchObject({ start: "2026-12-14", end: "2026-12-20" });
  });

  it("노트 0개·31개·중복은 400, 다른 태그 노트는 404 NOTE_NOT_FOUND", async () => {
    expect(failureOf(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds: [] }))).toEqual({ status: 400, code: "INVALID_QUERY_RANGE" });
    expect(failureOf(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds: Array.from({ length: 31 }, (_, i) => i + 1) }))).toEqual({ status: 400, code: "INVALID_QUERY_RANGE" });
    expect(failureOf(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds: [note("nt-project-1"), note("nt-project-1")] }))).toEqual({ status: 400, code: "INVALID_QUERY_RANGE" });
    expect(failureOf(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds: [note("nt-project-3")] }))).toEqual({ status: 404, code: "NOTE_NOT_FOUND" });
  });

  it("발행하면 목록에 나오고, 오래된 revision은 409, 다른 사람은 404, 제목 200자 초과는 400", async () => {
    const draft = await progressDraft();
    const published = await publish(draft);
    expect(published.publishedAt).not.toBeNull();
    expect(published.personalReview).toBe(false);
    expect(failureOf(await saveReport({ projectId: P1, id: draft.id, title: "다시", body: "본문", revision: draft.revision }))).toEqual({ status: 409, code: "REQUEST_ID_CONFLICT" });
    expect(failureOf(await saveReport({ projectId: P1, id: draft.id, title: "가".repeat(201), body: "본문", revision: published.revision }))?.status).toBe(400);
    expect(must(await saveReport({ projectId: P1, id: draft.id, title: "가".repeat(200), body: "본문", revision: published.revision })).title).toHaveLength(200);
    as("u2");
    expect(failureOf(await saveReport({ projectId: P1, id: draft.id, title: "남의 보고서", body: "본문", revision: published.revision + 1 }))).toEqual({ status: 404, code: "NOTE_NOT_FOUND" });
    // 다른 구성원도 발행본은 본다
    expect(must(await fetchReport({ projectId: P1, id: draft.id })).title).toHaveLength(200);
  });

  it("다른 사람의 초안은 볼 수 없다(404)", async () => {
    const draft = await progressDraft();
    as("u2");
    expect(failureOf(await fetchReport({ projectId: P1, id: draft.id }))).toEqual({ status: 404, code: "NOTE_NOT_FOUND" });
  });

  it("보관된 프로젝트에서는 초안을 만들 수 없다(409)", async () => {
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, archivedAt: "2026-12-01T00:00:00Z" } : p)) };
    expect(failureOf(await createReportDraft({ projectId: P1, kind: "PROGRESS", noteIds: [note("nt-project-1")] }))).toEqual({ status: 409, code: "PROJECT_ARCHIVED_READ_ONLY" });
  });
});

describe("목록(확장: size·sort·total)", () => {
  it("총건수와 쪽을 주고, 정렬·유형·검색을 적용한다", async () => {
    const first = must(await fetchReports({ projectId: P1, page: 1, size: 10, sort: "latest" }));
    expect(first.total).toBe(12);
    expect(first.items).toHaveLength(10);
    expect(first.items[0].title).toBe("통합 테스트 준비 및 AI 개발 주간 보고");
    expect(first.items.every((r) => r.body === null)).toBe(true);
    const second = must(await fetchReports({ projectId: P1, page: 2, size: 10, sort: "latest" }));
    expect(second.items).toHaveLength(2);
    const oldest = must(await fetchReports({ projectId: P1, page: 1, size: 10, sort: "oldest" }));
    expect(oldest.items[0].title).toBe("설계 단계 진행 보고");
    const risk = must(await fetchReports({ projectId: P1, kind: "RISK", page: 1, size: 10, sort: "latest" }));
    expect(risk.total).toBe(3);
    expect(risk.items.every((r) => r.format === "PDF")).toBe(true);
    const found = must(await fetchReports({ projectId: P1, search: "주간", page: 1, size: 10, sort: "latest" }));
    expect(found.items.map((r) => r.title)).toEqual(["통합 테스트 준비 및 AI 개발 주간 보고", "AI 기능 검증 주간 실적", "화면 연동 주간 진행 현황"]);
  });

  it("쪽 크기 10·20·50 밖, 검색어 200자 초과, 0쪽은 400", async () => {
    expect(failureOf(await fetchReports({ projectId: P1, page: 1, size: 15, sort: "latest" }))?.status).toBe(400);
    expect(failureOf(await fetchReports({ projectId: P1, page: 1, size: 10, sort: "latest", search: "가".repeat(201) }))?.status).toBe(400);
    expect(failureOf(await fetchReports({ projectId: P1, page: 0, size: 10, sort: "latest" }))?.status).toBe(400);
  });

  it("리스크 상세를 볼 수 없는 사람(경영진)에게는 PDF를 빼고 준다", async () => {
    const exec = state.users.find((u) => u.systemRole === "exec");
    if (!exec) throw new Error("시드에 경영진이 없습니다");
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, members: [...p.members, { userId: exec.id, role: "biz" }] } : p)) };
    as(exec.id);
    const list = must(await fetchReports({ projectId: P1, page: 1, size: 50, sort: "latest" }));
    expect(list.total).toBe(9);
    expect(list.items.some((r) => r.kind === "RISK")).toBe(false);
  });
});

describe("노트 반영(복사·다시 반영)", () => {
  it("복사하면 노트 번호를 주고, 다시 복사하면 같은 노트다. 보고서를 고치면 변경 미반영, 다시 반영하면 맞춰진다", async () => {
    const published = await publish(await progressDraft());
    const folders = must(await fetchProjectNoteFolders(P1));
    const folder = folders.find((f) => f.parentId !== null);
    if (!folder) throw new Error("폴더가 없습니다");
    const noteId = must(await copyReportToNote({ projectId: P1, id: published.id, folderId: folder.id }));
    expect(must(await copyReportToNote({ projectId: P1, id: published.id, folderId: folder.id }))).toBe(noteId);
    const copied = must(await fetchReport({ projectId: P1, id: published.id }));
    expect(copied).toMatchObject({ noteId, noteOutdated: false });
    const copiedNote = must(await fetchNote({ noteId: String(noteId) }));
    expect(copiedNote.tags).toEqual(["PROGRESS_REPORT"]);

    const edited = must(await saveReport({ projectId: P1, id: published.id, title: "고친 진행 보고", body: "## 고친 본문", revision: copied.revision }));
    expect(edited.noteOutdated).toBe(true);
    expect(must(await resyncReportNote({ projectId: P1, id: published.id }))).toBe(noteId);
    expect(must(await fetchReport({ projectId: P1, id: published.id })).noteOutdated).toBe(false);
    expect(must(await fetchNote({ noteId: String(noteId) })).markdown).toBe("## 고친 본문");
  });

  it("작성자가 아니면 404, 없는 폴더는 404 NOTE_FOLDER_NOT_FOUND", async () => {
    const published = await publish(await progressDraft());
    expect(failureOf(await copyReportToNote({ projectId: P1, id: published.id, folderId: 999_999 }))).toEqual({ status: 404, code: "NOTE_FOLDER_NOT_FOUND" });
    as("u2");
    expect(failureOf(await copyReportToNote({ projectId: P1, id: published.id, folderId: 1 }))).toEqual({ status: 404, code: "NOTE_NOT_FOUND" });
  });

  it("삭제는 최신 revision만 받고, 복사한 노트는 남는다", async () => {
    const published = await publish(await progressDraft());
    const folder = must(await fetchProjectNoteFolders(P1)).find((f) => f.parentId !== null);
    const noteId = must(await copyReportToNote({ projectId: P1, id: published.id, folderId: folder?.id ?? 0 }));
    expect(failureOf(await deleteReport({ projectId: P1, id: published.id, revision: published.revision + 5 }))).toEqual({ status: 409, code: "REQUEST_ID_CONFLICT" });
    must(await deleteReport({ projectId: P1, id: published.id, revision: published.revision }));
    expect(failureOf(await fetchReport({ projectId: P1, id: published.id }))).toEqual({ status: 404, code: "NOTE_NOT_FOUND" });
    expect(must(await fetchNote({ noteId: String(noteId) })).title).toBe("12월 진행 보고");
  });
});

describe("파일·리스크 PDF(11-1)", () => {
  it("노트 보고서는 Markdown·HTML을 주고 PDF 경로는 404, 리스크는 PDF만 준다", async () => {
    const published = await publish(await progressDraft());
    const md = must(await downloadReportFile({ projectId: P1, id: published.id, type: "markdown" }));
    expect(md.type).toContain("text/markdown");
    expect(failureOf(await downloadReportFile({ projectId: P1, id: published.id, type: "pdf" }))?.status).toBe(404);
    const risk = must(await fetchReports({ projectId: P1, kind: "RISK", page: 1, size: 10, sort: "latest" })).items[0];
    expect(must(await downloadReportFile({ projectId: P1, id: risk.id, type: "pdf" })).type).toBe("application/pdf");
    expect(failureOf(await downloadReportFile({ projectId: P1, id: risk.id, type: "markdown" }))).toEqual({ status: 400, code: "INVALID_QUERY_RANGE" });
  });

  it("분석 기간: 시작일은 다음 영업일, 기본 종료일은 프로젝트 종료일과 90일째 중 빠른 날, 넘으면 400", async () => {
    const period = must(await fetchRiskPeriod({ projectId: P1 }));
    expect(period).toMatchObject({ asOf: "2026-12-17", start: "2026-12-18" });
    const end = state.projects.find((p) => p.id === "p1")?.endDate ?? "";
    expect(period.end).toBe(end < "2027-03-17" ? end : "2027-03-17");
    expect(must(await fetchRiskPeriod({ projectId: P1, end: "2026-12-22" }))).toMatchObject({ end: "2026-12-22", workdays: 3 });
    expect(failureOf(await fetchRiskPeriod({ projectId: P1, end: "2026-12-17" }))?.status).toBe(400);
    expect(failureOf(await fetchRiskPeriod({ projectId: P1, end: "2027-03-18" }))?.status).toBe(400);
  });

  it("PM이 수동 분석을 PDF로 저장하면 목록 맨 위에 RISK로 나오고, PM이 아니면 403 PROJECT_PM_ONLY", async () => {
    const analysis = must(await runManualAnalysis({ projectId: P1, startDate: "2026-12-18", endDate: "2026-12-24" }));
    if (!analysis) throw new Error("분석 결과가 없습니다");
    const saved = must(await createRiskPdf({ projectId: P1, snapshotId: analysis.snapshotId, title: "12월 리스크" }));
    expect(saved).toMatchObject({ kind: "RISK", format: "PDF", body: null, start: "2026-12-18", end: "2026-12-24", snapshotId: analysis.snapshotId });
    expect(must(await fetchReports({ projectId: P1, page: 1, size: 10, sort: "latest" })).items[0].id).toBe(saved.id);
    const pdf = must(await downloadReportFile({ projectId: P1, id: saved.id, type: "pdf" }));
    expect(pdf.size).toBeGreaterThan(0);
    expect(failureOf(await createRiskPdf({ projectId: P1, snapshotId: 123456, title: "없는 분석" }))).toEqual({ status: 404, code: "RISK_SNAPSHOT_NOT_FOUND" });
    as("u2");
    expect(failureOf(await createRiskPdf({ projectId: P1, snapshotId: analysis.snapshotId, title: "남의 분석" }))).toEqual({ status: 403, code: "PROJECT_PM_ONLY" });
  });
});
