import { describe, expect, it } from "vitest";
import { demoBundle, emptyDemoLabelState, parseDemoLabelState, setDemoCodeSortOrder, setDemoText } from "@/shared/i18n/demoLabels";

const AT = "2026-11-08T01:00:00.000Z";

describe("parseDemoLabelState", () => {
  it("비었거나 형식이 틀린 값은 처음 상태(한국어, 시드 문구)", () => {
    [null, undefined, "x", 3, [], { texts: "no" }].forEach((raw) => expect(parseDemoLabelState(raw)).toEqual(emptyDemoLabelState()));
  });

  it("문자열이 아닌 문구·모르는 언어·깨진 이력은 버린다", () => {
    const state = parseDemoLabelState({
      language: "fr",
      texts: { en: { a: "A", b: 3 }, "zh-TW": "x" },
      custom: { "my.key": "내 키", bad: {} },
      history: { a: [{ at: AT, actorName: "관리자", language: "en", before: "", after: "A" }, { nope: true }], b: "x" },
      codeSortOrder: { TASK_STATUS: { DONE: 0, TODO: 5, REVIEW: -1, IN_PROGRESS: 10000, X: 1.5 }, BAD: "no" },
    });
    expect(state.language).toBe("ko");
    expect(state.texts.en.a).toBe("A");
    expect(state.texts.en.b).toBeUndefined();
    expect(state.custom).toEqual({ "my.key": "내 키" });
    expect(state.history.a).toHaveLength(1);
    expect(state.history.b).toBeUndefined();
    // 정렬 순서는 0~9999 정수만 남긴다(API 범위)
    expect(state.codeSortOrder).toEqual({ TASK_STATUS: { DONE: 0, TODO: 5 } });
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
    expect(demoBundle(cleared, "en").labels.a).toBeUndefined();
  });
});

describe("시드(ERD 02. 관리 · BE V9·V24)", () => {
  it("처음 상태에 공통 코드·메뉴 라벨의 세 언어 문구가 들어 있다(그 밖의 라벨은 번역 없음)", () => {
    const state = emptyDemoLabelState();
    expect(state.texts.ko["code.TASK_STATUS.TODO"]).toBe("대기");
    expect(state.texts.en["code.TASK_STATUS.TODO"]).toBe("To do");
    expect(state.texts["zh-TW"]["code.TASK_STATUS.TODO"]).toBe("待辦");
    expect(state.texts.en["menu.nav.admin"]).toBe("Administration");
    expect(state.texts.ko["button.save"]).toBeUndefined();
  });

  it("데모 전용 번역(메뉴·상태·버튼)이 영어·번체로 들어가고, 번체를 비운 항목은 미번역이다", () => {
    const state = emptyDemoLabelState();
    expect(state.texts.en["button.save"]).toBe("Save");
    expect(state.texts["zh-TW"]["button.save"]).toBe("儲存");
    expect(state.texts.en["menu.missing.stale"]).toBe("No progress recorded");
    expect(state.texts["zh-TW"]["menu.missing.stale"]).toBeUndefined();
    // 긴 안내·힌트는 비워 둔다
    expect(state.texts.en["menu.admin.hintLabels"]).toBeUndefined();
  });

  it("저장값은 시드 위에 덮고, 시드 번역을 지운 값('')은 미번역으로 남는다", () => {
    const state = parseDemoLabelState({ texts: { en: { "code.TASK_STATUS.TODO": "" } } });
    expect(state.texts.en["code.TASK_STATUS.TODO"]).toBe("");
    expect(state.texts.en["code.TASK_STATUS.DONE"]).toBe("Done");
    expect(demoBundle(state, "en").labels["code.TASK_STATUS.TODO"]).toBeUndefined();
  });
});

describe("setDemoCodeSortOrder", () => {
  it("정렬 순서를 바꾸고 CODE_CHANGED 이력(전·후)을 '그룹.코드'로 남긴다", () => {
    const next = setDemoCodeSortOrder(emptyDemoLabelState(), { group: "TASK_STATUS", code: "TODO", before: 1, after: 5, actorName: "관리자", at: AT });
    expect(next.codeSortOrder.TASK_STATUS).toEqual({ TODO: 5 });
    expect(next.codeHistory["TASK_STATUS.TODO"]).toEqual([{ at: AT, actorName: "관리자", before: 1, after: 5 }]);
  });

  it("같은 값이면 상태를 그대로 돌려준다(이력 없음)", () => {
    const state = emptyDemoLabelState();
    expect(setDemoCodeSortOrder(state, { group: "TASK_STATUS", code: "TODO", before: 1, after: 1, actorName: "관리자", at: AT })).toBe(state);
  });
});
