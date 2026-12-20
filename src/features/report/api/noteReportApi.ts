import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 노트 보고서(Confluence 11·11-1, SCRUM-154, FR-RPT-01).
 * 노트로 주간·진행 보고서·회의록 초안을 만들고, 작성자가 고쳐 발행한다. 리스크 PDF도 같은 목록에 저장한다.
 *
 * 명세에 아직 없는 확장(BE가 추가하기로 한 것)은 아래 이름을 가정하고, 응답이 예전 모양이어도 깨지지 않게 받는다.
 * - 목록: size(10·20·50)·sort(latest|oldest) 쿼리, 응답 {items, total}. 예전처럼 배열만 오면 총건수는 모른다(null)
 * - View.noteOutdated: 노트로 복사한 뒤 보고서가 바뀌었으면 true. 없으면 false
 * - PUT /{id}/note: 연결 노트를 보고서 현재 내용으로 다시 반영
 * - 리스크 PDF도 POST /{id}/note로 노트에 반영
 */

export const REPORT_KINDS = ["RISK", "PROGRESS", "WEEKLY", "MEETING"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const isReportKind = (value: unknown): value is ReportKind => typeof value === "string" && (REPORT_KINDS as readonly string[]).includes(value);
/** 노트로 초안을 만드는 종류(리스크는 수동 분석으로 PDF를 만든다) */
export type NoteReportKind = Exclude<ReportKind, "RISK">;

export const REPORT_PAGE_SIZES = [10, 20, 50] as const;
export type ReportSort = "latest" | "oldest";
export const REPORT_TITLE_MAX = 200;
export const REPORT_BODY_MAX = 50_000;
export const REPORT_SEARCH_MAX = 200;
export const REPORT_NOTE_MAX = 30;

export interface ReportSource {
  id: number;
  title: string;
  authorId: number | null;
  /** 노트 작성일(서울 기준 YYYY-MM-DD) */
  date: string;
  updatedAt: string;
  personal: boolean;
  selectedByDefault: boolean;
}

export interface NoteReport {
  id: string;
  kind: ReportKind;
  title: string;
  /** 상세의 Markdown 본문. 목록·PDF는 null */
  body: string | null;
  start: string;
  end: string;
  authorId: number | null;
  /** 최초 발행 시각. 초안은 null */
  publishedAt: string | null;
  noteId: number | null;
  /** 노트로 복사한 뒤 보고서가 바뀌었는지(확장) */
  noteOutdated: boolean;
  revision: number;
  personalReview: boolean;
  ranked: boolean;
  format: "HTML" | "PDF";
  snapshotId: number | null;
  baseDate: string | null;
}

export interface ReportPage {
  items: NoteReport[];
  /** 서버가 총건수를 주지 않으면 null(다음 쪽 여부는 items 수로 짐작) */
  total: number | null;
}

export interface RiskPeriod {
  asOf: string;
  start: string;
  end: string;
  workdays: number;
}

type Dto = Record<string, unknown>;
const isObj = (v: unknown): v is Dto => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const intOrNull = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const badResponse = <T>(): ApiResult<T> => ({ ok: false, failure: { kind: "http", status: 500, code: null, message: null } });
const base = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/note-reports`;
const one = (projectId: number, id: string) => `${base(projectId)}/${encodeURIComponent(id)}`;

export const toReportSource = (dto: unknown): ReportSource | null => {
  if (!isObj(dto) || intOrNull(dto.id) === null || (dto.id as number) <= 0) return null;
  return {
    id: dto.id as number,
    title: str(dto.title),
    authorId: intOrNull(dto.authorId),
    date: DATE.test(str(dto.date)) ? str(dto.date) : "",
    updatedAt: str(dto.updatedAt),
    personal: dto.personal === true,
    selectedByDefault: dto.selectedByDefault === true,
  };
};

export const toNoteReport = (dto: unknown): NoteReport | null => {
  if (!isObj(dto) || typeof dto.id !== "string" || dto.id === "" || !isReportKind(dto.kind)) return null;
  const revision = intOrNull(dto.revision);
  if (revision === null) return null;
  return {
    id: dto.id,
    kind: dto.kind,
    title: str(dto.title),
    body: typeof dto.body === "string" ? dto.body : null,
    start: str(dto.start),
    end: str(dto.end),
    authorId: intOrNull(dto.authorId),
    publishedAt: strOrNull(dto.publishedAt),
    noteId: intOrNull(dto.noteId),
    noteOutdated: dto.noteOutdated === true,
    revision,
    personalReview: dto.personalReview === true,
    ranked: dto.ranked === true,
    format: dto.format === "PDF" || dto.kind === "RISK" ? "PDF" : "HTML",
    snapshotId: intOrNull(dto.snapshotId),
    baseDate: strOrNull(dto.baseDate),
  };
};

const reports = (value: unknown) => (Array.isArray(value) ? value.map(toNoteReport).filter((item): item is NoteReport => item !== null) : []);

/** 목록 응답. 명세는 배열, 확장은 {items, total} */
export const toReportPage = (value: unknown): ReportPage => {
  if (Array.isArray(value)) return { items: reports(value), total: null };
  if (!isObj(value)) return { items: [], total: null };
  const total = intOrNull(value.total ?? value.totalCount);
  return { items: reports(value.items), total: total !== null && total >= 0 ? total : null };
};

const mapReport = (result: ApiResult<unknown>): ApiResult<NoteReport> => {
  if (result.ok === false) return result;
  const report = toNoteReport(result.data);
  return report ? { ok: true, data: report } : badResponse();
};

/** GET .../note-reports/sources — 참조할 수 있는 노트(개인 또는 프로젝트) */
export const fetchReportSources = async function ({ projectId, kind, personal, week, signal }: { projectId: number; kind: NoteReportKind; personal: boolean; week?: string; signal?: AbortSignal }): Promise<ApiResult<ReportSource[]>> {
  const query = new URLSearchParams({ kind, personal: String(personal) });
  if (kind === "WEEKLY" && week) query.set("week", week);
  const result = await apiRequest<unknown>({ path: `${base(projectId)}/sources?${query.toString()}`, signal });
  if (result.ok === false) return result;
  return { ok: true, data: Array.isArray(result.data) ? result.data.map(toReportSource).filter((item): item is ReportSource => item !== null) : [] };
};

/** POST .../note-reports/drafts — 비공개 초안. 호출마다 새 초안이 생기므로 부르는 쪽이 중복 제출을 막는다 */
export const createReportDraft = async function ({ projectId, kind, week, noteIds, signal }: { projectId: number; kind: NoteReportKind; week?: string; noteIds: number[]; signal?: AbortSignal }) {
  const body = kind === "WEEKLY" && week ? { kind, week, noteIds } : { kind, noteIds };
  // AI 요약은 30초 안팎이 걸린다(인수 기준). 공통 timeout보다 넉넉히 둔다
  return mapReport(await apiRequest<unknown>({ method: "POST", path: `${base(projectId)}/drafts`, body, signal, timeoutMs: 60_000 }));
};

export interface ReportListQuery {
  projectId: number;
  kind?: ReportKind;
  search?: string;
  page: number;
  size: number;
  sort: ReportSort;
  signal?: AbortSignal;
}

/** GET .../note-reports — 발행본 목록(최초 발행 시각 순) */
export const fetchReports = async function ({ projectId, kind, search, page, size, sort, signal }: ReportListQuery): Promise<ApiResult<ReportPage>> {
  const query = new URLSearchParams({ page: String(page), size: String(size), sort });
  if (kind) query.set("kind", kind);
  const keyword = search?.trim();
  if (keyword) query.set("search", keyword);
  const result = await apiRequest<unknown>({ path: `${base(projectId)}?${query.toString()}`, signal });
  return result.ok === false ? result : { ok: true, data: toReportPage(result.data) };
};

export const fetchReport = async function ({ projectId, id, signal }: { projectId: number; id: string; signal?: AbortSignal }) {
  return mapReport(await apiRequest<unknown>({ path: one(projectId, id), signal }));
};

/** PUT .../note-reports/{id} — 초안 발행 또는 발행본 수정 */
export const saveReport = async function ({ projectId, id, title, body, revision, signal }: { projectId: number; id: string; title: string; body: string; revision: number; signal?: AbortSignal }) {
  return mapReport(await apiRequest<unknown>({ method: "PUT", path: one(projectId, id), body: { title: title.trim(), body, revision, confirmed: true }, signal }));
};

export const deleteReport = async function ({ projectId, id, revision, signal }: { projectId: number; id: string; revision: number; signal?: AbortSignal }): Promise<ApiResult<null>> {
  const result = await apiRequest<unknown>({ method: "DELETE", path: `${one(projectId, id)}?revision=${encodeURIComponent(String(revision))}`, signal });
  return result.ok === false ? result : { ok: true, data: null };
};

const noteIdResult = (result: ApiResult<unknown>): ApiResult<number> => {
  if (result.ok === false) return result;
  return typeof result.data === "number" && Number.isInteger(result.data) && result.data > 0 ? { ok: true, data: result.data } : badResponse();
};

/** POST .../note-reports/{id}/note — 프로젝트 노트로 복사. 이미 복사했으면 기존 노트 번호 */
export const copyReportToNote = async function ({ projectId, id, folderId, signal }: { projectId: number; id: string; folderId: number; signal?: AbortSignal }) {
  return noteIdResult(await apiRequest<unknown>({ method: "POST", path: `${one(projectId, id)}/note`, body: { folderId }, signal }));
};

/** PUT .../note-reports/{id}/note — 연결 노트를 보고서의 현재 내용으로 다시 반영(확장) */
export const resyncReportNote = async function ({ projectId, id, signal }: { projectId: number; id: string; signal?: AbortSignal }) {
  return noteIdResult(await apiRequest<unknown>({ method: "PUT", path: `${one(projectId, id)}/note`, signal }));
};

export type ReportFileType = "markdown" | "html" | "pdf";

/** GET .../{id}/markdown|html|pdf — 파일 내려받기 */
export const downloadReportFile = async function ({ projectId, id, type, signal }: { projectId: number; id: string; type: ReportFileType; signal?: AbortSignal }): Promise<ApiResult<Blob>> {
  const result = await apiRequest<Blob>({ path: `${one(projectId, id)}/${type}`, responseType: "blob", signal });
  if (result.ok === false) return result;
  // 오류 본문(JSON)이 성공처럼 오면 파일로 저장하지 않는다
  return result.data instanceof Blob && !/json/i.test(result.data.type) ? result : badResponse();
};

/** GET .../note-reports/risk-period — 분석 기준일과 기간 확인(start는 다음 영업일로 고정) */
export const fetchRiskPeriod = async function ({ projectId, end, signal }: { projectId: number; end?: string; signal?: AbortSignal }): Promise<ApiResult<RiskPeriod>> {
  const query = end ? `?end=${encodeURIComponent(end)}` : "";
  const result = await apiRequest<unknown>({ path: `${base(projectId)}/risk-period${query}`, signal });
  if (result.ok === false) return result;
  const d = result.data;
  if (!isObj(d) || ![d.asOf, d.start, d.end].every((v) => DATE.test(str(v)))) return badResponse();
  return { ok: true, data: { asOf: str(d.asOf), start: str(d.start), end: str(d.end), workdays: intOrNull(d.workdays) ?? 0 } };
};

/** POST .../note-reports/risk-pdf — 수동 분석을 PDF로 저장·발행. 같은 분석으로 다시 부르면 새 보고서가 생긴다 */
export const createRiskPdf = async function ({ projectId, snapshotId, title, signal }: { projectId: number; snapshotId: number; title: string; signal?: AbortSignal }) {
  return mapReport(await apiRequest<unknown>({ method: "POST", path: `${base(projectId)}/risk-pdf`, body: { snapshotId, title: title.trim() }, signal, timeoutMs: 60_000 }));
};
