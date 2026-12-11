// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import ServerMilestonePanel from "@/features/wbs/components/ServerMilestonePanel";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";
import { viewerOf } from "@test/support/actionPermissions";

const milestone = (id: number, name: string) => ({
  id, name, targetDate: "2026-12-10", source: "manual", dDay: 11, delayed: false, linkedTaskCount: 0, incompleteTaskCount: 0, tasks: [], version: 1,
});

const renderPanel = (focusId?: number | null) =>
  renderApp({
    mode: "api",
    route: "/",
    routes: [{ path: "/", element: <ServerMilestonePanel projectId={77} tree={[]} viewer={viewerOf(1, [])} focusId={focusId} /> }],
  });

beforeEach(() => {
  // jsdom에는 scrollIntoView가 없으므로 호출 여부만 확인한다
  Element.prototype.scrollIntoView = vi.fn();
  stubFetch({
    "GET /api/projects/77/wbs/milestones": () => jsonOk({ milestones: [milestone(1, "알파 마일스톤"), milestone(2, "베타 마일스톤")] }),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("마일스톤 패널 포커스 (캘린더 마일스톤 항목에서 들어온 경우)", () => {
  it("지정한 마일스톤 행만 강조하고 그 행으로 이동한다", async () => {
    renderPanel(2);
    const target = (await screen.findByText("베타 마일스톤")).closest("tr")!;
    expect(target.className).toContain("bg-primary-50");
    expect(target.id).toBe("milestone-2");
    expect(screen.getByText("알파 마일스톤").closest("tr")!.className).not.toContain("bg-primary-50");
    // 이동은 effect에서 일어나므로 텍스트가 보인 직후가 아니라 호출될 때까지 기다린다
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1));
  });

  it("지정하지 않으면 접힌 요약으로 시작하고, 강조하지 않고 이동하지도 않는다", async () => {
    renderPanel(null);
    // 같은 날이면 ID가 작은 쪽이 다음 마일스톤이다
    expect(await screen.findByText(/다음: 알파 마일스톤/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(document.querySelector(".bg-primary-50")).toBeNull();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("목록에 없는 마일스톤 ID면 아무것도 강조하지 않는다", async () => {
    renderPanel(999);
    await screen.findByText("베타 마일스톤");
    expect(document.querySelector(".bg-primary-50")).toBeNull();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});
