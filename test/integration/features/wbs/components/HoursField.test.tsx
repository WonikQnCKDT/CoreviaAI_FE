// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import HoursField, { HOURS_PREVIEW_DELAY_MS } from "@/features/wbs/components/HoursField";
import { WBS_FORM_TEXT } from "@/features/wbs/i18n/ko";
import { installDemoTransport, type ApiResult, type RequestOptions } from "@/shared/api/client";

/** 예상 소요 시간 입력(SCRUM-89): 입력이 멈추면 서버 미리보기로 MD를 보이고, 실패해도 입력은 막지 않는다 */
let calls: RequestOptions[] = [];
let reply: () => Promise<ApiResult<unknown>> = async () => ({ ok: true, data: { estimatedHours: 16, estimatedEffort: 2 } });

const Harness = ({ initial = "", legacyMd = null }: { initial?: string; legacyMd?: number | null }) => {
  const [value, setValue] = useState(initial);
  return <HoursField value={value} onChange={setValue} legacyMd={legacyMd} />;
};

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  installDemoTransport(async function <T>(options: RequestOptions) {
    calls.push(options);
    return (await reply()) as ApiResult<T>;
  });
});
afterEach(() => {
  cleanup();
  installDemoTransport(null);
  vi.useRealTimers();
});

const status = () => screen.getByRole("status").textContent;
const flush = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("HoursField", () => {
  it("빈 칸이면 미리보기를 부르지 않고 기본 안내를 보인다", async () => {
    render(<Harness />);
    await flush(HOURS_PREVIEW_DELAY_MS * 2);
    expect(calls).toHaveLength(0);
    expect(screen.getByText(WBS_FORM_TEXT.hoursHint)).toBeTruthy();
  });

  it("입력이 멈춘 뒤 한 번만 미리보기를 부르고 '≈ 2 MD'를 보인다", async () => {
    render(<Harness initial="16" />);
    expect(status()).toBe(WBS_FORM_TEXT.hoursPreviewLoading);
    await flush(HOURS_PREVIEW_DELAY_MS - 1);
    expect(calls).toHaveLength(0);
    await flush(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "POST", path: "/me/effort-preview", body: { estimatedHours: 16 } });
    expect(status()).toBe("≈ 2 MD");
  });

  it("형식이 틀리면 서버를 부르지 않고 오류 안내와 aria-invalid를 보인다", async () => {
    render(<Harness initial="0" />);
    await flush(HOURS_PREVIEW_DELAY_MS * 2);
    expect(calls).toHaveLength(0);
    expect(screen.getByText(WBS_FORM_TEXT.hoursInvalid)).toBeTruthy();
    expect(screen.getByRole("textbox").getAttribute("aria-invalid")).toBe("true");
  });

  it("미리보기가 실패하면 실패 안내만 보이고 입력은 그대로 둔다", async () => {
    reply = async () => ({ ok: false, failure: { kind: "http", status: 500, code: null, message: null } });
    render(<Harness initial="16" />);
    await flush(HOURS_PREVIEW_DELAY_MS);
    expect(status()).toBe(WBS_FORM_TEXT.hoursPreviewFailed);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("16");
    reply = async () => ({ ok: true, data: { estimatedHours: 16, estimatedEffort: 2 } });
  });

  it("예전 MD만 있는 업무는 빈 칸일 때 '비워 두면 유지' 안내를 보인다", () => {
    render(<Harness legacyMd={1.5} />);
    expect(screen.getByText("기존 예상 공수 1.5 MD (시간 정보 없음). 비워 두면 그대로 유지됩니다.")).toBeTruthy();
  });
});
