import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 노트(데모 전용 목록). 서버에는 POST /projects/{id}/notes(만들기)만 있고 목록 API가 없어,
 * api 모드 화면은 이 목록을 부르지 않고 "서버 지원 전" 안내를 보인다.
 */

interface ProjectNoteDto {
  id: number;
  title: string;
  updatedAt: string;
  authorUserId: number | null;
  authorName: string | null;
}

export interface ProjectNoteSummary {
  /** 노트 ID(개인 노트 API와 같은 번호를 문자열로) */
  id: string;
  title: string;
  updatedAt: string;
  authorName: string;
}

export const fetchProjectNotes = async function (projectId: number, signal?: AbortSignal): Promise<ApiResult<ProjectNoteSummary[]>> {
  const result = await apiRequest<ProjectNoteDto[]>({ path: `/projects/${projectId}/notes`, signal });
  if (result.ok === false) return result;
  const items = Array.isArray(result.data) ? result.data : [];
  return {
    ok: true,
    data: items
      .filter((item) => Number.isInteger(item?.id) && item.id > 0)
      .map((item) => ({ id: String(item.id), title: typeof item.title === "string" ? item.title : "", updatedAt: item.updatedAt ?? "", authorName: item.authorName ?? "" })),
  };
};

/** 프로젝트 노트를 만든다(서버: 만든 사람의 수신함에 개인 노트를 만들고 프로젝트에 공유). 응답은 새 노트 ID */
export const createProjectNote = async function (projectId: number, title: string, signal?: AbortSignal): Promise<ApiResult<string>> {
  const result = await apiRequest<number>({ method: "POST", path: `/projects/${projectId}/notes`, body: { title, content: "" }, signal });
  if (result.ok === false) return result;
  return Number.isInteger(result.data) && result.data > 0 ? { ok: true, data: String(result.data) } : { ok: false, failure: { kind: "http", status: 500, code: null, message: null } };
};
