// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import FileSnackbar, { SNACKBAR_MS, type Snack } from "@/features/file/components/FileSnackbar";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";

/** 파일 화면 성공 알림 스낵바 (SCRUM-207): 7초 뒤 닫히고, 마우스·포커스가 머무는 동안은 멈춘다 */
const snackOf = (overrides: Partial<Snack> = {}): Snack => ({ id: 1, text: "옮겼습니다.", ...overrides });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("FileSnackbar", () => {
  it("알림이 없으면 아무것도 그리지 않는다", () => {
    render(<FileSnackbar snack={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("7초가 되기 직전에는 남아 있고 7초가 되면 닫는다", () => {
    const onClose = vi.fn();
    render(<FileSnackbar snack={snackOf()} onClose={onClose} />);
    expect(screen.getByRole("status").textContent).toContain("옮겼습니다.");
    act(() => vi.advanceTimersByTime(SNACKBAR_MS - 1));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("마우스를 올리거나 포커스가 안에 있으면 멈추고, 벗어나면 다시 7초를 센다", () => {
    const onClose = vi.fn();
    render(<FileSnackbar snack={snackOf({ undo: vi.fn(async () => undefined) })} onClose={onClose} />);
    const box = screen.getByRole("status");
    fireEvent.mouseEnter(box);
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 3));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(box);
    fireEvent.focus(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 3));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.blur(screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo }));
    act(() => vi.advanceTimersByTime(SNACKBAR_MS));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("닫기 버튼으로 바로 닫고, 되돌릴 수 없는 알림에는 되돌리기가 없다", () => {
    const onClose = vi.fn();
    render(<FileSnackbar snack={snackOf()} onClose={onClose} />);
    expect(screen.queryByRole("button", { name: PROJECT_FILE_TEXT.undo })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("되돌리는 동안은 버튼을 다시 누를 수 없고 시간이 흐르지 않는다", async () => {
    let finish: () => void = () => undefined;
    const undo = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    render(<FileSnackbar snack={snackOf({ undo })} onClose={onClose} />);
    const button = screen.getByRole("button", { name: PROJECT_FILE_TEXT.undo });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(undo).toHaveBeenCalledTimes(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 2));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish());
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });
});
