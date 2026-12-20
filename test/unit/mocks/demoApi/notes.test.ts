import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as noteApi from "@/features/note/api/noteApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 노트 API — 서버 노트 API(/me/note-folders, /me/notes, /me/notes/{id}/links)와 같은 규칙인지 화면이 쓰는 API 함수로 확인한다.
 * 데모 저장소는 메모리 연결 고리로 바꿔 끼운다(지금 사용자를 바꿔 본인 것만 보이는지도 확인).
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
const noteNo = (id: string) => String(toDemoNumber("note", id));
const folderNo = (id: string) => String(toDemoNumber("noteFolder", id));
const asUser = (userId: string) => {
  state = { ...state, currentUserId: userId };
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
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-08T03:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});

afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("폴더", () => {
  it("목록을 처음 읽으면 기본 폴더(수신함)를 만들고, 내 폴더만 준다", async () => {
    const { folders, defaultFolderId } = must(await noteApi.fetchFolders());
    expect(folders.find((folder) => folder.id === defaultFolderId)?.name).toBe(DEMO_TEXT.noteInbox);
    expect(folders.map((folder) => folder.name)).not.toContain("내 메모");
    asUser("u2");
    const other = must(await noteApi.fetchFolders());
    expect(other.folders.map((folder) => folder.name)).toContain("내 메모");
    expect(other.defaultFolderId).not.toBe(defaultFolderId);
  });

  it("이름은 비우거나 100자를 넘을 수 없고, 없는(남의) 부모 폴더에는 만들 수 없다", async () => {
    expect(failureOf(await noteApi.createFolder({ requestId: "test-request-id", parentId: null, name: "  " }))?.status).toBe(400);
    expect(failureOf(await noteApi.createFolder({ requestId: "test-request-id", parentId: null, name: "가".repeat(101) }))?.status).toBe(400);
    expect(failureOf(await noteApi.createFolder({ requestId: "test-request-id", parentId: folderNo("nf-u2"), name: "몰래" }))?.status).toBe(404);
    const created = must(await noteApi.createFolder({ requestId: "test-request-id", parentId: folderNo("nf-project"), name: "가".repeat(100) }));
    expect(created.parentId).toBe(folderNo("nf-project"));
  });

  it("기본 폴더는 옮기거나 지울 수 없다(409)", async () => {
    const { defaultFolderId } = must(await noteApi.fetchFolders());
    const inbox = defaultFolderId as string;
    expect(failureOf(await noteApi.deleteFolder({ folderId: inbox }))).toMatchObject({ status: 409, message: DEMO_TEXT.noteFolderDefaultDelete });
    expect(failureOf(await noteApi.moveFolder({ folderId: inbox, parentId: folderNo("nf-project") }))).toMatchObject({ status: 409, message: DEMO_TEXT.noteFolderDefaultMove });
    expect(must(await noteApi.renameFolder({ folderId: inbox, name: "받은 노트" })).name).toBe("받은 노트");
  });

  it("자기 하위 폴더 아래로는 옮길 수 없고(400), 최상위로는 옮긴다", async () => {
    expect(failureOf(await noteApi.moveFolder({ folderId: folderNo("nf-project"), parentId: folderNo("nf-ai") }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteFolderCycle });
    expect(failureOf(await noteApi.moveFolder({ folderId: folderNo("nf-project"), parentId: folderNo("nf-project") }))?.status).toBe(400);
    expect(must(await noteApi.moveFolder({ folderId: folderNo("nf-ai"), parentId: null })).parentId).toBeNull();
  });

  it("하위 폴더나 노트가 있으면 지우지 않고(409), 빈 폴더는 지운다", async () => {
    expect(failureOf(await noteApi.deleteFolder({ folderId: folderNo("nf-project") }))).toMatchObject({ status: 409, message: DEMO_TEXT.noteFolderNotEmpty });
    const empty = must(await noteApi.createFolder({ requestId: "test-request-id", parentId: null, name: "빈 폴더" }));
    must(await noteApi.deleteFolder({ folderId: empty.id }));
    expect(must(await noteApi.fetchFolders()).folders.some((folder) => folder.id === empty.id)).toBe(false);
  });

  it("다른 사람 폴더는 없는 폴더처럼 404", async () => {
    expect(failureOf(await noteApi.renameFolder({ folderId: folderNo("nf-u2"), name: "x" }))?.status).toBe(404);
    expect(failureOf(await noteApi.deleteFolder({ folderId: folderNo("nf-u2") }))?.status).toBe(404);
    expect(failureOf(await noteApi.deleteFolder({ folderId: "abc" }))?.status).toBe(404);
  });
});

describe("노트", () => {
  it("목록은 본문 없이 내 노트만, 폴더 없던 노트는 수신함에 넣어 준다", async () => {
    const { defaultFolderId } = must(await noteApi.fetchFolders());
    const { notes, truncated } = must(await noteApi.fetchAllNotes());
    expect(truncated).toBe(false);
    expect(notes.every((note) => note.markdown === "")).toBe(true);
    expect(notes.map((note) => note.title)).not.toContain("u2 개인 메모");
    expect(notes.find((note) => note.id === noteNo("nt-meeting-dec"))?.folderId).toBe(defaultFolderId);
  });

  it("커서로 끝까지 받는다(id 내림차순, 마지막 페이지에서 멈춘다)", async () => {
    const first = await apiRequest<{ items: { id: number }[]; nextCursor: string | null; hasNext: boolean }>({ path: "/me/notes?size=3" });
    const page = must(first);
    expect(page.items).toHaveLength(3);
    expect(page.hasNext).toBe(true);
    expect(page.items[0].id).toBeGreaterThan(page.items[2].id);
    const { notes } = must(await noteApi.fetchAllNotes());
    expect(new Set(notes.map((note) => note.id)).size).toBe(notes.length);
  });

  it("tag를 주면 그 태그 노트만 주고(폴더 조건은 보지 않음, 서버와 같다), 모르는 태그는 400, 빈 값은 조건 없음", async () => {
    const all = must(await noteApi.fetchAllNotes()).notes;
    const worklogs = must(await noteApi.fetchAllNotes({ tag: "WORKLOG" })).notes;
    expect(worklogs.length).toBeGreaterThan(0);
    expect(worklogs.length).toBeLessThan(all.length);
    expect(worklogs.every((note) => note.tags.includes("WORKLOG"))).toBe(true);
    expect(worklogs.map((note) => note.id)).toEqual(all.filter((note) => note.tags.includes("WORKLOG")).map((note) => note.id));
    // 없는 폴더를 같이 줘도 tag가 우선이다
    const withFolder = await apiRequest<{ items: { id: number }[] }>({ path: "/me/notes?tag=WORKLOG&folderId=999999" });
    expect(must(withFolder).items.map((item) => String(item.id))).toEqual(worklogs.map((note) => note.id));
    expect(failureOf(await apiRequest({ path: "/me/notes?tag=worklog" }))?.status).toBe(400);
    const blank = must(await apiRequest<{ items: { id: number }[] }>({ path: "/me/notes?tag=&size=100" }));
    expect(blank.items.length).toBe(all.length);
  });

  it("만들기: 제목은 비울 수 없고(400) 200자까지, 본문은 50,000자까지, 폴더를 안 정하면 수신함", async () => {
    expect(failureOf(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: " " }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTitleRequired });
    expect(failureOf(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: "가".repeat(201) }))?.status).toBe(400);
    expect(failureOf(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: "긴 본문", content: "a".repeat(50_001) }))?.status).toBe(400);
    expect(failureOf(await noteApi.createNote({ requestId: "test-request-id", folderId: folderNo("nf-u2"), title: "몰래" }))?.status).toBe(404);
    const { defaultFolderId } = must(await noteApi.fetchFolders());
    const note = must(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: "가".repeat(200), content: "a".repeat(50_000) }));
    expect(note.folderId).toBe(defaultFolderId);
    expect(note.markdown).toHaveLength(50_000);
  });

  it("고치기: 보낸 항목만 바꾸고, 빈 제목·긴 본문·없는 폴더는 막는다", async () => {
    const id = noteNo("nt-project-1");
    const before = must(await noteApi.fetchNote({ noteId: id }));
    const after = must(await noteApi.updateNote({ noteId: id, patch: { content: "## 새 본문" } }));
    expect(after.title).toBe(before.title);
    expect(after.markdown).toBe("## 새 본문");
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { title: "" } }))?.status).toBe(400);
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { content: "a".repeat(50_001) } }))?.status).toBe(400);
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { folderId: folderNo("nf-u2") } }))?.status).toBe(404);
    expect(must(await noteApi.updateNote({ noteId: id, patch: { folderId: folderNo("nf-mentor") } })).folderId).toBe(folderNo("nf-mentor"));
  });

  it("태그는 고정 태그(WORKLOG·MEETING·WEEKLY_REPORT)만 받고 정해진 순서로 한 번씩 저장하며, 다른 값은 400", async () => {
    const id = noteNo("nt-project-1");
    expect(must(await noteApi.updateNote({ noteId: id, patch: { tags: ["WORKLOG", "WORKLOG"] } })).tags).toEqual(["WORKLOG"]);
    expect(must(await noteApi.updateNote({ noteId: id, patch: { tags: ["PROGRESS_REPORT"] } })).tags).toEqual(["PROGRESS_REPORT"]);
    // 태그는 한 종류만(명세 11 PATCH tags)
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { tags: ["WEEKLY_REPORT", "WORKLOG"] } }))?.status).toBe(400);
    expect(must(await noteApi.updateNote({ noteId: id, patch: { tags: [] } })).tags).toEqual([]);
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { tags: ["검토"] } }))?.status).toBe(400);
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { tags: ["worklog"] } }))?.status).toBe(400);
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { tags: ["MEETING", 1] as unknown as string[] } }))?.status).toBe(400);
  });

  it("다른 사람 노트는 읽기·고치기·지우기 모두 404", async () => {
    const id = noteNo("nt-u2-1");
    expect(failureOf(await noteApi.fetchNote({ noteId: id }))).toMatchObject({ status: 404, message: DEMO_TEXT.noteNotFound });
    expect(failureOf(await noteApi.updateNote({ noteId: id, patch: { title: "탈취" } }))?.status).toBe(404);
    expect(failureOf(await noteApi.deleteNote({ noteId: id }))?.status).toBe(404);
    asUser("u2");
    expect(must(await noteApi.fetchNote({ noteId: id })).title).toBe("u2 개인 메모");
  });
});

