// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import StepFeatures from "@/features/project/components/create/demo/StepFeatures";

afterEach(cleanup);

it("WBS가 없으면 칸반이 비활성화되고 WBS 선택 후 칸반을 고를 수 있다", () => {
  const onToggle = vi.fn();
  const { rerender } = render(<StepFeatures features={[]} method="none" onToggle={onToggle} />);
  const disabled = screen.getByRole("checkbox", { name: /칸반/ });
  expect(disabled.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(disabled);
  expect(onToggle).not.toHaveBeenCalled();

  rerender(<StepFeatures features={["wbs"]} method="none" onToggle={onToggle} />);
  const enabled = screen.getByRole("checkbox", { name: /칸반/ });
  expect(enabled.getAttribute("aria-disabled")).toBe("false");
  fireEvent.keyDown(enabled, { key: " " });
  expect(onToggle).toHaveBeenCalledWith("kanban");
});
