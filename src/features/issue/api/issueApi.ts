import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 이슈·결함 (FR-ISS-01·02).
 * GET/POST/PATCH /projects/{projectId}/issues, 상태 전이, 이력.
 * 경로에 /api를 붙이지 않는다. 응답은 apiRequest가 envelope의 response를 풀어 준다.
 */

export const ISSUE_TYPE_CODES = ["DEFECT", "GENERAL", "REQUEST"] as const;
export const ISSUE_SEVERITY_CODES = ["CRITICAL", "MAJOR", "MINOR", "TRIVIAL"] as const;
export const ISSUE_STATUS_CODES = ["REGISTERED", "CONFIRMED", "RESOLVING", "VERIFYING", "CLOSED", "REOPENED"] as const;

export type IssueTypeCode = (typeof ISSUE_TYPE_CODES)[number];
export type IssueSeverityCode = (typeof ISSUE_SEVERITY_CODES)[number];
export type IssueStatusCode = (typeof ISSUE_STATUS_CODES)[number];

/** 허용된 다음 상태만. 그 밖의 값은 화면이 전이 버튼으로 보내지 않는다. */
const NEXT_STATUS: Record<IssueStatusCode, IssueStatusCode> = {
  REGISTERED: "CONFIRMED",
  CONFIRMED: "RESOLVING",
  RESOLVING: "VERIFYING",
  VERIFYING: "CLOSED",
  CLOSED: "REOPENED",
  REOPENED: "CONFIRMED",
};

export interface ServerIssue {
  id: number;
  projectId: number;
  issueType: string;
  severity: string;
  title: string;
  description: string | null;
  reproduceSteps: string | null;
  environment: string | null;
  status: string;
  assigneeUserId: number | null;
  reporterUserId: number | null;
  dueDate: string | null;
  relatedTaskId: number | null;
  relatedTaskName: string | null;
  phaseId: number | null;
  phaseName: string | null;
  reopenCount: number;
  closedAt: string | null;
  version: number;
  createdAt: string;
  knowledgeNoteId: number | null;
}

export interface IssueHistory {
  id: number;
  fromStatus: string | null;
  toStatus: string;
  comment: string | null;
  changedBy: number | null;
  occurredAt: string | null;
}

export interface IssuePage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

export interface IssueInput {
  issueType: IssueTypeCode;
  severity: IssueSeverityCode;
  title: string;
  description: string;
  reproduceSteps: string;
  environment: string;
  assigneeUserId: number | null;
  dueDate: string | null;
  relatedTaskId: number | null;
  phaseId: number | null;
}

export interface IssueTransitionInput {
  status: IssueStatusCode;
  comment: string;
  version: number;
  saveToKnowledgeHub: boolean;
}

interface IssueDto {
  id?: unknown;
  projectId?: unknown;
  issueType?: unknown;
  severity?: unknown;
  title?: unknown;
  description?: unknown;
  reproduceSteps?: unknown;
  environment?: unknown;
  status?: unknown;
  assigneeUserId?: unknown;
  reporterUserId?: unknown;
  dueDate?: unknown;
  relatedTaskId?: unknown;
  relatedTaskName?: unknown;
  phaseId?: unknown;
  phaseName?: unknown;
  reopenCount?: unknown;
  closedAt?: unknown;
  version?: unknown;
  createdAt?: unknown;
  knowledgeNoteId?: unknown;
}

interface IssueHistoryDto {
  id?: unknown;
  fromStatus?: unknown;
  toStatus?: unknown;
  comment?: unknown;
  changedBy?: unknown;
  occurredAt?: unknown;
}

interface CursorPageDto<T> {
  items?: T[] | null;
  nextCursor?: unknown;
  hasNext?: unknown;
}

