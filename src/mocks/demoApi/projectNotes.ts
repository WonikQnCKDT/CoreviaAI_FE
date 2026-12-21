import type { NotesState } from "@/features/note/types";
import { addNote, isNoteTag, updateNote, NOTE_TITLE_MAX, parseNotesState } from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { demoActionGate } from "@/mocks/demoApi/actionGate";
import { everyOrNull, fail, isRecord, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { noteSeed } from "@/mocks/notes";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";

/**
 * 데모 프로젝트 노트 API.
 * - POST /projects/{projectId}/project-notes {folderId, title, content, tag}: 지정한 프로젝트 기본 폴더에 노트를 저장하고 프로젝트에 공유한다.
 *   tag(WORKLOG·MEETING 등)를 주면 그 태그 하나를 단다.
 *   응답은 새 노트 ID(숫자). 프로젝트 멤버이고 노트 기능이 켜져 있어야 한다(아니면 403, 볼 수 없는 프로젝트는 404).
 * - GET /projects/{projectId}/note-folders: 프로젝트 기본 폴더 트리를 돌려준다.
 * - PATCH /projects/{projectId}/note-folders/{folderId} {name}: 폴더 이름을 바꾼다(앞뒤 공백 제거, 1~100자).
 * - DELETE /projects/{projectId}/note-folders/{folderId}: 비어 있는 하위 폴더만 지운다(루트 폴더·노트가 있는 폴더는 409).
 *   두 요청 모두 BE NoteService처럼 볼 수 없는 프로젝트·노트 기능 꺼짐은 404, NOTE_EDIT 권한이 없으면 403이다.
 * - GET /projects/{projectId}/project-notes: 공유된 프로젝트 노트 목록을 돌려준다.
 *   볼 수 있는 프로젝트의 공유 노트 요약(최근 수정순, tags 포함)을 준다. 노트 기능이 꺼져 있으면 BE처럼 404다.
 * 공유한 노트는 다른 멤버가 GET /me/notes/{id}로 읽을 수 있고(readOnly), 고치기·지우기는 작성자만 한다.
 */

export const DEMO_PROJECT_NOTE_STORAGE_KEY = "coreviaai-demo-api-project-notes-v1";
/** 프로젝트 기본 폴더에서 바꾼 이름과 지운 폴더(데모 폴더 ID 기준) */
export const DEMO_PROJECT_NOTE_FOLDER_STORAGE_KEY = "coreviaai-demo-api-project-note-folders-v1";
const CONTENT_MAX = 50_000;
/** BE NoteService.MAX_NAME_LENGTH */
const FOLDER_NAME_MAX = 100;

interface FolderChanges {
  renamed: Record<string, string>;
  deleted: string[];
}

const parseFolderChanges = (raw: unknown): FolderChanges | null => {
  if (!isRecord(raw) || !isRecord(raw.renamed) || !Object.values(raw.renamed).every((name) => typeof name === "string")) return null;
  const deleted = everyOrNull<string>(raw.deleted, (id) => typeof id === "string");
  return deleted ? { renamed: raw.renamed as Record<string, string>, deleted } : null;
};

export interface ProjectNoteShare {
  noteId: string;
  projectId: string;
  /** 만들 때 고른 프로젝트 폴더. 개인 노트 폴더와 따로 둬서 개인 노트 화면에 영향을 주지 않는다 */
  folderId?: string;
}

const isShare = (value: unknown) =>
  isRecord(value) && typeof value.noteId === "string" && typeof value.projectId === "string" && (value.folderId === undefined || typeof value.folderId === "string");

/** 시드: 프로젝트 p1에 김서연(u1)의 프로젝트 노트 3건을 공유 */
const seed = (): ProjectNoteShare[] => ["nt-project-1", "nt-project-2", "nt-project-3"].map((noteId) => ({ noteId, projectId: "p1" }));

export const projectNoteShares = (context: DemoContext) =>
  storedData<ProjectNoteShare[]>(context.storage, DEMO_PROJECT_NOTE_STORAGE_KEY, (raw) => everyOrNull<ProjectNoteShare>(raw, isShare), seed);

const noteFeatureOn = (project: Project) => effectiveFeatures(project).includes("note");

interface ProjectFolder {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  defaultFolder: boolean;
}

const defaultProjectFolders = (project: Project): ProjectFolder[] => {
  const rootId = `nf-project-${project.id}`;
  return [
    { id: rootId, parentId: null, name: project.name, sortOrder: 0, defaultFolder: true },
    { id: `${rootId}-worklog`, parentId: rootId, name: "업무일지", sortOrder: 0, defaultFolder: true },
    { id: `${rootId}-meeting`, parentId: rootId, name: "회의록", sortOrder: 1, defaultFolder: true },
    { id: `${rootId}-weekly`, parentId: rootId, name: "주간보고서", sortOrder: 2, defaultFolder: true },
    { id: `${rootId}-progress`, parentId: rootId, name: "진행보고서", sortOrder: 3, defaultFolder: true },
  ];
};

/**
 * 요청자 권한으로 노트를 찾는다(서버 WbsDraftContextReader처럼 AI 초안 첨부에 쓴다).
 * 내 노트이거나 내가 볼 수 있는 프로젝트에 공유된 노트만 준다. 없거나 볼 수 없으면 null(서버는 둘 다 NOTE_NOT_FOUND)
 */
export const readableDemoNote = function (context: DemoContext, demo: DemoState, noteNumber: number, me: string) {
  const id = fromDemoNumber("note", noteNumber);
  const note = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed))
    .read()
    .notes.find((item) => item.id === id);
  if (!note) return null;
  return note.ownerId === me || canReadSharedNote(context, demo, note.id, me) ? note : null;
};

