import type { Note, NotesState } from "@/features/note/types";
import { parseNotesState, updateNote } from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { everyOrNull, fail, isRecord, ok, parsePositiveInt, storedData, type DemoAsyncHandler, type DemoContext, type DemoRequest, type DemoResult } from "@/mocks/demoApi/http";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { canReadSharedNote, projectNoteShares } from "@/mocks/demoApi/projectNotes";
import { addDays, isWorkday, nextWorkday } from "@/mocks/demoApi/riskEngine";
import { canViewRiskDetail } from "@/mocks/demoApi/riskModel";
import { buildRiskReportPdf, REPORT_TEXT as R } from "@/mocks/demoApi/riskReportPdf";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { noteSeed } from "@/mocks/notes";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 데모 프로젝트 노트 보고서 API(Confluence 11·11-1, SCRUM-154). 실제 서버와 같은 경로·본문·오류 코드로 답한다.
 * AI 요약 대신 고른 노트의 목록 항목을 규칙으로 나눠 초안을 만든다(ranked=false).
 * BE가 추가하기로 한 확장(목록 size·sort·total, noteOutdated, PUT /{id}/note, 리스크 PDF 노트 반영)도 같은 이름으로 답한다.
 * 리스크 PDF는 데모 리스크 API(수동 분석·리포트)를 불러 만들고, 만든 PDF를 저장해 둔다(명세: PDF 자체를 보관).
 */

export const DEMO_NOTE_REPORT_STORAGE_KEY = "coreviaai-demo-api-note-reports-v1";

type Kind = "WEEKLY" | "PROGRESS" | "MEETING" | "RISK";
const KINDS: Kind[] = ["WEEKLY", "PROGRESS", "MEETING", "RISK"];
const TAG: Record<Exclude<Kind, "RISK">, string> = { WEEKLY: "WEEKLY_REPORT", PROGRESS: "PROGRESS_REPORT", MEETING: "MEETING" };
const SOURCE_MAX = 50;
const NOTE_MAX = 30;
const TITLE_MAX = 200;
const BODY_MAX = 50_000;
const SEARCH_MAX = 200;
const PAGE_MAX = 100_000;
const PAGE_SIZES = [10, 20, 50];
const RISK_PERIOD_MAX = 90;
const SECTION_ITEMS = 8;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 데모 초안 문구(서버가 만들어 주는 보고서 본문을 흉내 낸 것이라 FE 라벨로 등록하지 않는다) */
const T = {
  weeklyTitle: "주간 보고서",
  progressTitle: "진행 보고서",
  meetingTitle: "회의록",
  project: "프로젝트",
  period: "보고 기간",
  basis: "실적 기준일",
  weeklyDone: "금주 실적",
  weeklyNext: "차주 계획",
  issues: "이슈 및 요청 사항",
  progressSummary: "누적 진행 현황",
  progressSummaryText: "선택한 참조 자료 {count}건을 바탕으로 주요 실적과 향후 계획을 정리했습니다.",
  progressDone: "주요 수행 실적",
  progressIssues: "주요 이슈 및 확인 사항",
  progressNext: "향후 추진 계획",
  risk: "AI 리스크 분석 결과",
  riskNone: "보고 기간에 공식 자동 분석 기록이 없어 미분석으로 표시합니다.",
  riskLatest: "최신 리스크 점수: {score}점 (기준일 {date})",
  riskMax: "기간 중 최고 리스크 점수: {score}점 (기준일 {date})",
  meetingOverview: "회의 개요",
  meetingOverviewText: "회의 기록 {count}건 ({start} ~ {end})",
  meetingTopics: "주요 논의",
  meetingDecisions: "결정 사항",
  meetingActions: "후속 조치",
  sources: "참조 자료",
  personalSource: "개인 노트 · {date}",
  none: "참조 자료에서 찾은 항목이 없습니다.",
  noIssue: "특이 사항 없음",
  riskNote: "리스크 분석 PDF는 프로젝트 보고서 탭에서 내려받을 수 있습니다.",
};
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));

interface StoredReport {
  id: string;
  projectId: string;
  authorId: string;
  kind: Kind;
  title: string;
  /** Markdown 본문. 리스크는 null */
  body: string | null;
  start: string;
  end: string;
  createdAt: string;
  publishedAt: string | null;
  /** 복사한 프로젝트 노트(데모 노트 ID) */
  noteId: string | null;
  /** 노트에 반영했을 때의 revision. 지금 revision과 다르면 노트가 예전 내용이다 */
  noteRevision: number | null;
  revision: number;
  personalReview: boolean;
  snapshotId: number | null;
  baseDate: string | null;
  /** 저장한 리스크 PDF. 시드 보고서는 null(내려받을 때 요약만 담아 만든다) */
  pdf: string | null;
}

