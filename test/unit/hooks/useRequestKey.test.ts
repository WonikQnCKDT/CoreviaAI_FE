// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useRequestKey } from "@/hooks/useRequestKey";

describe("useRequestKey", () => {
  it("같은 입력의 재시도에는 같은 request_id를 쓰고, 성공 뒤에는 새 값을 만든다", () => {
    const { result } = renderHook(() => useRequestKey());
    const first = result.current.keyFor("same-input");
    expect(result.current.keyFor("same-input")).toBe(first);

    result.current.done();
    expect(result.current.keyFor("same-input")).not.toBe(first);
  });

  it("입력이 바뀌면 새 request_id를 만든다", () => {
    const { result } = renderHook(() => useRequestKey());
    const first = result.current.keyFor("input-a");
    expect(result.current.keyFor("input-b")).not.toBe(first);
  });
});
