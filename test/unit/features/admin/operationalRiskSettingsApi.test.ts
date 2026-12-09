import { afterEach, describe, expect, it, vi } from "vitest";
import { updateOperationalRiskSettings } from "@/features/admin/api/operationalRiskSettingsApi";

describe("operational risk settings API (FR-ADM-03)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends all thresholds and reason to the admin update endpoint", async () => {
    const fetchMock = vi.fn((_input: string | URL, _init?: { method?: string; body?: string }) => Promise.resolve(new Response(JSON.stringify({ success: true, response: { inactiveProjectDays: 90 } }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await updateOperationalRiskSettings({ bottleneckWipThreshold: 5, workloadSharePercent: 45, inactiveProjectDays: 90, inactiveGraceDays: 30, reason: "acceptance test" });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/admin/operational-risk-settings");
    expect(options?.method).toBe("PUT");
    expect(JSON.parse(String(options?.body))).toMatchObject({ bottleneckWipThreshold: 5, workloadSharePercent: 45, inactiveProjectDays: 90, inactiveGraceDays: 30, reason: "acceptance test" });
  });
});
