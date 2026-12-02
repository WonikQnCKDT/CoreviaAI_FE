import type { AdminLabelDto, AdminLabelHistoryDto } from "@/features/admin/api/adminLabelApi";
import { validateLabel } from "@/features/admin/utils/adminLabelRules";
import { demoTranslations } from "@/mocks/i18nDemoTranslations";
import { i18nLabelSeeds } from "@/mocks/i18nLabels";
import { registeredLabels } from "@/shared/i18n/defineLabels";
import { DEFAULT_LANGUAGE, normalizeLanguage, type Language } from "@/shared/i18n/language";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import {
  ascendingPage,
  descendingPage,
  everyOrNull,
  fail,
  isRecord,
  isTextOrNull,
  nextId,
  ok,
  parsePositiveInt,
  storedData,
  type DemoContext,
  type DemoHandler,
  type DemoResult,
} from "@/mocks/demoApi/http";

/**
 * 데모 다국어 라벨 API (Confluence 02-4). 메뉴 문구(02 메뉴)도 라벨에 저장하므로 메뉴 데모 서버가 이 저장소를 함께 쓴다.
 * 데모 모드의 화면 문구(I18nProvider)도 공개 묶음 GET /i18n/labels로 이 저장소에서 받으므로, 관리 화면에서 고친 문구가 화면 전체에 반영된다.
 */
/** v2: V36 메뉴 라벨(menu.nav.projectAdmin)이 v1 저장값에 없다(SCRUM-192). v1 저장값은 migrateLegacyLabels가 옮긴다 */
export const DEMO_ADMIN_LABELS_STORAGE_KEY = "coreviaai-demo-api-labels-v2";
const LEGACY_DEMO_ADMIN_LABELS_STORAGE_KEY = "coreviaai-demo-api-labels-v1";

const SEED_AT = "2026-11-02T00:00:00Z";

/**
 * i18n_labels 시드(ERD 02 관리). 앞쪽은 Flyway 시드 그대로: V9 공통 코드 라벨 18행 → V24 메뉴 라벨 5행 → V36 메뉴 라벨 1행.
 * 그 뒤는 화면 라벨(V29~): text_ko는 화면 코드의 한국어 기본 문구, 번역은 데모 번역(i18nDemoTranslations)이 있을 때만 넣고 없으면 null(번역 누락).
 */
export const demoLabelSeed = (): AdminLabelDto[] => {
  const rows = new Map<string, { textKo: string; textEn: string | null; textZhTw: string | null }>();
  i18nLabelSeeds.forEach(({ labelKey, textKo, textEn, textZhTw }) => rows.set(labelKey, { textKo, textEn: textEn || null, textZhTw: textZhTw || null }));
  const translations = new Map(demoTranslations.map((item) => [item.labelKey, item]));
  registeredLabels().forEach(({ key, ko }) => {
    if (rows.has(key)) return;
    const translation = translations.get(key);
    rows.set(key, { textKo: ko, textEn: translation?.textEn || null, textZhTw: translation?.textZhTw || null });
  });
  return [...rows].map(([labelKey, texts], index) => ({ id: index + 1, labelKey, ...texts, version: 0, createdAt: SEED_AT, updatedAt: SEED_AT }));
};

interface StoredHistory {
  labelId: number;
  entry: AdminLabelHistoryDto;
}

export interface DemoLabelData {
  labels: AdminLabelDto[];
  histories: StoredHistory[];
}

