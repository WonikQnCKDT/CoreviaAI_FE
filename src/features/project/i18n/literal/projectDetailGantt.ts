import { defineLabels } from "@/shared/i18n/defineLabels";

/** 간트 화면 문구 (FR-WBS-02) — pages/project-detail/gantt.tsx, features/task/components/Gantt* */
export const PROJECT_PROJECTDETAILGANTT_TEXT = defineLabels("screen.project.projectDetailGantt", {
  readOnly: "조회 전용 · 일정 수정은 WBS에서 합니다",
  footnote: "업무 이름이나 막대를 누르면 업무 상세가 열립니다. 막대 길이는 WBS 일정, 진한 부분은 진척률입니다. 일정을 바꾸려면 WBS에서 수정하세요.",

  toolbar: "간트 보기 설정",
  viewMode: "보기 단위",
  scrollToday: "오늘로",

  legend: "범례",
  legendProgress: "진행(진한 부분이 진척)",
  legendLate: "지연(종료일 지남)",
  legendDone: "완료",
  legendMilestone: "마일스톤",
  legendToday: "오늘",
  legendDependency: "선행 관계",

  nameColumn: "단계 · 업무",
  progressColumn: "진척",
  unassigned: "담당자 미지정",
  noSchedule: "일정 없음",
  emptyTitle: "아직 등록된 업무가 없습니다",
  emptyBody: "WBS에서 업무를 등록하고 기간을 정하면 여기에 일정 막대가 보입니다. 프로젝트 기간·마일스톤·오늘은 미리 볼 수 있습니다.",
  goWbs: "WBS로 가기",
  late: "지연",
  done: "완료",
  daysLateLong: "종료일 {days}일 지남",
  today: "오늘",
  expandStage: "{stage} 펼치기",
  collapseStage: "{stage} 접기",
  barLabel: "{name} · 계획 {start} ~ {end} · 진척 {progress}%",

  yearMonth: "{year}년 {month}월",
  year: "{year}년",
  month: "{month}월",
  weekRange: "{start}~{end}",
});
