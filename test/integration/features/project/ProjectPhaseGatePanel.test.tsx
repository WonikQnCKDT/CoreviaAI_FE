// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ProjectActor } from "@/features/project/api/projectApi";
import ProjectPhaseGatePanel from "@/features/project/components/ProjectPhaseGatePanel";
import { PROJECT_PHASE_GATE_TEXT as T } from "@/features/project/i18n/literal/projectPhaseGate";
import { jsonOk, stubFetch } from "@test/support/appHarness";

const phase = (id: number, name: string, status: string) => ({ id, name, phaseOrder: id, progress: 0, status, gateStatus: "PENDING", gateApproverActor: "QA" });
const PHASES = [phase(1, "분석", "COMPLETED"), phase(2, "설계", "IN_PROGRESS"), phase(3, "개발", "NOT_STARTED")];

const open = async (canManagePhases: boolean, gateActors: ProjectActor[]) => {
  const fetched = stubFetch({
    "GET /api/projects/77/phases": () => jsonOk(PHASES),
    "POST /api/projects/77/phases/3/start": () => jsonOk({ ...PHASES[2], status: "IN_PROGRESS" }),
  });
  render(<ProjectPhaseGatePanel projectId={77} canManagePhases={canManagePhases} gateActors={gateActors} />);
  await screen.findByRole("heading", { name: "1. 분석" });
  return fetched;
};
const button = (name: string) => screen.queryByRole("button", { name });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("프로젝트 단계·게이트 권한 (NFR-05, SCRUM-101)", () => {
  it("단계 번호는 1부터이고, 권한이 없으면 이력 말고는 버튼이 없다", async () => {
    await open(false, []);
    expect(screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)).toEqual(["1. 분석", "2. 설계", "3. 개발"]);
    expect(screen.getAllByRole("button").every(({ textContent }) => textContent === T.history)).toBe(true);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("PM은 단계를 시작·완료할 수 있지만 게이트는 판정할 수 없다", async () => {
    const { calls } = await open(true, []);
    expect(button(T.complete)).toBeTruthy();
    expect(button(T.approve)).toBeNull();
    fireEvent.click(button(T.start) as HTMLElement);
    await waitFor(() => expect(calls.some(({ path }) => path === "/api/projects/77/phases/3/start")).toBe(true));
  });

  it("지정된 승인 역할만 판정 칸을 보고, 다른 역할은 보지 못한다", async () => {
    await open(false, ["qa"]);
    expect(button(T.approve)).toBeTruthy();
    expect((button(T.reject) as HTMLButtonElement).disabled).toBe(true);
    expect(button(T.start)).toBeNull();
    expect(button(T.complete)).toBeNull();
    cleanup();
    await open(false, ["dev"]);
    expect(button(T.approve)).toBeNull();
  });
});
