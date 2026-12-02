import { afterEach, describe, expect, it } from "vitest";
import { createAdminLabel, fetchAdminLabels, fetchLabelHistories, updateAdminLabel, type LabelTexts } from "@/features/admin/api/adminLabelApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_ADMIN_LABELS_STORAGE_KEY, demoLabelSeed, parseDemoLabelData } from "@/mocks/demoApi/labels";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { i18nLabelSeeds } from "@/mocks/i18nLabels";
import { installDemoTransport } from "@/shared/api/client";
import { fetchPublicLabels } from "@/shared/i18n/labelApi";
import { LABEL_KEY_PATTERN, validateLabel } from "@/features/admin/utils/adminLabelRules";

/** 테스트용 저장소. 같은 저장소로 서버를 새로 만들면 새로고침과 같다 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

const FIXED_NOW = new Date("2026-11-30T14:59:59.999Z");

/** 데모 API를 설치한다. 화면과 같은 adminLabelApi 함수가 apiRequest를 거쳐 데모 API로 간다 */
const setup = (storage: Pick<Storage, "getItem" | "setItem"> = memoryStorage()) => {
  const transport = createDemoApi({ storage, now: () => FIXED_NOW, actor: () => ({ userId: null, name: "관리자A" }) });
  installDemoTransport(transport);
  return { storage, transport };
};

afterEach(() => installDemoTransport(null));

/** 시드(ERD V9·V24 → 화면 라벨). 화면 라벨 수는 불러온 모듈에 따라 달라지므로 id는 키로 찾는다 */
const seed = () => demoLabelSeed();
/** 지난 버전 저장 키(SCRUM-192 전). 화면 코드는 이 키를 쓰지 않는다 */
const LEGACY_KEY = "coreviaai-demo-api-labels-v1";
const idOf = (labelKey: string) => {
  const row = seed().find((item) => item.labelKey === labelKey);
  if (!row) throw new Error(`시드에 없는 키: ${labelKey}`);
  return row.id;
};
const DONE = "code.TASK_STATUS.DONE";
const REVIEW = "code.TASK_STATUS.REVIEW";
const IN_PROGRESS = "code.TASK_STATUS.IN_PROGRESS";

const textsOf = (ko: string, en: string | null, zh: string | null): LabelTexts => ({ textKo: ko, textEn: en ?? "", textZhTw: zh ?? "" });

const httpStatus = (result: { ok: boolean; failure?: unknown }) => {
  if (result.ok) return null;
  const failure = result.failure as { kind: string; status?: number };
  return failure.kind === "http" ? failure.status : failure.kind;
};

