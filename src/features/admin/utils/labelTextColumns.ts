import type { LabelTexts } from "@/features/admin/api/adminLabelApi";
import { ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";

/** 다국어 라벨·메뉴 표에서 바로 고치는 문구 칸 */
export type TextField = keyof LabelTexts;

/** 표의 문구 칸(언어 순서). 이름은 읽을 때마다 현재 언어로 바꾼다 */
export const TEXT_COLUMNS: { field: TextField; lang: string; name: () => string }[] = [
  { field: "textKo", lang: "ko", name: () => ADMIN_LABEL_TEXT.textKo },
  { field: "textEn", lang: "en", name: () => ADMIN_LABEL_TEXT.textEn },
  { field: "textZhTw", lang: "zh-TW", name: () => ADMIN_LABEL_TEXT.textZhTw },
];

/** 응답의 세 언어 문구를 요청 본문 모양으로(번역 누락 null은 빈 문자열) */
export const textsOf = (item: { textKo: string; textEn: string | null; textZhTw: string | null }): LabelTexts => ({
  textKo: item.textKo,
  textEn: item.textEn ?? "",
  textZhTw: item.textZhTw ?? "",
});
