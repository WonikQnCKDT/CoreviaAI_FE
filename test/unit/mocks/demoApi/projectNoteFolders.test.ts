import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteProjectNoteFolder, fetchProjectNoteFolders, fetchProjectNotes, renameProjectNoteFolder } from "@/features/note/api/projectNoteApi";
import { createDemoApi } from "@/mocks/demoApi";
import { apiRequest, installDemoTransport, type ApiResult } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState, Project } from "@/types";

/**
 * 데모 프로젝트 노트 폴더 이름 변경·삭제(SCRUM-178, BE NoteService.renameProjectFolder·deleteProjectFolder와 같은 규칙).
 * 시드: p1 기본 폴더 = 루트(프로젝트 이름) > 업무일지·회의록·주간보고서. 공유 노트 3건은 업무일지에 보인다.
 * u1 PM, u2 개발, u4 현업(NOTE_EDIT 본인 범위), u11 경영진(멤버 아님).
 */
let state: DemoState;
let disconnect: () => void;
const P1 = toDemoNumber("project", "p1");
const folderNo = (suffix: string) => toDemoNumber("noteFolder", `nf-project-p1${suffix}`);

const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const patchP1 = (patch: Partial<Project>) => {
  state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, ...patch } : p)) };
};
const failureOf = (result: ApiResult<unknown>) => (result.ok === false && result.failure.kind === "http" ? [result.failure.status, result.failure.code] : null);
const valueOf = <T,>(result: ApiResult<T>): T => {
  if (result.ok === false) throw new Error(JSON.stringify(result.failure));
  return result.data;
};
const names = async () => valueOf(await fetchProjectNoteFolders(P1)).map((f) => f.name);

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  const saved = new Map<string, string>();
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  installDemoTransport(
    createDemoApi({
      storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) },
      now: () => new Date("2026-12-12T01:00:00Z"),
      actor: () => ({ userId: 1, name: "김서연" }),
    }),
  );
  as("u1");
});
afterEach(() => {
  installDemoTransport(null);
  disconnect();
});

describe("이름 변경", () => {
  it("앞뒤 공백을 지워 저장하고 목록에도 바뀐 이름이 보인다", async () => {
    const renamed = valueOf(await renameProjectNoteFolder(P1, folderNo("-meeting"), "  주간 회의록  "));
    expect(renamed).toMatchObject({ id: folderNo("-meeting"), name: "주간 회의록", defaultFolder: true });
    expect(await names()).toContain("주간 회의록");
    // 루트 폴더도 이름은 바꿀 수 있다
    expect((await renameProjectNoteFolder(P1, folderNo(""), "루트")).ok).toBe(true);
  });

  it("빈 이름·101자는 400 NOTE_FOLDER_NAME_REQUIRED, 100자는 통과", async () => {
    expect(failureOf(await renameProjectNoteFolder(P1, folderNo("-meeting"), "   "))).toEqual([400, "NOTE_FOLDER_NAME_REQUIRED"]);
    expect(failureOf(await renameProjectNoteFolder(P1, folderNo("-meeting"), "가".repeat(101)))).toEqual([400, "NOTE_FOLDER_NAME_REQUIRED"]);
    expect((await renameProjectNoteFolder(P1, folderNo("-meeting"), "가".repeat(100))).ok).toBe(true);
  });

  it("다른 프로젝트 폴더나 없는 폴더는 404 NOTE_FOLDER_NOT_FOUND", async () => {
    expect(failureOf(await renameProjectNoteFolder(P1, toDemoNumber("noteFolder", "nf-project-p2-meeting"), "x"))).toEqual([404, "NOTE_FOLDER_NOT_FOUND"]);
    expect(failureOf(await apiRequest({ method: "PATCH", path: `/projects/${P1}/note-folders/abc`, body: { name: "x" } }))).toEqual([404, "NOTE_FOLDER_NOT_FOUND"]);
  });
});

describe("삭제", () => {
  it("비어 있는 하위 폴더는 지우고 목록에서 빠진다", async () => {
    expect((await deleteProjectNoteFolder(P1, folderNo("-weekly"))).ok).toBe(true);
    expect(await names()).not.toContain("주간보고서");
    // 지운 폴더는 다시 지우거나 이름을 바꿀 수 없다
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("-weekly")))).toEqual([404, "NOTE_FOLDER_NOT_FOUND"]);
  });

  it("루트 폴더는 409 PROJECT_NOTE_ROOT_FOLDER_DELETE_FORBIDDEN", async () => {
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("")))).toEqual([409, "PROJECT_NOTE_ROOT_FOLDER_DELETE_FORBIDDEN"]);
  });

  it("노트가 보이는 폴더는 409 NOTE_FOLDER_NOT_EMPTY", async () => {
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("-worklog")))).toEqual([409, "NOTE_FOLDER_NOT_EMPTY"]);
  });

  it("고른 폴더에 만든 노트가 그 폴더에 보여 지울 수 없고, 다른 폴더를 지워도 노트는 남은 폴더에 보인다", async () => {
    const created = await apiRequest<number>({ method: "POST", path: `/projects/${P1}/project-notes`, body: { folderId: folderNo("-meeting"), title: "회의", content: "" } });
    // 고른 폴더에 보인다
    expect(valueOf(await fetchProjectNotes(P1)).find((note) => note.id === String(valueOf(created)))?.folderId).toBe(folderNo("-meeting"));
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("-meeting")))).toEqual([409, "NOTE_FOLDER_NOT_EMPTY"]);
    expect((await deleteProjectNoteFolder(P1, folderNo("-weekly"))).ok).toBe(true);
    const folderIds = new Set(valueOf(await fetchProjectNoteFolders(P1)).map((f) => f.id));
    valueOf(await fetchProjectNotes(P1)).forEach((note) => expect(folderIds.has(note.folderId as number)).toBe(true));
  });
});

describe("권한과 기능 구성", () => {
  it("NOTE_EDIT 본인 범위인 현업 담당자도 바꿀 수 있다", async () => {
    as("u4");
    expect((await renameProjectNoteFolder(P1, folderNo("-meeting"), "회의")).ok).toBe(true);
  });

  it("볼 수 있지만 멤버가 아닌 경영진은 403 PROJECT_ACTION_FORBIDDEN", async () => {
    as("u11");
    expect((await fetchProjectNoteFolders(P1)).ok).toBe(true);
    expect(failureOf(await renameProjectNoteFolder(P1, folderNo("-meeting"), "회의"))).toEqual([403, "PROJECT_ACTION_FORBIDDEN"]);
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("-weekly")))).toEqual([403, "PROJECT_ACTION_FORBIDDEN"]);
  });

  it("볼 수 없는 사용자와 노트 기능이 꺼진 프로젝트는 404 PROJECT_NOT_FOUND", async () => {
    const admin = state.users.find((u) => u.systemRole === "admin");
    if (!admin) throw new Error("시드 관리자 없음");
    as(admin.id);
    expect(failureOf(await renameProjectNoteFolder(P1, folderNo("-meeting"), "회의"))).toEqual([404, "PROJECT_NOT_FOUND"]);
    as("u1");
    patchP1({ features: ["wbs", "kanban"] });
    expect(failureOf(await deleteProjectNoteFolder(P1, folderNo("-weekly")))).toEqual([404, "PROJECT_NOT_FOUND"]);
  });
});
