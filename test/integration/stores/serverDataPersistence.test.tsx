// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";
import { createInitialState, DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";

/** 계정마다 볼 수 있는 프로젝트가 달라, 서버에서 받은 데이터는 브라우저에 남지 않고 다음 로그인으로 넘어가지 않는다(NFR-05) */
const STORAGE_KEY = "coreviaai-demo-state-v3";
const SECRET = "멤버 전용 비공개 프로젝트";
const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-777", name: SECRET, status: "planned", template: 2, methodology: "waterfall",
  visibility: "members", departments: [], pms: [{ id: 501, name: "서버피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 501, actors: ["pm"], features: ["board"], progress: 0, version: 0,
};

const Probe = () => {
  const { projects, users, syncServerProjectDetail, signInWithAccount, logout } = useDemoStore();
  return (
    <>
      <button type="button" onClick={() => signInWithAccount({ userId: 900, loginId: "new.person", name: "새사람", systemRole: "user", mustChangePassword: false })}>로그인</button>
      <button type="button" onClick={() => syncServerProjectDetail({ detail, phases: [], members: [{ userId: 501, name: "서버피엠", actor: "pm", actors: ["pm"], assignedTaskCount: 0 }] })}>받기</button>
      <button type="button" onClick={logout}>로그아웃</button>
      <p data-testid="projects">{projects.map(({ name }) => name).join("|")}</p>
      <p data-testid="users">{users.map(({ name }) => name).join("|")}</p>
    </>
  );
};
const show = () => render(<DemoStoreProvider><Probe /></DemoStoreProvider>);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const text = (id: string) => screen.getByTestId(id).textContent ?? "";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("서버 데이터의 브라우저 저장", () => {
  it("서버 프로젝트와 다른 사용자는 저장하지 않고, 로그인한 본인과 데모 프로젝트는 남긴다", () => {
    show();
    click("로그인");
    click("받기");
    expect(text("projects")).toContain(SECRET);
    const raw = localStorage.getItem(STORAGE_KEY) ?? "";
    expect(raw).not.toContain(SECRET);
    expect(raw).not.toContain("서버피엠");
    expect(raw).toContain("새사람");
    expect(JSON.parse(raw).projects).toHaveLength(createInitialState().projects.length);
  });

  it("로그아웃하면 화면 저장소에서도 지워져 다음 계정에 보이지 않는다", () => {
    show();
    click("로그인");
    click("받기");
    click("로그아웃");
    expect(text("projects")).not.toContain(SECRET);
    expect(text("users")).not.toContain("서버피엠");
    expect(text("users")).not.toContain("새사람");
  });

  it("예전 버전이 저장해 둔 서버 프로젝트는 읽을 때 버린다", () => {
    const state = createInitialState();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, projects: [...state.projects, { ...state.projects[0], id: "77", serverId: 77, name: SECRET }] }));
    show();
    expect(text("projects")).not.toContain(SECRET);
  });
});