describe("데모 라벨 서버 — 목록(GET /admin/i18n/labels)", () => {
  it("id 오름차순 20개씩 주고, 끝까지 넘기면 시드 전체를 한 번씩 받으며 마지막 쪽은 hasNext=false다", async () => {
    setup();
    const first = await fetchAdminLabels({});
    if (!first.ok) throw new Error("첫 쪽 실패");
    expect(first.data.items).toHaveLength(20);
    expect(first.data.items[0].id).toBe(1);
    expect(first.data.items[19].id).toBe(20);
    expect(first.data).toMatchObject({ hasNext: true, nextCursor: "20" });

    const ids = first.data.items.map((item) => item.id);
    let cursor = first.data.nextCursor;
    let last = first.data;
    for (let guard = 0; cursor !== null && guard < 1000; guard += 1) {
      const next = await fetchAdminLabels({ cursor, size: 100 });
      if (!next.ok) throw new Error("다음 쪽 실패");
      ids.push(...next.data.items.map((item) => item.id));
      cursor = next.data.nextCursor;
      last = next.data;
    }
    expect(ids).toEqual(seed().map((row) => row.id));
    expect(last).toMatchObject({ hasNext: false, nextCursor: null });
  });

  it("검색어는 라벨 키·한국어 문구에서 대소문자 없이 찾고, 누락 필터는 null인 언어만 남긴다", async () => {
    setup();
    const byKey = await fetchAdminLabels({ keyword: "MENU.NAV", size: 100 });
    const byKo = await fetchAdminLabels({ keyword: "업무 진행 상태", size: 100 });
    const missingEn = await fetchAdminLabels({ missing: "en", size: 100 });
    const missingZh = await fetchAdminLabels({ missing: "zh-TW", size: 100 });
    if (!byKey.ok || !byKo.ok || !missingEn.ok || !missingZh.ok) throw new Error("목록 실패");
    expect(byKey.data.items.map((item) => item.labelKey)).toEqual(
      seed()
        .filter((row) => row.labelKey.toLowerCase().includes("menu.nav") || row.textKo.toLowerCase().includes("menu.nav"))
        .map((row) => row.labelKey),
    );
    expect(byKey.data.items.map((item) => item.labelKey)).toEqual(expect.arrayContaining(["menu.nav.myWork", "menu.nav.admin"]));
    expect(byKo.data.items.map((item) => item.labelKey)).toContain("codeGroup.TASK_STATUS");
    expect(missingEn.data.items.length).toBeGreaterThan(0);
    expect(missingEn.data.items.every((item) => item.textEn === null)).toBe(true);
    expect(missingEn.data.items).toHaveLength(Math.min(100, seed().filter((row) => row.textEn === null).length));
    expect(missingZh.data.items.every((item) => item.textZhTw === null)).toBe(true);
  });

  it("size는 1~100만 받고, 커서·누락 언어가 틀리면 400이다", async () => {
    const { transport } = setup();
    expect((await fetchAdminLabels({ size: 1 })).ok).toBe(true);
    expect((await fetchAdminLabels({ size: 100 })).ok).toBe(true);
    for (const path of [
      "/admin/i18n/labels?size=0",
      "/admin/i18n/labels?size=101",
      "/admin/i18n/labels?size=-1",
      "/admin/i18n/labels?size=abc",
      "/admin/i18n/labels?cursor=0",
      "/admin/i18n/labels?cursor=x",
      "/admin/i18n/labels?missing=ko",
    ]) {
      expect(httpStatus(await transport({ path })), path).toBe(400);
    }
  });

  it("목록이 비면 빈 배열과 hasNext=false", async () => {
    setup();
    const result = await fetchAdminLabels({ keyword: "없는-라벨-키" });
    expect(result).toEqual({ ok: true, data: { items: [], nextCursor: null, hasNext: false } });
  });
});

