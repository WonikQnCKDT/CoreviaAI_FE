import { BOARD_POST_FILE_MAX } from "@/features/board/api/boardPostApi";
import { fetchProjectFiles, uploadProjectFile, type ProjectFile } from "@/features/file/api/projectFileApi";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { interpretUploadFailure, uploadBlockReason } from "@/features/file/utils/projectFileRules";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { formatLabel } from "@/shared/i18n/store";

/** 작성 창에 올라간 첨부. id가 있으면 이미 프로젝트 파일이고, 없으면 저장할 때 올린다. */
export interface BoardDraftFile {
  key: string;
  name: string;
  sizeBytes: number | null;
  id: number | null;
  file: File | null;
}

/** 수정 창에 이미 붙어 있는 파일. 이름을 모르면 빈 문자열이고, 목록을 받은 뒤에 채운다. */
export const draftFromServer = function (id: number, known: { name: string; sizeBytes: number } | null): BoardDraftFile {
  return { key: `server-${id}`, name: known?.name ?? "", sizeBytes: known?.sizeBytes ?? null, id, file: null };
};

/**
 * 고른 파일을 초안에 더한다. 빈 파일·크기 초과·11개 이상은 더하지 않고 이유를 돌려준다.
 * 파일 id를 적는 칸이 아니다(FR-DOC-04).
 */
export const acceptFiles = function (current: readonly BoardDraftFile[], incoming: readonly File[]): { files: BoardDraftFile[]; error: string | null } {
  if (incoming.length === 0) return { files: [...current], error: null };
  for (const file of incoming) {
    const reason = uploadBlockReason(file);
    if (reason) return { files: [...current], error: reason };
  }
  if (current.length + incoming.length > BOARD_POST_FILE_MAX) {
    return { files: [...current], error: formatLabel(TEXT.cheombuPaileunP1GaekkajiSeontaekhalSuIsseupnida, { p1: BOARD_POST_FILE_MAX }) };
  }
  const added = incoming.map((file, index) => ({
    key: `local-${current.length + index}-${file.lastModified}-${file.size}-${file.name}`,
    name: file.name,
    sizeBytes: file.size,
    id: null,
    file,
  }));
  return { files: [...current, ...added], error: null };
};

export type UploadDraftsResult =
  | { ok: true; files: BoardDraftFile[] }
  | { ok: false; files: BoardDraftFile[]; message: string };

/** 아직 서버에 없는 첨부만 프로젝트 파일로 올린다. 중간에 실패하면 이미 올린 파일은 id를 유지한다. */
export const uploadPending = async function ({
  projectId,
  files,
  signal,
}: {
  projectId: number;
  files: readonly BoardDraftFile[];
  signal?: AbortSignal;
}): Promise<UploadDraftsResult> {
  const done: BoardDraftFile[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const draft = files[index];
    if (signal?.aborted) return { ok: false, files: [...done, ...files.slice(index)], message: PROJECT_FILE_TEXT.cancelled };
    if (draft.id !== null) {
      done.push(draft);
      continue;
    }
    if (!draft.file) return { ok: false, files: [...done, ...files.slice(index)], message: PROJECT_FILE_TEXT.resultUnknown };
    const result = await uploadProjectFile({ projectId, file: draft.file, signal });
    if (signal?.aborted) return { ok: false, files: [...done, ...files.slice(index)], message: PROJECT_FILE_TEXT.cancelled };
    if (result.ok === false) {
      return { ok: false, files: [...done, ...files.slice(index)], message: interpretUploadFailure(result.failure).message };
    }
    done.push({ key: `server-${result.data.id}`, name: result.data.name, sizeBytes: result.data.sizeBytes, id: result.data.id, file: null });
  }
  return { ok: true, files: done };
};

/**
 * 첨부 id의 이름·크기를 프로젝트 파일 목록에서 찾는다.
 * 한 페이지에 없으면 다음 커서를 따라가고, 요청이 취소되면 null이다.
 */
export const findProjectFiles = async function (projectId: number, ids: readonly number[], signal?: AbortSignal): Promise<Map<number, ProjectFile> | null> {
  const wanted = new Set(ids);
  const found = new Map<number, ProjectFile>();
  let cursor: string | null = null;
  for (let page = 0; page < 10 && wanted.size > 0; page += 1) {
    const result = await fetchProjectFiles({ projectId, cursor, signal });
    if (result.ok === false) return result.failure.kind === "aborted" ? null : found;
    for (const file of result.data.items) {
      if (!wanted.has(file.id)) continue;
      found.set(file.id, file);
      wanted.delete(file.id);
    }
    cursor = result.data.nextCursor;
    if (!cursor) break;
  }
  return found;
};
