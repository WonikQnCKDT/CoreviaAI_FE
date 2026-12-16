import { useRef } from "react";
import { newRequestId } from "@/features/mywork/utils/todoRules";

/**
 * 생성 요청의 request_id 관리. 같은 입력의 재전송(응답 유실 후 재시도, 중복 제출)에는 같은 값을 쓰고,
 * 입력이 바뀌면 새 값을 만든다. 성공하면 done()으로 버려서 다음 등록은 새 값을 쓴다.
 * 실패 응답 뒤에도 값을 유지해 같은 입력을 다시 보내면 서버가 같은 요청으로 식별한다.
 * 지문은 서버가 같은 요청으로 볼 정규화한 입력(공백을 뺀 제목 등)으로 만든다.
 * 입력창을 닫거나 서버가 새 키를 요구하는 실패(400·409 등)를 받으면 done()으로 버린다.
 */
export const useRequestKey = function () {
  const pending = useRef<{ fingerprint: string; requestId: string } | null>(null);
  return {
    keyFor(fingerprint: string): string {
      if (pending.current && pending.current.fingerprint === fingerprint) return pending.current.requestId;
      const requestId = newRequestId();
      pending.current = { fingerprint, requestId };
      return requestId;
    },
    /** 결과를 모르는 요청이 남았는지. 입력창을 닫을 때 목록을 다시 받을지 정하는 데 쓴다. */
    hasPending(): boolean {
      return pending.current !== null;
    },
    done(): void {
      pending.current = null;
    },
  };
};