const isStored = (v: unknown): v is StoredReport =>
  isRecord(v) && typeof v.id === "string" && typeof v.projectId === "string" && typeof v.authorId === "string" && KINDS.includes(v.kind as Kind) && typeof v.title === "string" && typeof v.revision === "number";

const seedReport = (id: number, authorId: string, kind: Kind, title: string, start: string, end: string, publishedAt: string, body: string | null): StoredReport => ({
  id: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
  projectId: "p1",
  authorId,
  kind,
  title,
  body,
  start,
  end,
  createdAt: publishedAt,
  publishedAt,
  noteId: null,
  noteRevision: null,
  revision: 0,
  personalReview: false,
  snapshotId: kind === "RISK" ? 8000 + id : null,
  baseDate: kind === "RISK" ? addDays(start, -1) : null,
  pdf: null,
});

const weeklyBody = (done: string, next: string) => `## ${T.weeklyDone}\n\n- ${done}\n\n## ${T.weeklyNext}\n\n- ${next}\n\n## ${T.issues}\n\n- ${T.noIssue}\n`;

/** 시드: p1에 김서연(u1)·박지훈(u2)이 발행한 보고서 12건(목록 쪽 넘김을 볼 수 있게) */
const seed = (): StoredReport[] => [
  seedReport(1, "u1", "WEEKLY", "통합 테스트 준비 및 AI 개발 주간 보고", "2026-12-07", "2026-12-13", "2026-12-12T09:20:00.000Z", weeklyBody("AI 리스크 화면 연동 완료", "통합 테스트 시나리오 작성")),
  seedReport(2, "u1", "PROGRESS", "AI 기능 개발 및 통합 점검 현황", "2026-11-24", "2026-12-11", "2026-12-11T07:40:00.000Z", `## ${T.progressDone}\n\n- 요구사항 정리 및 개발 범위 확정\n- API 개발 진행\n\n## ${T.progressNext}\n\n- 통합 테스트 준비\n`),
  seedReport(3, "u1", "MEETING", "개발 및 통합 테스트 준비 회의 종합", "2026-12-08", "2026-12-10", "2026-12-10T06:00:00.000Z", `## ${T.meetingDecisions}\n\n- 통합 테스트는 12월 셋째 주에 시작한다\n\n## ${T.meetingActions}\n\n- 테스트 계정 준비\n`),
  seedReport(4, "u2", "RISK", "통합 테스트 기간 리스크 점검", "2026-12-08", "2026-12-12", "2026-12-08T05:10:00.000Z", null),
  seedReport(5, "u1", "WEEKLY", "AI 기능 검증 주간 실적", "2026-11-30", "2026-12-06", "2026-12-05T06:15:00.000Z", weeklyBody("AI 초안 검증 완료", "리스크 분석 화면 연동")),
  seedReport(6, "u2", "PROGRESS", "개발 착수부터 통합 점검까지", "2026-11-02", "2026-12-04", "2026-12-04T08:40:00.000Z", `## ${T.progressDone}\n\n- 개발 환경 구성 및 DB 설계 완료\n`),
  seedReport(7, "u1", "RISK", "개발 일정 영향 검토", "2026-12-01", "2026-12-05", "2026-12-01T01:00:00.000Z", null),
  seedReport(8, "u2", "WEEKLY", "11월 넷째 주 개발 실적", "2026-11-23", "2026-11-29", "2026-11-27T08:30:00.000Z", weeklyBody("로그인 화면 개발 완료", "결재 화면 설계")),
  seedReport(9, "u1", "RISK", "API 개발 일정 및 인력 리스크 분석", "2026-11-24", "2026-11-28", "2026-11-24T08:10:00.000Z", null),
  seedReport(10, "u2", "WEEKLY", "화면 연동 주간 진행 현황", "2026-11-16", "2026-11-22", "2026-11-20T04:40:00.000Z", weeklyBody("대시보드 화면 연동", "API 오류 처리 보완")),
  seedReport(11, "u1", "MEETING", "요구사항 확정 회의 정리", "2026-11-10", "2026-11-12", "2026-11-12T05:00:00.000Z", `## ${T.meetingDecisions}\n\n- MVP 화면 범위 확정\n`),
  seedReport(12, "u1", "PROGRESS", "설계 단계 진행 보고", "2026-10-05", "2026-11-06", "2026-11-06T07:00:00.000Z", `## ${T.progressDone}\n\n- 화면 설계서 1차 완료\n`),
];