/** 노트를 공유받은 프로젝트 중 내가 볼 수 있는 곳이 있으면 true(읽기 전용 열람 허용) */
export const canReadSharedNote = function (context: DemoContext, demo: DemoState, noteId: string, me: string): boolean {
  return projectNoteShares(context)
    .read()
    .some((share) => {
      if (share.noteId !== noteId) return false;
      const project = demo.projects.find((item) => item.id === share.projectId);
      return Boolean(project && noteFeatureOn(project) && canSeeDemoProject(context, demo, project, me));
    });
};

// 개인 폴더 ID를 바꾸지 않고 기존 공유의 프로젝트 내부 위치만 변경한다.
export const moveSharedNote = (context: DemoContext, demo: DemoState, me: string, noteId: string, folderNumber: number) => {
  const store = projectNoteShares(context);
  const rows = store.read();
  const folderId = fromDemoNumber("noteFolder", folderNumber);
  if (!folderId) return false;
  const changes = storedData<FolderChanges>(context.storage, DEMO_PROJECT_NOTE_FOLDER_STORAGE_KEY, parseFolderChanges, () => ({ renamed: {}, deleted: [] })).read();
  if (changes.deleted.includes(folderId)) return false;
  const row = rows.find((share) => {
    if (share.noteId !== noteId) return false;
    const project = demo.projects.find((p) => p.id === share.projectId);
    return project && noteFeatureOn(project) && canSeeDemoProject(context, demo, project, me) && demoMemberRoles(project, me).length > 0
      && defaultProjectFolders(project).some((folder) => folder.id === folderId && folder.parentId !== null);
  });
  return !!row && store.write(rows.map((x) => x === row ? { ...x, folderId } : x));
};