describe("연결", () => {
  const id = () => noteNo("nt-project-1");

  it("연결 목록은 서버 형식(종류·대상 번호·연결 ID)으로 준다", async () => {
    const links = must(await noteApi.fetchLinks({ noteId: id() }));
    expect(links).toContainEqual({ kind: "task", id: String(toDemoNumber("task", "t1012")), linkId: expect.any(String) });
    expect(links).toContainEqual({ kind: "schedule", id: String(toDemoNumber("schedule", "s1")), linkId: expect.any(String) });
  });

  it("업무·마일스톤을 연결하고, 같은 항목은 409, 연결 ID로 해제한다", async () => {
    const task = { kind: "task" as const, id: String(toDemoNumber("task", "t1122")) };
    const saved = must(await noteApi.addLink({ noteId: id(), link: task }));
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: task }))).toMatchObject({ status: 409, message: DEMO_TEXT.noteLinkDuplicated });
    const milestone = state.projects.find((project) => project.id === "p1")?.milestones[0];
    expect(must(await noteApi.addLink({ noteId: id(), link: { kind: "milestone", id: String(toDemoNumber("milestone", milestone?.id ?? "")) } })).kind).toBe("milestone");
    must(await noteApi.removeLink({ noteId: id(), linkId: saved.linkId as string }));
    expect(must(await noteApi.fetchLinks({ noteId: id() })).some((link) => link.id === task.id)).toBe(false);
    expect(failureOf(await noteApi.removeLink({ noteId: id(), linkId: saved.linkId as string }))).toMatchObject({ status: 404, message: DEMO_TEXT.noteLinkNotFound });
  });

  it("남의 일정·노트, 없는 대상, 자기 자신은 연결할 수 없다(404)", async () => {
    const otherSchedule = state.schedules.find((schedule) => schedule.userId !== "u1");
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: { kind: "schedule", id: String(toDemoNumber("schedule", otherSchedule?.id ?? "")) } }))).toMatchObject({
      status: 404,
      message: DEMO_TEXT.noteLinkTargetNotFound,
    });
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: { kind: "note", id: noteNo("nt-u2-1") } }))?.status).toBe(404);
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: { kind: "note", id: id() } }))?.status).toBe(404);
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: { kind: "task", id: "99999999" } }))?.status).toBe(404);
  });

  it("볼 수 없는 프로젝트의 업무는 연결할 수 없다(404)", async () => {
    // 멤버 전용이고 u1이 PM·멤버가 아닌 프로젝트(데모 시드에 없으면 하나를 그렇게 바꾼다)
    const target = state.projects.find((project) => project.pmId !== "u1" && !project.members.some((member) => member.userId === "u1") && state.tasks.some((item) => item.projectId === project.id));
    expect(target).toBeDefined();
    state = { ...state, projects: state.projects.map((project) => (project.id === target?.id ? { ...project, visibility: "members" } : project)) };
    const task = state.tasks.find((item) => item.projectId === target?.id);
    if (!task) throw new Error("업무 없음");
    expect(failureOf(await noteApi.addLink({ noteId: id(), link: { kind: "task", id: String(toDemoNumber("task", task.id)) } }))?.status).toBe(404);
  });
});

describe("순서(데모 확장)", () => {
  it("끌어 놓은 자리로 옮기고, 잘못된 요청은 400", async () => {
    must(await noteApi.reorderTree({ dragged: { kind: "note", id: noteNo("nt-project-3") }, target: { kind: "note", id: noteNo("nt-project-1") }, position: "before" }));
    const { notes } = must(await noteApi.fetchAllNotes());
    const order = (noteId: string) => notes.find((note) => note.id === noteNo(noteId))?.order ?? 0;
    expect(order("nt-project-3")).toBeLessThan(order("nt-project-1"));
    const bad = await apiRequest({ method: "POST", path: "/me/note-tree/reorder", body: { dragged: { kind: "note", id: "x" }, target: null, position: "left" } });
    expect(failureOf(bad)?.status).toBe(400);
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/note-tree/shift", body: { item: { kind: "folder", id: 1 }, direction: 2 } }))?.status).toBe(400);
  });
});
