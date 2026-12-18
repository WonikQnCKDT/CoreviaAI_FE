import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 08. 회의록·산출물·게시판·파일 (API) — 회의록(FR-DOC-01, SCRUM-122).
 * 기준: Confluence 08 v2, BE develop 50f96d2 (MeetingController, 7a47b78·dd76972).
 * 산출물·게시판·파일 API는 아직 명세·BE에 없다.
 */

interface MeetingSummaryDto {
  id: number;
  title: string;
  heldAt: string;
  authorUserId: number;
  authorName: string | null;
  version: number;
}

interface AttendeeDto {
  id: number;
  userId: number | null;
  name: string | null;
  external: boolean;
}

interface DecisionDto {
  id: number;
  content: string;
  sortOrder: number;
  source: string;
}

interface ActionItemDto {
  id: number;
  content: string;
  assigneeUserId: number | null;
  assigneeName: string | null;
  dueDate: string | null;
  status: string;
  source: string;
  taskId: number | null;
}

interface MeetingDetailDto extends MeetingSummaryDto {
  projectId: number;
  content: string | null;
  attendees: AttendeeDto[] | null;
  decisions: DecisionDto[] | null;
  actionItems: ActionItemDto[] | null;
  /** 제안 필드(14-3): 지식 허브에 저장한 문서. 서버는 아직 주지 않는다 */
  knowledgeDocumentId?: number | null;
}

