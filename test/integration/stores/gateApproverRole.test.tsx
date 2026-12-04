// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createInitialState, DemoStoreProvider, useDemoStore } from "@/stores/DemoStore";

/** 승인자를 사람으로 지정하던 때에 브라우저에 저장된 데모 데이터도 읽는다 */
const Roles = () => {
  const { projects } = useDemoStore();
  return <p>{projects.map(({ id, gateApproverRole }) => `${id}:${String(gateApproverRole)}`).join(" ")}</p>;
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("승인 역할이 없는 저장 데이터는 샘플 프로젝트만 샘플 값으로 채우고, 직접 만든 프로젝트와 이미 정한 값은 그대로 둔다", () => {
  const state = createInitialState();
  const [p1, p2] = ["p1", "p2"].map((id) => state.projects.find((project) => project.id === id)!);
  const projects = [{ ...p1, gateApproverRole: undefined }, { ...p2, gateApproverRole: null }, { ...p1, id: "mine", gateApproverRole: undefined }];
  localStorage.setItem("coreviaai-demo-state-v3", JSON.stringify({ ...state, projects }));
  render(
    <DemoStoreProvider>
      <Roles />
    </DemoStoreProvider>,
  );
  expect(screen.getByText("p1:qa p2:null mine:null")).toBeTruthy();
});
