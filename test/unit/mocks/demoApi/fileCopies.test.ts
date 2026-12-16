import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyFile } from "@/features/file/api/fileCopyApi";
import { fetchFileMenuProjects } from "@/features/file/api/fileMenuApi";
import { DEFAULT_FILE_QUERY, type FileSpaceRef } from "@/features/file/api/fileSpace";
import { personalFileSpace } from "@/features/file/api/personalFileApi";
import { createFileFolder, downloadProjectFile, fetchProjectFiles } from "@/features/file/api/projectFileApi";
import { createDemoApi } from "@/mocks/demoApi";
import { installDemoTransport, apiRequest } from "@/shared/api/client";
import { memoryDemoFileStorage, type DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 파일 복사 API — 08 POST /projects/{id}/files/copies, 06-4 POST /me/files/copies (SCRUM-209).
 * 시드: u1은 p1(PM)·p3 멤버, u2는 p1·p3 개발 멤버, u9는 p1 멤버가 아니다. p1 파일 1(u1)·2(u2), u1의 개인 파일 1.
 */
const P1 = 1;
const P3 = 3;
const PERSONAL: FileSpaceRef = { kind: "personal" };
const project = (projectId: number): FileSpaceRef => ({ kind: "project", projectId });
let seq = 0;
/** 요청마다 다른 UUID */
const uuid = () => `00000000-0000-4000-8000-${String((seq += 1)).padStart(12, "0")}`;

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let storage: ReturnType<typeof memoryStorage>;
let contents: DemoFileStorage;
let disconnect: () => void;

const install = () =>
  installDemoTransport(createDemoApi({ storage, now: () => new Date("2026-12-16T03:00:00Z"), actor: () => ({ userId: null, name: null }) }, contents));
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const signal = () => new AbortController().signal;
const statusOf = (result: { ok: boolean; failure?: unknown }) => (result.failure as { status?: number } | undefined)?.status;
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const projectFiles = async (projectId: number) => must(await fetchProjectFiles({ projectId })).items;
const myFiles = async () => must(await personalFileSpace.list(DEFAULT_FILE_QUERY, null, signal())).items;
const copy = (source: FileSpaceRef, fileId: number, target: FileSpaceRef, folderId: number | null = null) =>
  copyFile({ source, fileId, target, folderId, requestId: uuid() });
const withoutUpload = (projectKey: string) => {
  state = {
    ...state,
    projects: state.projects.map((p) => (p.id === projectKey ? { ...p, initialActionScopes: { "DEVELOPER:FILE_UPLOAD": "NONE" } } : p)),
  };
};

beforeEach(() => {
  seq = 0;
  resetDemoIds();
  state = createInitialState();
  storage = memoryStorage();
  contents = memoryDemoFileStorage();
  disconnect = connectDemoStore({ read: () => state, update: (change) => (state = change(state)) });
  as("u1");
  install();
});
afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("데모 파일 복사 — 성공 방향", () => {
  it("프로젝트 → 다른 프로젝트: 복사한 사람이 올린 새 파일이 생기고 내용이 같으며 원본은 그대로다", async () => {
    const before = await projectFiles(P1);
    const original = before.find((file) => file.id === 2);
    expect(original?.uploaderId).toBe(2);
    expect(must(await copy(project(P1), 2, project(P3)))).toBeNull();

    const [copied] = await projectFiles(P3);
    expect(copied).toMatchObject({ name: original?.name, sizeBytes: original?.sizeBytes, uploaderId: 1, folderId: null });
    const originalText = await must(await downloadProjectFile({ projectId: P1, fileId: 2 })).text();
    expect(await must(await downloadProjectFile({ projectId: P3, fileId: copied.id })).text()).toBe(originalText);
    expect(await projectFiles(P1)).toEqual(before);
  });

  it("프로젝트 → 내 파일, 내 파일 → 프로젝트. 고른 폴더에 넣고 새로고침 뒤에도 남는다", async () => {
    const folder = must(await personalFileSpace.createFolder("받은 파일", uuid()));
    must(await copy(project(P1), 1, PERSONAL, folder.id));
    const mine = await myFiles();
    expect(mine[0]).toMatchObject({ folderId: folder.id });
    const projectText = await must(await downloadProjectFile({ projectId: P1, fileId: 1 })).text();
    expect(await must(await personalFileSpace.download(mine[0].id, signal())).text()).toBe(projectText);

    const projectFolder = must(await createFileFolder({ requestId: uuid(), projectId: P3, name: "개인에서" }));
    const personalOriginal = mine.find((file) => file.id === 1);
    must(await copy(PERSONAL, 1, project(P3), projectFolder.id));
    install();
    expect((await projectFiles(P3))[0]).toMatchObject({ name: personalOriginal?.name, folderId: projectFolder.id, uploaderId: 1 });
    expect((await myFiles()).some((file) => file.id === 1)).toBe(true);
  });
});

describe("데모 파일 복사 — 거절", () => {
  it("본문이 틀리면 400: UUID 아닌 requestId, 0·음수 폴더, 원본 형식 오류, 내 파일 → 내 파일", async () => {
    const send = (path: string, body: unknown) => apiRequest<unknown>({ method: "POST", path, body });
    const source = { space: "PROJECT", projectId: P1, fileId: 1 };
    expect(statusOf(await send("/me/files/copies", { requestId: "abc", source, folderId: null }))).toBe(400);
    expect(statusOf(await send("/me/files/copies", { requestId: uuid(), source, folderId: 0 }))).toBe(400);
    expect(statusOf(await send("/me/files/copies", { requestId: uuid(), source, folderId: -1 }))).toBe(400);
    expect(statusOf(await send("/me/files/copies", { requestId: uuid(), source: { space: "PROJECT", fileId: 1 }, folderId: null }))).toBe(400);
    expect(statusOf(await send(`/projects/${P3}/files/copies`, { requestId: uuid(), source: { space: "ETC", fileId: 1 }, folderId: null }))).toBe(400);
    expect(statusOf(await copy(PERSONAL, 1, PERSONAL))).toBe(400);
    expect(await myFiles()).toHaveLength(1);
  });

  it("없는 원본·남의 개인 파일·대상에 없는 폴더는 404이고 아무것도 만들지 않는다", async () => {
    expect(statusOf(await copy(project(P1), 999, project(P3)))).toBe(404);
    const otherFolder = must(await createFileFolder({ requestId: uuid(), projectId: P1, name: "p1 폴더" }));
    expect(statusOf(await copy(project(P1), 1, project(P3), otherFolder.id))).toBe(404);
    expect(statusOf(await copy(project(P1), 1, PERSONAL, 12345))).toBe(404);
    as("u2");
    expect(statusOf(await copy(PERSONAL, 1, project(P1)))).toBe(404);
    as("u1");
    expect(await projectFiles(P3)).toHaveLength(0);
    expect(await myFiles()).toHaveLength(1);
  });

  it("대상 프로젝트에 올릴 권한이 없으면 403, 원본 프로젝트 멤버가 아니면 403", async () => {
    withoutUpload("p3");
    as("u2");
    expect(statusOf(await copy(project(P1), 2, project(P3)))).toBe(403);
    as("u9");
    expect(statusOf(await copy(project(P1), 1, PERSONAL))).toBe(403);
    expect(await myFiles()).toHaveLength(0);
  });
});

describe("데모 파일 메뉴 canUpload (SCRUM-209)", () => {
  it("행위 권한(FILE_UPLOAD)이 없는 프로젝트는 canUpload false다", async () => {
    as("u2");
    expect(must(await fetchFileMenuProjects()).find((item) => item.projectId === P3)?.canUpload).toBe(true);
    withoutUpload("p3");
    expect(must(await fetchFileMenuProjects()).find((item) => item.projectId === P3)?.canUpload).toBe(false);
  });
});
