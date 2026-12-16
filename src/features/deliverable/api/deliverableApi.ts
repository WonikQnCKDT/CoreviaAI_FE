import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 산출물 API (SCRUM-132, BE #130).
 * 상세 스키마는 이 워크트리에 없어, 목록 필드와 버전·승인에 적힌 이름만 읽고 나머지는 버린다.
 * 승인 요청 id는 결정·취소 경로에 필요해 approval.id·requestId와 상위 approvalRequestId를 함께 본다.
 * 경로에는 /api를 붙이지 않는다. apiRequest가 기본 주소를 붙인다.
 */

export type DeliverableRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type DeliverableDecision = "APPROVE" | "REJECT";

export interface DeliverableSummary {
  id: number;
  projectId: number | null;
  phaseId: number | null;
  title: string;
  description: string;
  latestVersionNo: number | null;
  latestRequestStatus: DeliverableRequestStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliverableVersion {
  versionNo: number | null;
  comment: string;
  fileId: number | null;
  createdBy: number | null;
  createdByName: string;
}

export interface DeliverableApproval {
  requestId: number | null;
  status: DeliverableRequestStatus | null;
  comment: string;
  requestedBy: number | null;
}

export interface DeliverableDetail extends DeliverableSummary {
  versions: DeliverableVersion[];
  approval: DeliverableApproval | null;
}

export interface DeliverablePage {
  items: DeliverableSummary[];
  nextCursor: string | null;
  hasNext: boolean;
}

export interface CreateDeliverableInput {
  title: string;
  description: string;
  phaseId: number;
  fileId: number;
  requestApproval: boolean;
}

export interface CreateDeliverableVersionInput {
  comment: string;
  fileId: number;
  requestApproval: boolean;
}

const REQUEST_STATUSES = new Set<DeliverableRequestStatus>(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
const MAX_CURSOR = 512;

const recordOf = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const textOf = (value: unknown) => (typeof value === "string" ? value : "");

const positiveOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;

const versionNoOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

const statusOf = (value: unknown): DeliverableRequestStatus | null =>
  typeof value === "string" && REQUEST_STATUSES.has(value as DeliverableRequestStatus) ? (value as DeliverableRequestStatus) : null;

const actorOf = (value: unknown): { id: number | null; name: string } => {
  const id = positiveOf(value);
  if (id !== null) return { id, name: "" };
  const row = recordOf(value);
  if (!row) return { id: null, name: textOf(value) };
  return { id: positiveOf(row.id) ?? positiveOf(row.userId), name: textOf(row.name) };
};

const fileIdOf = (value: unknown): number | null => positiveOf(value) ?? positiveOf(recordOf(value)?.id);

const requestIdOf = (row: Record<string, unknown> | null): number | null => {
  if (!row) return null;
  return positiveOf(row.id) ?? positiveOf(row.requestId) ?? positiveOf(row.approvalRequestId);
};

const blankToNull = (value: string) => {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

/** 목록 한 줄. id가 없으면 그 줄은 버린다. 모르는 승인 상태는 null */
export const toDeliverableSummary = (value: unknown): DeliverableSummary | null => {
  const row = recordOf(value);
  const id = positiveOf(row?.id);
  if (!row || id === null) return null;
  return {
    id,
    projectId: positiveOf(row.projectId),
    phaseId: positiveOf(row.phaseId),
    title: textOf(row.title),
    description: textOf(row.description),
    latestVersionNo: versionNoOf(row.latestVersionNo),
    latestRequestStatus: statusOf(row.latestRequestStatus),
    createdAt: textOf(row.createdAt),
    updatedAt: textOf(row.updatedAt),
  };
};

const toVersion = (value: unknown): DeliverableVersion | null => {
  const row = recordOf(value);
  if (!row) return null;
  const actor = actorOf(row.createdBy);
  const version: DeliverableVersion = {
    versionNo: versionNoOf(row.versionNo) ?? versionNoOf(row.version),
    comment: textOf(row.comment).trim(),
    fileId: fileIdOf(row.fileId) ?? fileIdOf(row.file),
    createdBy: actor.id,
    createdByName: actor.name,
  };
  if (version.versionNo === null && version.fileId === null && version.comment === "" && version.createdBy === null) return null;
  return version;
};

const toApproval = (row: Record<string, unknown>): DeliverableApproval | null => {
  const approval = recordOf(row.approval) ?? recordOf(row.latestRequest) ?? recordOf(row.latestApproval) ?? recordOf(row.approvalRequest) ?? recordOf(row.latestApprovalRequest);
  const requestId = requestIdOf(approval) ?? positiveOf(row.latestApprovalRequestId) ?? positiveOf(row.approvalRequestId);
  if (!approval && requestId === null) return null;
  const actor = actorOf(approval?.createdBy);
  return {
    requestId,
    status: statusOf(approval?.status),
    comment: textOf(approval?.comment ?? approval?.decisionComment).trim(),
    requestedBy: positiveOf(approval?.requestedBy) ?? positiveOf(approval?.requesterId) ?? positiveOf(approval?.requesterUserId) ?? actor.id,
  };
};

/** 상세. 버전·승인이 없어도 목록 필드는 유지한다 */
export const toDeliverableDetail = (value: unknown): DeliverableDetail | null => {
  const summary = toDeliverableSummary(value);
  const row = recordOf(value);
  if (!summary || !row) return null;
  const versions = Array.isArray(row.versions) ? row.versions.map(toVersion).filter((version): version is DeliverableVersion => version !== null) : [];
  return { ...summary, versions, approval: toApproval(row) };
};

const toPage = (value: unknown): DeliverablePage => {
  const row = recordOf(value);
  const items = Array.isArray(row?.items)
    ? row.items.map(toDeliverableSummary).filter((item): item is DeliverableSummary => item !== null)
    : [];
  const cursor = typeof row?.nextCursor === "string" ? row.nextCursor : "";
  const nextCursor = row?.hasNext === true && cursor.length > 0 && cursor.length <= MAX_CURSOR ? cursor : null;
  return { items, nextCursor, hasNext: nextCursor !== null };
};

const deliverablesPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/deliverables`;

const deliverablePath = (projectId: number, deliverableId: number) =>
  `${deliverablesPath(projectId)}/${encodeURIComponent(String(deliverableId))}`;

const approvalRequestPath = (projectId: number, requestId: number) =>
  `${deliverablesPath(projectId)}/approval-requests/${encodeURIComponent(String(requestId))}`;

/** GET /projects/{projectId}/deliverables — 커서 {items, nextCursor, hasNext} */
export const fetchDeliverables = async function ({
  projectId,
  cursor,
  signal,
}: {
  projectId: number;
  cursor?: string | null;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverablePage>> {
  const search = new URLSearchParams();
  if (cursor) search.set("cursor", cursor);
  const query = search.toString();
  const result = await apiRequest<unknown>({ path: `${deliverablesPath(projectId)}${query ? `?${query}` : ""}`, signal });
  return mapResult(result, toPage);
};

/** GET /projects/{projectId}/deliverables/{id} */
export const fetchDeliverable = async function ({
  projectId,
  deliverableId,
  signal,
}: {
  projectId: number;
  deliverableId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({ path: deliverablePath(projectId, deliverableId), signal });
  return mapResult(result, toDeliverableDetail);
};

/** POST /projects/{projectId}/deliverables (201) */
export const createDeliverable = async function ({
  projectId,
  input,
  signal,
}: {
  projectId: number;
  input: CreateDeliverableInput;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({
    method: "POST",
    path: deliverablesPath(projectId),
    body: {
      title: input.title.trim(),
      description: blankToNull(input.description),
      phaseId: input.phaseId,
      fileId: input.fileId,
      requestApproval: input.requestApproval,
    },
    signal,
  });
  return mapResult(result, toDeliverableDetail);
};

/** POST /projects/{projectId}/deliverables/{id}/versions (201) */
export const createDeliverableVersion = async function ({
  projectId,
  deliverableId,
  input,
  requestId,
  signal,
}: {
  projectId: number;
  deliverableId: number;
  input: CreateDeliverableVersionInput;
  requestId: string;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({
    method: "POST",
    path: `${deliverablePath(projectId, deliverableId)}/versions`,
    body: {
      requestId,
      comment: blankToNull(input.comment),
      fileId: input.fileId,
      requestApproval: input.requestApproval,
    },
    signal,
  });
  return mapResult(result, toDeliverableDetail);
};

/** POST /projects/{projectId}/deliverables/{id}/approval-requests */
export const requestDeliverableApproval = async function ({
  projectId,
  deliverableId,
  signal,
}: {
  projectId: number;
  deliverableId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({ method: "POST", path: `${deliverablePath(projectId, deliverableId)}/approval-requests`, signal });
  return mapResult(result, toDeliverableDetail);
};

/** POST /projects/{projectId}/deliverables/approval-requests/{requestId}/decision */
export const decideDeliverableApproval = async function ({
  projectId,
  requestId,
  decision,
  comment,
  signal,
}: {
  projectId: number;
  requestId: number;
  decision: DeliverableDecision;
  comment: string;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({
    method: "POST",
    path: `${approvalRequestPath(projectId, requestId)}/decision`,
    body: { decision, comment: comment.trim() },
    signal,
  });
  return mapResult(result, toDeliverableDetail);
};

/** POST /projects/{projectId}/deliverables/approval-requests/{requestId}/cancel */
export const cancelDeliverableApproval = async function ({
  projectId,
  requestId,
  signal,
}: {
  projectId: number;
  requestId: number;
  signal?: AbortSignal;
}): Promise<ApiResult<DeliverableDetail | null>> {
  const result = await apiRequest<unknown>({ method: "POST", path: `${approvalRequestPath(projectId, requestId)}/cancel`, signal });
  return mapResult(result, toDeliverableDetail);
};
