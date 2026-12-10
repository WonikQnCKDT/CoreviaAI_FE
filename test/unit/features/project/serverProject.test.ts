import { describe, expect, it } from "vitest";
import { isPastInactivityThreshold } from "@/features/project/utils/serverProject";

describe("project inactivity warning boundary", () => {
  const activity = Date.parse("2026-01-01T00:00:00Z");

  it("uses the configured threshold and stays quiet before the exact boundary", () => {
    expect(isPastInactivityThreshold("2026-01-01T00:00:00Z", 90, activity + 89 * 86400000)).toBe(false);
    expect(isPastInactivityThreshold("2026-01-01T00:00:00Z", 90, activity + 90 * 86400000)).toBe(true);
  });

  it("ignores missing, malformed, or invalid thresholds", () => {
    expect(isPastInactivityThreshold(null, 90, activity + 100 * 86400000)).toBe(false);
    expect(isPastInactivityThreshold("not-a-date", 90, activity + 100 * 86400000)).toBe(false);
    expect(isPastInactivityThreshold("2026-01-01T00:00:00Z", 0, activity + 100 * 86400000)).toBe(false);
  });
});