describe("데모 라벨 서버 — 문구 수정(PATCH /admin/i18n/labels/{id})", () => {
  it("저장하면 version이 오르고 수정일은 주입한 시각(UTC)이며, 새로고침(새 서버)해도 남는다", async () => {
    const { storage } = setup();
    const id = idOf(DONE);
    const saved = await updateAdminLabel({ labelId: id, version: 0, texts: textsOf("완료", "Finished", "已完成") });
    expect(saved).toMatchObject({ ok: true, data: { id, textEn: "Finished", version: 1, updatedAt: "2026-11-30T14:59:59.999Z" } });

    setup(storage);
    const reloaded = await fetchAdminLabels({ keyword: DONE });
    if (!reloaded.ok) throw new Error("다시 읽기 실패");
    expect(reloaded.data.items.find((item) => item.id === id)).toMatchObject({ textEn: "Finished", version: 1 });
  });

  it("영어·번체를 비우면 null(번역 누락)로 저장하고, 앞뒤 공백은 지운다", async () => {
    setup();
    const result = await updateAdminLabel({ labelId: idOf(DONE), version: 0, texts: { textKo: "  완료  ", textEn: "   ", textZhTw: "" } });
    expect(result).toMatchObject({ ok: true, data: { textKo: "완료", textEn: null, textZhTw: null } });
  });

  it("바뀐 언어마다 이력을 남기고 최신순으로 보여 준다(작업자 포함)", async () => {
    setup();
    const id = idOf(REVIEW);
    await updateAdminLabel({ labelId: id, version: 0, texts: textsOf("검토 중", "In review", "審核") });
    const histories = await fetchLabelHistories({ labelId: id });
    if (!histories.ok) throw new Error("이력 실패");
    expect(histories.data.items.map((item) => item.detail)).toEqual([
      { kind: "changed", lang: "zh-TW", before: "審查中", after: "審核" },
      { kind: "changed", lang: "ko", before: "검토", after: "검토 중" },
    ]);
    expect(histories.data.items[0]).toMatchObject({ action: "I18N_LABEL_CHANGED", actorName: "관리자A", occurredAt: "2026-11-30T14:59:59.999Z" });
  });

  it("바뀐 문구가 없으면 version·이력을 그대로 두고, 같은 요청을 다시 보내도 409가 아니다(명세 멱등성)", async () => {
    setup();
    const id = idOf(DONE);
    const result = await updateAdminLabel({ labelId: id, version: 0, texts: textsOf("완료", "Done", "已完成") });
    expect(result).toMatchObject({ ok: true, data: { version: 0 } });
    expect(await fetchLabelHistories({ labelId: id })).toMatchObject({ ok: true, data: { items: [] } });

    const texts = textsOf("완료", "Done!", "已完成");
    expect(await updateAdminLabel({ labelId: id, version: 0, texts })).toMatchObject({ ok: true, data: { version: 1 } });
    expect(await updateAdminLabel({ labelId: id, version: 0, texts })).toMatchObject({ ok: true, data: { version: 1 } });
  });

  it("version이 다르면 409, 없는 라벨이면 404, 한국어가 비거나 제어 문자·501자면 400", async () => {
    setup();
    const id = idOf(DONE);
    const other = idOf(IN_PROGRESS);
    await updateAdminLabel({ labelId: id, version: 0, texts: textsOf("완료", "Done!", "已完成") });
    const stale = await updateAdminLabel({ labelId: id, version: 0, texts: textsOf("완료", "Done?", "已完成") });
    expect(stale).toMatchObject({ ok: false, failure: { kind: "http", status: 409, code: null, message: DEMO_TEXT.concurrentModification } });
    expect(httpStatus(await updateAdminLabel({ labelId: seed().length + 1, version: 0, texts: textsOf("x", null, null) }))).toBe(404);
    expect(httpStatus(await updateAdminLabel({ labelId: other, version: 0, texts: textsOf("   ", null, null) }))).toBe(400);
    expect(httpStatus(await updateAdminLabel({ labelId: other, version: 0, texts: textsOf("진행", `In${String.fromCharCode(9)}progress`, null) }))).toBe(400);
    expect(httpStatus(await updateAdminLabel({ labelId: other, version: 0, texts: textsOf("가".repeat(501), null, null) }))).toBe(400);
    expect((await updateAdminLabel({ labelId: other, version: 0, texts: textsOf("가".repeat(500), null, null) })).ok).toBe(true);
  });

  it("본문 모양이 틀리거나 labelId가 양수가 아니면 400", async () => {
    const { transport } = setup();
    const path = `/admin/i18n/labels/${idOf(DONE)}`;
    expect(httpStatus(await transport({ method: "PATCH", path, body: { textKo: "완료", textEn: null, textZhTw: null } }))).toBe(400);
    expect(httpStatus(await transport({ method: "PATCH", path, body: { textKo: 1, textEn: null, textZhTw: null, version: 0 } }))).toBe(400);
    expect(httpStatus(await transport({ method: "PATCH", path }))).toBe(400);
    expect(httpStatus(await transport({ method: "PATCH", path: "/admin/i18n/labels/0", body: { textKo: "완료", version: 0 } }))).toBe(400);
  });
});

describe("데모 라벨 서버 — 등록(POST /admin/i18n/labels)", () => {
  it("새 라벨은 다음 id·version 0으로 만들고 등록 이력을 남긴다. 같은 키는 409, 틀린 키는 400", async () => {
    setup();
    const nextId = seed().length + 1;
    const created = await createAdminLabel({ labelKey: " demo.newLabel ", texts: textsOf("새 라벨", "", "") });
    expect(created).toMatchObject({ ok: true, data: { id: nextId, labelKey: "demo.newLabel", textEn: null, version: 0 } });
    expect(await fetchLabelHistories({ labelId: nextId })).toMatchObject({
      ok: true,
      data: { items: [{ action: "I18N_LABEL_CREATED", detail: { kind: "created", textKo: "새 라벨", textEn: null, textZhTw: null } }] },
    });
    const duplicate = await createAdminLabel({ labelKey: "demo.newLabel", texts: textsOf("다시", "", "") });
    expect(duplicate).toMatchObject({ ok: false, failure: { status: 409, message: DEMO_TEXT.labelDuplicateKey } });
    const seedKey = await createAdminLabel({ labelKey: DONE, texts: textsOf("완료", "", "") });
    expect(httpStatus(seedKey)).toBe(409);
    expect(httpStatus(await createAdminLabel({ labelKey: "1bad", texts: textsOf("틀린 키", "", "") }))).toBe(400);
  });
});

