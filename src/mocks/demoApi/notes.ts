import type { DropPosition, Note, NoteFolder, NoteLink, NoteRelationLink, NotesState, TreeItemRef } from "@/features/note/types";
import {
  addFolder,
  addNote,
  folderWithDescendants,
  isNoteTag,
  moveFolder,
  moveNote,
  normalizeTags,
  NOTE_TITLE_MAX,
  parseNotesState,
  renameFolder,
  reorderItem,
  shiftItem,
  updateNote,
} from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { canReadSharedNote, moveSharedNote } from "@/mocks/demoApi/projectNotes";
import { descendingPage, fail, isRecord, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { noteSeed } from "@/mocks/notes";
import { fromDemoNumber, toDemoNumber, type DemoIdKind } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState } from "@/types";

/**
 * 데모 개인 노트 API — 서버 /api/me/note-folders, /api/me/notes, /api/me/notes/{id}/links와 같은 경로·본문·오류로 답한다.
 * 데이터는 예전 데모 노트 저장값(NOTES_STORAGE_KEY, NotesState)을 그대로 쓰고, 문자열 ID를 숫자 ID로 바꿔 내보낸다.
 * 서버 규칙: 본인 것만(남의 것은 404), 기본 폴더(수신함)는 지우거나 옮길 수 없음, 빈 폴더만 삭제, 폴더를 정하지 않은 노트는 수신함.
 *
 * 데모 확장(서버 API에 없다. api 모드 화면은 쓰지 않는다):
 * - 노트 응답의 tags·sortOrder, PATCH의 tags
 * - 노트 ↔ 노트 연결(targetType NOTE)
 * - 끌어서 순서 바꾸기: POST /me/note-tree/reorder, POST /me/note-tree/shift
 * - 프로젝트에 공유된 남의 노트는 GET /me/notes/{id}로 읽기 전용(readOnly: true, folderId: null)으로 준다
 */

const FOLDER_NAME_MAX = 100;
const CONTENT_MAX = 50_000;
const LINK_KINDS: Record<string, NoteRelationLink["kind"]> = { TASK: "task", PERSONAL_EVENT: "schedule", MILESTONE: "milestone", NOTE: "note" };
const LINK_TARGETS: Record<NoteRelationLink["kind"], string> = { task: "TASK", schedule: "PERSONAL_EVENT", milestone: "MILESTONE", note: "NOTE" };
const ID_KIND: Record<NoteRelationLink["kind"], DemoIdKind> = { task: "task", schedule: "schedule", milestone: "milestone", note: "note" };
const POSITIONS: readonly DropPosition[] = ["before", "after", "inside"];

/** 사람마다 하나인 기본 폴더(수신함)의 저장 ID */
export const inboxIdOf = (ownerId: string) => `nf-inbox-${ownerId}`;

const folderNumber = (id: string) => toDemoNumber("noteFolder", id);
const noteNumber = (id: string) => toDemoNumber("note", id);
const linkNumber = (noteId: string, link: NoteLink) => toDemoNumber("noteLink", `${noteId}:${link.kind}:${link.id}`);

