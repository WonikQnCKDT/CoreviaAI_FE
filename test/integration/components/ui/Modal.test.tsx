// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Modal from "@/components/ui/Modal";

afterEach(cleanup);

describe("Modal", () => {
  it("transform이 걸린 요소 안에서 열어도 배경은 body 바로 아래에 그려 헤더·사이드바까지 덮는다", () => {
    const { container } = render(
      <div style={{ transform: "translateX(0)" }}>
        <Modal open title="확인" onClose={() => undefined}>
          본문
        </Modal>
      </div>,
    );

    const dialog = screen.getByRole("dialog", { name: "확인" });
    const backdrop = dialog.parentElement as HTMLElement;
    expect(container.contains(dialog)).toBe(false);
    expect(backdrop.parentElement).toBe(document.body);
    expect(backdrop.className).toContain("fixed inset-0");
  });

  it("닫혀 있으면 body에 아무것도 남기지 않는다", () => {
    render(
      <Modal open={false} title="확인" onClose={() => undefined}>
        본문
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
