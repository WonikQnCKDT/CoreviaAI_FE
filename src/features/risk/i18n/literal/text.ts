import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/risk/utils/risk.ts 화면 문구 (FR-ADM-06) */
export const RISK_TEXT_TEXT = defineLabels("screen.risk.text", {
  mijijeong: "미지정",
  iljeongJiyeon: "일정 지연",
  p1Geon: "{p1}건",
  daepyoP1P2IlGyeonggwa: "대표: {p1} ({p2}일 경과)",
  jiyeonEopmuEopseum: "지연 업무 없음",
  byeongmokGugan: "병목 구간",
  p1GaeHuhaeng: "{p1}개 후행",
  p1EHusokJakeopJipjung: "{p1}에 후속 작업 집중",
  uijonGwangyeEopseum: "의존 관계 없음",
  inryeokPyeonjung: "인력 편중",
  p1EgeMiwanryoEopmuP2GeonJipjung: "{p1}에게 미완료 업무 {p2}건 집중",
  pageupHyogwa: "파급 효과",
  p1Gae: "{p1}개",
  p1JiyeonSiYeonswaeYeonghyang: "{p1} 지연 시 연쇄 영향",
  pageupJakeopEopseum: "파급 작업 없음",
});
