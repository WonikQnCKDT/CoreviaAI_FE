// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import ServerKanbanView from "@/features/board/components/ServerKanbanView";
import type { Project } from "@/types";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const project = { id: "p77", name: "프로젝트", serverId: 77 } as unknown as Project & { serverId: number };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("캘린더에서 업무로 들어온 링크 (FR-PSN-02)", () => {
  it("?task=ID로 열면 그 업무의 상세를 바로 요청하고 연다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/77/board": () => jsonOk({ columns: [] }),
      "GET /api/projects/77/phases": () => jsonOk([]),
      "GET /api/projects/77/members": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/projects/77/tasks/7": () => jsonFail(404, "task detail not needed"),
    });
    renderApp({
      mode: "api",
      route: "/projects/77/kanban?task=7",
      routes: [{ path: "/projects/:projectId/kanban", element: <ServerKanbanView project={project} /> }],
    });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/projects/77/tasks/7")).toBe(true));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
});
