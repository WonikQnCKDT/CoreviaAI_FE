import { useCallback, useEffect, useState } from "react";
import { fetchOverloadPreview, fetchRiskHistory, fetchRiskScore, type OverloadPreview, type RiskHistoryItem, type RiskScore } from "@/features/risk/api/riskScoreApi";
import { joinTasks, leafIdMap, leafTasks, type RiskTaskRow } from "@/features/risk/utils/riskDashboard";
import { fetchMilestones, type Milestone } from "@/features/wbs/api/milestoneApi";
import { fetchWbsTree } from "@/features/wbs/api/wbsApi";
import type { ApiFailure } from "@/shared/api/client";

/** 화면 첫 조회: 최신 점수·이력·WBS(업무 이름·담당자)·마일스톤을 함께 불러온다 */
export interface RiskDashboardData {
  score: RiskScore | null;
  history: RiskHistoryItem[];
  /** 이력·마일스톤 조회 실패. 빈 목록과 구분해 안내한다 */
  historyFailed: boolean;
  rows: RiskTaskRow[];
  milestones: Milestone[];
  milestonesFailed: boolean;
  leafIds: Map<number, number[]>;
}

export type LoadState<T> = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; data: T };

export const useRiskDashboardData = function (projectId: number) {
  const [state, setState] = useState<LoadState<RiskDashboardData>>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({ phase: "loading" });
    Promise.all([fetchRiskScore({ projectId, signal }), fetchRiskHistory({ projectId, signal }), fetchWbsTree({ projectId, signal }), fetchMilestones({ projectId, signal })]).then(
      ([score, history, wbs, milestones]) => {
        if (signal.aborted) return;
        // 점수가 핵심이라 실패하면 화면 전체를 오류로 본다. 이력·마일스톤은 없어도 나머지를 보여 준다
        if (score.ok !== true) return setState({ phase: "error", failure: score.failure });
        if (wbs.ok !== true) return setState({ phase: "error", failure: wbs.failure });
        const rows = joinTasks(score.data?.tasks ?? [], leafTasks(wbs.data));
        setState({
          phase: "ready",
          data: {
            score: score.data,
            history: history.ok === true ? history.data : [],
            historyFailed: history.ok !== true,
            rows,
            milestones: milestones.ok === true ? milestones.data : [],
            milestonesFailed: milestones.ok !== true,
            leafIds: leafIdMap(wbs.data),
          },
        });
      },
    );
    return () => controller.abort();
  }, [projectId, attempt]);
  return { state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
};

/** 업무 과부하 기간 전망(PM만). enabled가 false면 부르지 않는다 */
export const useOverloadPreview = function (projectId: number, enabled: boolean, period: { start: string; end: string } | null) {
  const [state, setState] = useState<LoadState<OverloadPreview>>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const start = period?.start;
  const end = period?.end;
  useEffect(() => {
    if (!enabled || !start || !end) return;
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchOverloadPreview({ projectId, startDate: start, endDate: end, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", failure: result.failure });
    });
    return () => controller.abort();
  }, [projectId, enabled, start, end, attempt]);
  return { state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};
