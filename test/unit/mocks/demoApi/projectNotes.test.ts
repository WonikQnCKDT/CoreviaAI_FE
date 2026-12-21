import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as noteApi from "@/features/note/api/noteApi";
import * as projectNoteApi from "@/features/note/api/projectNoteApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 프로젝트 노트 API. 만들기는 서버와 같고(만든 사람의 수신함 + 프로젝트 공유, 응답은 새 노트 ID),
 * 목록은 서버 GET /projects/{id}/project-notes와 같다. 시드: p1에 u1의 프로젝트 노트 3건 공유, u2는 p1 멤버, p3은 멤버 전용(u4는 멤버 아님).
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;

const failureOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; message?: string }));
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error("요청 실패");
  return result.data;
};
const asUser = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const projectNo = (id: string) => toDemoNumber("project", id);
/** 작성자 이름(데모 확장 필드)까지 보려고 데모 API를 바로 부른다 */
const fetchProjectNotes = async (projectId: number): Promise<ApiResult<{ id: string; title: string; updatedAt: string; authorName: string | null }[]>> => {
  const result = await apiRequest<{ id: number; title: string; updatedAt: string; authorName: string | null }[]>({ path: `/projects/${projectId}/project-notes` });
  if (result.ok === false) return result;
  return { ok: true, data: result.data.map((item) => ({ ...item, id: String(item.id) })) };
};
const createProjectNote = async (projectId: number, title: string): Promise<ApiResult<string>> => {
  const result = await apiRequest<number>({ method: "POST", path: `/projects/${projectId}/project-notes`, body: { title, content: "" } });
  if (result.ok === false) return result;
  return { ok: true, data: String(result.data) };
};

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-06T01:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});

afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("프로젝트 노트", () => {
  it("프로젝트 루트 바로 아래 진행보고서 폴더가 한 번만 표시된다", async () => {
    const path = "/projects/" + projectNo("p1") + "/note-folders";
    const read = async () => must(await apiRequest<{ id: number; name: string; parentId: number | null }[]>({ path }));
    const folders = await read();
    const root = folders.find((f) => f.parentId === null);
    expect(root).toBeDefined();
    expect(folders.filter((f) => f.parentId === root?.id).map((f) => f.name)).toEqual(["업무일지", "회의록", "주간보고서", "진행보고서"]);
    expect(await read()).toEqual(folders);
  });

  it("공유된 노트를 최근 수정순으로 주고 작성자 이름을 붙인다", async () => {
    const items = must(await fetchProjectNotes(projectNo("p1")));
    expect(items.map((item) => item.title)).toEqual(expect.arrayContaining(["업무포털 요구사항 정리", "화면 목록과 우선순위", "권한 체계 회의 메모"]));
    expect(items.every((item) => item.authorName === "김서연")).toBe(true);
    expect(items.map((item) => item.updatedAt)).toEqual([...items.map((item) => item.updatedAt)].sort().reverse());
  });

  it("목록에 서버처럼 노트 태그가 들어 있어 회의록 노트를 고를 수 있다", async () => {
    const items = must(await projectNoteApi.fetchProjectNotes(projectNo("p1")));
    expect(items.find((item) => item.title === "권한 체계 회의 메모")?.tags).toEqual(["MEETING"]);
    expect(items.every((item) => Array.isArray(item.tags))).toBe(true);
  });

  it("만들 때 tag를 주면 그 태그 하나를 달고, 모르는 tag(소문자 등)는 400", async () => {
    const folders = must(await projectNoteApi.fetchProjectNoteFolders(projectNo("p1")));
    const meetingFolder = folders.find((folder) => folder.name === "회의록" && folder.parentId !== null);
    expect(meetingFolder).toBeTruthy();
    const id = must(await projectNoteApi.createProjectNote({ projectId: projectNo("p1"), folderId: meetingFolder!.id, title: "새 회의", tag: "MEETING", requestId: "00000000-0000-4000-8000-000000000001" }));
    const items = must(await projectNoteApi.fetchProjectNotes(projectNo("p1")));
    expect(items.find((item) => item.id === id)).toMatchObject({ title: "새 회의", tags: ["MEETING"], folderId: meetingFolder!.id });
    const bad = await apiRequest<number>({ method: "POST", path: `/projects/${projectNo("p1")}/project-notes`, body: { requestId: "00000000-0000-4000-8000-000000000002", folderId: meetingFolder!.id, title: "잘못된 태그", tag: "meeting" } });
    expect(failureOf(bad)).toMatchObject({ status: 400 });
  });

  it("노트 기능이 꺼진 프로젝트는 BE처럼 목록·만들기 모두 404", async () => {
    state = { ...state, projects: state.projects.map((project) => (project.id === "p1" ? { ...project, features: [] } : project)) };
    expect(failureOf(await fetchProjectNotes(projectNo("p1")))).toMatchObject({ status: 404 });
    expect(failureOf(await createProjectNote(projectNo("p1"), "기능 꺼짐"))).toMatchObject({ status: 404 });
  });

  it("만들면 새 노트 ID를 주고, 만든 사람 수신함에 있으며 목록에 나온다", async () => {
    const id = must(await createProjectNote(projectNo("p1"), "새 프로젝트 노트"));
    const note = must(await noteApi.fetchNote({ noteId: id }));
    expect(note.title).toBe("새 프로젝트 노트");
    const folders = must(await noteApi.fetchFolders({}));
    expect(note.folderId).toBe(folders.defaultFolderId);
    expect(must(await fetchProjectNotes(projectNo("p1"))).some((item) => item.id === id)).toBe(true);
  });

  it("다른 멤버는 공유된 노트를 읽기만 하고(고치기 404), 개인 목록에는 나오지 않는다", async () => {
    const id = must(await createProjectNote(projectNo("p1"), "공유 노트"));
    asUser("u2");
    const read = await apiRequest<{ readOnly: boolean; title: string }>({ path: `/me/notes/${id}` });
    expect(read.ok && read.data).toMatchObject({ readOnly: true, title: "공유 노트" });
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { title: "남이 고침" } }))).toMatchObject({ status: 404 });
    expect(must(await noteApi.fetchAllNotes({})).notes.some((note) => note.id === id)).toBe(false);
  });

  it("제목이 비었거나 200자를 넘으면 400", async () => {
    expect(failureOf(await createProjectNote(projectNo("p1"), "  "))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTitleRequired });
    expect(failureOf(await createProjectNote(projectNo("p1"), "가".repeat(201)))).toMatchObject({ status: 400 });
    expect(must(await createProjectNote(projectNo("p1"), "가".repeat(200)))).toMatch(/^\d+$/);
  });

  it("볼 수 없는 프로젝트는 404, 볼 수만 있고 멤버가 아니면 만들기 403", async () => {
    asUser("u4");
    expect(failureOf(await fetchProjectNotes(projectNo("p3")))).toMatchObject({ status: 404, message: DEMO_TEXT.projectNoteProjectNotFound });
    expect(failureOf(await fetchProjectNotes(99_999))).toMatchObject({ status: 404 });
    asUser("u1");
    expect(failureOf(await createProjectNote(projectNo("p4"), "멤버 아님"))).toMatchObject({ status: 403, message: DEMO_TEXT.projectNoteForbidden });
  });
});

