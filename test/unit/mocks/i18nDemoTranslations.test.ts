import { describe, expect, it } from "vitest";
import { registeredLabels } from "@/shared/i18n/defineLabels";
import { demoTranslations } from "@/mocks/i18nDemoTranslations";
import { i18nLabelSeeds } from "@/mocks/i18nLabels";
import { validateLabel } from "@/features/admin/utils/adminLabelRules";
import { countMissing, DEMO_LABEL_PAGE_SIZE, demoLabelRows } from "@/features/admin/utils/demoLabelRules";
import { emptyDemoLabelState } from "@/shared/i18n/demoLabels";

import.meta.glob(["/src/**/i18n/**/*.ts", "!/src/**/*.test.ts"], { eager: true });

/** 문구 속 {이름} 자리(FE가 값을 넣는 곳) */
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("데모 전용 번역", () => {
  const ko = new Map(registeredLabels().map((definition) => [definition.key, definition.ko]));

  it("모든 키가 화면 라벨로 등록돼 있다(오타 키 방지)", () => {
    expect(demoTranslations.filter(({ labelKey }) => !ko.has(labelKey)).map(({ labelKey }) => labelKey)).toEqual([]);
  });

  it("키가 겹치지 않고, ERD 시드(V9·V24) 키는 두지 않는다", () => {
    const keys = demoTranslations.map(({ labelKey }) => labelKey);
    expect(new Set(keys).size).toBe(keys.length);
    const seeded = new Set(i18nLabelSeeds.map(({ labelKey }) => labelKey));
    expect(keys.filter((key) => seeded.has(key))).toEqual([]);
  });

  it("영어는 비우지 않고, 값 자리({count} 등)는 한국어와 같으며 ERD 규칙(500자·제어 문자)에 맞는다", () => {
    demoTranslations.forEach(({ labelKey, textEn, textZhTw }) => {
      const source = ko.get(labelKey) ?? "";
      expect(textEn.trim(), labelKey).not.toBe("");
      expect(placeholders(textEn), labelKey).toEqual(placeholders(source));
      if (textZhTw) expect(placeholders(textZhTw), labelKey).toEqual(placeholders(source));
      expect(validateLabel({ labelKey, texts: { textKo: source, textEn, textZhTw }, creating: false }), labelKey).toEqual({});
    });
  });

  it("다국어 라벨 표 앞 3쪽은 대부분 번역돼 있고, 미번역도 섞여 보인다", () => {
    const front = demoLabelRows(registeredLabels(), emptyDemoLabelState()).slice(0, DEMO_LABEL_PAGE_SIZE * 3);
    const { all, enMissing, zhMissing } = countMissing(front);
    expect(enMissing).toBeGreaterThan(0);
    expect(enMissing).toBeLessThan(all * 0.15);
    expect(zhMissing).toBeGreaterThan(enMissing);
  });
});
