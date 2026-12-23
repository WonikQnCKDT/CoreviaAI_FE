// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import WbsTaskFormDialog from "@/features/wbs/components/WbsTaskFormDialog";
import type { ServerProjectMember, ServerProjectPhase } from "@/features/project/api/projectApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import { WBS_FORM_TEXT } from "@/features/wbs/i18n/ko";
import { viewerOf } from "@test/support/actionPermissions";

/** 담당자 여러 명(SCRUM-109): 서버가 여러 명을 저장하므로 "첫 담당자만 저장" 안내 없이 고른 순서 그대로 넘긴다 */
const PHASES: ServerProjectPhase[] = [
  { id: 3, name: "설계", stage: "design", order: 2, progress: 0, status: "inProgress", gateStatus: "pending", gateApproverActor: null },
];
const MEMBERS: ServerProjectMember[] = [
  { userId: 1, name: "PM", actor: "pm", actors: ["pm"], assignedTaskCount: 0 },
  { userId: 11, name: "김지유", actor: "dev", actors: ["dev"], assignedTaskCount: 1 },
  { userId: 12, name: "최유진", actor: "dev", actors: ["dev"], assignedTaskCount: 1 },
];
const item = (assignees: { id: number; name: string }[]): WbsItem => ({
  id: 50,
  phaseId: 3,
  parentTaskId: null,
  sortOrder: 1,
  name: "화면 설계",
  description: "",
  assignee: assignees[0] ?? null,
  assignees,
  startDate: "2026-12-09",
  endDate: "2026-12-18",
  scheduleDerived: false,
  estimatedEffort: null,
  estimatedHours: null,
  progress: 0,
  status: "todo",
  source: "manual",
  version: 2,
  subtasks: [],
});

afterEach(cleanup);

const renderEdit = (assignees: { id: number; name: string }[], onSubmit = vi.fn()) => {
  render(
    <WbsTaskFormDialog
      target={{ kind: "edit", item: item(assignees) }}
      phases={PHASES}
      members={MEMBERS}
      viewer={viewerOf(1, ["pm"])}
      submitting={false}
      error=""
      onClose={() => {}}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
};

describe("WbsTaskFormDialog 담당자 여러 명", () => {
  it("두 명을 골라도 '첫 번째 담당자만 저장' 안내를 보이지 않는다", () => {
    renderEdit([
      { id: 12, name: "최유진" },
      { id: 11, name: "김지유" },
    ]);
    expect(screen.getAllByText("최유진").length).toBeGreaterThan(0);
    expect(screen.getAllByText("김지유").length).toBeGreaterThan(0);
    expect(screen.queryByText(/첫 번째 담당자만/)).toBeNull();
  });

  it("저장하면 고른 순서 그대로 두 명을 넘기고 첫 사람을 대표 담당자로 둔다", () => {
    const onSubmit = renderEdit([
      { id: 12, name: "최유진" },
      { id: 11, name: "김지유" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].fields).toMatchObject({ assigneeUserId: 12, assigneeUserIds: [12, 11] });
  });

  it("담당자가 없으면 빈 목록으로 넘긴다", () => {
    const onSubmit = renderEdit([]);
    fireEvent.click(screen.getByRole("button", { name: WBS_FORM_TEXT.submit }));
    expect(onSubmit.mock.calls[0][0].fields).toMatchObject({ assigneeUserId: null, assigneeUserIds: [] });
  });
});
