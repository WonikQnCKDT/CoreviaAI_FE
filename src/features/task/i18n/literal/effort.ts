import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/task/utils/effort.ts 화면 문구 (FR-ADM-06) */
export const TASK_EFFORT_TEXT = defineLabels("screen.task.effort", {
  m1inileun1myeongiHaruDonganSuhaenghaneun: "1 MD는 1명이 하루 동안 수행하는 작업량입니다. 여러 명이 나누어 수행하면 달력상 소요기간은 달라질 수 있습니다.",
  p1Inil: "{p1} MD",
  m1myeongGijunP1IlBunryang: "1명 기준 {p1}일 분량",
});
