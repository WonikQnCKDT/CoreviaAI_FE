// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import UploadList from "@/features/file/components/UploadList";
import type { UploadItem } from "@/features/file/hooks/useFileUploads";
import { SNACKBAR_MS } from "@/features/file/hooks/useAutoClose";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";

/** 화면 아래에 뜨는 올리기 결과: 모두 올라가면 스낵바처럼 7초 뒤 닫고, 실패가 있으면 닫을 때까지 남긴다 */
const item = (key: number, status: UploadItem["status"], message: string | null = null): UploadItem => ({ key, name: `파일${key}.txt`, status, message });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("UploadList", () => {
  it("고른 파일이 없으면 그리지 않는다", () => {
    render(<UploadList items={[]} running={false} onCancel={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole("region", { name: PROJECT_FILE_TEXT.uploadsAria })).toBeNull();
  });

  it("올리는 중에는 닫히지 않고 취소 버튼을 보인다", () => {
    const onCancel = vi.fn();
    const onClose = vi.fn();
    render(<UploadList items={[item(1, "done"), item(2, "uploading")]} running onCancel={onCancel} onClose={onClose} />);
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 2));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(PROJECT_FILE_TEXT.uploadsNote)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.cancelUpload }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("모두 올라가면 7초 직전에는 남고 7초에 닫는다. 마우스를 올린 동안은 멈춘다", () => {
    const onClose = vi.fn();
    render(<UploadList items={[item(1, "done"), item(2, "done")]} running={false} onCancel={vi.fn()} onClose={onClose} />);
    const panel = screen.getByRole("region", { name: PROJECT_FILE_TEXT.uploadsAria });
    fireEvent.mouseEnter(panel);
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 2));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(panel);
    act(() => vi.advanceTimersByTime(SNACKBAR_MS - 1));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("실패가 하나라도 있으면 이유를 보이고 저절로 닫지 않으며, 닫기로만 닫는다", () => {
    const onClose = vi.fn();
    render(<UploadList items={[item(1, "done"), item(2, "failed", "파일 하나에 20MB까지 올릴 수 있습니다.")]} running={false} onCancel={vi.fn()} onClose={onClose} />);
    expect(screen.getByText("파일 하나에 20MB까지 올릴 수 있습니다.")).toBeTruthy();
    act(() => vi.advanceTimersByTime(SNACKBAR_MS * 3));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_FILE_TEXT.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
