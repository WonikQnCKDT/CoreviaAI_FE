import { useEffect, useState } from "react";
import { fetchAllProjects } from "@/features/project/api/projectApi";
import type { ProjectRisk } from "@/features/risk/api/riskScoreApi";

/**
 * 프로젝트별 이름과 최신 공식 AI 리스크 요약(GET /api/projects의 risk, SCRUM-89). 키는 서버(데모는 데모 API) 프로젝트 번호.
 * 내 업무 옆 '참여 프로젝트'처럼 목록 화면 밖에서 점수가 필요할 때 쓴다. 화면 프로젝트 저장소는 건드리지 않는다.
 * api 모드에서 저장소에 아직 없는 프로젝트(목록 화면에 들르기 전)도 이 이름으로 그릴 수 있다.
 * risk: null = 아직 분석 전, undefined = 서버가 risk를 주지 않음. enabled가 false면 부르지 않는다.
 */

export interface ProjectAiRiskEntry {
  name: string;
  risk: ProjectRisk | null | undefined;
}

export type ProjectAiRiskState = { phase: "loading" } | { phase: "failed" } | { phase: "ready"; projects: ReadonlyMap<number, ProjectAiRiskEntry> };

export const useProjectAiRisks = function (enabled: boolean): ProjectAiRiskState {
  const [state, setState] = useState<ProjectAiRiskState>({ phase: "loading" });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchAllProjects({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", projects: new Map(result.data.map((item) => [item.id, { name: item.name, risk: item.risk }])) } : { phase: "failed" });
    });
    return () => controller.abort();
  }, [enabled]);
  return state;
};