describe("데모 라벨 서버 — 화면용 묶음(GET /i18n/labels)", () => {
  it("고른 언어의 문구를 키 오름차순 전체로 주고, 번역 누락은 한국어로 채운다", async () => {
    const { transport } = setup();
    const result = await fetchPublicLabels({ language: "en" });
    if (!result.ok) throw new Error("묶음 실패");
    expect(result.data.language).toBe("en");
    expect(result.data.labels[DONE]).toBe("Done");
    const missing = seed().find((row) => row.textEn === null);
    if (!missing) throw new Error("영어 누락 시드 없음");
    expect(result.data.labels[missing.labelKey]).toBe(missing.textKo);

    const raw = await transport<{ labels: Record<string, string> }>({ path: "/i18n/labels?lang=en" });
    if (!raw.ok) throw new Error("묶음 실패");
    const keys = Object.keys(raw.data.labels);
    expect(keys).toHaveLength(seed().length);
    expect(keys).toEqual([...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });

  it("관리 화면에서 고친 문구가 다음 묶음에 바로 반영된다(재배포 없는 반영)", async () => {
    setup();
    await updateAdminLabel({ labelId: idOf(DONE), version: 0, texts: textsOf("완료", "Finished", "已完成") });
    const result = await fetchPublicLabels({ language: "en" });
    expect(result.ok && result.data.labels[DONE]).toBe("Finished");
  });

  it("언어 값이 없거나 지원하지 않으면 오류 없이 한국어, zh-Hant·ZH_tw는 번체로 맞춘다", async () => {
    const { transport } = setup();
    for (const path of ["/i18n/labels", "/i18n/labels?lang=ja", "/i18n/labels?lang=zh-CN", "/i18n/labels?lang="]) {
      expect(await transport({ path }), path).toMatchObject({ ok: true, data: { lang: "ko" } });
    }
    expect(await transport({ path: "/i18n/labels?lang=zh-Hant" })).toMatchObject({ ok: true, data: { lang: "zh-TW" } });
    expect(await transport({ path: "/i18n/labels?lang=ZH_tw" })).toMatchObject({ ok: true, data: { lang: "zh-TW" } });
    expect(httpStatus(await transport({ method: "POST", path: "/i18n/labels" }))).toBe(404);
  });
});

describe("데모 라벨 서버 — 저장소·요청 경계", () => {
  it("저장값이 깨졌거나 모양이 다르면 시드로 시작한다", async () => {
    for (const raw of ["{broken", JSON.stringify({ labels: "x", histories: [] }), JSON.stringify({ labels: [{ id: "1" }], histories: [] })]) {
      const storage = memoryStorage();
      storage.data.set(DEMO_ADMIN_LABELS_STORAGE_KEY, raw);
      setup(storage);
      const result = await fetchAdminLabels({ keyword: DONE });
      expect(result.ok && result.data.items[0], raw).toMatchObject({ labelKey: DONE, textEn: "Done", version: 0 });
    }
    expect(parseDemoLabelData(null)).toBeNull();
  });

  it("v1 저장값은 고친 문구·이력을 지킨 채 v2로 옮기고, 없던 시드 라벨(V36)만 새 id로 붙인 뒤 v1을 지운다(SCRUM-192)", async () => {
    const legacySeed = seed().filter((label) => label.labelKey !== "menu.nav.projectAdmin");
    const legacy = {
      labels: legacySeed.map((label) => (label.labelKey === DONE ? { ...label, textEn: "Finished", version: 1 } : label)),
      histories: [{ labelId: idOf(DONE), entry: { id: 1, action: "UPDATE", occurredAt: "2026-11-30T00:00:00Z" } }],
    };
    const storage = { ...memoryStorage(), removeItem: (key: string) => void storage.data.delete(key) };
    storage.data.set(LEGACY_KEY, JSON.stringify(legacy));
    setup(storage);

    expect(storage.data.has(LEGACY_KEY)).toBe(false);
    const moved = parseDemoLabelData(JSON.parse(storage.data.get(DEMO_ADMIN_LABELS_STORAGE_KEY) ?? "null"));
    expect(moved?.histories).toEqual(legacy.histories);
    expect(moved?.labels.find((label) => label.labelKey === DONE)).toMatchObject({ textEn: "Finished", version: 1 });
    const added = moved?.labels.find((label) => label.labelKey === "menu.nav.projectAdmin");
    expect(added?.id).toBe(Math.max(...legacySeed.map((label) => label.id)) + 1);
    expect(new Set(moved?.labels.map((label) => label.id)).size).toBe(moved?.labels.length);
  });

  it("v2가 이미 있으면 v1은 옮기지 않고 지우며, v1이 깨졌으면 v2는 시드로 시작한다", async () => {
    const withV2 = { ...memoryStorage(), removeItem: (key: string) => void withV2.data.delete(key) };
    const v2 = JSON.stringify({ labels: seed(), histories: [] });
    withV2.data.set(DEMO_ADMIN_LABELS_STORAGE_KEY, v2);
    withV2.data.set(LEGACY_KEY, JSON.stringify({ labels: [], histories: [] }));
    setup(withV2);
    expect(withV2.data.get(DEMO_ADMIN_LABELS_STORAGE_KEY)).toBe(v2);
    expect(withV2.data.has(LEGACY_KEY)).toBe(false);

    const broken = { ...memoryStorage(), removeItem: (key: string) => void broken.data.delete(key) };
    broken.data.set(LEGACY_KEY, "{broken");
    setup(broken);
    expect(broken.data.has(DEMO_ADMIN_LABELS_STORAGE_KEY)).toBe(false);
    const result = await fetchAdminLabels({ keyword: DONE });
    expect(result.ok && result.data.items[0]).toMatchObject({ labelKey: DONE, textEn: "Done", version: 0 });
  });

  it("removeItem이 없는 저장소도 v1을 옮기며 오류 없이 동작한다", () => {
    const storage = memoryStorage();
    storage.data.set(LEGACY_KEY, JSON.stringify({ labels: seed(), histories: [] }));
    setup(storage);
    expect(storage.data.has(DEMO_ADMIN_LABELS_STORAGE_KEY)).toBe(true);
    expect(storage.data.has(LEGACY_KEY)).toBe(true);
  });

  it("저장 공간에 쓰지 못하면 500으로 알리고 값은 바뀌지 않는다", async () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    setup(storage);
    const result = await updateAdminLabel({ labelId: idOf(DONE), version: 0, texts: textsOf("완료", "Done!", "已完成") });
    expect(result).toMatchObject({ ok: false, failure: { status: 500, message: DEMO_TEXT.storageFailed } });
    const list = await fetchAdminLabels({ keyword: DONE });
    expect(list.ok && list.data.items[0].textEn).toBe("Done");
  });

  it("취소된 요청은 aborted, 없는 경로는 404", async () => {
    const { transport } = setup();
    const controller = new AbortController();
    controller.abort();
    expect(httpStatus(await fetchAdminLabels({ signal: controller.signal }))).toBe("aborted");
    expect(httpStatus(await transport({ path: "/admin/i18n/unknown" }))).toBe(404);
    expect(httpStatus(await transport({ method: "DELETE", path: `/admin/i18n/labels/${idOf(DONE)}` }))).toBe(404);
    expect(httpStatus(await transport({ path: `/admin/i18n/labels/${seed().length + 1}/histories` }))).toBe(404);
  });
});

describe("데모 라벨 시드", () => {
  it("앞쪽은 ERD 시드(V9 공통 코드 라벨 18행 → V24 메뉴 라벨 5행 → V36 메뉴 라벨 1행) 그대로다", () => {
    expect(i18nLabelSeeds).toHaveLength(24);
    expect(seed().slice(0, 24).map(({ labelKey, textKo, textEn, textZhTw }) => ({ labelKey, textKo, textEn, textZhTw }))).toEqual(i18nLabelSeeds);
  });

  it("id·키가 겹치지 않고 키 형식을 지키며, 번역의 자리표시자는 한국어와 같다", () => {
    const rows = seed();
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    expect(new Set(rows.map((row) => row.labelKey)).size).toBe(rows.length);
    const placeholders = (text: string) => (text.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
    rows.forEach((row) => {
      expect(LABEL_KEY_PATTERN.test(row.labelKey), row.labelKey).toBe(true);
      [row.textEn, row.textZhTw].forEach((text) => {
        if (text !== null) expect(placeholders(text), row.labelKey).toEqual(placeholders(row.textKo));
      });
    });
    rows.slice(0, 23).forEach((row) => {
      expect(validateLabel({ labelKey: row.labelKey, texts: textsOf(row.textKo, row.textEn, row.textZhTw), creating: true }), row.labelKey).toEqual({});
    });
    expect(rows.some((row) => row.textEn === null)).toBe(true);
    expect(rows.some((row) => row.textZhTw === null)).toBe(true);
  });
});
