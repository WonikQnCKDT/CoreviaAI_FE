import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { contentTypeOf, displayName, folderNameOf, MAX_SIZE_BYTES } from "@/mocks/demoApi/files";
import { fileListResult } from "@/mocks/demoApi/fileQuery";
import {
  everyOrNull,
  fail,
  isRecord,
  ok,
  parsePositiveInt,
  storedData,
  type DemoAsyncHandler,
  type DemoContext,
  type DemoResult,
} from "@/mocks/demoApi/http";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import type { DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState } from "@/types";
import { isSystemAdmin } from "@/utils/permission";

/**
 * 데모 파일 메뉴 API — 06-4 명세(SCRUM-206): 내 프로젝트 목록(/me/file-projects)과 개인 파일(/me/files).
 * 개인 파일은 로그인한 본인 것만 다루고(시스템 관리자 포함), 남의 파일·폴더나 없는 것은 같은 404다.
 * 목록 정보는 localStorage, 내용은 프로젝트 파일과 같은 DemoFileStorage에 "personal-ID" 키로 둔다.
 * 즐겨찾기(SCRUM-207, user_file_favorites)는 본인 파일에만 넣을 수 있고, 파일을 지우면 같이 지운다.
 */
export const DEMO_PERSONAL_FILES_STORAGE_KEY = "coreviaai-demo-api-personal-files-v1";

interface StoredFile {
  id: number;
  /** 데모 사용자 ID(u1) */
  ownerId: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  folderId: number | null;
}

interface StoredFolder {
  id: number;
  ownerId: string;
  name: string;
  parentId: number | null;
}

interface PersonalFileData {
  /** 지운 파일의 ID를 다시 쓰지 않는다 */
  nextId: number;
  files: StoredFile[];
  nextFolderId: number;
  folders: StoredFolder[];
  /** 즐겨찾기한 본인 파일 ID. 파일이 본인 것이라 파일 ID만으로 사용자가 정해진다 */
  favoriteIds: number[];
}

const contentKey = (fileId: number) => `personal-${fileId}`;

/** 시드 파일 내용. 올리지 않고도 바로 내려받을 수 있게 코드에 둔다 */
const SEED_CONTENTS: Record<number, string> = {
  1: "이번 주 할 일 메모\n\n- 통합검색 요구사항 검토\n- 설비 점검 일정 확인\n",
};
const seed = (): PersonalFileData => ({
  nextId: 2,
  files: [
    {
      id: 1,
      ownerId: "u1",
      originalName: "개인_업무_메모.txt",
      contentType: "text/plain",
      sizeBytes: new TextEncoder().encode(SEED_CONTENTS[1]).length,
      createdAt: "2026-11-04T00:20:00Z",
      folderId: null,
    },
  ],
  nextFolderId: 1,
  folders: [],
  favoriteIds: [],
});

const isNullableId = (value: unknown) => value === null || value === undefined || Number.isInteger(value);
const parse = (raw: unknown): PersonalFileData | null => {
  if (!isRecord(raw) || !Number.isInteger(raw.nextId) || !Number.isInteger(raw.nextFolderId)) return null;
  const files = everyOrNull<StoredFile>(
    raw.files,
    (item) =>
      isRecord(item) &&
      [item.id, item.sizeBytes].every(Number.isInteger) &&
      isNullableId(item.folderId) &&
      [item.ownerId, item.originalName, item.contentType, item.createdAt].every((value) => typeof value === "string"),
  );
  const folders = everyOrNull<StoredFolder>(
    raw.folders,
    (item) => isRecord(item) && Number.isInteger(item.id) && isNullableId(item.parentId) && typeof item.ownerId === "string" && typeof item.name === "string",
  );
  // 즐겨찾기가 생기기 전에 저장한 데이터도 그대로 읽는다
  const favoriteIds = raw.favoriteIds === undefined ? [] : everyOrNull<number>(raw.favoriteIds, Number.isInteger);
  if (!files || !folders || !favoriteIds) return null;
  return {
    nextId: raw.nextId as number,
    nextFolderId: raw.nextFolderId as number,
    files: files.map((file) => ({ ...file, folderId: file.folderId ?? null })),
    folders: folders.map((folder) => ({ ...folder, parentId: folder.parentId ?? null })),
    favoriteIds,
  };
};

const toDto = ({ ownerId: _ownerId, ...file }: StoredFile, favorite: boolean) => ({ ...file, favorite });
const toFolderDto = ({ ownerId: _ownerId, ...folder }: StoredFolder) => folder;

