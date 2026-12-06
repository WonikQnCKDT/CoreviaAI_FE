import type { CalendarProjectItem } from "@/features/mywork/api/scheduleApi";

/**
 * 캘린더 프로젝트 항목을 여는 화면(FR-PSN-02 "항목 클릭 시 해당 업무·회의로 이동").
 * 업무는 칸반에서 그 업무 상세를, 회의는 협업 문서 › 회의록에서 그 회의를, 마일스톤은 WBS에서 그 마일스톤 행을 연다.
 */
export const projectItemLink = (item: CalendarProjectItem): string => {
  const base = `/projects/${item.projectId}`;
  if (item.source === "TASK") return `${base}/kanban?task=${item.id}`;
  if (item.source === "MEETING") return `${base}/collab/meetings?meeting=${item.id}`;
  if (item.source === "MILESTONE") return `${base}/wbs?milestone=${item.id}`;
  return `${base}/wbs`;
};
