import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchFileMenuProjects } from "@/features/file/api/fileMenuApi";
import { DEFAULT_FILE_QUERY } from "@/features/file/api/fileSpace";
import { personalFileSpace } from "@/features/file/api/personalFileApi";
import { fetchProjectFiles } from "@/features/file/api/projectFileApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_PERSONAL_FILES_STORAGE_KEY } from "@/mocks/demoApi/personalFiles";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { memoryDemoFileStorage, type DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 파일 메뉴 API — 06-4 명세(SCRUM-206).
 * 시드: u1(김서연)은 p1·p3(PM)·p5 멤버, u13은 시스템 관리자. u1의 개인 파일 1개(id 1).
 */
const MAX = 20_971_520;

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
const textFile = (name: string, text = "내용") => new File([text], name, { type: "text/plain" });
const failureOf = (result: { ok: boolean; failure?: unknown }) => {
  const { status, message } = (result.failure ?? {}) as { status?: number; message?: string };
  return [status, message];
};
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};
const myFiles = async () => must(await personalFileSpace.list(DEFAULT_FILE_QUERY, null, signal())).items;

beforeEach(() => {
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

describe("데모 파일 메뉴 프로젝트 목록 (GET /me/file-projects)", () => {
  it("내가 멤버이고 파일 기능이 켜진 프로젝트만 이름순으로 준다", async () => {
    expect(must(await fetchFileMenuProjects()).map((project) => project.name)).toEqual(["사내 업무포털 고도화", "설비 점검 이력 시스템", "임직원 교육 이수 관리"]);
    as("u2");
    expect(must(await fetchFileMenuProjects()).map((project) => project.projectId)).toEqual([1, 3, 4]);
  });

  it("파일 기능을 끄거나 보관한 프로젝트는 빠진다", async () => {
    state = {
      ...state,
      projects: state.projects.map((project) =>
        project.id === "p1" ? { ...project, archivedAt: "2026-12-01T00:00:00Z" } : project.id === "p3" ? { ...project, features: ["wbs"] } : project,
      ),
    };
    expect(must(await fetchFileMenuProjects()).map((project) => project.projectId)).toEqual([5]);
  });

  it("시스템 관리자는 404다", async () => {
    as("u13");
    expect(failureOf(await fetchFileMenuProjects())[0]).toBe(404);
  });
});

describe("데모 개인 파일 API (/me/files)", () => {
  it("본인 파일만 최근순으로 보이고, 올린 파일은 맨 앞에 오며 새로고침 뒤에도 원본 그대로 받는다", async () => {
    expect((await myFiles()).map((file) => file.name)).toEqual(["개인_업무_메모.txt"]);
    const uploaded = must(await personalFileSpace.upload(textFile("../보고서.txt", "원본"), signal()));
    // 서버처럼 경로를 걷어낸 이름으로 저장한다
    expect(uploaded).toMatchObject({ id: 2, name: "보고서.txt", folderId: null, createdAt: "2026-12-16T03:00:00.000Z" });
    install();
    expect((await myFiles()).map((file) => file.id)).toEqual([2, 1]);
    expect(await must(await personalFileSpace.download(2, signal())).text()).toBe("원본");
  });

  it("남의 파일은 목록에 없고, 받기·삭제·이동은 없는 파일과 같은 404다", async () => {
    as("u2");
    expect(await myFiles()).toEqual([]);
    for (const result of [await personalFileSpace.download(1, signal()), await personalFileSpace.remove(1), await personalFileSpace.move(1, null)]) {
      expect(failureOf(result)).toEqual([404, DEMO_TEXT.personalFileNotFound]);
    }
    as("u1");
    expect((await myFiles()).map((file) => file.id)).toEqual([1]);
  });

  it("시스템 관리자도 자기 파일을 올리고 본다", async () => {
    as("u13");
    must(await personalFileSpace.upload(textFile("관리자.txt"), signal()));
    expect((await myFiles()).map((file) => file.name)).toEqual(["관리자.txt"]);
  });

  it("빈 파일은 400, 최대 크기는 받고 1바이트 넘으면 413이다", async () => {
    expect(failureOf(await personalFileSpace.upload(new File([], "빈.txt"), signal()))).toEqual([400, DEMO_TEXT.fileEmpty]);
    expect((await personalFileSpace.upload(new File([new Uint8Array(MAX)], "꽉참.bin"), signal())).ok).toBe(true);
    expect(failureOf(await personalFileSpace.upload(new File([new Uint8Array(MAX + 1)], "넘침.bin"), signal()))[0]).toBe(413);
  });

  it("지운 파일은 목록과 받기에서 빠지고, 프로젝트 파일 내용과 섞이지 않는다", async () => {
    const mine = must(await personalFileSpace.upload(textFile("개인.txt", "개인 내용"), signal()));
    // 프로젝트 파일 시드 ID 2와 개인 파일 ID 2가 같아도 내용 저장 키가 다르다
    expect(mine.id).toBe(2);
    expect(must(await fetchProjectFiles({ projectId: 1 })).items.map((file) => file.id)).toContain(2);
    must(await personalFileSpace.remove(2));
    expect((await myFiles()).map((file) => file.id)).toEqual([1]);
    expect(failureOf(await personalFileSpace.download(2, signal()))[0]).toBe(404);
    expect(await contents.get(2)).toBeNull();
  });

  it("폴더는 본인 것만 보이고, 남의 폴더로는 옮기거나 올릴 수 없다(404)", async () => {
    const folder = must(await personalFileSpace.createFolder("  회의 자료  ", "rid-1"));
    expect(folder).toEqual({ id: 1, name: "회의 자료", parentId: null });
    expect(must(await personalFileSpace.move(1, folder.id)).folderId).toBe(folder.id);
    expect(failureOf(await personalFileSpace.createFolder("a/b", "rid-2"))[0]).toBe(400);

    as("u2");
    expect(must(await personalFileSpace.folders(signal()))).toEqual([]);
    const other = must(await personalFileSpace.upload(textFile("남.txt"), signal()));
    expect(failureOf(await personalFileSpace.move(other.id, folder.id))).toEqual([404, DEMO_TEXT.folderNotFound]);
    const form = new FormData();
    form.append("file", textFile("폴더로.txt"));
    form.append("folderId", String(folder.id));
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/files", body: form }))).toEqual([404, DEMO_TEXT.folderNotFound]);
  });
});

describe("데모 개인 파일 폴더 이름 바꾸기·삭제 (SCRUM-208)", () => {
  it("이름 바꾸기는 만들기와 같은 규칙이다(빈 이름·101자·경로 문자 400, 100자는 받음)", async () => {
    const folder = must(await personalFileSpace.createFolder("자료", "rid-1"));
    for (const name of ["", "   ", "가".repeat(101), "a/b", "a\\b"]) {
      expect(failureOf(await personalFileSpace.renameFolder(folder.id, name)), JSON.stringify(name)).toEqual([400, DEMO_TEXT.folderNameInvalid]);
    }
    expect(must(await personalFileSpace.renameFolder(folder.id, "가".repeat(100))).name).toHaveLength(100);
    expect(must(await personalFileSpace.renameFolder(folder.id, " 회의 자료 "))).toEqual({ id: folder.id, name: "회의 자료", parentId: null });
  });

  it("지우면 안의 파일은 폴더 없음으로 옮기고, 하위 폴더는 지운 폴더의 상위로 올린다", async () => {
    const top = must(await personalFileSpace.createFolder("상위", "rid-1"));
    const middle = must(await apiRequest<{ id: number }>({ method: "POST", path: "/me/files/folders", body: { name: "중간", parentId: top.id } }));
    const child = must(await apiRequest<{ id: number }>({ method: "POST", path: "/me/files/folders", body: { name: "하위", parentId: middle.id } }));
    must(await personalFileSpace.move(1, middle.id));
    expect(must(await personalFileSpace.deleteFolder(middle.id))).toBeNull();
    expect(must(await personalFileSpace.folders(signal()))).toEqual([
      { id: top.id, name: "상위", parentId: null },
      { id: child.id, name: "하위", parentId: top.id },
    ]);
    expect((await myFiles()).map((file) => [file.id, file.folderId])).toEqual([[1, null]]);
    expect(failureOf(await personalFileSpace.deleteFolder(middle.id))).toEqual([404, DEMO_TEXT.folderNotFound]);
  });

  it("남의 폴더는 이름 바꾸기·삭제 모두 없는 폴더와 같은 404이고 그대로 남는다", async () => {
    const folder = must(await personalFileSpace.createFolder("내 폴더", "rid-1"));
    as("u2");
    expect(failureOf(await personalFileSpace.renameFolder(folder.id, "가로채기"))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await personalFileSpace.deleteFolder(folder.id))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await apiRequest({ method: "GET", path: `/me/files/folders/${folder.id}` }))[0]).toBe(404);
    as("u1");
    expect(must(await personalFileSpace.folders(signal()))).toEqual([{ id: folder.id, name: "내 폴더", parentId: null }]);
  });
});