export const createProjectNoteHandler = function (context: DemoContext): DemoHandler {
  const notesStore = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));
  const shares = projectNoteShares(context);
  const folderChanges = storedData<FolderChanges>(context.storage, DEMO_PROJECT_NOTE_FOLDER_STORAGE_KEY, parseFolderChanges, () => ({ renamed: {}, deleted: [] }));

  /** 기본 폴더에 저장한 이름 변경·삭제를 반영한 현재 폴더 */
  const currentFolders = (project: Project): ProjectFolder[] => {
    const changes = folderChanges.read();
    return defaultProjectFolders(project)
      .filter((folder) => !changes.deleted.includes(folder.id))
      .map((folder) => ({ ...folder, name: changes.renamed[folder.id] ?? folder.name }));
  };
  const folderDto = (folder: ProjectFolder) => ({
    ...folder,
    id: toDemoNumber("noteFolder", folder.id),
    parentId: folder.parentId ? toDemoNumber("noteFolder", folder.parentId) : null,
  });
  /** 공유 노트가 보이는 폴더. 고른 폴더가 없거나 지워졌으면 첫 하위 폴더에 보인다 */
  const shownFolderOf = (folders: ProjectFolder[], folderId: string) =>
    (folders.find((folder) => folder.id === folderId && folder.parentId !== null) ?? folders.find((folder) => folder.parentId !== null))?.id ?? null;

  const folderNumberOf = (id: string | null) => (id ? toDemoNumber("noteFolder", id) : null);

  /** 이 프로젝트에 공유한 노트 ID → 만들 때 고른 프로젝트 폴더 */
  const projectShares = (project: Project) =>
    new Map(shares.read().filter((share) => share.projectId === project.id).map((share) => [share.noteId, share.folderId] as const));

  const editFolder = (me: string, demo: DemoState, project: Project, method: string, rawFolderId: string, body: Record<string, unknown> | null): DemoResult => {
    if (method !== "PATCH" && method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
    const allowed = demoActionGate(context, { state: demo, project, me }, "NOTE_EDIT");
    if (allowed.pass === false) return allowed.result;
    const folderNumber = parsePositiveInt(rawFolderId);
    const folderId = folderNumber === null ? null : fromDemoNumber("noteFolder", folderNumber);
    const folders = currentFolders(project);
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) return fail(404, DEMO_TEXT.noteFolderNotFound, "NOTE_FOLDER_NOT_FOUND");
    const changes = folderChanges.read();
    if (method === "PATCH") {
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      if (!name || name.length > FOLDER_NAME_MAX) return fail(400, DEMO_TEXT.noteFolderNameRequired, "NOTE_FOLDER_NAME_REQUIRED");
      if (name === folder.name) return ok(folderDto(folder));
      if (!folderChanges.write({ ...changes, renamed: { ...changes.renamed, [folder.id]: name } })) return fail(500, DEMO_TEXT.storageFailed);
      return ok(folderDto({ ...folder, name }));
    }
    if (folder.parentId === null) return fail(409, DEMO_TEXT.projectNoteRootFolderDelete, "PROJECT_NOTE_ROOT_FOLDER_DELETE_FORBIDDEN");
    const shared = projectShares(project);
    const hasChild = folders.some((item) => item.parentId === folder.id);
    const hasNote = notesStore.read().notes.some((note) => shared.has(note.id) && shownFolderOf(folders, shared.get(note.id) ?? note.folderId ?? "") === folder.id);
    if (hasChild || hasNote) return fail(409, DEMO_TEXT.noteFolderNotEmpty, "NOTE_FOLDER_NOT_EMPTY");
    if (!folderChanges.write({ ...changes, deleted: [...changes.deleted, folder.id] })) return fail(500, DEMO_TEXT.storageFailed);
    return ok(null);
  };

  const route = (me: string, demo: DemoState, method: string, rawProjectId: string, body: Record<string, unknown> | null, foldersOnly = false): DemoResult => {
    const number = parsePositiveInt(rawProjectId);
    const projectId = number === null ? null : fromDemoNumber("project", number);
    const project = demo.projects.find((item) => item.id === projectId);
    if (!project || !canSeeDemoProject(context, demo, project, me)) return fail(404, DEMO_TEXT.projectNoteProjectNotFound);
    // BE requireNotesEnabled: 노트 기능이 꺼진 프로젝트도 404 PROJECT_NOT_FOUND
    if (!noteFeatureOn(project)) return fail(404, DEMO_TEXT.projectNoteProjectNotFound, "PROJECT_NOT_FOUND");
    const projectFolders = currentFolders(project);
    if (foldersOnly) {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      return ok(projectFolders.map(folderDto));
    }
    const state = notesStore.read();
    if (method === "GET") {
      const shared = projectShares(project);
      const list = state.notes
        .filter((note) => shared.has(note.id))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((note) => ({
          id: toDemoNumber("note", note.id),
          folderId: folderNumberOf(shownFolderOf(projectFolders, shared.get(note.id) ?? note.folderId ?? "")),
          title: note.title,
          updatedAt: note.updatedAt,
          authorUserId: toDemoNumber("user", note.ownerId),
          authorName: demo.users.find((user) => user.id === note.ownerId)?.name ?? null,
          tags: note.tags,
        }));
      return ok(list);
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    if (demoMemberRoles(project, me).length === 0) return fail(403, DEMO_TEXT.projectNoteForbidden);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > NOTE_TITLE_MAX) return fail(400, DEMO_TEXT.noteTitleRequired);
    const rawContent = body?.content;
    if (rawContent !== undefined && rawContent !== null && (typeof rawContent !== "string" || rawContent.length > CONTENT_MAX)) {
      return fail(400, DEMO_TEXT.noteContentTooLong);
    }
    const content = typeof rawContent === "string" ? rawContent : "";
    // BE CreateNoteRequest.tag(NoteTag): 없으면 태그 없이, 모르는 값은 400
    const rawTag = body?.tag;
    if (rawTag !== undefined && rawTag !== null && !isNoteTag(rawTag)) return fail(400, DEMO_TEXT.invalidRequest);
    const folderNumber = typeof body?.folderId === "number" ? parsePositiveInt(String(body.folderId)) : null;
    const requestedFolderId = folderNumber === null ? null : fromDemoNumber("noteFolder", folderNumber);
    const targetProjectFolder = requestedFolderId ? projectFolders.find((folder) => folder.id === requestedFolderId && folder.parentId !== null) : null;
    if (folderNumber !== null && !targetProjectFolder) return fail(404, DEMO_TEXT.noteFolderNotFound);
    const inbox = `nf-inbox-${me}`;
    const withInbox = targetProjectFolder || state.folders.some((folder) => folder.id === inbox)
      ? state
      : { ...state, folders: [...state.folders, { id: inbox, ownerId: me, name: DEMO_TEXT.noteInbox, parentId: null, order: 0 }] };
    const id = `nt-${newRequestId()}`;
    const now = context.now().toISOString();
    const added = addNote(withInbox, { id, ownerId: me, folderId: targetProjectFolder?.id ?? inbox, now, title, markdown: content });
    const next = isNoteTag(rawTag) ? updateNote(added, me, id, { tags: [rawTag] }, now) : added;
    if (!notesStore.write(next)) return fail(500, DEMO_TEXT.storageFailed);
    if (!shares.write([...shares.read(), { noteId: id, projectId: project.id, ...(targetProjectFolder ? { folderId: targetProjectFolder.id } : {}) }])) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toDemoNumber("note", id));
  };

  return ({ method, url, body }) => {
    const folderMatch = /^\/projects\/([^/]+)\/note-folders$/.exec(url.pathname);
    const noteMatch = /^\/projects\/([^/]+)\/project-notes$/.exec(url.pathname);
    const oneFolderMatch = /^\/projects\/([^/]+)\/note-folders\/([^/]+)$/.exec(url.pathname);
    const match = folderMatch ?? noteMatch ?? oneFolderMatch;
    if (!match) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const demo = bridge.read();
    if (oneFolderMatch) {
      // BE requireProjectNoteFolderEditor: 볼 수 없는 프로젝트와 노트 기능 꺼짐은 모두 404 PROJECT_NOT_FOUND
      const number = parsePositiveInt(oneFolderMatch[1]);
      const project = number === null ? undefined : demo.projects.find((item) => item.id === fromDemoNumber("project", number));
      if (!project || !canSeeDemoProject(context, demo, project, demo.currentUserId) || !noteFeatureOn(project)) {
        return fail(404, DEMO_TEXT.projectNoteProjectNotFound, "PROJECT_NOT_FOUND");
      }
      return editFolder(demo.currentUserId, demo, project, method, oneFolderMatch[2], body);
    }
    return route(demo.currentUserId, demo, method, match[1], body, Boolean(folderMatch));
  };
};
