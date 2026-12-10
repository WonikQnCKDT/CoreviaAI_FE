import { LANGUAGES, normalizeLanguage, type Language } from "@/shared/i18n/language";
import { i18nLabelSeeds } from "@/mocks/i18nLabels";
import { demoTranslations } from "@/mocks/i18nDemoTranslations";

/**
 * 데모 모드의 다국어 라벨·공통 코드 순서 저장소(FR-ADM-06·07, Figma '다국어 라벨'·'공통 코드').
 * 서버 없이 이 브라우저(localStorage)에만 저장하고, I18nProvider가 선택한 언어의 문구를 화면 전체에 적용한다.
 * 번역이 비어 있는 키는 묶음에 넣지 않아 화면이 한국어 기본 문구로 보인다(번역 누락 규칙).
 * 처음 상태는 ERD 02. 관리의 시드(i18n_labels V9·V24 번역 행 mocks/i18nLabels, codes.sort_order V8 값)에
 * 데모 전용 번역(mocks/i18nDemoTranslations: 메뉴·탭·상태·자주 쓰는 버튼의 영어·번체)을 더한 것이다.
 */

export const DEMO_LABEL_STORAGE_KEY = "coreviaai-demo-labels-v1";

export interface DemoLabelHistoryEntry {
  at: string;
  actorName: string;
  /** 바꾼 언어. 순서 변경 이력은 null */
  language: Language | null;
  before: string;
  after: string;
}

export interface DemoLabelState {
  /** 화면 표시 언어 */
  language: Language;
  /** 언어별로 고친 문구(라벨 키 → 문구). 한국어도 고칠 수 있다 */
  texts: Record<Language, Record<string, string>>;
  /** 관리자가 새로 등록한 라벨(코드에 없는 키). 키 → 한국어 */
  custom: Record<string, string>;
  /** 라벨 키별 변경 이력(최신이 앞) */
  history: Record<string, DemoLabelHistoryEntry[]>;
  /** 공통 코드 정렬 순서(codes.sort_order). 그룹 → 코드 값 → 순서. 없으면 V8 시드 값 */
  codeSortOrder: Record<string, Record<string, number>>;
  /** 공통 코드 변경 이력(audit_logs CODE_CHANGED: sortOrder 전·후). 키는 '그룹.코드' */
  codeHistory: Record<string, DemoCodeHistoryEntry[]>;
}

export interface DemoCodeHistoryEntry {
  at: string;
  actorName: string;
  before: number;
  after: number;
}

/** 시드 문구(언어 → 라벨 키 → 문구). ERD 시드의 text_ko·text_en·text_zh_tw 값과 데모 전용 번역 */
const seedTexts = (): Record<Language, Record<string, string>> => {
  const texts = emptyTexts();
  demoTranslations.forEach(({ labelKey, textEn, textZhTw }) => {
    if (textEn) texts.en[labelKey] = textEn;
    if (textZhTw) texts["zh-TW"][labelKey] = textZhTw;
  });
  i18nLabelSeeds.forEach(({ labelKey, textKo, textEn, textZhTw }) => {
    texts.ko[labelKey] = textKo;
    texts.en[labelKey] = textEn;
    texts["zh-TW"][labelKey] = textZhTw;
  });
  return texts;
};

const emptyTexts = (): Record<Language, Record<string, string>> =>
  Object.fromEntries(LANGUAGES.map((language) => [language, {}])) as Record<Language, Record<string, string>>;

/** 처음 상태(시드). 저장해 둔 값이 없으면 이 상태로 시작한다 */
export const emptyDemoLabelState = (): DemoLabelState => ({ language: "ko", texts: seedTexts(), custom: {}, history: {}, codeSortOrder: {}, codeHistory: {} });

/** 문자열 값만 남긴다(저장소가 깨졌거나 다른 형식이어도 화면이 깨지지 않게) */
const stringRecord = (raw: unknown): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
  Object.entries(raw as Record<string, unknown>).forEach(([key, value]) => {
    if (typeof value === "string") result[key] = value;
  });
  return result;
};

