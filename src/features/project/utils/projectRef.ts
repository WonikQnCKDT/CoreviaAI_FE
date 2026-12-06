import type { AuthMode } from "@/features/auth/authContext";
import { toDemoNumber } from "@/shared/demo/demoIds";
import type { Project, User } from "@/types";

/**
 * 화면 프로젝트의 API 번호. api 모드는 서버 ID(서버 프로젝트만), 데모 모드는 데모 API 번호(p1 → 1).
 * 데모 모드도 api 화면(WBS·칸반 등)을 쓰므로 이 번호로 데모 API를 부른다.
 */
export const projectNumberOf = function (project: Project, mode: AuthMode): number | undefined {
  if (project.serverId !== undefined) return project.serverId;
  return mode === "api" ? undefined : toDemoNumber("project", project.id);
};

/**
 * API 응답의 숫자 프로젝트 ID로 화면 프로젝트를 찾는다.
 * api 모드는 서버 프로젝트(serverId)만, 데모 모드는 데모 API가 쓰는 번호(데모 ID p1 → 1)로도 찾는다.
 */
export const findProjectByNumber = function (projects: Project[], id: number, mode: AuthMode): Project | undefined {
  const server = projects.find((p) => p.serverId === id);
  if (server || mode === "api") return server;
  return projects.find((p) => p.serverId === undefined && toDemoNumber("project", p.id) === id);
};

/** 화면 사용자의 API 번호. api 모드는 서버 사용자 ID(서버로 로그인한 적이 있는 사용자만), 데모 모드는 데모 API 번호(u1 → 1) */
export const userNumberOf = function (user: Pick<User, "id" | "serverUserId">, mode: AuthMode): number | undefined {
  if (mode === "api") return user.serverUserId;
  return toDemoNumber("user", user.id);
};

/** 노트 화면에서 그 프로젝트의 노트를 펼쳐 여는 주소. 번호를 모르면 노트 화면만 연다 */
export const notesLink = (projectNumber: number | undefined): string => (projectNumber === undefined ? "/notes" : `/notes?project=${projectNumber}`);
