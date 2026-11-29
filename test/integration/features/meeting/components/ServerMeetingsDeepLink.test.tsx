// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import ServerMeetingsView from "@/features/meeting/components/ServerMeetingsView";
import type { Project } from "@/types";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const project = { id: "p77", name: "프로젝트", serverId: 77 } as unknown as Project & { serverId: number };

const meeting = (id: number, title: string) => ({
  id, title, heldAt: "2026-11-20T01:00:00Z", attendeeCount: 0, actionItemCount: 0, decisionCount: 0,
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("캘린더에서 회의로 들어온 링크 (FR-PSN-02)", () => {
  it("?meeting=ID로 열면 그 회의를 선택해 보여 준다", async () => {
    stubFetch({
      "GET /api/projects/77/meetings": () => jsonOk({ items: [meeting(3, "첫 회의"), meeting(5, "둘째 회의")], nextCursor: null, hasNext: false }),
      "GET /api/projects/77/members": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/projects/77/meetings/5": () => jsonFail(404, "not found"),
    });
    renderApp({
      mode: "api",
      route: "/projects/77/collab/meeting?meeting=5",
      routes: [{ path: "/projects/:projectId/collab/meeting", element: <ServerMeetingsView project={project} /> }],
    });
    const selected = await screen.findByRole("button", { name: /둘째 회의/ });
    await waitFor(() => expect(selected.getAttribute("aria-pressed")).toBe("true"));
    expect(screen.getByRole("button", { name: /첫 회의/ }).getAttribute("aria-pressed")).toBe("false");
  });
});