/** 서울 기준 날짜(노트 작성일) */
const seoulDate = (iso: string) => {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : new Date(time + 9 * 3_600_000).toISOString().slice(0, 10);
};
const mondayOf = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
};
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const spanDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
const workdaysIn = (from: string, to: string) => {
  let count = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isWorkday(d)) count += 1;
  return count;
};

const readBlobText = (blob: Blob) =>
  typeof blob.text === "function"
    ? blob.text()
    : new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });

/** Markdown 노트에서 목록·문단을 뽑는다. done은 체크한 항목, todo는 체크하지 않은 항목 */
const extractLines = (markdown: string) => {
  const done: string[] = [];
  const todo: string[] = [];
  const items: string[] = [];
  markdown.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("|") || line.startsWith(">")) return;
    const checked = /^[-*]\s+\[[xX]\]\s+(.+)$/.exec(line);
    const unchecked = /^[-*]\s+\[\s\]\s+(.+)$/.exec(line);
    const bullet = /^(?:[-*]|\d+\.)\s+(.+)$/.exec(line);
    if (checked) done.push(checked[1]);
    else if (unchecked) todo.push(unchecked[1]);
    else if (bullet) items.push(bullet[1]);
  });
  return { done, todo, items };
};
const ISSUE = /이슈|지연|위험|리스크|확인 필요|요청|보류|문제/;
const DECISION = /결론|결정|확정|합의/;
const bullets = (lines: string[], empty = T.none) => {
  const unique = [...new Set(lines.map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, SECTION_ITEMS);
  return (unique.length > 0 ? unique : [empty]).map((line) => `- ${line}`).join("\n");
};

interface Scope {
  state: DemoState;
  project: Project;
  projectNumber: number;
  me: string;
}

export const createNoteReportHandler = function (context: DemoContext, dispatch: (request: DemoRequest) => Promise<DemoResult>): DemoAsyncHandler {
  const store = storedData<StoredReport[]>(context.storage, DEMO_NOTE_REPORT_STORAGE_KEY, (raw) => everyOrNull<StoredReport>(raw, isStored), seed);
  const notesStore = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));
  const today = TODAY;

  const call = (method: string, path: string, body: Record<string, unknown> | null = null) => dispatch({ method, url: new URL(path, "http://demo.invalid"), body, form: null });

  const noteOn = (project: Project) => effectiveFeatures(project).includes("note");
  const wbsOn = (project: Project) => effectiveFeatures(project).includes("wbs");
  const riskViewer = (scope: Scope) => canViewRiskDetail(scope.state.users.find((u) => u.id === scope.me)) && wbsOn(scope.project);
  const isPm = (scope: Scope) => scope.project.pmId === scope.me || scope.project.members.some((m) => m.userId === scope.me && m.role === "pm");
  const notFound = () => fail(404, DEMO_TEXT.noteNotFound, "NOTE_NOT_FOUND");
  const badRange = () => fail(400, DEMO_TEXT.invalidRequest, "INVALID_QUERY_RANGE");
  const archived = () => fail(409, DEMO_TEXT.projectArchivedReadOnly, "PROJECT_ARCHIVED_READ_ONLY");
  const noteMissing = (scope: Scope) => (noteOn(scope.project) ? null : fail(404, DEMO_TEXT.projectNotFound, "PROJECT_NOT_FOUND"));

  const readNotes = () => notesStore.read().notes;
  /** 보고서가 가리키는 노트가 지워졌으면 연결이 없는 것으로 본다 */
  const linkedNote = (report: StoredReport) => (report.noteId && readNotes().some((note) => note.id === report.noteId) ? report.noteId : null);

  const view = (report: StoredReport, withBody: boolean) => {
    const noteId = linkedNote(report);
    return {
      id: report.id,
      kind: report.kind,
      title: report.title,
      body: withBody && report.kind !== "RISK" ? report.body : null,
      start: report.start,
      end: report.end,
      authorId: toDemoNumber("user", report.authorId),
      publishedAt: report.publishedAt,
      noteId: noteId ? toDemoNumber("note", noteId) : null,
      noteOutdated: Boolean(noteId) && report.noteRevision !== report.revision,
      revision: report.revision,
      personalReview: report.publishedAt === null && report.personalReview,
      ranked: false,
      serverMetrics: null,
      worklogReview: [],
      tag: report.kind === "RISK" ? null : TAG[report.kind],
      format: report.kind === "RISK" ? "PDF" : "HTML",
      snapshotId: report.snapshotId,
      baseDate: report.baseDate,
    };
  };

  /** 이 프로젝트에서 요청자가 볼 수 있는 보고서. 초안은 작성자만, PDF는 리스크 상세 권한과 WBS가 있어야 한다 */
  const visible = (scope: Scope, report: StoredReport) =>
    report.projectId === scope.project.id && (report.publishedAt !== null || report.authorId === scope.me) && (report.kind !== "RISK" || riskViewer(scope));

  const findReport = (scope: Scope, rawId: string) => {
    if (!UUID.test(rawId)) return null;
    const report = store.read().find((item) => item.id === rawId);
    return report && visible(scope, report) ? report : null;
  };

  const save = (next: StoredReport[]) => (store.write(next) ? null : fail(500, DEMO_TEXT.storageFailed));
  const replace = (report: StoredReport) => save(store.read().map((item) => (item.id === report.id ? report : item)));

  /* ===== 참조 노트 ===== */

  /** 보고 종류의 기간. 주간은 고른 주(월~일), 그 외는 프로젝트 시작일~오늘. 쓸 수 없으면 null */
  const sourcePeriod = (scope: Scope, kind: Kind, rawWeek: string | null | undefined) => {
    if (kind === "RISK") return null;
    const projectStart = scope.project.startDate;
    if (kind !== "WEEKLY") return projectStart <= today ? { start: projectStart, end: today, weekStart: null } : null;
    if (rawWeek !== null && rawWeek !== undefined && !isDate(rawWeek)) return null;
    const monday = mondayOf(rawWeek ?? today);
    if (monday > today) return null;
    const start = monday < projectStart ? projectStart : monday;
    const sunday = addDays(monday, 6);
    const end = sunday > today ? today : sunday;
    return start <= end ? { start, end, weekStart: monday } : null;
  };

  /** 이 프로젝트에 공유된 노트 ID */
  const sharedIds = (scope: Scope) => new Set(projectNoteShares(context).read().filter((share) => share.projectId === scope.project.id).map((share) => share.noteId));
  /** 어느 프로젝트에도 공유하지 않은 노트 ID */
  const anyShared = () => new Set(projectNoteShares(context).read().map((share) => share.noteId));

  const candidates = (scope: Scope, kind: Exclude<Kind, "RISK">, period: { start: string; end: string }, personal: boolean) => {
    const shared = sharedIds(scope);
    const sharedAnywhere = anyShared();
    return readNotes().filter((note) => {
      const date = seoulDate(note.createdAt);
      if (!note.tags.includes(TAG[kind]) || date < period.start || date > period.end) return false;
      return personal ? note.ownerId === scope.me && !sharedAnywhere.has(note.id) : shared.has(note.id) && canReadSharedNote(context, scope.state, note.id, scope.me);
    });
  };

  const sources = (scope: Scope, query: URLSearchParams): DemoResult => {
    const kind = query.get("kind") as Kind;
    const personal = query.get("personal");
    if (!KINDS.includes(kind) || kind === "RISK" || (personal !== "true" && personal !== "false")) return badRange();
    if (kind !== "WEEKLY" && query.get("week") !== null) return badRange();
    const period = sourcePeriod(scope, kind, query.get("week"));
    if (!period) return badRange();
    const before = query.get("before") === null ? Number.MAX_SAFE_INTEGER : parsePositiveInt(query.get("before"));
    if (before === null) return badRange();
    const list = candidates(scope, kind, period, personal === "true")
      .map((note) => ({ note, number: toDemoNumber("note", note.id) }))
      .filter((item) => item.number < before)
      .sort((a, b) => b.number - a.number)
      .slice(0, SOURCE_MAX)
      .map(({ note, number }) => ({
        id: number,
        title: note.title,
        authorId: toDemoNumber("user", note.ownerId),
        date: seoulDate(note.createdAt),
        updatedAt: note.updatedAt,
        personal: personal === "true",
        selectedByDefault: personal !== "true",
      }));
    return ok(list);
  };

  /* ===== 초안 ===== */

  const riskSection = async (scope: Scope, start: string, end: string) => {
    const result = await call("GET", `/projects/${scope.projectNumber}/risk-score/history`);
    const items = result.ok && isRecord(result.data) && Array.isArray(result.data.items) ? result.data.items.filter(isRecord) : [];
    const inRange = items
      .filter((item) => typeof item.baseDate === "string" && typeof item.riskScore === "number" && item.baseDate >= start && item.baseDate <= end)
      .map((item) => ({ date: item.baseDate as string, score: item.riskScore as number }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (inRange.length === 0) return `- ${T.riskNone}`;
    const latest = inRange[inRange.length - 1];
    const max = inRange.reduce((top, item) => (item.score > top.score ? item : top), inRange[0]);
    return [`- ${fill(T.riskLatest, latest)}`, `- ${fill(T.riskMax, max)}`].join("\n");
  };

  const draftBody = async (scope: Scope, kind: Exclude<Kind, "RISK">, notes: Note[], start: string, end: string) => {
    const lines = notes.map((note) => extractLines(note.markdown));
    const done = lines.flatMap((l) => l.done);
    const todo = lines.flatMap((l) => l.todo);
    const items = lines.flatMap((l) => l.items);
    const users = new Map(scope.state.users.map((u) => [u.id, u.name]));
    const shared = sharedIds(scope);
    // 개인 노트는 제목을 가린다(명세: 개인 노트 제목은 출처에서 가린다)
    const refs = notes
      .map((note) => (shared.has(note.id) ? `${note.title} · ${seoulDate(note.createdAt)} · ${users.get(note.ownerId) ?? ""}` : fill(T.personalSource, { date: seoulDate(note.createdAt) })))
      .map((line) => `- ${line}`)
      .join("\n");
    const meta = `**${T.project}:** ${scope.project.name}  \n**${T.period}:** ${start} ~ ${end}  \n**${T.basis}:** ${today}`;
    const issueLines = [...items, ...todo].filter((line) => ISSUE.test(line));
    if (kind === "WEEKLY") {
      return [meta, `## ${T.weeklyDone}`, bullets([...done, ...items.filter((line) => !ISSUE.test(line))]), `## ${T.weeklyNext}`, bullets(todo), `## ${T.issues}`, bullets(issueLines, T.noIssue), `## ${T.risk}`, await riskSection(scope, start, end), `## ${T.sources}`, refs].join("\n\n");
    }
    if (kind === "PROGRESS") {
      return [
        meta,
        `## ${T.progressSummary}`,
        fill(T.progressSummaryText, { count: notes.length }),
        `## ${T.progressDone}`,
        bullets([...done, ...items.filter((line) => !ISSUE.test(line))]),
        `## ${T.progressIssues}`,
        bullets(issueLines, T.noIssue),
        `## ${T.progressNext}`,
        bullets(todo),
        `## ${T.risk}`,
        await riskSection(scope, start, end),
        `## ${T.sources}`,
        refs,
      ].join("\n\n");
    }
    return [
      meta,
      `## ${T.meetingOverview}`,
      fill(T.meetingOverviewText, { count: notes.length, start, end }),
      `## ${T.meetingTopics}`,
      bullets(items.filter((line) => !DECISION.test(line))),
      `## ${T.meetingDecisions}`,
      bullets([...items, ...done].filter((line) => DECISION.test(line)), T.noIssue),
      `## ${T.meetingActions}`,
      bullets(todo),
      `## ${T.sources}`,
      refs,
    ].join("\n\n");
  };

  const createDraft = async (scope: Scope, body: Record<string, unknown> | null): Promise<DemoResult> => {
    if (scope.project.archivedAt) return archived();
    const kind = body?.kind as Kind;
    if (!KINDS.includes(kind) || kind === "RISK") return badRange();
    const ids = body?.noteIds;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > NOTE_MAX || !ids.every((id) => Number.isInteger(id) && (id as number) > 0) || new Set(ids).size !== ids.length) return badRange();
    if (kind !== "WEEKLY" && body?.week !== undefined && body?.week !== null) return badRange();
    const period = sourcePeriod(scope, kind, body?.week as string | null | undefined);
    if (!period) return badRange();
    const allowed = new Map([...candidates(scope, kind, period, false), ...candidates(scope, kind, period, true)].map((note) => [toDemoNumber("note", note.id), note]));
    const picked = (ids as number[]).map((id) => allowed.get(id));
    if (picked.some((note) => !note)) return notFound();
    const notes = picked as Note[];
    const dates = notes.map((note) => seoulDate(note.createdAt)).sort();
    const start = kind === "WEEKLY" ? (period.weekStart as string) : dates[0];
    const end = kind === "WEEKLY" ? addDays(period.weekStart as string, 6) : kind === "PROGRESS" ? today : dates[dates.length - 1];
    const titleOf = { WEEKLY: T.weeklyTitle, PROGRESS: T.progressTitle, MEETING: T.meetingTitle }[kind];
    const shared = sharedIds(scope);
    const report: StoredReport = {
      id: newRequestId(),
      projectId: scope.project.id,
      authorId: scope.me,
      kind,
      title: `${titleOf} · ${start} ~ ${end}`,
      body: await draftBody(scope, kind, notes, start, end),
      start,
      end,
      createdAt: context.now().toISOString(),
      publishedAt: null,
      noteId: null,
      noteRevision: null,
      revision: 0,
      personalReview: notes.some((note) => !shared.has(note.id)),
      snapshotId: null,
      baseDate: null,
      pdf: null,
    };
    // 지난 초안이 쌓이지 않게, 이 사람이 이 프로젝트에서 만든 발행 전 초안은 하루가 지나면 지운다
    const dayAgo = context.now().getTime() - 86_400_000;
    const kept = store.read().filter((item) => !(item.publishedAt === null && item.authorId === scope.me && Date.parse(item.createdAt) < dayAgo));
    return save([...kept, report]) ?? ok(view(report, true));
  };

  /* ===== 목록·상세·발행·삭제 ===== */

  const list = (scope: Scope, query: URLSearchParams): DemoResult => {
    const kind = query.get("kind");
    if (kind !== null && !KINDS.includes(kind as Kind)) return badRange();
    const search = (query.get("search") ?? "").trim();
    const page = query.get("page") === null ? 1 : parsePositiveInt(query.get("page"));
    const size = query.get("size") === null ? 10 : Number(query.get("size"));
    const sort = query.get("sort") ?? "latest";
    if (search.length > SEARCH_MAX || page === null || page > PAGE_MAX || !PAGE_SIZES.includes(size) || (sort !== "latest" && sort !== "oldest")) return badRange();
    const keyword = search.toLowerCase();
    const items = store
      .read()
      .filter((report) => report.publishedAt !== null && visible(scope, report) && (kind === null || report.kind === kind) && report.title.toLowerCase().includes(keyword))
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || b.id.localeCompare(a.id));
    const ordered = sort === "oldest" ? items.reverse() : items;
    return ok({ items: ordered.slice((page - 1) * size, page * size).map((report) => view(report, false)), total: ordered.length, page, size });
  };

  const publish = (scope: Scope, report: StoredReport, body: Record<string, unknown> | null): DemoResult => {
    if (report.authorId !== scope.me) return notFound();
    if (scope.project.archivedAt) return archived();
    if (report.kind === "RISK") return fail(400, DEMO_TEXT.invalidRequest, "INVALID_QUERY_RANGE");
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const text = typeof body?.body === "string" ? body.body : "";
    if (!title || title.length > TITLE_MAX || !text.trim() || text.length > BODY_MAX || body?.confirmed !== true || typeof body?.revision !== "number") return fail(400, DEMO_TEXT.invalidRequest);
    if (body.revision !== report.revision) return fail(409, DEMO_TEXT.concurrentModification, "REQUEST_ID_CONFLICT");
    const changed = report.publishedAt === null || title !== report.title || text !== report.body;
    const next: StoredReport = {
      ...report,
      title,
      body: text,
      publishedAt: report.publishedAt ?? context.now().toISOString(),
      revision: changed ? report.revision + 1 : report.revision,
    };
    return replace(next) ?? ok(view(next, true));
  };

  const remove = (scope: Scope, report: StoredReport, query: URLSearchParams): DemoResult => {
    if (report.authorId !== scope.me) return notFound();
    if (report.publishedAt !== null && scope.project.archivedAt) return archived();
    const revision = query.get("revision");
    if (revision === null || !/^\d+$/.test(revision)) return fail(400, DEMO_TEXT.invalidRequest);
    if (Number(revision) !== report.revision) return fail(409, DEMO_TEXT.concurrentModification, "REQUEST_ID_CONFLICT");
    // 복사한 노트와 원본 분석은 지우지 않는다
    return save(store.read().filter((item) => item.id !== report.id)) ?? { ok: true, data: null };
  };

  /* ===== 노트 반영 ===== */

  const noteText = (report: StoredReport) =>
    report.kind === "RISK" ? [`## ${report.title}`, `**${T.period}:** ${report.start} ~ ${report.end}`, T.riskNote].join("\n\n") : (report.body ?? "");

  const noteGate = (scope: Scope, report: StoredReport) => {
    if (report.authorId !== scope.me || report.publishedAt === null || !noteOn(scope.project)) return notFound();
    if (scope.project.archivedAt) return archived();
    const gate = demoActionGate(context, { state: scope.state, project: scope.project, me: scope.me }, "NOTE_EDIT");
    return gate.pass === false ? gate.result : null;
  };

  const copyToNote = async (scope: Scope, report: StoredReport, body: Record<string, unknown> | null): Promise<DemoResult> => {
    const denied = noteGate(scope, report);
    if (denied) return denied;
    const existing = linkedNote(report);
    if (existing) return ok(toDemoNumber("note", existing));
    if (typeof body?.folderId !== "number" || parsePositiveInt(String(body.folderId)) === null) return fail(400, DEMO_TEXT.invalidRequest);
    const created = await call("POST", `/projects/${scope.projectNumber}/project-notes`, { requestId: newRequestId(), folderId: body.folderId, title: report.title, content: noteText(report) });
    if (created.ok === false) {
      const failure = created.failure;
      return failure.kind === "http" && failure.status === 404 && failure.code !== "PROJECT_NOT_FOUND" ? fail(404, DEMO_TEXT.noteFolderNotFound, "NOTE_FOLDER_NOT_FOUND") : created;
    }
    const noteId = fromDemoNumber("note", created.data as number);
    const tags = report.kind === "RISK" ? [] : [TAG[report.kind]];
    if (!notesStore.write(updateNote(notesStore.read(), scope.me, noteId, { tags }, context.now().toISOString()))) return fail(500, DEMO_TEXT.storageFailed);
    return replace({ ...report, noteId, noteRevision: report.revision }) ?? ok(created.data);
  };

  const resyncNote = (scope: Scope, report: StoredReport): DemoResult => {
    const denied = noteGate(scope, report);
    if (denied) return denied;
    const noteId = linkedNote(report);
    if (!noteId) return notFound();
    const next = updateNote(notesStore.read(), scope.me, noteId, { title: report.title, markdown: noteText(report) }, context.now().toISOString());
    if (!notesStore.write(next)) return fail(500, DEMO_TEXT.storageFailed);
    return replace({ ...report, noteRevision: report.revision }) ?? ok(toDemoNumber("note", noteId));
  };

  /* ===== 파일 ===== */

  const riskPdfOf = (scope: Scope, report: StoredReport) =>
    report.pdf ??
    buildRiskReportPdf({
      projectName: scope.project.name,
      baseDate: report.baseDate ?? report.start,
      snapshotId: report.snapshotId ?? 0,
      ruleVersion: "DEMO-1",
      summary: [[R.end, `${report.start} ~ ${report.end}`]],
      delays: [],
      persons: [],
      impacts: [],
      actions: [],
    });

  const download = (scope: Scope, report: StoredReport, type: string): DemoResult => {
    if (type === "pdf") {
      if (report.kind !== "RISK") return notFound();
      return ok(new Blob([riskPdfOf(scope, report)], { type: "application/pdf" }));
    }
    if (report.kind === "RISK") return fail(400, DEMO_TEXT.invalidRequest, "INVALID_QUERY_RANGE");
    const markdown = `# ${report.title}\n\n${report.body ?? ""}`;
    if (type === "markdown") return ok(new Blob([markdown], { type: "text/markdown;charset=UTF-8" }));
    // 원시 HTML을 실행하지 않도록 본문은 글자로만 넣는다
    const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${escape(report.title)}</title></head><body><pre style="white-space:pre-wrap;font-family:sans-serif">${escape(markdown)}</pre></body></html>`;
    return ok(new Blob([html], { type: "text/html;charset=UTF-8" }));
  };

  /* ===== 리스크 PDF ===== */

  /** 기본 종료일: 프로젝트 종료일이 시작일 이후면 min(종료일, 시작일+89일), 아니면 5영업일 */
  const riskPeriod = (scope: Scope, query: URLSearchParams): DemoResult => {
    if (scope.project.startDate > today) return badRange();
    const start = nextWorkday(today);
    const rawStart = query.get("start");
    if (rawStart !== null && rawStart !== start) return badRange();
    const projectEnd = scope.project.endDate && scope.project.endDate >= start ? scope.project.endDate : null;
    let fallback = start;
    for (let i = 1; i < 5; i += 1) fallback = nextWorkday(fallback);
    const limit = addDays(start, RISK_PERIOD_MAX - 1);
    const defaultEnd = projectEnd ? (projectEnd < limit ? projectEnd : limit) : fallback;
    const rawEnd = query.get("end");
    const end = rawEnd ?? defaultEnd;
    if (!isDate(end) || end < start || spanDays(start, end) > RISK_PERIOD_MAX || (projectEnd && end > projectEnd) || workdaysIn(start, end) < 1) return badRange();
    return ok({ asOf: today, start, end, workdays: workdaysIn(start, end) });
  };

  const createRiskPdf = async (scope: Scope, body: Record<string, unknown> | null): Promise<DemoResult> => {
    if (!isPm(scope)) return fail(403, DEMO_TEXT.riskPmOnly, "PROJECT_PM_ONLY");
    if (!wbsOn(scope.project)) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
    if (!riskViewer(scope)) return fail(403, DEMO_TEXT.riskDetailForbidden, "PROJECT_ACTION_FORBIDDEN");
    if (scope.project.archivedAt) return archived();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const snapshotId = typeof body?.snapshotId === "number" && Number.isInteger(body.snapshotId) && body.snapshotId > 0 ? body.snapshotId : null;
    if (!title || title.length > TITLE_MAX || snapshotId === null) return fail(400, DEMO_TEXT.invalidRequest);
    const analysis = await call("GET", `/projects/${scope.projectNumber}/risk-analyses/${snapshotId}`);
    if (analysis.ok === false || !isRecord(analysis.data)) return fail(404, DEMO_TEXT.riskSnapshotNotFound, "RISK_SNAPSHOT_NOT_FOUND");
    const { startDate, endDate, baseDate } = analysis.data;
    if (!isDate(startDate) || !isDate(endDate)) return fail(404, DEMO_TEXT.riskSnapshotNotFound, "RISK_SNAPSHOT_NOT_FOUND");
    const file = await call("GET", `/projects/${scope.projectNumber}/risk-report?snapshotId=${snapshotId}`);
    if (file.ok === false || !(file.data instanceof Blob)) return fail(500, DEMO_TEXT.storageFailed);
    const now = context.now().toISOString();
    const report: StoredReport = {
      id: newRequestId(),
      projectId: scope.project.id,
      authorId: scope.me,
      kind: "RISK",
      title,
      body: null,
      start: startDate,
      end: endDate,
      createdAt: now,
      publishedAt: now,
      noteId: null,
      noteRevision: null,
      revision: 0,
      personalReview: false,
      snapshotId,
      baseDate: isDate(baseDate) ? baseDate : null,
      pdf: await readBlobText(file.data),
    };
    return save([...store.read(), report]) ?? ok(view(report, false));
  };

  /* ===== 경로 ===== */

  const scopeOf = (raw: string): Scope | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const projectNumber = parsePositiveInt(raw);
    const project = projectNumber === null ? undefined : state.projects.find((p) => p.id === fromDemoNumber("project", projectNumber));
    const me = state.currentUserId;
    // 실제 구성원만 쓴다(명세: 비구성원은 404 PROJECT_NOT_FOUND)
    if (!project || projectNumber === null || !canSeeDemoProject(context, state, project, me) || demoMemberRoles(project, me).length === 0) {
      return fail(404, DEMO_TEXT.projectNotFound, "PROJECT_NOT_FOUND");
    }
    return { state, project, projectNumber, me };
  };

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/note-reports((?:\/[^/]+)*)$/.exec(url.pathname);
    if (!match) return null;
    const scope = scopeOf(match[1]);
    if (!("project" in scope)) return scope;
    const [first, second, extra] = match[2].split("/").filter(Boolean);
    const only = (expected: string, run: () => DemoResult | Promise<DemoResult>) => (method === expected ? run() : fail(404, DEMO_TEXT.notFound));
    if (extra !== undefined) return fail(404, DEMO_TEXT.notFound);
    if (first === undefined) return only("GET", () => list(scope, url.searchParams));
    if (first === "sources" && !second) return only("GET", () => noteMissing(scope) ?? sources(scope, url.searchParams));
    if (first === "drafts" && !second) return only("POST", () => noteMissing(scope) ?? createDraft(scope, body));
    if (first === "risk-period" && !second) return only("GET", () => riskPeriod(scope, url.searchParams));
    if (first === "risk-pdf" && !second) return only("POST", () => createRiskPdf(scope, body));
    const report = findReport(scope, first);
    if (!report) return notFound();
    if (!second) {
      if (method === "GET") return ok(view(report, true));
      if (method === "PUT") return publish(scope, report, body);
      if (method === "DELETE") return remove(scope, report, url.searchParams);
      return fail(404, DEMO_TEXT.notFound);
    }
    if (second === "note") {
      if (method === "POST") return copyToNote(scope, report, body);
      if (method === "PUT") return resyncNote(scope, report);
      return fail(404, DEMO_TEXT.notFound);
    }
    if (["markdown", "html", "pdf"].includes(second)) return only("GET", () => download(scope, report, second));
    return fail(404, DEMO_TEXT.notFound);
  };
};
