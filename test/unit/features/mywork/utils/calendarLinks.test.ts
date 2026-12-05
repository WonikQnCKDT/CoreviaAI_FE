import { describe, expect, it } from "vitest";
import { projectItemLink } from "@/features/mywork/utils/calendarLinks";
import { parseRouteId } from "@/utils/routeId";

const item = (source: "TASK" | "MILESTONE" | "MEETING", id = 9) => ({
  id, source, title: "x", startAt: "2026-12-01T00:00:00Z", endAt: "2026-12-01T01:00:00Z", allDay: false, projectId: 77,
  status: null, progress: 0, spentMinutes: 0,
}) as const;

describe("캘린더 항목 링크 (FR-PSN-02)", () => {
  it("업무는 칸반에서 그 업무를, 회의는 프로젝트 노트의 회의록 탭에서 연다", () => {
    expect(projectItemLink(item("TASK", 7))).toBe("/projects/77/kanban?task=7");
    expect(projectItemLink(item("MEETING", 3))).toBe("/projects/77/notes?tab=meeting&meeting=3");
  });

  it("마일스톤은 WBS로 연다", () => {
    expect(projectItemLink(item("MILESTONE"))).toBe("/projects/77/wbs?milestone=9");
  });
});

describe("URL ID 읽기", () => {
  it("양의 정수만 ID로 읽는다", () => {
    expect(parseRouteId("7")).toBe(7);
    expect(parseRouteId("12345")).toBe(12345);
  });

  it("없거나 정수가 아니면 null", () => {
    expect(parseRouteId(null)).toBeNull();
    expect(parseRouteId("")).toBeNull();
    expect(parseRouteId("0")).toBeNull();
    expect(parseRouteId("-1")).toBeNull();
    expect(parseRouteId("7abc")).toBeNull();
    expect(parseRouteId("1.5")).toBeNull();
    expect(parseRouteId("99999999999999999999")).toBeNull();
  });
});
