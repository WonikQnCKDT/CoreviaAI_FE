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

export interface SecurityLogQuery { from?: string; to?: string; userId?: string; type?: string }

/** Read-only query; notification message parameters are intentionally excluded by the server. */
export function fetchSecurityLogs(query: SecurityLogQuery, signal?: AbortSignal): Promise<ApiResult<SecurityLog[]>> {
  const params = new URLSearchParams();
  if (query.from) params.set("from", `${query.from}T00:00:00Z`);
  if (query.to) {
    const endExclusive = new Date(`${query.to}T00:00:00.000Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    params.set("to", endExclusive.toISOString());
  }
  if (query.userId) params.set("userId", query.userId);
  if (query.type) params.set("type", query.type);
  return apiRequest<SecurityLog[]>({ path: `/admin/security-logs?${params}`, signal });
}
