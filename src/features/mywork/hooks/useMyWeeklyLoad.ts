import { useEffect, useState } from "react";
import { fetchMyRiskOverloads, type MyOverload } from "@/features/mywork/api/myRiskApi";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 이번 주 내 공수(GET /me/risk-overloads, SCRUM-89)를 한 번 받아 위쪽 AI 리스크 경고 줄과 옆 '이번 주' 패널이 함께 쓴다.
 * enabled가 false면(다른 탭·할 일 0건) 부르지 않는다. reloadKey가 바뀌면(진척률 저장 등) 다시 받는다.
 */

export type MyWeeklyLoadState = { phase: "idle" } | { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; data: MyOverload };

export const useMyWeeklyLoad = function (enabled: boolean, reloadKey: number) {
  const [state, setState] = useState<MyWeeklyLoadState>({ phase: "idle" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setState({ phase: "idle" });
      return;
    }
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchMyRiskOverloads({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", failure: result.failure });
    });
    return () => controller.abort();
  }, [enabled, reloadKey, attempt]);
  return { state, retry: () => setAttempt((n) => n + 1) };
};
