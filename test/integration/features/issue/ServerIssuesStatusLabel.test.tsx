// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import ServerIssuesView from "@/features/issue/components/ServerIssuesView";
import { PROJECT_PROJECTDETAILISSUES_TEXT } from "@/features/project/i18n/literal/projectDetailIssues";
import { ISSUE_STATUS_LABEL } from "@/shared/i18n/catalog/status";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const PROJECT = 77;
const access = { scopes: { issueEdit: "all" as const }, failed: false, retry: () => undefined };
const emptyPage = { items: [], nextCursor: null, hasNext: false };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("이슈 상태 필터 문구 (FR-ISS-02)", () => {
  it("조치·재오픈도 서버 코드가 아니라 라벨로 보인다", async () => {
    stubFetch({
      [`GET /api/projects/${PROJECT}/issues`]: () => jsonOk(emptyPage),
      [`GET /api/projects/${PROJECT}/members`]: () => jsonOk(emptyPage),
      [`GET /api/projects/${PROJECT}/phases`]: () => jsonOk([]),
      [`GET /api/projects/${PROJECT}/wbs/tasks`]: () => jsonOk({ items: [] }),
    });
    renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerIssuesView projectId={PROJECT} access={access} /> }] });
    expect(await screen.findByRole("option", { name: ISSUE_STATUS_LABEL.fixing })).toBeTruthy();
    expect(screen.getByRole("option", { name: PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeun })).toBeTruthy();
    expect(screen.queryByText("RESOLVING")).toBeNull();
    expect(screen.queryByText("REOPENED")).toBeNull();
  });
});
