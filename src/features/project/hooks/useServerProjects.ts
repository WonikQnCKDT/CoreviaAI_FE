import { useCallback, useEffect, useRef, useState } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { fetchAllProjectMembers, fetchAllProjects, fetchProjectDetail, fetchProjectPhases } from "@/features/project/api/projectApi";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import { PROJECT_LOAD_TEXT } from "@/features/project/i18n/ko";
import type { ProjectRisk } from "@/features/risk/api/riskScoreApi";
import type { ApiFailure } from "@/shared/api/client";

export type ServerLoadState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "notFound" }
  | { phase: "ready" };

/** 기존 import 경로를 유지한다. 문구는 다국어 라벨 카탈로그(project.load.*)에서 읽는다. */
export const PROJECT_TEXT = PROJECT_LOAD_TEXT;

const failureMessage = function (failure: ApiFailure): string {
  if (failure.kind === "timeout") return AUTH_TEXT.timeout;
  if (failure.kind === "network") return AUTH_TEXT.network;
  if (failure.kind === "http" && failure.message && failure.status === 400) return failure.message;
  return AUTH_TEXT.unknown;
};

/** 목록 진척률을 채우려고 상세를 동시에 부르는 최대 개수. 프로젝트가 많아도 서버에 한꺼번에 몰리지 않게 한다 */
export const PROGRESS_FETCH_CONCURRENCY = 4;

/**
 * 목록 응답(ProjectSummaryResponse)에는 진척률이 없어, 프로젝트마다 상세(GET /api/projects/{id})를 불러 채운다.
 * 목록은 먼저 보여 주고 진척률은 받는 대로 채운다. 실패한 프로젝트는 '-'로 남긴다(목록 전체를 실패로 보지 않는다).
 */
const fillServerProgress = async function ({
  serverIds,
  signal,
  apply,
}: {
  serverIds: number[];
  signal: AbortSignal;
  apply: (serverId: number, progress: number) => void;
}) {
  const queue = [...serverIds];
  const worker = async () => {
    while (queue.length > 0 && !signal.aborted) {
      const serverId = queue.shift() as number;
      const result = await fetchProjectDetail({ projectId: serverId, signal });
      if (signal.aborted) return;
      if (result.ok === true) apply(serverId, result.data.progress);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PROGRESS_FETCH_CONCURRENCY, queue.length) }, worker));
};

/**
 * 목록의 AI 리스크 요약(10). 키는 서버(데모는 데모 API) 프로젝트 번호.
 * loading/failed 동안에는 값을 모른다는 뜻이라 화면이 미분석이나 정상으로 보이면 안 된다.
 */
export type ProjectRiskState = { phase: "loading" } | { phase: "failed" } | { phase: "ready"; risks: Map<number, ProjectRisk | null | undefined> };

const toRiskMap = (items: { id: number; risk?: ProjectRisk | null }[]) => new Map(items.map((item) => [item.id, item.risk]));

/**
 * api 모드: GET /api/projects 전체를 받아 화면 프로젝트로 연결하고, 진척률은 상세에서 채운다. 같은 응답의 risk도 돌려준다.
 * demo 모드: 프로젝트는 데모 저장소를 그대로 쓰고(항상 ready), risk만 데모 API의 같은 목록에서 받는다.
 */
export const useServerProjectList = function (archived = false) {
  const { mode } = useAuth();
  const { syncServerProjects, syncServerProjectProgress } = useDemoStore();
  const isApi = mode === "api";
  const [state, setState] = useState<ServerLoadState>(isApi ? { phase: "loading" } : { phase: "ready" });
  const [risk, setRisk] = useState<ProjectRiskState>({ phase: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRisk({ phase: "loading" });
    if (!isApi) {
      fetchAllProjects({ archived, signal: controller.signal }).then((result) => {
        if (controller.signal.aborted) return;
        setRisk(result.ok === true ? { phase: "ready", risks: toRiskMap(result.data) } : { phase: "failed" });
      });
      return;
    }
    setState({ phase: "loading" });
    fetchAllProjects({ archived, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setRisk(result.ok === true ? { phase: "ready", risks: toRiskMap(result.data) } : { phase: "failed" });
      if (result.ok === false) {
        const { failure } = result;
        // 시스템 관리자는 프로젝트 API가 404다 (프로젝트 데이터 접근 불가). 실패가 아니라 '볼 수 있는 프로젝트 없음'이다.
        if (failure.kind === "http" && failure.status === 404) {
          syncServerProjects([]);
          setState({ phase: "ready" });
          return;
        }
        setState({ phase: "error", message: failureMessage(failure) });
        return;
      }
      syncServerProjects(result.data);
      setState({ phase: "ready" });
      void fillServerProgress({ serverIds: result.data.map((p) => p.id), signal: controller.signal, apply: syncServerProjectProgress });
    });
  }, [archived, isApi, syncServerProjects, syncServerProjectProgress]);

  useEffect(() => {
    reload();
    return () => controllerRef.current?.abort();
  }, [reload]);

  return { isApi, state, risk, reload };
};

