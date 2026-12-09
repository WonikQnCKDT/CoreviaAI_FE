import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSecurityLogs } from "@/features/admin/api/adminSecurityLogApi";

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); vi.stubGlobal("window", globalThis); });
afterEach(() => vi.unstubAllGlobals());

describe("GET /api/admin/security-logs", () => {
  it("passes date, user, and event filters; returns the read-only events", async () => {
    const event = { source: "LOGIN", id: 9, occurredAt: "2026-12-01T00:00:00Z", userId: 12, eventType: "FAILURE", summary: "INVALID_PASSWORD", ipAddress: "127.0.0.1" };
    const page = { items: [event], nextCursor: "opaque", hasNext: true };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, response: page, error: null }), { status: 200 }));
    const result = await fetchSecurityLogs({ from: "2026-12-01", to: "2026-12-02", userId: "12", type: "FAILURE", cursor: "abc", size: 10 });
    const url = new URL(String(fetchMock.mock.calls[0][0]), "http://localhost");
    expect(url.pathname).toBe("/api/admin/security-logs");
    expect(Object.fromEntries(url.searchParams)).toEqual({ from: "2026-12-01T00:00:00Z", to: "2026-12-03T00:00:00.000Z", userId: "12", type: "FAILURE", cursor: "abc", size: "10" });
    expect(result).toEqual({ ok: true, data: page });
  });

  it("omits empty filters and reports forbidden access", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: false, response: null, error: { message: "Forbidden", status: 403 } }), { status: 403 }));
    expect(await fetchSecurityLogs({})).toMatchObject({ ok: false, failure: { status: 403 } });
    expect(new URL(String(fetchMock.mock.calls[0][0]), "http://localhost").search).toBe("");
  });
});
