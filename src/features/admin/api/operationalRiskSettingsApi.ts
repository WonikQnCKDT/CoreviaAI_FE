import { apiRequest } from "@/shared/api/client";

export interface OperationalRiskSettings {
  bottleneckWipThreshold: number;
  workloadSharePercent: number;
  inactiveProjectDays: number;
  inactiveGraceDays: number;
  updatedAt: string | null;
  updatedBy: number | null;
}

export interface OperationalRiskHistory extends OperationalRiskSettings {
  id: number;
  reason: string;
  changedAt: string;
  changedBy: number;
}

const path = "/admin/operational-risk-settings";
export const getOperationalRiskSettings = (signal?: AbortSignal) =>
  apiRequest<OperationalRiskSettings>({ path, signal });
export const getOperationalRiskSettingsHistory = (signal?: AbortSignal) =>
  apiRequest<OperationalRiskHistory[]>({ path: `${path}/histories`, signal });
export const updateOperationalRiskSettings = (input: Omit<OperationalRiskSettings, "updatedAt" | "updatedBy"> & { reason: string }, signal?: AbortSignal) =>
  apiRequest<OperationalRiskSettings>({ method: "PUT", path, body: input, signal });