/**
 * api 모드: 상세·단계·멤버를 동시에 받아 화면 프로젝트에 반영한다(03 v9: 상세에는 멤버·단계가 없다).
 * - 상세 404 PROJECT_NOT_FOUND: 없거나 볼 수 없는 프로젝트 → notFound
 * - 단계: 단계가 없으면 빈 배열. 상세가 성공했는데 단계가 404면 단계 없음으로 본다(이전 계약의 PHASES_NOT_AVAILABLE)
 * - 멤버: 받지 못하면 오류로 본다(멤버 권한 판단에 필요)
 * 오류 본문에는 code가 없어(공통 규약 6절) status로만 판단한다.
 * routeProjectId가 숫자가 아니면 프론트 데모 프로젝트라 서버를 부르지 않는다.
 */
export const useServerProjectDetail = function (routeProjectId: string | undefined) {
  const { mode } = useAuth();
  const { syncServerProjectDetail, removeServerProject } = useDemoStore();
  const serverId = routeProjectId && /^\d+$/.test(routeProjectId) ? Number(routeProjectId) : null;
  const shouldLoad = mode === "api" && serverId !== null;
  const [state, setState] = useState<ServerLoadState>(shouldLoad ? { phase: "loading" } : { phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  const reload = useCallback(() => {
    if (!shouldLoad || serverId === null) {
      setState({ phase: "idle" });
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: "loading" });
    const { signal } = controller;

    Promise.all([
      fetchProjectDetail({ projectId: serverId, signal }),
      fetchProjectPhases({ projectId: serverId, signal }),
      fetchAllProjectMembers({ projectId: serverId, signal }),
    ]).then(
      ([detailResult, phasesResult, membersResult]) => {
        if (signal.aborted) return;
        if (detailResult.ok === false) {
          const { failure } = detailResult;
          if (failure.kind === "http" && failure.status === 404) {
            removeServerProject(serverId);
            setState({ phase: "notFound" });
            return;
          }
          setState({ phase: "error", message: failureMessage(failure) });
          return;
        }
        let phases = null;
        if (phasesResult.ok === true) {
          phases = phasesResult.data;
        } else {
          const { failure } = phasesResult;
          const noPhases = failure.kind === "http" && failure.status === 404;
          if (!noPhases) {
            setState({ phase: "error", message: failureMessage(failure) });
            return;
          }
          phases = [];
        }
        if (membersResult.ok === false) {
          setState({ phase: "error", message: failureMessage(membersResult.failure) });
          return;
        }
        syncServerProjectDetail({ detail: detailResult.data, phases, members: membersResult.data });
        setState({ phase: "ready" });
      },
    );
  }, [shouldLoad, serverId, syncServerProjectDetail, removeServerProject]);

  useEffect(() => {
    reload();
    return () => controllerRef.current?.abort();
  }, [reload]);

  return { state, reload };
};

/**
 * api 모드: 작업 진척률·상태를 바꾼 뒤 프로젝트·단계 진척률(서버 집계, FR-TSK-04)을 다시 받아 화면 프로젝트에 반영한다.
 * 프로젝트 상세 화면은 탭을 옮겨도 상세를 다시 받지 않아서, 바꾼 화면이 직접 부른다.
 * 상세나 단계 중 하나라도 받지 못하면 반영하지 않는다(이전 값이 남고, 다음에 상세를 다시 받을 때 맞춰진다).
 * 데모 모드는 데모 API가 화면 데이터를 바로 바꾸므로 부르지 않는다.
 */
export const useServerProgressRefresh = function () {
  const { mode } = useAuth();
  const { syncServerProjectDetail } = useDemoStore();
  return useCallback(
    async (serverId: number) => {
      if (mode !== "api") return;
      const [detailResult, phasesResult] = await Promise.all([fetchProjectDetail({ projectId: serverId }), fetchProjectPhases({ projectId: serverId })]);
      if (detailResult.ok !== true) return;
      const noPhases = phasesResult.ok !== true && phasesResult.failure.kind === "http" && phasesResult.failure.status === 404;
      if (phasesResult.ok !== true && !noPhases) return;
      syncServerProjectDetail({ detail: detailResult.data, phases: phasesResult.ok === true ? phasesResult.data : [], members: null });
    },
    [mode, syncServerProjectDetail],
  );
};
