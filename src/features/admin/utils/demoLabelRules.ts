import type { LabelDefinition } from "@/shared/i18n/defineLabels";
import type { DemoLabelState } from "@/shared/i18n/demoLabels";
import type { Language } from "@/shared/i18n/language";
import { LABEL_KEY_PATTERN, validateLabel, type LabelField } from "@/features/admin/utils/adminLabelRules";

/** 데모 다국어 라벨 표의 한 줄. 문구가 빈 문자열이면 미번역이다 */
export interface DemoLabelRow {
  key: string;
  /** 코드의 한국어 기본 문구(고친 한국어는 texts.ko) */
  defaultKo: string;
  texts: Record<Language, string>;
}

export type DemoLabelFilter = "all" | "enMissing" | "zhMissing";

/** 표 한 쪽에 보일 줄 수(라벨이 수천 개라 나눠 보인다) */
export const DEMO_LABEL_PAGE_SIZE = 50;

/** 코드에 정의된 라벨과 데모에서 등록한 라벨을 합쳐 키 순서로 만든다. 같은 키는 한 번만 넣는다 */
export const demoLabelRows = function (definitions: readonly LabelDefinition[], state: DemoLabelState): DemoLabelRow[] {
  const defaults = new Map<string, string>();
  definitions.forEach(({ key, ko }) => {
    if (!defaults.has(key)) defaults.set(key, ko);
  });
  Object.entries(state.custom).forEach(([key, ko]) => {
    if (!defaults.has(key)) defaults.set(key, ko);
  });
  return [...defaults.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, defaultKo]) => ({
      key,
      defaultKo,
      texts: {
        ko: state.texts.ko[key]?.trim() || defaultKo,
        en: state.texts.en[key]?.trim() ?? "",
        "zh-TW": state.texts["zh-TW"][key]?.trim() ?? "",
      },
    }));
};

export const countMissing = (rows: readonly DemoLabelRow[]) => ({
  all: rows.length,
  enMissing: rows.filter((row) => !row.texts.en).length,
  zhMissing: rows.filter((row) => !row.texts["zh-TW"]).length,
});

/** 검색어(라벨 키·한국어, 대소문자 무시)와 번역 누락 필터를 적용한다 */
export const filterDemoLabelRows = function (rows: readonly DemoLabelRow[], { search, filter }: { search: string; filter: DemoLabelFilter }): DemoLabelRow[] {
  const query = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter === "enMissing" && row.texts.en) return false;
    if (filter === "zhMissing" && row.texts["zh-TW"]) return false;
    if (!query) return true;
    return row.key.toLowerCase().includes(query) || row.texts.ko.toLowerCase().includes(query);
  });
};

/** 쪽 번호를 1~전체 쪽 안으로 맞춘다(목록이 줄어 현재 쪽이 사라진 경우 포함) */
export const clampPage = (page: number, total: number) => Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / DEMO_LABEL_PAGE_SIZE)));

export type DemoLabelKeyCheck = "ok" | "invalid" | "duplicate";

export const checkNewLabelKey = function (key: string, rows: readonly DemoLabelRow[]): DemoLabelKeyCheck {
  const trimmed = key.trim();
  if (!LABEL_KEY_PATTERN.test(trimmed)) return "invalid";
  return rows.some((row) => row.key === trimmed) ? "duplicate" : "ok";
};

const FIELD_OF: Record<Language, LabelField> = { ko: "textKo", en: "textEn", "zh-TW": "textZhTw" };

/**
 * 한 언어 문구를 고칠 때의 검사. api 관리 화면과 같은 규칙(ERD i18n_labels: 한국어 필수, 500자 이하, 제어 문자 불가)이다.
 * 문제가 없으면 null
 */
export const checkLabelText = function (row: DemoLabelRow, language: Language, text: string): string | null {
  const texts = { textKo: row.texts.ko, textEn: row.texts.en, textZhTw: row.texts["zh-TW"], [FIELD_OF[language]]: text };
  return validateLabel({ labelKey: row.key, texts, creating: false })[FIELD_OF[language]] ?? null;
};
