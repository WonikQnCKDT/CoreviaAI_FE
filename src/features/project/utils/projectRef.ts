import type { AuthMode } from "@/features/auth/authContext";
import { toDemoNumber } from "@/shared/demo/demoIds";
import type { Project } from "@/types";

/**
 * API 응답의 숫자 프로젝트 ID로 화면 프로젝트를 찾는다.
 * api 모드는 서버 프로젝트(serverId)만, 데모 모드는 데모 API가 쓰는 번호(데모 ID p1 → 1)로도 찾는다.
 */
export const findProjectByNumber = function (projects: Project[], id: number, mode: AuthMode): Project | undefined {
  const server = projects.find((p) => p.serverId === id);
  if (server || mode === "api") return server;
  return projects.find((p) => p.serverId === undefined && toDemoNumber("project", p.id) === id);
};
