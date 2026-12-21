import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchAiGovernance } from "@/features/wbs/api/aiGovernanceApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport } from "@/shared/api/client";

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

beforeEach(() => {
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});
afterEach(() => installDemoTransport(null));

describe("데모 GET /ai/governance", () => {
  it("기능별 전송 범위를 사내 모델로 돌려준다", async () => {
    const result = await fetchAiGovernance();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.map((p) => [p.feature, p.scope])).toEqual([["WBS_DRAFT", "INTERNAL"], ["MEETING_SUMMARY", "INTERNAL"]]);
  });
});
