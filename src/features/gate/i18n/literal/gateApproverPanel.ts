import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/gate/components/GateApproverPanel.tsx 화면 문구 (FR-ADM-06) */
export const GATE_GATEAPPROVERPANEL_TEXT = defineLabels("screen.gate.gateApproverPanel", {
  modeunGeiteueDongilSeunginjaJeokyong: "모든 게이트에 동일 승인자 적용",
  seunginjaSeontaek: "승인자 선택",
  dangye: "단계",
  geiteuSeunginja: "게이트 승인자",
  pilsuSanchulmulSeungin: "필수 산출물 승인",
  seunginSangtae: "승인 상태",
  hyeonjaeDangye: "현재 단계",
  p1DangyeGeiteuSeunginja: "{p1} 단계 게이트 승인자",
  seunginjaMijijeong: "승인자 미지정",
  mijijeong: "미지정",
  p1P2GeonSeungin: "{p1} / {p2}건 승인",
  pilsuSanchulmulEopseum: "필수 산출물 없음",
  geomsuDaegi: "· 검수 대기",
  banryeo: "· 반려",
  seunginjaneunJikmuwaMugwanhagePeurojekte: "승인자는 직무와 무관하게 프로젝트 멤버 중에서 지정합니다. 현재 PM은 승인자가 될 수 없고, 승인자 미지정 상태는 자동 승인으로 처리되지 않습니다.",
});