const isLabelDto = (value: unknown): value is AdminLabelDto => {
  if (!isRecord(value)) return false;
  return (
    Number.isInteger(value.id) &&
    typeof value.labelKey === "string" &&
    typeof value.textKo === "string" &&
    isTextOrNull(value.textEn) &&
    isTextOrNull(value.textZhTw) &&
    Number.isInteger(value.version) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
};

const isStoredHistory = (value: unknown): value is StoredHistory =>
  isRecord(value) &&
  Number.isInteger(value.labelId) &&
  isRecord(value.entry) &&
  Number.isInteger(value.entry.id) &&
  typeof value.entry.action === "string" &&
  typeof value.entry.occurredAt === "string";

/** 저장값 검사. 하나라도 모양이 다르면 null(시드로 시작) */
export const parseDemoLabelData = function (raw: unknown): DemoLabelData | null {
  if (!isRecord(raw)) return null;
  const labels = everyOrNull<AdminLabelDto>(raw.labels, isLabelDto);
  const histories = everyOrNull<StoredHistory>(raw.histories, isStoredHistory);
  return labels && histories ? { labels, histories } : null;
};

/**
 * v1 저장값을 v2로 옮긴다. 고친 문구와 이력은 그대로 두고 v1에 없는 시드 라벨(V36 등)만 뒤에 붙인 뒤 v1을 지운다.
 * v2가 이미 있으면 v1만 지운다. 저장소를 쓸 수 없으면 v1을 그대로 두고 다음에 다시 시도한다.
 */
export const migrateLegacyLabels = function (storage: DemoContext["storage"]): void {
  try {
    const legacyRaw = storage.getItem(LEGACY_DEMO_ADMIN_LABELS_STORAGE_KEY);
    if (legacyRaw === null) return;
    if (storage.getItem(DEMO_ADMIN_LABELS_STORAGE_KEY) === null) {
      const legacy = parseDemoLabelData(JSON.parse(legacyRaw));
      if (legacy) {
        const known = new Set(legacy.labels.map((label) => label.labelKey));
        const added = demoLabelSeed().filter((label) => !known.has(label.labelKey));
        const firstId = nextId(legacy.labels.map((label) => label.id));
        const labels = [...legacy.labels, ...added.map((label, index) => ({ ...label, id: firstId + index }))];
        storage.setItem(DEMO_ADMIN_LABELS_STORAGE_KEY, JSON.stringify({ labels, histories: legacy.histories }));
      }
    }
    storage.removeItem?.(LEGACY_DEMO_ADMIN_LABELS_STORAGE_KEY);
  } catch {
    // v1이 깨졌거나 저장소를 쓸 수 없으면 옮기지 않는다. v2는 시드로 시작한다.
  }
};

export const labelStore = (context: DemoContext) => {
  migrateLegacyLabels(context.storage);
  return storedData(context.storage, DEMO_ADMIN_LABELS_STORAGE_KEY, parseDemoLabelData, (): DemoLabelData => ({ labels: demoLabelSeed(), histories: [] }));
};

/** 서버처럼 앞뒤 공백을 지우고, 영어·번체가 비면 null(번역 누락)로 저장한다 */
const normalize = (text: string | null) => {
  const value = text?.trim() ?? "";
  return value || null;
};

/** 요청 본문의 문구 세 개. 모양이 틀리면 null */
export const readLabelTexts = (body: Record<string, unknown>) => {
  const { textKo, textEn, textZhTw } = body;
  if (typeof textKo !== "string" || !isTextOrNull(textEn) || !isTextOrNull(textZhTw)) return null;
  return { textKo: textKo.trim(), textEn: normalize(textEn as string | null), textZhTw: normalize(textZhTw as string | null) };
};

const firstError = (errors: Record<string, string | undefined>) => Object.values(errors).find(Boolean);

const addHistory = (data: DemoLabelData, context: DemoContext, labelId: number, action: string, details: AdminLabelHistoryDto["details"], at: string) => {
  const { userId, name } = context.actor();
  data.histories.push({
    labelId,
    entry: { id: nextId(data.histories.map((item) => item.entry.id)), action, actorUserId: userId, actorName: name, details, ipAddress: null, occurredAt: at },
  });
};

/**
 * 라벨 문구 수정(02-4 PATCH 규칙). 성공하면 data를 바꾸고 새 라벨을, 실패하면 오류 결과를 돌려준다.
 * 정규화한 문구가 지금과 같으면 version을 보지 않고 지금 상태를 돌려준다(멱등). 바뀐 언어마다 이력 한 행.
 */
export const updateLabelTexts = function (data: DemoLabelData, context: DemoContext, labelId: number, body: Record<string, unknown>): { result: DemoResult; changed: boolean } {
  const texts = readLabelTexts(body);
  if (!texts || !Number.isInteger(body.version)) return { result: fail(400, DEMO_TEXT.invalidRequest), changed: false };
  const current = data.labels.find((label) => label.id === labelId);
  if (!current) return { result: fail(404, DEMO_TEXT.labelNotFound), changed: false };
  const problem = firstError(
    validateLabel({ labelKey: current.labelKey, texts: { textKo: texts.textKo, textEn: texts.textEn ?? "", textZhTw: texts.textZhTw ?? "" }, creating: false }),
  );
  if (problem) return { result: fail(400, problem), changed: false };

  const changes = (
    [
      ["ko", current.textKo, texts.textKo],
      ["en", current.textEn, texts.textEn],
      ["zh-TW", current.textZhTw, texts.textZhTw],
    ] as const
  ).filter(([, before, after]) => before !== after);
  if (changes.length === 0) return { result: ok(current), changed: false };
  if (body.version !== current.version) return { result: fail(409, DEMO_TEXT.concurrentModification), changed: false };

  const at = context.now().toISOString();
  const next: AdminLabelDto = { ...current, ...texts, version: current.version + 1, updatedAt: at };
  data.labels = data.labels.map((label) => (label.id === labelId ? next : label));
  changes.forEach(([lang, before, after]) => addHistory(data, context, labelId, "I18N_LABEL_CHANGED", { labelKey: current.labelKey, lang, text: { before, after } }, at));
  return { result: ok(next), changed: true };
};

/** 화면용 묶음(02-4 GET /api/i18n/labels). 키 오름차순 전체, 번역 누락은 한국어로 채운다 */
export const labelBundle = (labels: AdminLabelDto[], lang: Language) => {
  const text = (label: AdminLabelDto) => (lang === "en" ? label.textEn : lang === "zh-TW" ? label.textZhTw : null) ?? label.textKo;
  const sorted = [...labels].sort((a, b) => (a.labelKey < b.labelKey ? -1 : a.labelKey > b.labelKey ? 1 : 0));
  return { lang, labels: Object.fromEntries(sorted.map((label) => [label.labelKey, text(label)])) };
};

export const createLabelHandler = function (context: DemoContext): DemoHandler {
  const store = labelStore(context);
  const save = (data: DemoLabelData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));

  const list = (query: URLSearchParams): DemoResult => {
    const missing = query.get("missing");
    if (missing !== null && missing !== "en" && missing !== "zh-TW") return fail(400, DEMO_TEXT.invalidRequest);
    const keyword = (query.get("keyword") ?? "").trim().toLowerCase();
    const items = store
      .read()
      .labels.filter((label) => !keyword || label.labelKey.toLowerCase().includes(keyword) || label.textKo.toLowerCase().includes(keyword))
      .filter((label) => (missing === "en" ? label.textEn === null : missing === "zh-TW" ? label.textZhTw === null : true));
    const result = ascendingPage(items, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  const create = (body: Record<string, unknown>): DemoResult => {
    const texts = readLabelTexts(body);
    if (typeof body.labelKey !== "string" || !texts) return fail(400, DEMO_TEXT.invalidRequest);
    const labelKey = body.labelKey.trim();
    const problem = firstError(
      validateLabel({ labelKey, texts: { textKo: texts.textKo, textEn: texts.textEn ?? "", textZhTw: texts.textZhTw ?? "" }, creating: true }),
    );
    if (problem) return fail(400, problem);
    const data = store.read();
    if (data.labels.some((label) => label.labelKey === labelKey)) return fail(409, DEMO_TEXT.labelDuplicateKey);
    const at = context.now().toISOString();
    const label: AdminLabelDto = { id: nextId(data.labels.map((item) => item.id)), labelKey, ...texts, version: 0, createdAt: at, updatedAt: at };
    data.labels.push(label);
    addHistory(data, context, label.id, "I18N_LABEL_CREATED", { labelKey, ...texts }, at);
    return save(data, ok(label));
  };

  const update = (labelId: number, body: Record<string, unknown>): DemoResult => {
    const data = store.read();
    const { result, changed } = updateLabelTexts(data, context, labelId, body);
    return changed ? save(data, result) : result;
  };

  const histories = (labelId: number, query: URLSearchParams): DemoResult => {
    const data = store.read();
    if (!data.labels.some((label) => label.id === labelId)) return fail(404, DEMO_TEXT.labelNotFound);
    const result = descendingPage(
      data.histories.filter((item) => item.labelId === labelId).map((item) => item.entry),
      query,
    );
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  return ({ method, url, body }) => {
    // 공개 묶음. 언어 값이 틀려도 오류 없이 다음 순서로 넘어간다(데모에는 Accept-Language가 없어 바로 ko)
    if (url.pathname === "/i18n/labels") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      return ok(labelBundle(store.read().labels, normalizeLanguage(url.searchParams.get("lang")) ?? DEFAULT_LANGUAGE));
    }
    if (url.pathname === "/admin/i18n/labels") {
      if (method === "GET") return list(url.searchParams);
      if (method === "POST") return body ? create(body) : fail(400, DEMO_TEXT.invalidRequest);
      return fail(404, DEMO_TEXT.notFound);
    }
    const match = /^\/admin\/i18n\/labels\/([^/]+)(\/histories)?$/.exec(url.pathname);
    if (!match) return null;
    const labelId = parsePositiveInt(match[1]);
    if (labelId === null) return fail(400, DEMO_TEXT.invalidRequest);
    if (!match[2] && method === "PATCH") return body ? update(labelId, body) : fail(400, DEMO_TEXT.invalidRequest);
    if (match[2] && method === "GET") return histories(labelId, url.searchParams);
    return fail(404, DEMO_TEXT.notFound);
  };
};
