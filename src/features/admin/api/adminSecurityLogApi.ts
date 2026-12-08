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
  if (query.to) params.set("to", `${query.to}T23:59:59Z`);
  if (query.userId) params.set("userId", query.userId);
  if (query.type) params.set("type", query.type);
  return apiRequest<SecurityLog[]>({ path: `/admin/security-logs?${params}`, signal });
}
