import { apiRequest, type ApiResult } from "@/shared/api/client";

/** 산출물 API (FR-DOC-05). 단계 게이트와 별도로 버전과 선택 승인을 다룬다. */

export type DeliverableRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface DeliverableSummary {
  id: number;
  projectId: number;
  phaseId: number | null;
  title: string;
  description: string | null;
  latestVersionNo: number;
  latestRequestStatus: DeliverableRequestStatus | null;
}

export interface DeliverableVersion {
  id: number;
  versionNo: number;
  comment: string | null;
  fileId: number | null;
}

export interface DeliverableApproval {
  id: number;
  status: DeliverableRequestStatus;
}

export interface DeliverableDetail extends DeliverableSummary {
  versions: DeliverableVersion[];
  latestRequest: DeliverableApproval | null;
}

export interface DeliverablePage {
  items: DeliverableSummary[];
  nextCursor: string | null;
}

const pathOf = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/deliverables`;

const readPage = async (path: string, signal?: AbortSignal): Promise<ApiResult<DeliverablePage>> => {
  const result = await apiRequest<{ items: DeliverableSummary[] | null; nextCursor: string | null; hasNext: boolean } | null>({ path, signal });
  if (result.ok === false) return result;
  const data = result.data;
  return { ok: true, data: { items: data?.items ?? [], nextCursor: data?.hasNext ? data.nextCursor : null } };
};

export const fetchDeliverables = ({ projectId, cursor, signal }: { projectId: number; cursor?: string | null; signal?: AbortSignal }) => {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  return readPage(`${pathOf(projectId)}${query}`, signal);
};

export const fetchDeliverable = ({ projectId, deliverableId }: { projectId: number; deliverableId: number }) =>
  apiRequest<DeliverableDetail>({ path: `${pathOf(projectId)}/${encodeURIComponent(String(deliverableId))}` });

export const createDeliverable = ({
  projectId,
  title,
  description,
  phaseId,
  fileId,
  requestApproval,
}: {
  projectId: number;
  title: string;
  description: string;
  phaseId: number | null;
  fileId: number | null;
  requestApproval: boolean;
}) =>
  apiRequest<DeliverableDetail>({
    method: "POST",
    path: pathOf(projectId),
    body: { title, description: description || null, phaseId, fileId, requestApproval },
  });

export const addDeliverableVersion = ({
  projectId,
  deliverableId,
  comment,
  fileId,
  requestApproval,
}: {
  projectId: number;
  deliverableId: number;
  comment: string;
  fileId: number | null;
  requestApproval: boolean;
}) =>
  apiRequest<DeliverableDetail>({
    method: "POST",
    path: `${pathOf(projectId)}/${encodeURIComponent(String(deliverableId))}/versions`,
    body: { comment: comment || null, fileId, requestApproval },
  });

export const requestDeliverableApproval = ({ projectId, deliverableId }: { projectId: number; deliverableId: number }) =>
  apiRequest<DeliverableApproval>({
    method: "POST",
    path: `${pathOf(projectId)}/${encodeURIComponent(String(deliverableId))}/approval-requests`,
  });

export const decideDeliverable = ({
  projectId,
  requestId,
  decision,
  comment,
}: {
  projectId: number;
  requestId: number;
  decision: "APPROVE" | "REJECT";
  comment: string;
}) =>
  apiRequest<DeliverableApproval>({
    method: "POST",
    path: `${pathOf(projectId)}/approval-requests/${encodeURIComponent(String(requestId))}/decision`,
    body: { decision, comment: comment || null },
  });

export const cancelDeliverableApproval = ({ projectId, requestId }: { projectId: number; requestId: number }) =>
  apiRequest<DeliverableApproval>({
    method: "POST",
    path: `${pathOf(projectId)}/approval-requests/${encodeURIComponent(String(requestId))}/cancel`,
  });
