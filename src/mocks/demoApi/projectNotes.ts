import type { NotesState } from "@/features/note/types";
import { addNote, NOTE_TITLE_MAX, parseNotesState } from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { newRequestId } from "@/features/mywork/utils/todoRules";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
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
 * - POST /projects/{projectId}/notes {title, content}: 서버와 같다. 만든 사람의 수신함에 개인 노트를 만들고 프로젝트에 읽기 공유한다.
 *   응답은 새 노트 ID(숫자). 프로젝트 멤버이고 노트 기능이 켜져 있어야 한다(아니면 403, 볼 수 없는 프로젝트는 404).
 * - GET /projects/{projectId}/notes: 데모 확장. 서버에는 아직 목록 API가 없어(백엔드에 요청 예정) api 모드 화면은 쓰지 않는다.
 *   볼 수 있는 프로젝트의 공유 노트 요약(최근 수정순)을 준다.
 * 공유한 노트는 다른 멤버가 GET /me/notes/{id}로 읽을 수 있고(readOnly), 고치기·지우기는 작성자만 한다.
 */

export const DEMO_PROJECT_NOTE_STORAGE_KEY = "coreviaai-demo-api-project-notes-v1";
const CONTENT_MAX = 50_000;

export interface ProjectNoteShare {
  noteId: string;
  projectId: string;
}

const isShare = (value: unknown) => isRecord(value) && typeof value.noteId === "string" && typeof value.projectId === "string";

/** 시드: 프로젝트 p1에 김서연(u1)의 프로젝트 노트 3건을 공유 */
const seed = (): ProjectNoteShare[] => ["nt-project-1", "nt-project-2", "nt-project-3"].map((noteId) => ({ noteId, projectId: "p1" }));

export const projectNoteShares = (context: DemoContext) =>
  storedData<ProjectNoteShare[]>(context.storage, DEMO_PROJECT_NOTE_STORAGE_KEY, (raw) => everyOrNull<ProjectNoteShare>(raw, isShare), seed);

const noteFeatureOn = (project: Project) => effectiveFeatures(project).includes("note");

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

export const createProjectNoteHandler = function (context: DemoContext): DemoHandler {
  const notesStore = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));
  const shares = projectNoteShares(context);

  const route = (me: string, demo: DemoState, method: string, rawProjectId: string, body: Record<string, unknown> | null): DemoResult => {
    const number = parsePositiveInt(rawProjectId);
    const projectId = number === null ? null : fromDemoNumber("project", number);
    const project = demo.projects.find((item) => item.id === projectId);
    if (!project || !canSeeDemoProject(context, demo, project, me)) return fail(404, DEMO_TEXT.projectNoteProjectNotFound);
    if (!noteFeatureOn(project)) return fail(403, DEMO_TEXT.projectNoteForbidden);
    const state = notesStore.read();
    if (method === "GET") {
      const ids = new Set(shares.read().filter((share) => share.projectId === project.id).map((share) => share.noteId));
      const list = state.notes
        .filter((note) => ids.has(note.id))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((note) => ({
          id: toDemoNumber("note", note.id),
          title: note.title,
          updatedAt: note.updatedAt,
          authorUserId: toDemoNumber("user", note.ownerId),
          authorName: demo.users.find((user) => user.id === note.ownerId)?.name ?? null,
        }));
      return ok(list);
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    if (demoMemberRoles(project, me).length === 0) return fail(403, DEMO_TEXT.projectNoteForbidden);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > NOTE_TITLE_MAX) return fail(400, DEMO_TEXT.noteTitleRequired);
    const content = body?.content === undefined || body?.content === null ? "" : body.content;
    if (typeof content !== "string" || content.length > CONTENT_MAX) return fail(400, DEMO_TEXT.noteContentTooLong);
    // 서버처럼 만든 사람의 수신함에 둔다. 수신함이 아직 없으면 개인 노트 API가 처음 목록을 읽을 때 만든다
    const inbox = `nf-inbox-${me}`;
    const withInbox = state.folders.some((folder) => folder.id === inbox)
      ? state
      : { ...state, folders: [...state.folders, { id: inbox, ownerId: me, name: DEMO_TEXT.noteInbox, parentId: null, order: 0 }] };
    const id = `nt-${newRequestId()}`;
    const now = context.now().toISOString();
    const next = addNote(withInbox, { id, ownerId: me, folderId: inbox, now, title, markdown: content });
    if (!notesStore.write(next)) return fail(500, DEMO_TEXT.storageFailed);
    if (!shares.write([...shares.read(), { noteId: id, projectId: project.id }])) return fail(500, DEMO_TEXT.storageFailed);
    return ok(toDemoNumber("note", id));
  };

  return ({ method, url, body }) => {
    const match = /^\/projects\/([^/]+)\/notes$/.exec(url.pathname);
    if (!match) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const demo = bridge.read();
    return route(demo.currentUserId, demo, method, match[1], body);
  };
};
