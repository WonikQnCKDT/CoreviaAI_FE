import { defineLabels } from "@/shared/i18n/defineLabels";

/** pages/project-detail/gantt.tsx 화면 문구 (FR-ADM-06) */
export const PROJECT_PROJECTDETAILGANTT_TEXT = defineLabels("screen.project.projectDetailGantt", {
  p1Wol: "{p1}월",
  johoeJeonyongIljeongSujeongeunWbseseoSuh: "조회 전용 · 일정 수정은 WBS에서 수행합니다",
  gyehoek: "계획",
  jincheok: "진척",
  jiyeon: "지연",
  mailseuton: "마일스톤",
  oneul: "오늘",
  seonhaengGwangye: "선행 관계",
  dangyeEopmu: "단계 · 업무",
  mijijeong: "미지정",
  p1GyehoekP2P3JincheokP4: "{p1} 계획 {p2} ~ {p3} 진척 {p4}%",
  makdaereulKeulrikhamyeonGongtongEopmuSan: "막대를 클릭하면 공통 업무 상세 패널이 열립니다. 계획 막대는 WBS 일정, 진척 막대는 업무 진척률을 의미합니다. 일정 변경은 WBS에서 수행하면 간트와 개인 캘린더에 함께 반영됩니다.",
});
