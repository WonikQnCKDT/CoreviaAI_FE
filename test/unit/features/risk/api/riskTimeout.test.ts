import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRecommendations, requestExplanations, requestRiskResponse } from "@/features/risk/api/riskActionApi";
import { apiRequest, installDemoTransport } from "@/shared/api/client";

/** API 키나 실제 모델 없이 지연 응답을 가상 시간으로 검증한다. */
const delayedFetch = (delay: number) => {
  vi.stubGlobal("fetch", vi.fn((_url: string, init: { signal?: AbortSignal | null }) => new Promise<Response>((resolve, reject) => {
    const timer = setTimeout(() => resolve(new Response(JSON.stringify({
      success: true, response: { snapshotId: 300, source: "MIXED", explanations: [], recommendations: [] },
    }))), delay);
    init.signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    }, { once: true });
  })));
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  installDemoTransport(null);
});
describe("리스크 기능별 요청 제한", () => {
  it("일반 API는 10초 제한을 유지한다", async () => {
    vi.useFakeTimers();
    installDemoTransport(null);
    delayedFetch(15_000);
    const response = apiRequest({ path: "/example" });
    await vi.advanceTimersByTimeAsync(10_001);
    expect(await response).toEqual({ ok: false, failure: { kind: "timeout" } });
  });
  it("개선 추천은 10초가 지나도 정상 응답을 기다린다", async () => {
    vi.useFakeTimers();
    installDemoTransport(null);
    delayedFetch(15_000);
    const response = fetchRecommendations({ projectId: 77, snapshotId: 300 });
    await vi.advanceTimersByTimeAsync(15_001);
    expect(await response).toMatchObject({ ok: true, data: { snapshotId: 300 } });
  });
  it("AI 대응안과 추천 근거는 60초를 넘겨도 기다리고 MIXED 출처를 보존한다", async () => {
    vi.useFakeTimers();
    installDemoTransport(null);
    delayedFetch(65_000);
    const response = requestRiskResponse({ projectId: 77, snapshotId: 300 });
    const explanation = requestExplanations({ projectId: 77, snapshotId: 300 });
    await vi.advanceTimersByTimeAsync(65_001);
    expect(await response).toMatchObject({ ok: true, data: { source: "mixed" } });
    expect(await explanation).toMatchObject({ ok: true, data: { source: "mixed" } });
  });
  it("AI 요청도 200초 제한에서 종료한다", async () => {
    vi.useFakeTimers();
    installDemoTransport(null);
    delayedFetch(201_000);
    const response = requestRiskResponse({ projectId: 77, snapshotId: 300 });
    await vi.advanceTimersByTimeAsync(200_001);
    expect(await response).toEqual({ ok: false, failure: { kind: "timeout" } });
  });
});