const MAX_CURSOR = 512;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const optionalText = (value: unknown) => {
  const trimmed = text(value);
  return trimmed ? trimmed : null;
};
const positiveId = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);
const countOf = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
const versionOf = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
const dueDateOf = (value: unknown) => (typeof value === "string" && DATE_PATTERN.test(value) ? value : null);

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const issuesPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/issues`;
const issuePath = (projectId: number, issueId: number) => `${issuesPath(projectId)}/${encodeURIComponent(String(issueId))}`;

/** 목록 한 건. id가 없으면 버린다. 모르는 상태 코드는 그대로 둔다. */
export const toIssue = function (dto: IssueDto | null | undefined): ServerIssue | null {
  const id = positiveId(dto?.id);
  if (id === null || !dto) return null;
  return {
    id,
    projectId: positiveId(dto.projectId) ?? 0,
    issueType: text(dto.issueType),
    severity: text(dto.severity),
    title: text(dto.title),
    description: optionalText(dto.description),
    reproduceSteps: optionalText(dto.reproduceSteps),
    environment: optionalText(dto.environment),
    status: text(dto.status),
    assigneeUserId: positiveId(dto.assigneeUserId),
    reporterUserId: positiveId(dto.reporterUserId),
    dueDate: dueDateOf(dto.dueDate),
    relatedTaskId: positiveId(dto.relatedTaskId),
    relatedTaskName: optionalText(dto.relatedTaskName),
    phaseId: positiveId(dto.phaseId),
    phaseName: optionalText(dto.phaseName),
    reopenCount: countOf(dto.reopenCount),
    closedAt: optionalText(dto.closedAt),
    version: versionOf(dto.version),
    createdAt: optionalText(dto.createdAt) ?? "",
    knowledgeNoteId: positiveId(dto.knowledgeNoteId),
  };
};

/** 상태 이력 한 건. id가 없으면 버린다. */
export const toIssueHistory = function (dto: IssueHistoryDto | null | undefined): IssueHistory | null {
  const id = positiveId(dto?.id);
  if (id === null || !dto) return null;
  return {
    id,
    fromStatus: optionalText(dto.fromStatus),
    toStatus: text(dto.toStatus),
    comment: optionalText(dto.comment),
    changedBy: positiveId(dto.changedBy),
    occurredAt: optionalText(dto.occurredAt),
  };
};

const toPage = function <T, R>(dto: CursorPageDto<T> | null | undefined, mapItem: (item: T) => R | null): IssuePage<R> {
  const nextCursor = typeof dto?.nextCursor === "string" && dto.nextCursor.length > 0 && dto.nextCursor.length <= MAX_CURSOR ? dto.nextCursor : null;
  return {
    items: (Array.isArray(dto?.items) ? dto.items : []).map(mapItem).filter((item): item is R => item !== null),
    nextCursor,
    hasNext: dto?.hasNext === true && nextCursor !== null,
  };
};

export const nextIssueStatusCode = function (status: string): IssueStatusCode | null {
  return Object.hasOwn(NEXT_STATUS, status) ? NEXT_STATUS[status as IssueStatusCode] : null;
};

const blankToNull = (value: string) => {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const saveBody = (input: IssueInput) => ({
  issueType: input.issueType,
  severity: input.severity,
  title: input.title.trim(),
  description: blankToNull(input.description),
  reproduceSteps: blankToNull(input.reproduceSteps),
  environment: blankToNull(input.environment),
  assigneeUserId: input.assigneeUserId,
  dueDate: input.dueDate,
  relatedTaskId: input.relatedTaskId,
  phaseId: input.phaseId,
});

/** GET .../issues?cursor=&status= — status를 생략하면 전체 */
export const fetchIssues = async function ({
  projectId,
  status,
  cursor,
  signal,
}: {
  projectId: number;
  status?: string | null;
  cursor?: string | null;
  signal?: AbortSignal;
}) {
  const search = new URLSearchParams();
  if (status && Object.hasOwn(NEXT_STATUS, status)) search.set("status", status);
  if (cursor) search.set("cursor", cursor);
  const query = search.toString();
  const result = await apiRequest<CursorPageDto<IssueDto>>({ path: `${issuesPath(projectId)}${query ? `?${query}` : ""}`, signal });
  return mapResult(result, (dto) => toPage(dto, toIssue));
};

/** GET .../issues/{issueId}/histories */
export const fetchIssueHistories = async function ({
  projectId,
  issueId,
  cursor,
  signal,
}: {
  projectId: number;
  issueId: number;
  cursor?: string | null;
  signal?: AbortSignal;
}) {
  const search = new URLSearchParams();
  if (cursor) search.set("cursor", cursor);
  const query = search.toString();
  const result = await apiRequest<CursorPageDto<IssueHistoryDto>>({
    path: `${issuePath(projectId, issueId)}/histories${query ? `?${query}` : ""}`,
    signal,
  });
  return mapResult(result, (dto) => toPage(dto, toIssueHistory));
};

/** POST .../issues (201) */
export const createIssue = async function ({ projectId, input, signal }: { projectId: number; input: IssueInput; signal?: AbortSignal }) {
  const result = await apiRequest<IssueDto>({ method: "POST", path: issuesPath(projectId), body: saveBody(input), signal });
  return mapResult(result, toIssue);
};

/** PATCH .../issues/{issueId} — 같은 필드와 version */
export const updateIssue = async function ({
  projectId,
  issueId,
  version,
  input,
  signal,
}: {
  projectId: number;
  issueId: number;
  version: number;
  input: IssueInput;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<IssueDto>({ method: "PATCH", path: issuePath(projectId, issueId), body: { ...saveBody(input), version }, signal });
  return mapResult(result, toIssue);
};

/** POST .../issues/{issueId}/transitions. 지식 허브 저장은 종결로 바꿀 때만 보낸다. */
export const transitionIssue = async function ({
  projectId,
  issueId,
  input,
  signal,
}: {
  projectId: number;
  issueId: number;
  input: IssueTransitionInput;
  signal?: AbortSignal;
}) {
  const result = await apiRequest<IssueDto>({
    method: "POST",
    path: `${issuePath(projectId, issueId)}/transitions`,
    body: {
      status: input.status,
      comment: blankToNull(input.comment),
      version: input.version,
      saveToKnowledgeHub: input.status === "CLOSED" && input.saveToKnowledgeHub,
    },
    signal,
  });
  return mapResult(result, toIssue);
};
