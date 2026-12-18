import { useCallback, useEffect, useState } from "react";
import { fetchRecommendations, type RecommendationView } from "@/features/risk/api/riskActionApi";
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
  /** 요청한 분석(snapshotId)이 없어 최신 분석을 대신 보여 주는 중 */
  snapshotFallback: boolean;
}

export type LoadState<T> = { phase: "loading" } | { phase: "error"; failure: ApiFailure } | { phase: "ready"; data: T };

/** 지정한 분석을 먼저 찾고, 없으면(404 RISK_SNAPSHOT_NOT_FOUND) 최신 분석으로 대신한다 */
const loadScore = async function (projectId: number, snapshotId: number | undefined, signal: AbortSignal) {
  if (snapshotId === undefined) return { result: await fetchRiskScore({ projectId, signal }), fallback: false };
  const picked = await fetchRiskScore({ projectId, snapshotId, signal });
  if (picked.ok === true || picked.failure.kind !== "http" || picked.failure.status !== 404) return { result: picked, fallback: false };
  return { result: await fetchRiskScore({ projectId, signal }), fallback: true };
};

/** snapshotId: 내 업무 판정 배지처럼 특정 분석을 열 때. 없으면 최신 공식 분석 */
export const useRiskDashboardData = function (projectId: number, snapshotId?: number) {
  const [state, setState] = useState<LoadState<RiskDashboardData>>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({ phase: "loading" });
    Promise.all([loadScore(projectId, snapshotId, signal), fetchRiskHistory({ projectId, signal }), fetchWbsTree({ projectId, signal }), fetchMilestones({ projectId, signal })]).then(
      ([{ result: score, fallback }, history, wbs, milestones]) => {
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
            snapshotFallback: fallback,
          },
        });
      },
    );
    return () => controller.abort();
  }, [projectId, snapshotId, attempt]);
  return { state, reload: useCallback(() => setAttempt((n) => n + 1), []) };
};

/** 업무 과부하 기간 전망(내부 사용자, 경영진은 부서별). enabled가 false면 부르지 않는다 */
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

/** 개선 추천(리스크 상세 열람 권한). enabled가 false면 부르지 않는다 */
export const useRecommendations = function (projectId: number, snapshotId: number, enabled: boolean) {
  const [state, setState] = useState<LoadState<RecommendationView>>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchRecommendations({ projectId, snapshotId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error", failure: result.failure });
    });
    return () => controller.abort();
  }, [projectId, snapshotId, enabled, attempt]);
  return { state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
};