/** 저장소 값을 검증해 상태로 바꾼다. 형식이 틀린 부분은 버린다 */
export const parseDemoLabelState = function (raw: unknown): DemoLabelState {
  const base = emptyDemoLabelState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const input = raw as Record<string, unknown>;
  // 시드 위에 저장값을 덮는다. 시드 번역을 지운 값('')도 그대로 둔다(미번역으로 돌아감)
  const texts = seedTexts();
  const rawTexts = input.texts && typeof input.texts === "object" ? (input.texts as Record<string, unknown>) : {};
  LANGUAGES.forEach((language) => {
    texts[language] = { ...texts[language], ...stringRecord(rawTexts[language]) };
  });
  const history: Record<string, DemoLabelHistoryEntry[]> = {};
  if (input.history && typeof input.history === "object") {
    Object.entries(input.history as Record<string, unknown>).forEach(([key, list]) => {
      if (!Array.isArray(list)) return;
      history[key] = list
        .filter((item): item is DemoLabelHistoryEntry => Boolean(item) && typeof item === "object" && typeof (item as DemoLabelHistoryEntry).at === "string")
        .map((item) => ({
          at: item.at,
          actorName: typeof item.actorName === "string" ? item.actorName : "",
          language: normalizeLanguage(item.language),
          before: typeof item.before === "string" ? item.before : "",
          after: typeof item.after === "string" ? item.after : "",
        }));
    });
  }
  const codeSortOrder: Record<string, Record<string, number>> = {};
  if (input.codeSortOrder && typeof input.codeSortOrder === "object") {
    Object.entries(input.codeSortOrder as Record<string, unknown>).forEach(([group, map]) => {
      if (!map || typeof map !== "object" || Array.isArray(map)) return;
      const valid: Record<string, number> = {};
      Object.entries(map as Record<string, unknown>).forEach(([code, value]) => {
        if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 9999) valid[code] = value;
      });
      codeSortOrder[group] = valid;
    });
  }
  const codeHistory: Record<string, DemoCodeHistoryEntry[]> = {};
  if (input.codeHistory && typeof input.codeHistory === "object") {
    Object.entries(input.codeHistory as Record<string, unknown>).forEach(([key, list]) => {
      if (!Array.isArray(list)) return;
      codeHistory[key] = list
        .filter((item): item is DemoCodeHistoryEntry => Boolean(item) && typeof item === "object" && typeof (item as DemoCodeHistoryEntry).at === "string")
        .filter((item) => Number.isInteger(item.before) && Number.isInteger(item.after))
        .map((item) => ({ at: item.at, actorName: typeof item.actorName === "string" ? item.actorName : "", before: item.before, after: item.after }));
    });
  }
  return { language: normalizeLanguage(input.language) ?? "ko", texts, custom: stringRecord(input.custom), history, codeSortOrder, codeHistory };
};

export const readDemoLabelState = function (): DemoLabelState {
  try {
    const raw = localStorage.getItem(DEMO_LABEL_STORAGE_KEY);
    return raw ? parseDemoLabelState(JSON.parse(raw)) : emptyDemoLabelState();
  } catch {
    // 저장소를 읽을 수 없거나 JSON이 깨졌으면 기본 상태로 시작한다(데모 데이터라 복구 대상이 아니다)
    return emptyDemoLabelState();
  }
};

export const writeDemoLabelState = function (state: DemoLabelState) {
  try {
    localStorage.setItem(DEMO_LABEL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 저장 공간이 없거나 막혀 있으면 이번 화면에서만 적용된다
  }
};

/** 화면에 적용할 묶음: 그 언어에서 비어 있지 않은 문구만 담는다(비면 한국어 기본 문구가 보인다) */
export const demoBundle = function (state: DemoLabelState, language: Language = state.language): { language: Language; labels: Record<string, string> } {
  const labels: Record<string, string> = {};
  Object.entries(state.texts[language] ?? {}).forEach(([key, text]) => {
    if (text.trim()) labels[key] = text;
  });
  return { language, labels };
};

/** 문구 하나를 바꾸고 이력을 남긴다. 같은 값이면 상태를 그대로 돌려준다 */
export const setDemoText = function (
  state: DemoLabelState,
  { key, language, text, before, actorName, at }: { key: string; language: Language; text: string; before: string; actorName: string; at: string },
): DemoLabelState {
  const next = text.trim();
  if (next === before.trim()) return state;
  const texts = { ...state.texts, [language]: { ...state.texts[language], [key]: next } };
  const entry: DemoLabelHistoryEntry = { at, actorName, language, before, after: next };
  return { ...state, texts, history: { ...state.history, [key]: [entry, ...(state.history[key] ?? [])] } };
};

/** 공통 코드 정렬 순서를 바꾸고 CODE_CHANGED 이력을 남긴다. 같은 값이면 상태를 그대로 돌려준다 */
export const setDemoCodeSortOrder = function (
  state: DemoLabelState,
  { group, code, before, after, actorName, at }: { group: string; code: string; before: number; after: number; actorName: string; at: string },
): DemoLabelState {
  if (before === after) return state;
  const key = `${group}.${code}`;
  return {
    ...state,
    codeSortOrder: { ...state.codeSortOrder, [group]: { ...state.codeSortOrder[group], [code]: after } },
    codeHistory: { ...state.codeHistory, [key]: [{ at, actorName, before, after }, ...(state.codeHistory[key] ?? [])] },
  };
};
