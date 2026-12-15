import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 파일 메뉴의 내 프로젝트 목록 (Confluence 06-4 GET /api/me/file-projects, SCRUM-206).
 * 내가 활성 멤버이고, 보관되지 않았고, 파일 기능이 켜진 프로젝트만 온다. 시스템 관리자는 404다.
 * pm·canUpload는 화면 표시용이며, 실제 허용은 프로젝트 파일 API가 매번 다시 판정한다.
 */
export interface FileMenuProject {
  projectId: number;
  code: string;
  name: string;
}

interface FileMenuProjectDto {
  projectId: number;
  code: string;
  name: string;
  pm: boolean;
  canUpload: boolean;
}

export const fetchFileMenuProjects = async function ({ signal }: { signal?: AbortSignal } = {}): Promise<ApiResult<FileMenuProject[]>> {
  const result = await apiRequest<FileMenuProjectDto[] | null>({ path: "/me/file-projects", signal });
  if (result.ok === false) return result;
  return { ok: true, data: (result.data ?? []).map(({ projectId, code, name }) => ({ projectId, code, name })) };
};
