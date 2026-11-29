import { apiRequest } from "@/shared/api/client";

export type AiModelScope = "INTERNAL" | "EXTERNAL";

export interface AiFeaturePolicy {
  feature: string;
  scope: AiModelScope;
  externalSourceAllowed: boolean;
}

/** GET /api/ai/governance — 주소·키는 받지 않고 기능별 전송 범위만 받는다. */
export const fetchAiGovernance = function ({ signal }: { signal?: AbortSignal } = {}) {
  return apiRequest<AiFeaturePolicy[]>({ path: "/ai/governance", signal });
};