/** 06-4 file-projects 대상: 내가 멤버(PM 포함)이고, 보관되지 않았고, 파일 기능이 켜진 프로젝트. 이름순 */
const fileMenuProjects = (state: DemoState, me: string) =>
  state.projects
    .filter((project) => !project.archivedAt && demoMemberRoles(project, me).length > 0 && effectiveFeatures(project).includes("file"))
    .sort((left, right) => left.name.localeCompare(right.name, "ko") || left.id.localeCompare(right.id))
    .map((project) => {
      const pm = demoMemberRoles(project, me).includes("pm");
      // 업로드 권한의 최종 판정은 프로젝트 파일 API가 한다. 화면은 이 값을 쓰지 않는다
      return { projectId: toDemoNumber("project", project.id), code: project.code, name: project.name, pm, canUpload: true };
    });

export const createPersonalFileHandler = function (context: DemoContext, contents: DemoFileStorage): DemoAsyncHandler {
  const store = storedData(context.storage, DEMO_PERSONAL_FILES_STORAGE_KEY, parse, seed);

  /** 본인 폴더인지. 남의 폴더는 없는 폴더와 같다 */
  const ownFolder = (data: PersonalFileData, me: string, folderId: number) => data.folders.some((folder) => folder.id === folderId && folder.ownerId === me);

  const upload = async (me: string, form: FormData | null): Promise<DemoResult> => {
    const file = form?.get("file");
    if (!(file instanceof File)) return fail(400, DEMO_TEXT.invalidRequest);
    const rawFolder = form?.get("folderId");
    const folderId = typeof rawFolder === "string" ? parsePositiveInt(rawFolder) : null;
    if (rawFolder !== null && rawFolder !== undefined && folderId === null) return fail(400, DEMO_TEXT.invalidRequest);
    if (file.size === 0) return fail(400, DEMO_TEXT.fileEmpty);
    if (file.size > MAX_SIZE_BYTES) return fail(413, DEMO_TEXT.fileTooLarge);
    const reserved = store.read();
    if (folderId !== null && !ownFolder(reserved, me, folderId)) return fail(404, DEMO_TEXT.folderNotFound);
    // 내용을 저장하는 동안 다른 올리기가 같은 ID를 쓰지 않게 먼저 ID를 잡아 둔다
    const id = reserved.nextId;
    if (!store.write({ ...reserved, nextId: id + 1 })) return fail(500, DEMO_TEXT.storageFailed);
    try {
      await contents.put(contentKey(id), file);
    } catch {
      return fail(500, DEMO_TEXT.storageFailed);
    }
    const saved: StoredFile = {
      id,
      ownerId: me,
      originalName: displayName(file.name),
      contentType: contentTypeOf(file.type),
      sizeBytes: file.size,
      createdAt: context.now().toISOString(),
      folderId,
    };
    const data = store.read();
    if (!store.write({ ...data, files: [...data.files, saved] })) {
      await contents.remove(contentKey(id)).catch(() => undefined);
      return fail(500, DEMO_TEXT.storageFailed);
    }
    return ok(toDto(saved, false));
  };

  const download = async (file: StoredFile): Promise<DemoResult> => {
    const seeded = SEED_CONTENTS[file.id];
    if (seeded !== undefined) return ok(new Blob([seeded], { type: file.contentType }));
    try {
      const content = await contents.get(contentKey(file.id));
      return content ? ok(content) : fail(404, DEMO_TEXT.personalFileNotFound);
    } catch {
      return fail(500, DEMO_TEXT.fileReadFailed);
    }
  };

  const remove = async (file: StoredFile): Promise<DemoResult> => {
    const data = store.read();
    const files = data.files.filter((item) => item.id !== file.id);
    const favoriteIds = data.favoriteIds.filter((id) => id !== file.id);
    if (!store.write({ ...data, files, favoriteIds })) return fail(500, DEMO_TEXT.storageFailed);
    await contents.remove(contentKey(file.id)).catch(() => undefined);
    return ok(null);
  };

  const createFolder = (me: string, body: unknown): DemoResult => {
    const name = folderNameOf(body);
    if (name === null) return fail(400, DEMO_TEXT.folderNameInvalid);
    const rawParent = isRecord(body) ? body.parentId : undefined;
    if (!isNullableId(rawParent) || (typeof rawParent === "number" && rawParent < 1)) return fail(400, DEMO_TEXT.invalidRequest);
    const parentId = typeof rawParent === "number" ? rawParent : null;
    const data = store.read();
    if (parentId !== null && !ownFolder(data, me, parentId)) return fail(404, DEMO_TEXT.folderNotFound);
    const folder: StoredFolder = { id: data.nextFolderId, ownerId: me, name, parentId };
    if (!store.write({ ...data, nextFolderId: folder.id + 1, folders: [...data.folders, folder] })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toFolderDto(folder));
  };

  /** PATCH /folders/{id} — 만들기와 같은 이름 규칙(SCRUM-208) */
  const renameFolder = (folder: StoredFolder, body: unknown): DemoResult => {
    const name = folderNameOf(body);
    if (name === null) return fail(400, DEMO_TEXT.folderNameInvalid);
    const data = store.read();
    const renamed = { ...folder, name };
    if (!store.write({ ...data, folders: data.folders.map((item) => (item.id === folder.id ? renamed : item)) })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toFolderDto(renamed));
  };

  /**
   * DELETE /folders/{id} — 폴더만 지운다(SCRUM-208). 안의 파일은 폴더 없음으로, 하위 폴더는 지운 폴더의 상위로 올린다.
   * 화면은 하위 폴더를 만들지 않지만 API는 parentId를 받으므로 남은 폴더가 사라진 부모를 가리키지 않게 한다
   */
  const deleteFolder = (folder: StoredFolder): DemoResult => {
    const data = store.read();
    const files = data.files.map((item) => (item.folderId === folder.id ? { ...item, folderId: null } : item));
    const folders = data.folders
      .filter((item) => item.id !== folder.id)
      .map((item) => (item.parentId === folder.id ? { ...item, parentId: folder.parentId } : item));
    return store.write({ ...data, files, folders }) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  const moveFile = (me: string, file: StoredFile, body: unknown): DemoResult => {
    if (!isRecord(body) || !(body.folderId === null || (Number.isInteger(body.folderId) && (body.folderId as number) > 0))) return fail(400, DEMO_TEXT.invalidRequest);
    const folderId = body.folderId as number | null;
    const data = store.read();
    if (folderId !== null && !ownFolder(data, me, folderId)) return fail(404, DEMO_TEXT.folderNotFound);
    const moved = { ...file, folderId };
    if (!store.write({ ...data, files: data.files.map((item) => (item.id === file.id ? moved : item)) })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toDto(moved, data.favoriteIds.includes(file.id)));
  };

  /** PUT은 넣고 DELETE는 뺀다. 이미 그 상태여도 같은 204(멱등) */
  const setFavorite = (file: StoredFile, on: boolean): DemoResult => {
    const data = store.read();
    if (data.favoriteIds.includes(file.id) === on) return ok(null);
    const favoriteIds = on ? [...data.favoriteIds, file.id] : data.favoriteIds.filter((id) => id !== file.id);
    return store.write({ ...data, favoriteIds }) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  return ({ method, url, form, body }) => {
    if (url.pathname !== "/me/file-projects" && !url.pathname.startsWith("/me/files")) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const me = state.currentUserId;

    if (url.pathname === "/me/file-projects") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      // 시스템 관리자는 프로젝트 데이터를 볼 수 없다(서버도 404)
      if (isSystemAdmin(state.users.find((user) => user.id === me))) return fail(404, DEMO_TEXT.notFound);
      return ok(fileMenuProjects(state, me));
    }

    const match = /^\/me\/files(?:\/folders\/([^/]+)|\/([^/]+)(\/download|\/folder|\/favorite)?)?$/.exec(url.pathname);
    if (!match) return fail(404, DEMO_TEXT.notFound);
    const [, rawFolderId, rawFileId, subPath] = match;
    if (rawFolderId !== undefined) {
      if (method !== "PATCH" && method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
      const folderId = parsePositiveInt(rawFolderId);
      if (folderId === null) return fail(400, DEMO_TEXT.invalidRequest);
      // 남의 폴더도 없는 폴더와 같은 404
      const folder = store.read().folders.find((item) => item.id === folderId && item.ownerId === me);
      if (!folder) return fail(404, DEMO_TEXT.folderNotFound);
      return method === "PATCH" ? renameFolder(folder, body) : deleteFolder(folder);
    }
    if (rawFileId === undefined) {
      if (method === "POST") return upload(me, form);
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const data = store.read();
      return fileListResult(data.files.filter((file) => file.ownerId === me).map((file) => toDto(file, data.favoriteIds.includes(file.id))), url.searchParams);
    }
    if (rawFileId === "folders" && subPath === undefined) {
      if (method === "POST") return createFolder(me, body);
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      // 서버처럼 만든 순서(id)로 준다
      return ok(store.read().folders.filter((folder) => folder.ownerId === me).map(toFolderDto));
    }
    const fileId = parsePositiveInt(rawFileId);
    if (fileId === null) return fail(400, DEMO_TEXT.invalidRequest);
    const expected = subPath === "/download" ? ["GET"] : subPath === "/folder" ? ["PATCH"] : subPath === "/favorite" ? ["PUT", "DELETE"] : ["DELETE"];
    if (!expected.includes(method)) return fail(404, DEMO_TEXT.notFound);
    // 남의 파일도 없는 파일과 같은 404
    const file = store.read().files.find((item) => item.id === fileId && item.ownerId === me);
    if (!file) return fail(404, DEMO_TEXT.personalFileNotFound);
    if (subPath === "/download") return download(file);
    if (subPath === "/favorite") return setFavorite(file, method === "PUT");
    return subPath === "/folder" ? moveFile(me, file, body) : remove(file);
  };
};
