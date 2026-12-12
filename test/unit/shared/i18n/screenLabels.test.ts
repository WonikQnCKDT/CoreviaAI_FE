import { afterEach, describe, expect, it } from "vitest";
import { applyLabels, formatLabel, resetLabels } from "@/shared/i18n/store";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT } from "@/features/project/i18n/literal/projectDetailOverview";

afterEach(() => resetLabels());

describe("데모 화면 문구 (FR-ADM-06)", () => {
  it("언어 묶음이 바뀌면 재배포 없이 문구가 바뀐다", () => {
    expect(PROJECT_PROJECTDETAILOVERVIEW_TEXT.pinnedNotice).toBe("고정 공지");
    applyLabels({
      language: "en",
      labels: { "screen.project.projectDetailOverview.pinnedNotice": "Pinned notice" },
    });
    expect(PROJECT_PROJECTDETAILOVERVIEW_TEXT.pinnedNotice).toBe("Pinned notice");
  });

  it("번역이 비어 있거나 키가 없으면 한국어로 남는다", () => {
    applyLabels({ language: "en", labels: { "screen.project.projectDetailOverview.pinnedNotice": "" } });
    expect(PROJECT_PROJECTDETAILOVERVIEW_TEXT.pinnedNotice).toBe("고정 공지");
    applyLabels({ language: "zh-TW", labels: {} });
    expect(PROJECT_PROJECTDETAILOVERVIEW_TEXT.pinnedNotice).toBe("고정 공지");
  });

  it("자리 값이 없으면 중괄호 자리를 그대로 둔다", () => {
    const template = "{p1}주 전";
    expect(formatLabel(template, {})).toBe("{p1}주 전");
    expect(formatLabel(template, { p1: 0 })).toBe("0주 전");
  });
});
