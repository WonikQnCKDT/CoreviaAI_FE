import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/gate/utils/gate.ts 화면 문구 (FR-ADM-06) */
export const GATE_TEXT_TEXT = defineLabels("screen.gate.text", {
  seunginWanryo: "승인 완료",
  seunginjaMijijeong: "승인자 미지정",
  geomsuDaegiP1Geon: "검수 대기 {p1}건",
  banryeoP1Geon: "반려 {p1}건",
  jeonhwanGaneung: "전환 가능",
  jinhaengJung: "진행 중",
  hyeonjaePmeunGeiteuSeunginjaroJijeonghal: "현재 PM은 게이트 승인자로 지정할 수 없습니다. 다른 프로젝트 멤버를 선택해 주세요.",
  peurojekteuMembeomanGeiteuSeunginjaroJij: "프로젝트 멤버만 게이트 승인자로 지정할 수 있습니다.",
  bihwalseonghwadoenGyejeongeunGeiteuSeung: "비활성화된 계정은 게이트 승인자로 지정할 수 없습니다.",
});
