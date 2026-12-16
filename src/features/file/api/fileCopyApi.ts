import { fetchFileFolders } from "@/features/file/api/projectFileApi";
import { personalFileSpace } from "@/features/file/api/personalFileApi";
import type { FileFolder, FileSpaceRef } from "@/features/file/api/fileSpace";
import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * 다른 공간으로 파일 복사(SCRUM-209, 08·06-4 POST …/copies). 원본은 그대로 두고 대상 공간에 새 파일을 만든다.
 * 대상 공간의 경로로 보내며, 서버는 원본을 볼 수 있는지와 대상에 올릴 수 있는지를 모두 판정한다.
 * 새 파일을 만드는 요청이라 requestId로 재전송을 같은 요청으로 식별한다.
 */
export interface FileCopyRequest {
  source: FileSpaceRef;
  fileId: number;
  target: FileSpaceRef;
  /** 대상 공간의 폴더. null이면 폴더 없음 */
  folderId: number | null;
  requestId: string;
}

const sourceDto = (source: FileSpaceRef, fileId: number) =>
  source.kind === "personal" ? { space: "PERSONAL", fileId } : { space: "PROJECT", projectId: source.projectId, fileId };

export const copyFile = async function ({ source, fileId, target, folderId, requestId }: FileCopyRequest): Promise<ApiResult<null>> {
  const path = target.kind === "personal" ? "/me/files/copies" : `/projects/${target.projectId}/files/copies`;
  const result = await apiRequest<unknown>({ method: "POST", path, body: { requestId, source: sourceDto(source, fileId), folderId } });
  // 만든 파일은 지금 보는 공간이 아니라 응답 본문을 쓰지 않는다
  return result.ok === true ? { ok: true, data: null } : result;
};

/** 복사 창에서 고른 공간의 폴더 */
export const foldersOfSpace = (target: FileSpaceRef, signal: AbortSignal): Promise<ApiResult<FileFolder[]>> =>
  target.kind === "personal" ? personalFileSpace.folders(signal) : fetchFileFolders({ projectId: target.projectId, signal });