describe("프로젝트 폴더별 기본 양식과 관리", () => {
  it("저장한 노트의 유형과 본문을 유지하고 이름 변경, 폴더 이동, 삭제를 반영한다", async () => {
    const project = await import("@/features/note/api/projectNoteApi");
    const templates = await import("@/features/note/api/noteTemplateApi");
    const { folderKind, projectDraft } = await import("@/features/note/utils/projectFolderTemplate");
    const projectId = projectNo("p1");
    const folders = must(await project.fetchProjectNoteFolders(projectId)).filter((f) => f.parentId !== null);
    const system = must(await templates.fetchTemplates({ scope: "SYSTEM" }));
    expect(folders.map(folderKind)).toEqual(["WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"]);
    for (const folder of folders) {
      const kind = folderKind(folder);
      if (!kind) throw new Error("기본 폴더 유형 없음");
      const draft = projectDraft(system, kind, "2026-12-20");
      if (!draft) throw new Error("기본 템플릿 없음");
      expect(draft.content).not.toContain("{{");
      expect(draft.content.trim()).not.toBe("");
      const noteId = must(await project.createProjectNote({ projectId, folderId: folder.id, requestId: "note-" + folder.id, ...draft }));
      const saved = must(await noteApi.fetchNote({ noteId }));
      expect(saved.tags).toEqual([kind]);
      expect(saved.markdown).toBe(draft.content);
      const other = folders.find((f) => f.id !== folder.id);
      if (!other) throw new Error("이동할 위치 없음");
      asUser("u2");
      expect(failureOf(await noteApi.deleteNote({ noteId }))?.status).toBe(404);
      asUser("u1");
      must(await noteApi.updateNote({ noteId, patch: { title: "점검 자료" } }));
      must(await noteApi.updateNote({ noteId, patch: { folderId: String(other.id) } }));
      const list = () => project.fetchProjectNotes(projectId);
      expect(must(await list()).find((n) => n.id === noteId)).toMatchObject({ title: "점검 자료", folderId: other.id });
      must(await noteApi.deleteNote({ noteId }));
      expect(must(await list()).some((n) => n.id === noteId)).toBe(false);
    }
  });
});
