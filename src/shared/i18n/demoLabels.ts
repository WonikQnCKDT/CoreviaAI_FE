import { LANGUAGES, normalizeLanguage, type Language } from "@/shared/i18n/language";

/**
 * 데모 모드의 다국어 라벨·공통 코드 순서 저장소(FR-ADM-06·07, Figma '다국어 라벨'·'공통 코드').
 * 서버 없이 이 브라우저(localStorage)에만 저장하고, I18nProvider가 선택한 언어의 문구를 화면 전체에 적용한다.
 * 번역이 비어 있는 키는 묶음에 넣지 않아 화면이 한국어 기본 문구로 보인다(번역 누락 규칙).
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
  /** 공통 코드 그룹별 표시 순서(코드 값 목록) */
  codeOrder: Record<string, string[]>;
}

const emptyTexts = (): Record<Language, Record<string, string>> =>
  Object.fromEntries(LANGUAGES.map((language) => [language, {}])) as Record<Language, Record<string, string>>;

export const emptyDemoLabelState = (): DemoLabelState => ({ language: "ko", texts: emptyTexts(), custom: {}, history: {}, codeOrder: {} });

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
  const texts = emptyTexts();
  const rawTexts = input.texts && typeof input.texts === "object" ? (input.texts as Record<string, unknown>) : {};
  LANGUAGES.forEach((language) => {
    texts[language] = stringRecord(rawTexts[language]);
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
  const codeOrder: Record<string, string[]> = {};
  if (input.codeOrder && typeof input.codeOrder === "object") {
    Object.entries(input.codeOrder as Record<string, unknown>).forEach(([group, list]) => {
      if (Array.isArray(list)) codeOrder[group] = list.filter((code): code is string => typeof code === "string");
    });
  }
  return { language: normalizeLanguage(input.language) ?? "ko", texts, custom: stringRecord(input.custom), history, codeOrder };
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
