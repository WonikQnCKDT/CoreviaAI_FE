import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { copyRequestOf, readCopySource, type DemoFileCopySources } from "@/mocks/demoApi/fileCopies";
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
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import type { DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 프로젝트 파일 API — 08 명세 '프로젝트 파일'(올리기·목록·내려받기·삭제, FR-DOC-09).
 * 목록 정보는 localStorage, 내용은 DemoFileStorage(브라우저는 IndexedDB)에 둔다.
 * 판정 순서는 서버와 같다: 공개 범위(404) → 멤버(403) → 파일 기능(404).
 * 폴더는 한 단계(parentId null)만 만든다. 만들기·옮기기는 올리기와 같은 파일 업로드 권한이 있어야 한다.
 * 즐겨찾기(SCRUM-207)는 사용자마다 따로 두고 멤버면 넣고 뺄 수 있다. 파일을 지우면 그 파일의 즐겨찾기도 지운다.
 * 복사(SCRUM-209, POST /copies)는 이 프로젝트에 올리는 것과 같은 권한으로 받고, 원본은 fileCopies의 등록 함수로 읽는다.
 */
export const DEMO_FILES_STORAGE_KEY = "coreviaai-demo-api-files-v1";

/** 서버 app.file-storage.max-size-bytes 기본값 */
export const MAX_SIZE_BYTES = 20_971_520;
const NAME_MAX = 255;
const CONTENT_TYPE_MAX = 100;
const DEFAULT_CONTENT_TYPE = "application/octet-stream";
const FOLDER_NAME_MAX = 100;

interface StoredFile {
  id: number;
  /** 데모 프로젝트 ID(p1) */
  projectId: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploaderId: number;
  createdAt: string;
  folderId: number | null;
}

interface StoredFolder {
  id: number;
  projectId: string;
  name: string;
}

/** file_favorites 한 줄. userId는 데모 사용자 번호(1) */
interface StoredFavorite {
  userId: number;
  fileId: number;
}

interface FileData {
  /** 지운 파일의 ID를 다시 쓰지 않는다 */
  nextId: number;
  files: StoredFile[];
  nextFolderId: number;
  folders: StoredFolder[];
  favorites: StoredFavorite[];
}

/** 시드 파일 내용. 올리지 않고도 바로 내려받을 수 있게 코드에 둔다 */
const SEED_CONTENTS: Record<number, string> = {
  1: "통합검색 요구사항 초안\n\n1. 업무·문서·게시글을 한 번에 검색한다.\n2. 볼 수 있는 범위의 결과만 보인다.\n",
  2: "구분,내용,담당\n디자인,관리자 콘솔 와이어프레임,이수민\n개발,검색 색인 API,박지훈\n",
};
const sizeOf = (text: string) => new TextEncoder().encode(text).length;
const seed = (): FileData => ({
  nextId: 3,
  files: [
    { id: 1, projectId: "p1", originalName: "통합검색_요구사항_초안.txt", contentType: "text/plain", sizeBytes: sizeOf(SEED_CONTENTS[1]), uploaderId: 1, createdAt: "2026-12-14T01:30:00Z", folderId: null },
    { id: 2, projectId: "p1", originalName: "업무_분담표.csv", contentType: "text/csv", sizeBytes: sizeOf(SEED_CONTENTS[2]), uploaderId: 2, createdAt: "2026-12-15T05:10:00Z", folderId: null },
  ],
  nextFolderId: 1,
  folders: [],
  favorites: [],
});

const parse = (raw: unknown): FileData | null => {
  if (!isRecord(raw) || !Number.isInteger(raw.nextId)) return null;
  const files = everyOrNull<StoredFile>(
    raw.files,
    (item) =>
      isRecord(item) &&
      [item.id, item.uploaderId, item.sizeBytes].every(Number.isInteger) &&
      [item.projectId, item.originalName, item.contentType, item.createdAt].every((value) => typeof value === "string"),
  );
  // 폴더가 생기기 전에 저장한 데이터도 그대로 읽는다
  const folders = raw.folders === undefined ? [] : everyOrNull<StoredFolder>(
    raw.folders,
    (item) => isRecord(item) && Number.isInteger(item.id) && typeof item.projectId === "string" && typeof item.name === "string",
  );
  const nextFolderId = raw.nextFolderId === undefined ? 1 : raw.nextFolderId;
  // 즐겨찾기가 생기기 전에 저장한 데이터도 그대로 읽는다
  const favorites = raw.favorites === undefined ? [] : everyOrNull<StoredFavorite>(
    raw.favorites,
    (item) => isRecord(item) && Number.isInteger(item.userId) && Number.isInteger(item.fileId),
  );
  if (!files || !folders || !favorites || !Number.isInteger(nextFolderId)) return null;
  return {
    nextId: raw.nextId as number,
    files: files.map((file) => ({ ...file, folderId: Number.isInteger(file.folderId) ? file.folderId : null })),
    nextFolderId: nextFolderId as number,
    folders,
    favorites,
  };
};

/** 서버처럼 경로와 제어 문자를 걷어낸 표시용 이름. 비면 "file" */
export const displayName = (raw: string) => {
  const base = raw.slice(Math.max(raw.lastIndexOf("/"), raw.lastIndexOf("\\")) + 1);
  return base.replace(/\p{Cc}/gu, "").trim().slice(0, NAME_MAX) || "file";
};
export const contentTypeOf = (raw: string) => {
  const type = raw.split(";")[0].trim();
  return /^[\w.+-]+\/[\w.+-]+$/.test(type) && type.length <= CONTENT_TYPE_MAX ? type : DEFAULT_CONTENT_TYPE;
};

const toDto = ({ projectId: _projectId, ...file }: StoredFile, favorite: boolean) => ({ ...file, favorite });
const isFavorite = (data: FileData, userId: number, fileId: number) => data.favorites.some((item) => item.userId === userId && item.fileId === fileId);
const toFolderDto = ({ id, name }: StoredFolder) => ({ id, name, parentId: null });

/** 서버(ProjectFileService.folderName)처럼 앞뒤 공백을 걷은 1~100자, 경로 문자(/ \)는 받지 않는다. 같은 이름은 받는다 */
export const folderNameOf = (body: unknown): string | null => {
  if (!isRecord(body) || typeof body.name !== "string") return null;
  const name = body.name.trim();
  return name.length > 0 && name.length <= FOLDER_NAME_MAX && !/[/\\]/.test(name) ? name : null;
};

export const createFileHandler = function (context: DemoContext, contents: DemoFileStorage, sources: DemoFileCopySources = {}): DemoAsyncHandler {
  const store = storedData(context.storage, DEMO_FILES_STORAGE_KEY, parse, seed);

  const scopeOf = (rawProjectId: string): { state: DemoState; project: Project; me: string } | DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const state = bridge.read();
    const me = state.currentUserId;
    const project = state.projects.find((p) => p.id === fromDemoNumber("project", number));
    if (!project || !canSeeDemoProject(context, state, project, me)) return fail(404, DEMO_TEXT.projectNotFound);
    if (project.pmId !== me && !project.members.some((m) => m.userId === me)) return fail(403, DEMO_TEXT.fileForbidden);
    if (!effectiveFeatures(project).includes("file")) return fail(404, DEMO_TEXT.featureDisabled);
    return { state, project, me };
  };

  const upload = (project: Project, me: string, form: FormData | null): Promise<DemoResult> | DemoResult => {
    const file = form?.get("file");
    if (!(file instanceof File)) return fail(400, DEMO_TEXT.invalidRequest);
    return storeFile(project, me, file, null);
  };

  /** 올리기와 복사가 같이 쓴다 */
  const storeFile = async (project: Project, me: string, file: File, folderId: number | null): Promise<DemoResult> => {
    if (file.size === 0) return fail(400, DEMO_TEXT.fileEmpty);
    if (file.size > MAX_SIZE_BYTES) return fail(413, DEMO_TEXT.fileTooLarge);
    // 내용을 저장하는 동안 다른 올리기가 같은 ID를 쓰지 않게 먼저 ID를 잡아 둔다
    const reserved = store.read();
    const id = reserved.nextId;
    if (!store.write({ ...reserved, nextId: id + 1 })) return fail(500, DEMO_TEXT.storageFailed);
    try {
      await contents.put(id, file);
    } catch {
      return fail(500, DEMO_TEXT.storageFailed);
    }
    const saved: StoredFile = {
      id,
      projectId: project.id,
      originalName: displayName(file.name),
      contentType: contentTypeOf(file.type),
      sizeBytes: file.size,
      uploaderId: toDemoNumber("user", me),
      createdAt: context.now().toISOString(),
      folderId,
    };
    const data = store.read();
    if (!store.write({ ...data, files: [...data.files, saved] })) {
      await contents.remove(id).catch(() => undefined);
      return fail(500, DEMO_TEXT.storageFailed);
    }
    return ok(toDto(saved, false));
  };

  /** POST /copies — 원본(다른 프로젝트·내 파일)을 이 프로젝트의 고른 폴더에 새 파일로 만든다. 원본은 그대로 둔다 */
  const copyIn = async (project: Project, me: string, body: unknown): Promise<DemoResult> => {
    const request = copyRequestOf(body);
    if (!request) return fail(400, DEMO_TEXT.invalidRequest);
    if (request.folderId !== null && !store.read().folders.some((folder) => folder.id === request.folderId && folder.projectId === project.id)) {
      return fail(404, DEMO_TEXT.folderNotFound);
    }
    const read = await readCopySource(sources, me, request.source);
    if (read.ok === false) return read.result;
    const { name, contentType, content } = read.source;
    return storeFile(project, me, new File([content], name, { type: contentType }), request.folderId);
  };

  // 다른 공간의 복사가 이 프로젝트 파일을 원본으로 읽을 때. 내려받기와 같은 판정(공개 범위 → 멤버 → 기능 → 파일)
  sources.project = async (projectId, fileId) => {
    const scope = scopeOf(String(projectId));
    if (!("project" in scope)) return { ok: false, result: scope };
    const file = store.read().files.find((item) => item.id === fileId && item.projectId === scope.project.id);
    if (!file) return { ok: false, result: fail(404, DEMO_TEXT.fileNotFound) };
    const content = await download(file);
    if (content.ok === false) return { ok: false, result: content };
    return { ok: true, source: { name: file.originalName, contentType: file.contentType, content: content.data as Blob } };
  };

  const download = async (file: StoredFile): Promise<DemoResult> => {
    const seeded = SEED_CONTENTS[file.id];
    if (seeded !== undefined) return ok(new Blob([seeded], { type: file.contentType }));
    try {
      const content = await contents.get(file.id);
      return content ? ok(content) : fail(404, DEMO_TEXT.fileNotFound);
    } catch {
      return fail(500, DEMO_TEXT.fileReadFailed);
    }
  };

  const remove = async (project: Project, me: string, file: StoredFile): Promise<DemoResult> => {
    if (!demoMemberRoles(project, me).includes("pm") && file.uploaderId !== toDemoNumber("user", me)) return fail(403, DEMO_TEXT.fileDeleteForbidden);
    const data = store.read();
    const files = data.files.filter((item) => item.id !== file.id);
    const favorites = data.favorites.filter((item) => item.fileId !== file.id);
    if (!store.write({ ...data, files, favorites })) return fail(500, DEMO_TEXT.storageFailed);
    // 서버처럼 목록에서 지운 뒤 내용을 지운다. 내용이 남아도 ID를 다시 쓰지 않아 보이지 않는다
    await contents.remove(file.id).catch(() => undefined);
    return ok(null);
  };

  const createFolder = (project: Project, body: unknown): DemoResult => {
    const name = folderNameOf(body);
    if (name === null) return fail(400, DEMO_TEXT.folderNameInvalid);
    const data = store.read();
    const folder: StoredFolder = { id: data.nextFolderId, projectId: project.id, name };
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

  /** DELETE /folders/{id} — 폴더만 지우고 안의 파일은 폴더 없음으로 옮긴다(SCRUM-208). 감사 로그는 서버가 남긴다 */
  const deleteFolder = (folder: StoredFolder): DemoResult => {
    const data = store.read();
    const files = data.files.map((item) => (item.folderId === folder.id ? { ...item, folderId: null } : item));
    const folders = data.folders.filter((item) => item.id !== folder.id);
    return store.write({ ...data, files, folders }) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  const moveFile = (project: Project, me: string, file: StoredFile, body: unknown): DemoResult => {
    if (!isRecord(body) || !(body.folderId === null || Number.isInteger(body.folderId))) return fail(400, DEMO_TEXT.invalidRequest);
    const folderId = body.folderId as number | null;
    const data = store.read();
    if (folderId !== null && !data.folders.some((folder) => folder.id === folderId && folder.projectId === project.id)) return fail(404, DEMO_TEXT.folderNotFound);
    const moved = { ...file, folderId };
    if (!store.write({ ...data, files: data.files.map((item) => (item.id === file.id ? moved : item)) })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toDto(moved, isFavorite(data, toDemoNumber("user", me), file.id)));
  };

  /** PUT은 넣고 DELETE는 뺀다. 이미 그 상태여도 같은 204(멱등) */
  const setFavorite = (me: string, file: StoredFile, on: boolean): DemoResult => {
    const userId = toDemoNumber("user", me);
    const data = store.read();
    if (isFavorite(data, userId, file.id) === on) return ok(null);
    const favorites = on ? [...data.favorites, { userId, fileId: file.id }] : data.favorites.filter((item) => item.userId !== userId || item.fileId !== file.id);
    return store.write({ ...data, favorites }) ? ok(null) : fail(500, DEMO_TEXT.storageFailed);
  };

  return ({ method, url, form, body }) => {
    const match = /^\/projects\/([^/]+)\/files(?:\/folders\/([^/]+)|\/([^/]+)(\/download|\/folder|\/favorite)?)?$/.exec(url.pathname);
    if (!match) return null;
    const [, rawProjectId, rawFolderId, rawFileId, subPath] = match;
    const scope = scopeOf(rawProjectId);
    if (!("project" in scope)) return scope;
    const { project, me } = scope;
    // 올리기·삭제·폴더 만들기·이름 바꾸기·폴더 삭제·옮기기는 파일 업로드 권한이 있어야 한다. 목록·내려받기·즐겨찾기는 멤버면 된다
    if (subPath !== "/favorite" && (method === "POST" || method === "DELETE" || method === "PATCH")) {
      const allowed = demoActionGate(context, scope, "FILE_UPLOAD");
      if (allowed.pass === false) return allowed.result;
    }

    if (rawFolderId !== undefined) {
      if (method !== "PATCH" && method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
      const folderId = parsePositiveInt(rawFolderId);
      if (folderId === null) return fail(400, DEMO_TEXT.invalidRequest);
      // 다른 프로젝트의 폴더도 없는 폴더와 같은 404
      const folder = store.read().folders.find((item) => item.id === folderId && item.projectId === project.id);
      if (!folder) return fail(404, DEMO_TEXT.folderNotFound);
      return method === "PATCH" ? renameFolder(folder, body) : deleteFolder(folder);
    }
    if (rawFileId === undefined) {
      if (method === "POST") return upload(project, me, form);
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const data = store.read();
      const userId = toDemoNumber("user", me);
      const files = data.files.filter((file) => file.projectId === project.id).map((file) => toDto(file, isFavorite(data, userId, file.id)));
      return fileListResult(files, url.searchParams);
    }
    if (rawFileId === "copies" && subPath === undefined) {
      return method === "POST" ? copyIn(project, me, body) : fail(404, DEMO_TEXT.notFound);
    }
    if (rawFileId === "folders" && subPath === undefined) {
      if (method === "POST") return createFolder(project, body);
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      // 서버처럼 만든 순서(id)로 준다
      return ok(store.read().folders.filter((folder) => folder.projectId === project.id).map(toFolderDto));
    }
    const fileId = parsePositiveInt(rawFileId);
    if (fileId === null) return fail(400, DEMO_TEXT.invalidRequest);
    const expected = subPath === "/download" ? ["GET"] : subPath === "/folder" ? ["PATCH"] : subPath === "/favorite" ? ["PUT", "DELETE"] : ["DELETE"];
    if (!expected.includes(method)) return fail(404, DEMO_TEXT.notFound);
    const file = store.read().files.find((item) => item.id === fileId && item.projectId === project.id);
    if (!file) return fail(404, DEMO_TEXT.fileNotFound);
    if (subPath === "/download") return download(file);
    if (subPath === "/favorite") return setFavorite(me, file, method === "PUT");
    return subPath === "/folder" ? moveFile(project, me, file, body) : remove(project, me, file);
  };
};
