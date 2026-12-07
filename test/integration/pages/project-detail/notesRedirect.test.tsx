// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ProjectNotesRedirect from "@/pages/project-detail/notes";
import { AuthContext } from "@/features/auth/authContext";
import { DemoStoreProvider } from "@/stores/DemoStore";
import { fakeAuth } from "@test/support/appHarness";

/** 예전 프로젝트 노트 주소는 회의록은 협업 문서로, 그 밖(노트·업무일지)은 노트 화면으로 보낸다 */

const Where = () => {
  const location = useLocation();
  return <p>{`${location.pathname}${location.search}`}</p>;
};

const renderAt = (route: string, mode: "api" | "demo" = "api") =>
  render(
    <DemoStoreProvider>
      <AuthContext.Provider value={fakeAuth(mode)}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path="/projects/:projectId/notes" element={<ProjectNotesRedirect />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </DemoStoreProvider>,
  );

afterEach(cleanup);

describe("예전 프로젝트 노트 주소", () => {
  it("회의록 탭 주소는 협업 문서 › 회의록의 그 회의로 간다", async () => {
    renderAt("/projects/77/notes?tab=meeting&meeting=5");
    expect(await screen.findByText("/projects/77/collab/meetings?meeting=5")).toBeTruthy();
  });

  it("회의 번호가 없으면 회의록 목록으로 간다", async () => {
    renderAt("/projects/77/notes?tab=meeting");
    expect(await screen.findByText("/projects/77/collab/meetings")).toBeTruthy();
  });

  it("업무일지 탭·노트 주소는 프로젝트와 상관없이 노트 화면으로만 간다(프로젝트로 좁혀 열지 않는다)", async () => {
    for (const route of ["/projects/p1/notes?tab=worklogs", "/projects/77/notes", "/projects/zzz/notes"]) {
      const view = renderAt(route, "demo");
      expect(await screen.findByText("/notes")).toBeTruthy();
      view.unmount();
    }
  });
});
