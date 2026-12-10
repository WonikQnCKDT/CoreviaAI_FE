import { describe, expect, it } from "vitest";
import {
  checkLabelText,
  checkNewLabelKey,
  clampPage,
  countMissing,
  DEMO_LABEL_PAGE_SIZE,
  demoLabelRows,
  filterDemoLabelRows,
} from "@/features/admin/utils/demoLabelRules";
import { emptyDemoLabelState, type DemoLabelState } from "@/shared/i18n/demoLabels";
import { ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";

/** 시드 없는 빈 상태(규칙만 보려고) */
const blank = (): DemoLabelState => ({ ...emptyDemoLabelState(), texts: { ko: {}, en: {}, "zh-TW": {} } });

const defs = [
  { key: "menu.nav.projects", ko: "프로젝트", group: "menu.nav" },
  { key: "button.save", ko: "저장", group: "button" },
  { key: "button.save", ko: "중복", group: "button" },
];

describe("demoLabelRows", () => {
  it("코드 라벨과 등록 라벨을 합쳐 키 순으로, 같은 키는 처음 것만 넣는다", () => {
    const state = { ...blank(), custom: { "a.custom": "직접 등록", "button.save": "덮어쓰기 안 됨" } };
    expect(demoLabelRows(defs, state).map((row) => [row.key, row.defaultKo])).toEqual([
      ["a.custom", "직접 등록"],
      ["button.save", "저장"],
      ["menu.nav.projects", "프로젝트"],
    ]);
  });

  it("한국어는 고친 값이 있으면 그 값, 비었으면 기본 문구. 영어·번체는 없으면 빈 값(미번역)", () => {
    const state = { ...blank(), texts: { ko: { "button.save": "보관", "menu.nav.projects": "  " }, en: { "button.save": "Save" }, "zh-TW": {} } };
    const [save, projects] = demoLabelRows(defs, state);
    expect(save.texts).toEqual({ ko: "보관", en: "Save", "zh-TW": "" });
    expect(projects.texts.ko).toBe("프로젝트");
  });
});

describe("필터·집계", () => {
  const state = { ...blank(), texts: { ko: {}, en: { "button.save": "Save" }, "zh-TW": { "menu.nav.projects": "專案" } } };
  const rows = demoLabelRows(defs, state);

  it("영어·번체 누락 수를 센다", () => {
    expect(countMissing(rows)).toEqual({ all: 2, enMissing: 1, zhMissing: 1 });
    expect(countMissing([])).toEqual({ all: 0, enMissing: 0, zhMissing: 0 });
  });

  it("누락 필터와 검색(키·한국어, 대소문자·앞뒤 공백 무시)을 함께 적용한다", () => {
    expect(filterDemoLabelRows(rows, { search: "", filter: "enMissing" }).map((row) => row.key)).toEqual(["menu.nav.projects"]);
    expect(filterDemoLabelRows(rows, { search: "  BUTTON ", filter: "all" }).map((row) => row.key)).toEqual(["button.save"]);
    expect(filterDemoLabelRows(rows, { search: "프로젝트", filter: "zhMissing" })).toEqual([]);
  });
});

describe("clampPage", () => {
  it("1쪽보다 작거나 마지막 쪽보다 크면 맞춘다(빈 목록은 1쪽)", () => {
    expect(clampPage(0, 10)).toBe(1);
    expect(clampPage(5, DEMO_LABEL_PAGE_SIZE + 1)).toBe(2);
    expect(clampPage(2, DEMO_LABEL_PAGE_SIZE)).toBe(1);
    expect(clampPage(3, 0)).toBe(1);
  });
});

describe("checkNewLabelKey", () => {
  const rows = demoLabelRows(defs, blank());
  it("규칙에 맞고 없는 키만 등록할 수 있다", () => {
    expect(checkNewLabelKey("menu.NOTES", rows)).toBe("ok");
    expect(checkNewLabelKey(" menu.NOTES ", rows)).toBe("ok");
    expect(checkNewLabelKey("button.save", rows)).toBe("duplicate");
    ["", "1menu", "menu..x", "메뉴.x", "a".repeat(101)].forEach((key) => expect(checkNewLabelKey(key, rows)).toBe("invalid"));
    expect(checkNewLabelKey("a".repeat(100), rows)).toBe("ok");
  });
});

describe("checkLabelText (api와 같은 규칙: 한국어 필수, 500자, 제어 문자)", () => {
  const [row] = demoLabelRows(defs, blank());
  it("한국어를 비우면 막고, 영어·번체는 비워도 된다(미번역)", () => {
    expect(checkLabelText(row, "ko", "  ")).toBe(ADMIN_LABEL_TEXT.textKoRequired);
    expect(checkLabelText(row, "en", "")).toBeNull();
  });

  it("500자는 되고 501자는 막는다", () => {
    expect(checkLabelText(row, "en", "a".repeat(500))).toBeNull();
    expect(checkLabelText(row, "en", "a".repeat(501))).toBe(ADMIN_LABEL_TEXT.textTooLong);
  });

  it("제어 문자가 있으면 막는다", () => {
    expect(checkLabelText(row, "zh-TW", `a${String.fromCharCode(7)}b`)).toBe(ADMIN_LABEL_TEXT.textControlCharacter);
  });
});
