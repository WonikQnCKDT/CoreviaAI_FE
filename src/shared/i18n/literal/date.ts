import { defineLabels } from "@/shared/i18n/defineLabels";

/** utils/date.ts 화면 문구 (FR-ADM-06) */
export const SHARED_DATE_TEXT = defineLabels("screen.shared.date", {
  il: "일",
  wol: "월",
  hwa: "화",
  su: "수",
  mok: "목",
  geum: "금",
  to: "토",
  magamilMijeong: "마감일 미정",
  wanryo: "완료",
  p1Wanryo: "{p1} · 완료",
  p1IlJiyeon: "{p1}일 지연",
  p1P2IlJiyeon: "{p1} · {p2}일 지연",
  p1NyeonP2Wol: "{p1}년 {p2}월",
});
