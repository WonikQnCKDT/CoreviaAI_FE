import { describe, expect, it } from "vitest";
import { PRESENTATION_SLIDE_COUNT, PRESENTATION_VIDEO_SLIDE, PRESENTATION_VIDEO_URL, isPresentationCommand, slideImageUrl } from "@/features/assistant/utils/presentation";

describe("채팅창 발표자료 명령 (/coreviaaipjt)", () => {
  it("명령만 입력하면 앞뒤 공백·대소문자와 관계없이 맞다고 본다", () => {
    expect(isPresentationCommand("/coreviaaipjt")).toBe(true);
    expect(isPresentationCommand("  /COREVIAAIPJT \n")).toBe(true);
  });

  it("빈 값, 글자가 하나 다르거나 다른 말이 붙은 입력은 명령이 아니다", () => {
    expect(isPresentationCommand("")).toBe(false);
    expect(isPresentationCommand("   ")).toBe(false);
    expect(isPresentationCommand("/coreviaaipj")).toBe(false);
    expect(isPresentationCommand("/coreviaaipjtt")).toBe(false);
    expect(isPresentationCommand("coreviaaipjt")).toBe(false);
    expect(isPresentationCommand("/coreviaaipjt 보여줘")).toBe(false);
    expect(isPresentationCommand("/corevia aipjt")).toBe(false);
  });

  it("쪽 이미지 경로는 두 자리 번호를 쓰고, 첫 쪽과 마지막 쪽이 맞다", () => {
    expect(slideImageUrl(1)).toBe("/presentation/coreviaaipjt/slide-01.webp");
    expect(slideImageUrl(9)).toBe("/presentation/coreviaaipjt/slide-09.webp");
    expect(slideImageUrl(PRESENTATION_SLIDE_COUNT)).toBe("/presentation/coreviaaipjt/slide-27.webp");
    expect(PRESENTATION_VIDEO_URL).toBe("/presentation/coreviaaipjt/demo.mp4");
    expect(PRESENTATION_VIDEO_SLIDE).toBeGreaterThanOrEqual(1);
    expect(PRESENTATION_VIDEO_SLIDE).toBeLessThanOrEqual(PRESENTATION_SLIDE_COUNT);
  });
});