export const createNoteHandler = function (context: DemoContext): DemoHandler {
  const store = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));
  const nowIso = () => context.now().toISOString();

  /** 저장하고 성공 결과를 돌려준다. 저장하지 못하면 500 */
  const save = (state: NotesState, success: DemoResult) => (store.write(state) ? success : fail(500, DEMO_TEXT.storageFailed));

  /** 기본 폴더가 없으면 만들고(서버도 목록·생성 때 만든다), 폴더 없는 내 노트(예전 데모 저장값)는 기본 폴더에 넣는다 */
  const withInbox = function (state: NotesState, me: string): NotesState {
    const inbox = inboxIdOf(me);
    const folders = state.folders.some((folder) => folder.id === inbox) ? state.folders : [...state.folders, { id: inbox, ownerId: me, name: DEMO_TEXT.noteInbox, parentId: null, order: 0 }];
    const homeless = state.notes.some((note) => note.ownerId === me && note.folderId === null);
    if (folders === state.folders && !homeless) return state;
    return { folders, notes: homeless ? state.notes.map((note) => (note.ownerId === me && note.folderId === null ? { ...note, folderId: inbox } : note)) : state.notes };
  };

  const folderDto = (folder: NoteFolder, me: string) => ({
    id: folderNumber(folder.id),
    parentId: folder.parentId === null ? null : folderNumber(folder.parentId),
    name: folder.name,
    sortOrder: folder.order,
    defaultFolder: folder.id === inboxIdOf(me),
  });
  const summaryDto = (note: Note) => ({
    id: noteNumber(note.id),
    folderId: note.folderId === null ? null : folderNumber(note.folderId),
    title: note.title,
    updatedAt: note.updatedAt,
    tags: note.tags,
    sortOrder: note.order,
  });
  const noteDto = (note: Note) => ({ ...summaryDto(note), content: note.markdown, createdAt: note.createdAt, readOnly: false });
  const linkDto = (note: Note, link: NoteLink) => ({
    id: linkNumber(note.id, link),
    targetType: link.kind === "knowledge" ? "KNOWLEDGE" : LINK_TARGETS[link.kind],
    targetId: link.kind === "knowledge" ? Number(link.id) : toDemoNumber(ID_KIND[link.kind], link.id),
    createdAt: link.createdAt ?? note.updatedAt,
    sourceTitle: link.sourceTitle ?? null,
    sourceVersionId: link.sourceVersionId ? Number(link.sourceVersionId) : null,
    sourceVersionNo: link.sourceVersionNo ?? null,
  });

  const myFolder = (state: NotesState, me: string, raw: string | number | null | undefined) => {
    const number = typeof raw === "number" ? raw : parsePositiveInt(raw ?? null);
    const id = number === null ? null : fromDemoNumber("noteFolder", number);
    return state.folders.find((folder) => folder.id === id && folder.ownerId === me) ?? null;
  };
  const myNote = (state: NotesState, me: string, raw: string) => {
    const number = parsePositiveInt(raw);
    const id = number === null ? null : fromDemoNumber("note", number);
    return state.notes.find((note) => note.id === id && note.ownerId === me) ?? null;
  };

  /** 연결 대상이 있고 내가 볼 수 있는지(서버: 없거나 볼 수 없으면 같은 404) */
  const linkable = (demo: DemoState, state: NotesState, me: string, link: NoteLink, noteId: string) => {
    if (link.kind === "schedule") return demo.schedules.some((schedule) => schedule.id === link.id && schedule.userId === me);
    if (link.kind === "note") return link.id !== noteId && state.notes.some((note) => note.id === link.id && note.ownerId === me);
    const project =
      link.kind === "task"
        ? demo.projects.find((item) => item.id === demo.tasks.find((task) => task.id === link.id)?.projectId)
        : demo.projects.find((item) => item.milestones.some((milestone) => milestone.id === link.id));
    return Boolean(project && canSeeDemoProject(context, demo, project, me));
  };

  const parseRef = (raw: unknown): TreeItemRef | null => {
    if (!isRecord(raw) || (raw.kind !== "folder" && raw.kind !== "note") || typeof raw.id !== "number") return null;
    const id = fromDemoNumber(raw.kind === "folder" ? "noteFolder" : "note", raw.id);
    return id ? { kind: raw.kind, id } : null;
  };

  /* ----- 폴더 ----- */
  const folders = (me: string, method: string, body: Record<string, unknown> | null): DemoResult => {
    const state = withInbox(store.read(), me);
    if (method === "GET") {
      const mine = state.folders.filter((folder) => folder.ownerId === me).sort((a, b) => a.order - b.order || folderNumber(a.id) - folderNumber(b.id));
      return save(state, ok(mine.map((folder) => folderDto(folder, me))));
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > FOLDER_NAME_MAX) return fail(400, DEMO_TEXT.noteFolderNameRequired);
    const parent = body?.parentId === null || body?.parentId === undefined ? null : myFolder(state, me, body.parentId as number);
    if (body?.parentId !== null && body?.parentId !== undefined && !parent) return fail(404, DEMO_TEXT.noteFolderNotFound);
    const id = `nf-${newRequestId()}`;
    const next = addFolder(state, { id, ownerId: me, parentId: parent?.id ?? null, name });
    const created = next.folders.find((folder) => folder.id === id);
    return created ? save(next, ok(folderDto(created, me))) : fail(400, DEMO_TEXT.noteFolderNameRequired);
  };

  const folderRoute = (me: string, method: string, rawId: string, action: string | undefined, body: Record<string, unknown> | null): DemoResult => {
    const state = withInbox(store.read(), me);
    const folder = myFolder(state, me, rawId);
    if (!folder) return fail(404, DEMO_TEXT.noteFolderNotFound);
    const isInbox = folder.id === inboxIdOf(me);
    if (action === "move") {
      if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
      if (isInbox) return fail(409, DEMO_TEXT.noteFolderDefaultMove);
      const parentRaw = body?.parentId;
      const parent = parentRaw === null || parentRaw === undefined ? null : myFolder(state, me, parentRaw as number);
      if (parentRaw !== null && parentRaw !== undefined && !parent) return fail(404, DEMO_TEXT.noteFolderNotFound);
      if (parent && folderWithDescendants(state.folders, folder.id).has(parent.id)) return fail(400, DEMO_TEXT.noteFolderCycle);
      const next = moveFolder(state, me, folder.id, parent?.id ?? null);
      return save(next, ok(folderDto(next.folders.find((item) => item.id === folder.id) ?? folder, me)));
    }
    if (action !== undefined) return fail(404, DEMO_TEXT.notFound);
    if (method === "PATCH") {
      const name = typeof body?.name === "string" ? body.name.trim() : "";
      if (!name || name.length > FOLDER_NAME_MAX) return fail(400, DEMO_TEXT.noteFolderNameRequired);
      const next = renameFolder(state, me, folder.id, name);
      return save(next, ok(folderDto(next.folders.find((item) => item.id === folder.id) ?? folder, me)));
    }
    if (method === "DELETE") {
      if (isInbox) return fail(409, DEMO_TEXT.noteFolderDefaultDelete);
      const hasChildren = state.folders.some((item) => item.parentId === folder.id) || state.notes.some((note) => note.folderId === folder.id);
      if (hasChildren) return fail(409, DEMO_TEXT.noteFolderNotEmpty);
      return save({ ...state, folders: state.folders.filter((item) => item.id !== folder.id) }, ok(null));
    }
    return fail(404, DEMO_TEXT.notFound);
  };

  /* ----- 노트 ----- */
  const titleOf = (raw: unknown): string | null | undefined => {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== "string") return null;
    const title = raw.trim();
    return title && title.length <= NOTE_TITLE_MAX ? title : null;
  };
  const contentOf = (raw: unknown): string | null | undefined => {
    if (raw === undefined || raw === null) return undefined;
    return typeof raw === "string" && raw.length <= CONTENT_MAX ? raw : null;
  };
  /** 태그 목록: 고정 태그(WORKLOG·MEETING·WEEKLY_REPORT·PROGRESS_REPORT) 한 종류만 받는다(명세 11). 다른 값이나 두 종류 이상이면 400 */
  const tagsOf = (raw: unknown): string[] | null | undefined => {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw) || !raw.every(isNoteTag)) return null;
    const tags = normalizeTags(raw);
    return tags.length > 1 ? null : tags;
  };

  const notes = (me: string, method: string, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult => {
    const state = withInbox(store.read(), me);
    if (method === "GET") {
      // 서버 NoteService.listNotes와 같다: tag가 있으면 그 태그 노트만(폴더 조건은 보지 않음), 모르는 태그는 400.
      // 빈 값(tag=)은 Spring이 null로 바꾸므로 조건 없음으로 본다
      const tag = query.get("tag") || null;
      if (tag !== null && !isNoteTag(tag)) return fail(400, DEMO_TEXT.invalidRequest);
      const folderRaw = tag === null ? query.get("folderId") : null;
      const folder = folderRaw === null ? null : myFolder(state, me, folderRaw);
      if (folderRaw !== null && !folder) return fail(404, DEMO_TEXT.noteFolderNotFound);
      const mine = state.notes.filter((note) => note.ownerId === me && (tag === null ? !folder || note.folderId === folder.id : note.tags.includes(tag)));
      const pageResult = descendingPage(mine.map((note) => ({ ...summaryDto(note), id: noteNumber(note.id) })), query);
      return pageResult ? ok(pageResult) : fail(400, DEMO_TEXT.invalidRequest);
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const title = titleOf(body?.title);
    if (!title) return fail(400, DEMO_TEXT.noteTitleRequired);
    const content = contentOf(body?.content);
    if (content === null) return fail(400, DEMO_TEXT.noteContentTooLong);
    const folderRaw = body?.folderId;
    const folder = folderRaw === null || folderRaw === undefined ? state.folders.find((item) => item.id === inboxIdOf(me)) : myFolder(state, me, folderRaw as number);
    if (!folder) return fail(404, DEMO_TEXT.noteFolderNotFound);
    const id = `nt-${newRequestId()}`;
    const tags = tagsOf(body?.tags);
    if (tags === null) return fail(400, DEMO_TEXT.invalidRequest);
    const now = nowIso();
    const added = addNote(state, { id, ownerId: me, folderId: folder.id, now, title, markdown: content ?? "" });
    const next = tags?.length ? updateNote(added, me, id, { tags }, now) : added;
    const created = next.notes.find((note) => note.id === id);
    return created ? save(next, ok(noteDto(created))) : fail(500, DEMO_TEXT.storageFailed);
  };

  /** 남의 노트라도 내가 볼 수 있는 프로젝트에 공유됐으면 읽기 전용으로 준다(서버 공유 노트 열람) */
  const sharedNote = (state: NotesState, me: string, raw: string): DemoResult => {
    const bridge = demoStoreBridge();
    const number = parsePositiveInt(raw);
    const id = number === null ? null : fromDemoNumber("note", number);
    const note = state.notes.find((item) => item.id === id);
    if (!bridge || !note || !canReadSharedNote(context, bridge.read(), note.id, me)) return fail(404, DEMO_TEXT.noteNotFound);
    return ok({ ...noteDto(note), folderId: null, readOnly: true });
  };

  const noteRoute = (me: string, method: string, rawId: string, body: Record<string, unknown> | null): DemoResult => {
    const state = withInbox(store.read(), me);
    const note = myNote(state, me, rawId);
    if (!note) return method === "GET" ? sharedNote(state, me, rawId) : fail(404, DEMO_TEXT.noteNotFound);
    if (method === "GET") return ok(noteDto(note));
    if (method === "DELETE") return save({ ...state, notes: state.notes.filter((item) => item.id !== note.id) }, ok(null));
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const title = titleOf(body?.title);
    if (title === null) return fail(400, DEMO_TEXT.noteTitleRequired);
    const content = contentOf(body?.content);
    if (content === null) return fail(400, DEMO_TEXT.noteContentTooLong);
    const tags = tagsOf(body?.tags);
    if (tags === null) return fail(400, DEMO_TEXT.invalidRequest);
    const folderRaw = body?.folderId;
    const folder = folderRaw === null || folderRaw === undefined ? null : myFolder(state, me, folderRaw as number);
    if (folderRaw != null && !folder) {
      const bridge = demoStoreBridge();
      if (typeof folderRaw !== "number" || !bridge || title !== undefined || content !== undefined || tags !== undefined ||
          !moveSharedNote(context, bridge.read(), me, note.id, folderRaw)) return fail(404, DEMO_TEXT.noteFolderNotFound);
      return ok(noteDto(note));
    }
    const now = nowIso();
    let next = updateNote(state, me, note.id, { ...(title === undefined ? {} : { title }), ...(content === undefined ? {} : { markdown: content }), ...(tags === undefined ? {} : { tags }) }, now);
    if (folder) next = moveNote(next, me, note.id, folder.id, now);
    return save(next, ok(noteDto(next.notes.find((item) => item.id === note.id) ?? note)));
  };

  /* ----- 연결 ----- */
  const linkRoute = (me: string, method: string, rawNoteId: string, rawLinkId: string | undefined, body: Record<string, unknown> | null): DemoResult => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = withInbox(store.read(), me);
    const note = myNote(state, me, rawNoteId);
    if (!note) return fail(404, DEMO_TEXT.noteNotFound);
    if (rawLinkId === undefined) {
      if (method === "GET") return ok(note.links.map((link) => linkDto(note, link)));
      if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
      const kind = typeof body?.targetType === "string" ? LINK_KINDS[body.targetType] : undefined;
      const targetNumber = typeof body?.targetId === "number" ? body.targetId : null;
      if (!kind || targetNumber === null || !Number.isInteger(targetNumber) || targetNumber < 1) return fail(400, DEMO_TEXT.invalidRequest);
      const targetId = fromDemoNumber(ID_KIND[kind], targetNumber);
      if (targetId && note.links.some((link) => link.kind === kind && link.id === targetId)) return fail(409, DEMO_TEXT.noteLinkDuplicated);
      const link: NoteLink = { kind, id: targetId ?? "" };
      if (!targetId || !linkable(bridge.read(), state, me, link, note.id)) return fail(404, DEMO_TEXT.noteLinkTargetNotFound);
      const next = updateNote(state, me, note.id, { links: [...note.links, link] }, note.updatedAt);
      return save(next, ok(linkDto(note, link)));
    }
    if (method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
    const linkId = parsePositiveInt(rawLinkId);
    const found = note.links.find((link) => linkNumber(note.id, link) === linkId);
    if (!found) return fail(404, DEMO_TEXT.noteLinkNotFound);
    const next = updateNote(state, me, note.id, { links: note.links.filter((link) => link !== found) }, note.updatedAt);
    return save(next, ok(null));
  };

  /* ----- 데모 확장: 순서 ----- */
  const treeRoute = (me: string, action: string, body: Record<string, unknown> | null): DemoResult => {
    const state = withInbox(store.read(), me);
    if (action === "reorder") {
      const dragged = parseRef(body?.dragged);
      const target = parseRef(body?.target);
      const position = POSITIONS.find((item) => item === body?.position);
      if (!dragged || !target || !position) return fail(400, DEMO_TEXT.invalidRequest);
      return save(reorderItem(state, me, dragged, target, position), ok(null));
    }
    const item = parseRef(body?.item);
    const direction = body?.direction === -1 || body?.direction === 1 ? body.direction : null;
    if (!item || direction === null) return fail(400, DEMO_TEXT.invalidRequest);
    return save(shiftItem(state, me, item, direction), ok(null));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (!path.startsWith("/me/note")) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const me = bridge.read().currentUserId;
    if (path === "/me/note-folders") return folders(me, method, body);
    const folder = /^\/me\/note-folders\/([^/]+)(?:\/(move))?$/.exec(path);
    if (folder) return folderRoute(me, method, folder[1], folder[2], body);
    if (path === "/me/notes") return notes(me, method, url.searchParams, body);
    const link = /^\/me\/notes\/([^/]+)\/links(?:\/([^/]+))?$/.exec(path);
    if (link) return linkRoute(me, method, link[1], link[2], body);
    const note = /^\/me\/notes\/([^/]+)$/.exec(path);
    if (note) return noteRoute(me, method, note[1], body);
    const tree = /^\/me\/note-tree\/(reorder|shift)$/.exec(path);
    if (tree && method === "POST") return treeRoute(me, tree[1], body);
    return fail(404, DEMO_TEXT.notFound);
  };
};
