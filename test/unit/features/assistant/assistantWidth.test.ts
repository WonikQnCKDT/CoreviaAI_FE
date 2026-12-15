import { describe, expect, it } from "vitest";
import { ASSISTANT_WIDTH_DEFAULT, ASSISTANT_WIDTH_MAX, ASSISTANT_WIDTH_MIN, clampAssistantWidth } from "@/features/assistant/assistantContext";

describe("clampAssistantWidth", () => {
  it("넓은 창에서는 360~800px 안으로 맞추고 소수는 반올림한다", () => {
    expect(clampAssistantWidth(500.4, 1920)).toBe(500);
    expect(clampAssistantWidth(100, 1920)).toBe(ASSISTANT_WIDTH_MIN);
    expect(clampAssistantWidth(5000, 1920)).toBe(ASSISTANT_WIDTH_MAX);
    expect(clampAssistantWidth(-20, 1920)).toBe(ASSISTANT_WIDTH_MIN);
  });

  it("창이 좁으면 본문 480px을 남기는 데까지만 넓히고, 그래도 최솟값 아래로는 줄이지 않는다", () => {
    expect(clampAssistantWidth(800, 1100)).toBe(620);
    expect(clampAssistantWidth(800, 700)).toBe(ASSISTANT_WIDTH_MIN);
  });

  it("숫자가 아닌 저장값은 기본 폭(창에 맞춰)", () => {
    expect(clampAssistantWidth(Number.NaN, 1920)).toBe(ASSISTANT_WIDTH_DEFAULT);
    expect(clampAssistantWidth(Number.POSITIVE_INFINITY, 1920)).toBe(ASSISTANT_WIDTH_DEFAULT);
    expect(clampAssistantWidth(Number.NaN, 820)).toBe(ASSISTANT_WIDTH_MIN);
  });
});