describe("데모 개인 파일 검색·정렬·종류·즐겨찾기 (SCRUM-207)", () => {
  const names = async (query: Partial<typeof DEFAULT_FILE_QUERY>) =>
    must(await personalFileSpace.list({ ...DEFAULT_FILE_QUERY, ...query }, null, signal())).items.map((file) => file.name);

  it("검색어·종류·오래된순을 프로젝트 파일과 같은 규칙으로 거른다", async () => {
    must(await personalFileSpace.upload(textFile("예산.XLSX"), signal()));
    must(await personalFileSpace.upload(textFile("업무 계획.docx"), signal()));
    expect(await names({ q: "업무" })).toEqual(["업무 계획.docx", "개인_업무_메모.txt"]);
    expect(await names({ type: "excel" })).toEqual(["예산.XLSX"]);
    expect(await names({ sort: "oldest" })).toEqual(["개인_업무_메모.txt", "예산.XLSX", "업무 계획.docx"]);
    expect(failureOf(await apiRequest({ path: `/me/files?q=${"a".repeat(101)}` }))[0]).toBe(400);
  });

  it("본인 파일만 즐겨찾기할 수 있고, 남의 파일은 없는 파일과 같은 404다. 지운 파일은 즐겨찾기에서도 빠진다", async () => {
    expect(must(await personalFileSpace.setFavorite(1, true))).toBeNull();
    must(await personalFileSpace.setFavorite(1, true));
    expect(must(await personalFileSpace.list(DEFAULT_FILE_QUERY, null, signal())).items[0].favorite).toBe(true);
    expect(await names({ favorite: true })).toEqual(["개인_업무_메모.txt"]);
    as("u2");
    expect(failureOf(await personalFileSpace.setFavorite(1, true))).toEqual([404, DEMO_TEXT.personalFileNotFound]);
    expect(failureOf(await personalFileSpace.setFavorite(1, false))).toEqual([404, DEMO_TEXT.personalFileNotFound]);
    as("u1");
    must(await personalFileSpace.remove(1));
    const saved = JSON.parse(storage.data.get(DEMO_PERSONAL_FILES_STORAGE_KEY) ?? "{}");
    expect(saved.favoriteIds).toEqual([]);
  });
});
