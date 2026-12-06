import { useCallback, useEffect, useRef, useState } from "react";
import type { ProjectRef, ProjectSchedule } from "@/features/dashboard/utils/projectDashboard";
import { fetchProjectOverload } from "@/features/risk/api/overloadApi";
import { fetchMilestones } from "@/features/wbs/api/milestoneApi";
import type { ApiResult } from "@/shared/api/client";

/** 한 번에 보내는 요청 수(서버 부담을 줄인다) */
export const SCHEDULE_CONCURRENCY = 4;
/** 계산할 프로젝트 상한. 넘으면 앞에서부터만 받고 화면에 알린다 */
export const SCHEDULE_PROJECT_MAX = 60;

export interface ScheduleTarget extends ProjectRef {
  /** API 프로젝트 번호. 모르면(서버에 없는 프로젝트) 받지 않는다 */
  number: number | undefined;
}

export type ProjectSchedulesState =
  | { phase: "loading" }
  | { phase: "ready"; schedules: ProjectSchedule[]; failed: number; truncated: boolean };

/** 권한이 없어 못 받는 것(403·404)은 "없음"으로, 그 밖의 실패는 실패로 센다 */
const settle = function <T>(result: ApiResult<T>): { data: T | null; failed: boolean } {
  if (result.ok === true) return { data: result.data, failed: false };
  const denied = result.failure.kind === "http" && (result.failure.status === 403 || result.failure.status === 404);
  return { data: null, failed: !denied };
};

/**
 * 진행 중 프로젝트마다 마일스톤과 업무 과부하를 받는다(전체 현황 › 프로젝트 현황).
 * 여러 프로젝트를 모아 주는 서버 API가 없어(2026-12-07 결정: 프로젝트마다 불러 계산) 동시 요청 수와 프로젝트 수를 제한한다.
 * 대상이 바뀌거나 화면을 떠나면 진행 중 요청을 취소한다.
 */
export const useProjectSchedules = function (targets: ScheduleTarget[]) {
  const [state, setState] = useState<ProjectSchedulesState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const key = targets.map((target) => `${target.id}:${target.number ?? ""}`).join("|");
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const list = targetsRef.current.slice(0, SCHEDULE_PROJECT_MAX);
    const truncated = targetsRef.current.length > SCHEDULE_PROJECT_MAX;
    const results: ProjectSchedule[] = new Array(list.length);
    let failed = 0;
    let next = 0;
    setState({ phase: "loading" });

    const loadOne = async (index: number) => {
      const { number, ...project } = list[index];
      if (number === undefined) {
        results[index] = { ...project, milestones: null, overload: null };
        return;
      }
      const [milestones, overload] = await Promise.all([fetchMilestones({ projectId: number, signal }), fetchProjectOverload({ projectId: number, signal })]);
      const m = settle(milestones);
      const o = settle(overload);
      if (m.failed || o.failed) failed += 1;
      results[index] = { ...project, milestones: m.data, overload: o.data };
    };
    const worker = async () => {
      while (next < list.length && !signal.aborted) {
        const index = next;
        next += 1;
        await loadOne(index);
      }
    };
    void Promise.all(Array.from({ length: Math.min(SCHEDULE_CONCURRENCY, list.length) }, worker)).then(() => {
      if (!signal.aborted) setState({ phase: "ready", schedules: results.filter(Boolean), failed, truncated });
    });
    return () => controller.abort();
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
};
