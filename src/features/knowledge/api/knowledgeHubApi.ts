import { apiRequest } from "@/shared/api/client";

export interface HubEntry { registrationId: number; noteId: number; versionId: number; versionNo: number; title: string; content: string }
export interface HubVersion { versionId: number; versionNo: number; title: string; content: string; createdAt: string }
export interface HubRegistration {
  id: number; noteId: number; requesterUserId: number; status: "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
  approvedVersionId: number | null; changedAfterApproval: boolean; rejectReason: string | null;
  reviewedByUserId: number | null; reviewedAt: string | null;
}
export interface HubCompanyNote { id: number; folderId: number | null; title: string; content: string; createdAt: string; updatedAt: string; readOnly: boolean }
export interface HubSourceNote { id: number; title: string; content: string }
interface CursorPage<T> { items: T[]; nextCursor: string | null; hasNext: boolean }

export const searchHub = async function (query: string, signal?: AbortSignal) {
  const items: HubEntry[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({ size: "100" });
    if (query.trim()) params.set("q", query.trim());
    if (cursor) params.set("cursor", cursor);
    const result = await apiRequest<CursorPage<HubEntry>>({ path: `/knowledge-hub/entries?${params}`, signal });
    if (result.ok === false) return result;
    items.push(...(result.data?.items ?? []));
    cursor = result.data?.hasNext ? result.data.nextCursor : null;
  } while (cursor);
  return { ok: true as const, data: items };
};
export const listHubVersions = (registrationId: number, signal?: AbortSignal) =>
  apiRequest<HubVersion[]>({ path: `/knowledge-hub/entries/${registrationId}/versions`, signal });
export const listMyRegistrations = (signal?: AbortSignal) => apiRequest<HubRegistration[]>({ path: "/me/knowledge-hub/registrations", signal });
export const listRegistrations = (status?: HubRegistration["status"], signal?: AbortSignal) =>
  apiRequest<HubRegistration[]>( { path: `/knowledge-hub/registrations${status ? `?status=${status}` : ""}`, signal });
export const getRegistrationSourceNote = (id: number, signal?: AbortSignal) =>
  apiRequest<HubSourceNote>({ path: `/knowledge-hub/registrations/${id}/note`, signal });
export const approveRegistration = (id: number, signal?: AbortSignal) =>
  apiRequest<HubRegistration>({ method: "POST", path: `/knowledge-hub/registrations/${id}/approve`, signal });
export const rejectRegistration = (id: number, reason: string, signal?: AbortSignal) =>
  apiRequest<HubRegistration>({ method: "POST", path: `/knowledge-hub/registrations/${id}/reject`, body: { reason }, signal });
export const revokeRegistration = (id: number, signal?: AbortSignal) =>
  apiRequest<HubRegistration>({ method: "POST", path: `/knowledge-hub/registrations/${id}/revoke`, signal });
export const listCompanyNotes = (signal?: AbortSignal) => apiRequest<HubCompanyNote[]>({ path: "/knowledge-hub/company-notes", signal });
export const saveCompanyNote = (input: { id?: number; title: string; content: string }, signal?: AbortSignal) =>
  apiRequest<HubCompanyNote>({ method: input.id ? "PATCH" : "POST", path: input.id ? `/knowledge-hub/company-notes/${input.id}` : "/knowledge-hub/company-notes", body: { title: input.title, content: input.content }, signal });
export const deleteCompanyNote = (id: number, signal?: AbortSignal) =>
  apiRequest<null>({ method: "DELETE", path: `/knowledge-hub/company-notes/${id}`, signal });
