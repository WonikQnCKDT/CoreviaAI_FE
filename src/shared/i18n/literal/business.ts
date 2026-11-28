import { defineLabels } from "@/shared/i18n/defineLabels";

/** utils/business.ts 화면 문구 (FR-ADM-06) */
export const SHARED_BUSINESS_TEXT = defineLabels("screen.shared.business", {
  hoeuiAeksyeonaitemMideungrok: "회의 액션아이템 미등록",
  damdangjaGihanMijijeong: "담당자·기한 미지정",
  magamGyeonggwaMiwanryo: "마감 경과 미완료",
  jincheokGirokEopseum: "진척 기록 없음",
  hoeuiAeksyeonaitemiEopmuroDeungrokdoejiA: "회의 액션아이템이 업무로 등록되지 않음",
  p1P2Hoeui: "{p1} · {p2} 회의",
  damdangjaEopseum: "담당자 없음",
  gihanEopseum: "기한 없음",
  damdangjaTtoneunGihaniJijeongdoejiAnheum: "담당자 또는 기한이 지정되지 않음",
  magamilP1GyeonggwaMiwanryo: "마감일 {p1} 경과, 미완료",
  p1IlGyeonggwaJincheokP2: "{p1}일 경과 · 진척 {p2}%",
  jinhaengJungijimanP1YeongeopilDonganJinc: "진행 중이지만 {p1}영업일 동안 진척·일지 기록 없음",
  majimakGirokP1JincheokP2: "마지막 기록 {p1} · 진척 {p2}%",
});
