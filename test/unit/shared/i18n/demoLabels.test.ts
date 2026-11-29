import { describe, expect, it } from "vitest";
import { demoBundle, emptyDemoLabelState, parseDemoLabelState, setDemoText } from "@/shared/i18n/demoLabels";

const AT = "2026-11-08T01:00:00.000Z";

describe("parseDemoLabelState", () => {
  it("비었거나 형식이 틀린 값은 기본 상태(한국어, 빈 문구)", () => {
    [null, undefined, "x", 3, [], { texts: "no" }].forEach((raw) => expect(parseDemoLabelState(raw)).toEqual(emptyDemoLabelState()));
  });

  it("문자열이 아닌 문구·모르는 언어·깨진 이력은 버린다", () => {
    const state = parseDemoLabelState({
      language: "fr",
      texts: { en: { a: "A", b: 3 }, "zh-TW": "x" },
      custom: { "my.key": "내 키", bad: {} },
      history: { a: [{ at: AT, actorName: "관리자", language: "en", before: "", after: "A" }, { nope: true }], b: "x" },
      codeOrder: { TASK_STATUS: ["DONE", 1, "TODO"], X: "no" },
    });
    expect(state.language).toBe("ko");
    expect(state.texts.en).toEqual({ a: "A" });
    expect(state.texts["zh-TW"]).toEqual({});
    expect(state.custom).toEqual({ "my.key": "내 키" });
    expect(state.history.a).toHaveLength(1);
    expect(state.history.b).toBeUndefined();
    expect(state.codeOrder).toEqual({ TASK_STATUS: ["DONE", "TODO"] });
  });

  it("알려진 언어는 그대로 둔다", () => {
    expect(parseDemoLabelState({ language: "zh-TW" }).language).toBe("zh-TW");
  });
});

describe("demoBundle", () => {
  it("그 언어에서 비어 있지 않은 문구만 담는다(빈 문구는 한국어 기본 문구가 보이게 뺀다)", () => {
    const state = { ...emptyDemoLabelState(), texts: { ko: { a: "가" }, en: { a: "A", b: "  " }, "zh-TW": {} } };
    expect(demoBundle(state, "en")).toEqual({ language: "en", labels: { a: "A" } });
    expect(demoBundle(state, "zh-TW")).toEqual({ language: "zh-TW", labels: {} });
    expect(demoBundle({ ...state, language: "ko" })).toEqual({ language: "ko", labels: { a: "가" } });
  });
});

describe("setDemoText", () => {
  it("문구를 저장하고 최신 이력을 앞에 쌓는다(앞뒤 공백 제거)", () => {
    const first = setDemoText(emptyDemoLabelState(), { key: "a", language: "en", text: " Save ", before: "", actorName: "관리자", at: AT });
    expect(first.texts.en.a).toBe("Save");
    const second = setDemoText(first, { key: "a", language: "en", text: "Store", before: "Save", actorName: "관리자", at: "2026-11-08T02:00:00.000Z" });
    expect(second.history.a.map((entry) => entry.after)).toEqual(["Store", "Save"]);
  });

  it("같은 값(공백만 다른 값 포함)이면 이력 없이 그대로 돌려준다", () => {
    const state = emptyDemoLabelState();
    expect(setDemoText(state, { key: "a", language: "ko", text: " 저장 ", before: "저장", actorName: "관리자", at: AT })).toBe(state);
  });

  it("빈 문자열로 바꾸면 미번역으로 돌아간다(묶음에서 빠진다)", () => {
    const filled = setDemoText(emptyDemoLabelState(), { key: "a", language: "en", text: "A", before: "", actorName: "관리자", at: AT });
    const cleared = setDemoText(filled, { key: "a", language: "en", text: "", before: "A", actorName: "관리자", at: AT });
    expect(demoBundle(cleared, "en").labels).toEqual({});
  });
});