interface CursorPageDto<T> {
  items: T[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

export interface MeetingSummary {
  id: number;
  title: string;
  heldAt: string;
  authorUserId: number;
  authorName: string;
}

export type ItemSource = "manual" | "ai";
export type ActionItemStatus = "open" | "converted" | "dismissed";

export interface MeetingAttendee {
  userId: number | null;
  name: string;
  external: boolean;
}

export interface MeetingDecision {
  content: string;
  source: ItemSource;
}

export interface MeetingActionItem {
  /** 액션아이템 ID(업무 전환 요청에 쓴다). 서버가 주지 않으면 0 */
  id: number;
  content: string;
  assigneeUserId: number | null;
  assigneeName: string;
  dueDate: string | null;
  status: ActionItemStatus;
  source: ItemSource;
  taskId: number | null;
}

export interface MeetingDetail extends MeetingSummary {
  content: string;
  version: number;
  attendees: MeetingAttendee[];
  decisions: MeetingDecision[];
  actionItems: MeetingActionItem[];
  /** 지식 허브에 저장한 문서 ID. 없으면 null */
  knowledgeDocumentId: number | null;
}

const STATUS_FROM_DTO: Record<string, ActionItemStatus> = { OPEN: "open", CONVERTED: "converted", DISMISSED: "dismissed" };
const MAX_ITEMS = 100;
const MAX_CURSOR = 512;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const positiveOrNull = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);
const isInstant = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const toSource = (value: unknown): ItemSource => (value === "AI" ? "ai" : "manual");

const toSummary = (dto: MeetingSummaryDto): MeetingSummary | null =>
  dto && positiveOrNull(dto.id) !== null && isInstant(dto.heldAt)
    ? { id: dto.id, title: text(dto.title), heldAt: dto.heldAt, authorUserId: positiveOrNull(dto.authorUserId) ?? 0, authorName: text(dto.authorName) }
    : null;

export const toDetail = function (dto: MeetingDetailDto): MeetingDetail {
  const summary = toSummary(dto) ?? { id: dto.id, title: text(dto.title), heldAt: "", authorUserId: 0, authorName: "" };
  return {
    ...summary,
    content: text(dto.content),
    version: typeof dto.version === "number" && dto.version >= 0 ? dto.version : 0,
    attendees: (Array.isArray(dto.attendees) ? dto.attendees : []).slice(0, MAX_ITEMS).filter(Boolean).map((a) => ({
      userId: a.external === true ? null : positiveOrNull(a.userId),
      name: text(a.name),
      external: a.external === true,
    })),
    decisions: (Array.isArray(dto.decisions) ? dto.decisions : [])
      .slice(0, MAX_ITEMS)
      .filter(Boolean)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((d) => ({ content: text(d.content), source: toSource(d.source) })),
    actionItems: (Array.isArray(dto.actionItems) ? dto.actionItems : []).slice(0, MAX_ITEMS).filter(Boolean).map((a) => ({
      id: positiveOrNull(a.id) ?? 0,
      content: text(a.content),
      assigneeUserId: positiveOrNull(a.assigneeUserId),
      assigneeName: text(a.assigneeName),
      dueDate: typeof a.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null,
      status: typeof a.status === "string" && Object.hasOwn(STATUS_FROM_DTO, a.status) ? STATUS_FROM_DTO[a.status] : "open",
      source: toSource(a.source),
      taskId: positiveOrNull(a.taskId),
    })),
    knowledgeDocumentId: positiveOrNull(dto.knowledgeDocumentId),
  };
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const meetingsPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/meetings`;
const meetingPath = (projectId: number, meetingId: number) => `${meetingsPath(projectId)}/${encodeURIComponent(String(meetingId))}`;

/** GET .../meetings — 회의 일시 내림차순, 검색어는 제목·본문·결정사항·액션아이템 부분 검색 */
export const fetchMeetings = async function ({
  projectId,
  keyword,
  cursor,
  size = 20,
  signal,
}: {
  projectId: number;
  keyword?: string;
  cursor?: string | null;
  size?: number;
  signal?: AbortSignal;
}) {
  const search = new URLSearchParams({ size: String(size) });
  const trimmed = keyword?.trim();
  if (trimmed) search.set("keyword", trimmed.slice(0, 200));
  if (cursor) search.set("cursor", cursor);
  const result = await apiRequest<CursorPageDto<MeetingSummaryDto>>({ path: `${meetingsPath(projectId)}?${search}`, signal });
  return mapResult(result, (dto) => ({
    items: (Array.isArray(dto?.items) ? dto.items : []).map(toSummary).filter((m): m is MeetingSummary => m !== null),
    nextCursor: typeof dto?.nextCursor === "string" && dto.nextCursor && dto.nextCursor.length <= MAX_CURSOR ? dto.nextCursor : null,
    hasNext: dto?.hasNext === true,
  }));
};

/** GET .../meetings/{meetingId} */
export const fetchMeeting = async function ({ projectId, meetingId, signal }: { projectId: number; meetingId: number; signal?: AbortSignal }) {
  return mapResult(await apiRequest<MeetingDetailDto>({ path: meetingPath(projectId, meetingId), signal }), toDetail);
};

export interface MeetingInput {
  title: string;
  /** UTC ISO 시각 */
  heldAt: string;
  content: string;
  attendees: ({ userId: number } | { externalName: string })[];
  decisions: string[];
  actionItems: { content: string; assigneeUserId: number | null; dueDate: string | null }[];
}

const body = (input: MeetingInput) => ({
  title: input.title.trim(),
  heldAt: input.heldAt,
  content: input.content.trim() ? input.content : null,
  attendees: input.attendees,
  decisions: input.decisions,
  actionItems: input.actionItems,
});

/** POST .../meetings (201) — requestId는 같은 입력을 다시 보낼 때만 재사용한다 */
export const createMeeting = async function ({ projectId, requestId, input, signal }: { projectId: number; requestId: string; input: MeetingInput; signal?: AbortSignal }) {
  const result = await apiRequest<MeetingDetailDto>({ method: "POST", path: meetingsPath(projectId), body: { requestId, ...body(input) }, signal });
  return mapResult(result, toDetail);
};

/** PATCH .../meetings/{meetingId} — 전체 교체(빠진 항목은 삭제). version이 다르면 409 */
export const updateMeeting = async function ({
  projectId,
  meetingId,
  version,
  input,
  signal,
}: {
  projectId: number;
  meetingId: number;
  version: number;
  input: MeetingInput;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<MeetingDetailDto>({ method: "PATCH", path: meetingPath(projectId, meetingId), body: { version, ...body(input) }, signal });
  return mapResult(result, toDetail);
};

/** DELETE .../meetings/{meetingId} (204) */
export const deleteMeeting = async function ({ projectId, meetingId, signal }: { projectId: number; meetingId: number; signal?: AbortSignal }) {
  return mapResult(await apiRequest<null>({ method: "DELETE", path: meetingPath(projectId, meetingId), signal }), () => null);
};

/* ===== AI 회의록 정리 (08 명세 POST .../meetings/ai-draft, FR-DOC-02) ===== */

interface MeetingDraftDto {
  aiDraftId: number | null;
  summary: string | null;
  decisions: string[] | null;
  actionItems: { content: string; assigneeUserId: number | null; dueDate: string | null }[] | null;
  warnings: string[] | null;
}

/** AI 정리 결과. 회의록은 바뀌지 않고, 사용자가 확인·수정한 뒤 작성·수정 API로 저장한다 */
export interface MeetingDraft {
  summary: string;
  decisions: string[];
  actionItems: { content: string; assigneeUserId: number | null; dueDate: string | null }[];
  warnings: string[];
}

/** AI 정리는 공통 10초보다 길게 기다린다(NFR-03 AI 응답 30초 목표 + 여유) */
export const MEETING_DRAFT_TIMEOUT_MS = 60_000;

const toDraft = (dto: MeetingDraftDto): MeetingDraft => ({
  summary: text(dto?.summary),
  decisions: (Array.isArray(dto?.decisions) ? dto.decisions : []).filter((d): d is string => typeof d === "string" && d.trim() !== "").slice(0, MAX_ITEMS),
  actionItems: (Array.isArray(dto?.actionItems) ? dto.actionItems : [])
    .filter((a) => a && typeof a.content === "string" && a.content.trim() !== "")
    .slice(0, MAX_ITEMS)
    .map((a) => ({
      content: a.content.trim(),
      assigneeUserId: positiveOrNull(a.assigneeUserId),
      dueDate: typeof a.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null,
    })),
  warnings: (Array.isArray(dto?.warnings) ? dto.warnings : []).filter((w): w is string => typeof w === "string" && w.trim() !== ""),
});

export const generateMeetingDraft = async function ({
  projectId,
  title,
  heldAt,
  meetingText,
  signal,
}: {
  projectId: number;
  title: string;
  heldAt: string;
  meetingText: string;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<MeetingDraftDto>({
    method: "POST",
    path: `${meetingsPath(projectId)}/ai-draft`,
    body: { title: title.trim(), heldAt, meetingText },
    signal,
    timeoutMs: MEETING_DRAFT_TIMEOUT_MS,
  });
  return mapResult(result, toDraft);
};

/* =====================================================================
 * 서버 API 없음 — docs/backend-requests.md 14-3 제안 형식. 지금은 데모 API만 답한다.
 * api 모드 화면은 이 함수를 부르지 않고 버튼을 비활성으로 둔다.
 * ===================================================================== */

/** POST .../meetings/{meetingId}/action-items/{actionItemId}/task — PM 승인으로 액션아이템을 WBS 업무로 만든다(FR-DOC-03) */
export const convertActionItem = async function ({
  projectId,
  meetingId,
  actionItemId,
  version,
  requestId,
  assigneeUserId,
  dueDate,
  estimatedEffort,
  phaseId,
  signal,
}: {
  projectId: number;
  meetingId: number;
  actionItemId: number;
  version: number;
  requestId: string;
  assigneeUserId: number | null;
  dueDate: string;
  estimatedEffort: number | null;
  phaseId: number | null;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<{ taskId: number; meeting: MeetingDetailDto; warnings: string[] | null }>({
    method: "POST",
    path: `${meetingPath(projectId, meetingId)}/action-items/${encodeURIComponent(String(actionItemId))}/task`,
    body: { requestId, version, assigneeUserId, dueDate, estimatedEffort, phaseId },
    signal,
  });
  return mapResult(result, (dto) => ({
    taskId: positiveOrNull(dto?.taskId),
    meeting: toDetail(dto.meeting),
    warnings: (Array.isArray(dto?.warnings) ? dto.warnings : []).filter((w): w is string => typeof w === "string"),
  }));
};

/** POST .../meetings/{meetingId}/knowledge-document — 회의록을 지식 허브 문서로 저장(원본 링크 유지, FR-KB-01). 이미 저장했으면 같은 문서 */
export const saveMeetingKnowledge = async function ({ projectId, meetingId, signal }: { projectId: number; meetingId: number; signal?: AbortSignal }) {
  const result = await apiRequest<{ documentId: number; meeting: MeetingDetailDto }>({ method: "POST", path: `${meetingPath(projectId, meetingId)}/knowledge-document`, signal });
  return mapResult(result, (dto) => ({ documentId: positiveOrNull(dto?.documentId), meeting: toDetail(dto.meeting) }));
};
