import { apiRequest, type ApiResult } from "@/shared/api/client";

export interface SecurityLog {
  source: string;
  id: number;
  occurredAt: string;
  userId: number | null;
  eventType: string;
  summary: string | null;
  ipAddress: string | null;
}

export interface SecurityLogQuery { from?: string; to?: string; userId?: string; type?: string; cursor?: string; size?: number }
export interface SecurityLogPage { items: SecurityLog[]; nextCursor: string | null; hasNext: boolean }

/** Read-only query; notification message parameters are intentionally excluded by the server. */
export function fetchSecurityLogs(query: SecurityLogQuery, signal?: AbortSignal): Promise<ApiResult<SecurityLogPage>> {
  const params = new URLSearchParams();
  if (query.from) params.set("from", `${query.from}T00:00:00Z`);
  if (query.to) {
    const endExclusive = new Date(`${query.to}T00:00:00.000Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    params.set("to", endExclusive.toISOString());
  }
  if (query.userId) params.set("userId", query.userId);
  if (query.type) params.set("type", query.type);
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.size) params.set("size", String(query.size));
  return apiRequest<SecurityLogPage>({ path: `/admin/security-logs?${params}`, signal });
}
