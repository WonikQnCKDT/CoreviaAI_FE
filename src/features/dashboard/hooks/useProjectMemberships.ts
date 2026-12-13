import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAllProjectMembers } from "@/features/project/api/projectApi";
import { SCHEDULE_CONCURRENCY, SCHEDULE_PROJECT_MAX } from "@/features/dashboard/hooks/useProjectSchedules";

export interface MembershipTarget {
  /** 화면 프로젝트 id */
  id: string;
  /** API 프로젝트 번호 */
  number: number;
}

export type ProjectMembershipsState =
  | { phase: "loading" }
  | { phase: "ready"; memberIds: ReadonlySet<string>; failed: number; truncated: boolean };

const NONE: ProjectMembershipsState = { phase: "ready", memberIds: new Set(), failed: 0, truncated: false };

/**
 * 서버 프로젝트 목록에는 PM만 있어, PM이 아닌 멤버인지는 프로젝트마다 멤버 API로 확인한다(프로젝트 화면 '내 프로젝트' 판정).
 * 대상은 목록만으로 판정할 수 없는 프로젝트(전사·부서 공개이고 PM이 아님)뿐이다.
 * 마일스톤 조회와 같은 동시 요청 수·프로젝트 수 상한을 쓴다. 넘은 프로젝트는 확인하지 않아 멤버가 아닌 것으로 본다.
 * 확인하지 못한 프로젝트(오류·권한 없음)도 멤버가 아닌 것으로 보고(보이지 않는 쪽이 안전하다) 실패 수를 알린다.
 */
export const useProjectMemberships = function (targets: MembershipTarget[], serverUserId: number | undefined) {
  const [state, setState] = useState<ProjectMembershipsState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const key = `${serverUserId ?? ""}#${targets.map((target) => `${target.id}:${target.number}`).join("|")}`;
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const empty = targets.length === 0 || serverUserId === undefined;

  useEffect(() => {
    if (empty) return;
    const controller = new AbortController();
    const { signal } = controller;
    const list = targetsRef.current.slice(0, SCHEDULE_PROJECT_MAX);
    const truncated = targetsRef.current.length > SCHEDULE_PROJECT_MAX;
    const memberIds = new Set<string>();
    let failed = 0;
    let next = 0;
    setState({ phase: "loading" });

    const worker = async () => {
      while (next < list.length && !signal.aborted) {
        const target = list[next];
        next += 1;
        const result = await fetchAllProjectMembers({ projectId: target.number, signal });
        if (result.ok !== true) failed += 1;
        else if (result.data.some((member) => member.userId === serverUserId)) memberIds.add(target.id);
      }
    };
    void Promise.all(Array.from({ length: Math.min(SCHEDULE_CONCURRENCY, list.length) }, worker)).then(() => {
      if (!signal.aborted) setState({ phase: "ready", memberIds, failed, truncated });
    });
    return () => controller.abort();
  }, [key, attempt, empty, serverUserId]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state: empty ? NONE : state, reload };
};
