import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createFileFolder,
  deleteFileFolder,
  deleteProjectFile,
  downloadProjectFile,
  fetchFileFolders,
  fetchProjectFiles,
  moveProjectFile,
  renameFileFolder,
  setProjectFileFavorite,
  uploadProjectFile,
} from "@/features/file/api/projectFileApi";
import { DEFAULT_FILE_QUERY, type FileQuery } from "@/features/file/api/fileSpace";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_FILES_STORAGE_KEY } from "@/mocks/demoApi/files";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { installDemoTransport, type DemoTransport } from "@/shared/api/client";
import { memoryDemoFileStorage, type DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { resetDemoIds } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 프로젝트 파일 API — 08 명세 '프로젝트 파일'(BE PR #73).
 * p1 멤버: u1 PM, u2·u5·u8 개발, u3 QA, u4 현업. 시드 파일 1(u1이 올림)·2(u2가 올림).
 */
const MAX = 20_971_520;
const P1 = 1;

const memoryStorage = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let storage: ReturnType<typeof memoryStorage>;
let contents: DemoFileStorage;
let transport: DemoTransport;
let disconnect: () => void;

const install = () => {
  transport = createDemoApi({ storage, now: () => new Date("2026-12-03T03:00:00Z"), actor: () => ({ userId: null, name: null }) }, contents);
  installDemoTransport(transport);
};
const as = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const textFile = (name: string, text = "내용", type = "text/plain") => new File([text], name, { type });
const failureOf = (result: { ok: boolean; failure?: unknown }) => {
  const { status, message } = (result.failure ?? {}) as { status?: number; message?: string };
  return [status, message];
};
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error(`요청 실패: ${JSON.stringify(result)}`);
  return result.data;
};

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

describe("데모 프로젝트 파일 API", () => {
  it("시드 파일을 최근순으로 보이고 내용을 그대로 내려받는다", async () => {
    const { items, nextCursor } = must(await fetchProjectFiles({ projectId: P1 }));
    expect(items.map((file) => [file.id, file.uploaderId])).toEqual([[2, 2], [1, 1]]);
    expect(nextCursor).toBeNull();
    const blob = must(await downloadProjectFile({ projectId: P1, fileId: 1 }));
    expect(blob.size).toBe(items[1].sizeBytes);
    expect(await blob.text()).toContain("통합검색 요구사항 초안");
  });

  it("올린 파일은 목록 맨 앞에 오고, 새로고침(데모 API 재생성) 뒤에도 원본 그대로 내려받는다", async () => {
    const uploaded = must(await uploadProjectFile({ projectId: P1, file: textFile("회의 자료.txt", "원본 내용") }));
    expect(uploaded).toMatchObject({ id: 3, name: "회의 자료.txt", uploaderId: 1, createdAt: "2026-12-03T03:00:00.000Z" });
    install();
    expect(must(await fetchProjectFiles({ projectId: P1 })).items[0]).toEqual(uploaded);
    expect(await must(await downloadProjectFile({ projectId: P1, fileId: 3 })).text()).toBe("원본 내용");
  });

  it("동시에 올려도 ID가 겹치지 않고, 지운 파일의 ID를 다시 쓰지 않는다", async () => {
    const both = await Promise.all(["a", "b"].map((name) => uploadProjectFile({ projectId: P1, file: textFile(name, name) })));
    expect(both.map((result) => must(result).id)).toEqual([3, 4]);
    must(await deleteProjectFile({ projectId: P1, fileId: 4 }));
    expect(must(await uploadProjectFile({ projectId: P1, file: textFile("c") })).id).toBe(5);
    expect(await must(await downloadProjectFile({ projectId: P1, fileId: 3 })).text()).toBe("a");
  });

  it("커서로 이어 받고, 잘못된 size·커서는 400", async () => {
    const page = (query: string) => transport<{ items: { id: number }[]; nextCursor: string | null }>({ path: `/projects/1/files${query}` });
    expect(must(await page("?size=1"))).toMatchObject({ items: [{ id: 2 }], nextCursor: "2", hasNext: true });
    expect(must(await page("?size=1&cursor=2"))).toMatchObject({ items: [{ id: 1 }], nextCursor: null, hasNext: false });
    for (const query of ["?size=0", "?size=101", "?cursor=x"]) expect(failureOf(await page(query))[0], query).toBe(400);
  });

  it("빈 파일·20MiB 초과·파일 파트 없음을 거절하고, 정확히 20MiB는 받는다", async () => {
    const sized = (size: number) => new File([new Uint8Array(size)], "big.bin");
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: sized(0) }))).toEqual([400, DEMO_TEXT.fileEmpty]);
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: sized(MAX + 1) }))).toEqual([413, DEMO_TEXT.fileTooLarge]);
    expect(failureOf(await transport({ method: "POST", path: "/projects/1/files", body: new FormData() }))[0]).toBe(400);
    expect(failureOf(await transport({ method: "POST", path: "/projects/1/files", body: { file: "x" } }))[0]).toBe(400);
    expect(must(await uploadProjectFile({ projectId: P1, file: sized(MAX) })).sizeBytes).toBe(MAX);
  });

  it("파일명은 서버처럼 경로·제어 문자를 빼고 255자까지 저장한다", async () => {
    const nameOf = async (name: string) => must(await uploadProjectFile({ projectId: P1, file: textFile(name) })).name;
    expect(await nameOf("..\\..\\secret.txt")).toBe("secret.txt");
    expect(await nameOf("\u0007")).toBe("file");
    expect((await nameOf("가".repeat(300))).length).toBe(255);
  });

  it("삭제는 올린 사람 또는 PM만. 지운 파일은 목록·내려받기·내용 저장소에서 사라진다", async () => {
    as("u2");
    expect(failureOf(await deleteProjectFile({ projectId: P1, fileId: 1 }))).toEqual([403, DEMO_TEXT.fileDeleteForbidden]);
    expect(must(await deleteProjectFile({ projectId: P1, fileId: 2 }))).toBeNull();
    const mine = must(await uploadProjectFile({ projectId: P1, file: textFile("개발자 파일") }));
    as("u1");
    must(await deleteProjectFile({ projectId: P1, fileId: mine.id }));
    expect(await contents.get(mine.id)).toBeNull();
    expect(failureOf(await downloadProjectFile({ projectId: P1, fileId: mine.id }))).toEqual([404, DEMO_TEXT.fileNotFound]);
    expect(failureOf(await deleteProjectFile({ projectId: P1, fileId: mine.id }))[0]).toBe(404);
    expect(must(await fetchProjectFiles({ projectId: P1 })).items.map((file) => file.id)).toEqual([1]);
  });

  it("판정 순서: 볼 수 없는 프로젝트 404 → 멤버 아님 403 → 파일 기능 꺼짐 404, 다른 프로젝트의 파일은 404", async () => {
    const list = (projectId: number) => fetchProjectFiles({ projectId });
    as("u13");
    expect(failureOf(await list(P1))).toEqual([404, DEMO_TEXT.projectNotFound]);
    for (const outsider of ["u9", "u11"]) {
      as(outsider);
      expect(failureOf(await list(P1)), outsider).toEqual([403, DEMO_TEXT.fileForbidden]);
      expect(failureOf(await downloadProjectFile({ projectId: P1, fileId: 1 }))[0]).toBe(403);
    }
    as("u1");
    expect(failureOf(await downloadProjectFile({ projectId: 3, fileId: 1 }))).toEqual([404, DEMO_TEXT.fileNotFound]);
    state = { ...state, projects: state.projects.map((p) => (p.id === "p1" ? { ...p, features: ["meeting"] } : p)) };
    expect(failureOf(await list(P1))).toEqual([404, DEMO_TEXT.featureDisabled]);
    as("u9");
    expect(failureOf(await list(P1))[0]).toBe(403);
  });

  it("내용이나 목록을 저장하지 못하면 500으로 알리고 목록에 남기지 않는다", async () => {
    contents = { ...memoryDemoFileStorage(), put: () => Promise.reject(new DOMException("full", "QuotaExceededError")) };
    install();
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: textFile("x") }))).toEqual([500, DEMO_TEXT.storageFailed]);

    contents = memoryDemoFileStorage();
    const save = storage.setItem;
    let writes = 0;
    storage.setItem = (key, value) => {
      // ID 예약은 되고 목록 저장에서 가득 찬 경우
      if (key === DEMO_FILES_STORAGE_KEY && ++writes === 2) throw new DOMException("full", "QuotaExceededError");
      save(key, value);
    };
    install();
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: textFile("y") }))[0]).toBe(500);
    expect(await contents.get(4)).toBeNull();
    expect(must(await fetchProjectFiles({ projectId: P1 })).items).toHaveLength(2);
  });

  it("저장된 목록이 깨졌으면 시드로 시작하고, 내용만 사라진 파일은 404", async () => {
    must(await uploadProjectFile({ projectId: P1, file: textFile("x") }));
    contents = memoryDemoFileStorage();
    install();
    expect(failureOf(await downloadProjectFile({ projectId: P1, fileId: 3 }))[0]).toBe(404);
    storage.data.set(DEMO_FILES_STORAGE_KEY, JSON.stringify({ nextId: 9, files: [{ id: "x" }] }));
    expect(must(await fetchProjectFiles({ projectId: P1 })).items.map((file) => file.id)).toEqual([2, 1]);
  });
});

describe("데모 프로젝트 파일 폴더 API", () => {
  it("만든 폴더는 서버처럼 만든 순서로 주고, 새로고침(데모 API 재생성) 뒤에도 남는다", async () => {
    expect(must(await fetchFileFolders({ projectId: P1 }))).toEqual([]);
    expect(must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "  회의록 " }))).toEqual({ id: 1, name: "회의록", parentId: null });
    must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "설계" }));
    install();
    expect(must(await fetchFileFolders({ projectId: P1 })).map((folder) => folder.name)).toEqual(["회의록", "설계"]);
    expect(must(await fetchFileFolders({ projectId: 3 }))).toEqual([]);
  });

  it("빈 이름·101자·경로 문자는 400이고, 정확히 100자와 같은 이름은 받는다", async () => {
    for (const name of ["", "   ", "가".repeat(101), "a/b", "a\\b"]) {
      expect(failureOf(await createFileFolder({ requestId: "test-request-id", projectId: P1, name })), JSON.stringify(name)).toEqual([400, DEMO_TEXT.folderNameInvalid]);
    }
    expect(must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "가".repeat(100) })).name).toHaveLength(100);
    must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "설계" }));
    expect(must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "설계" })).id).toBe(3);
  });

  it("파일을 폴더로 옮기고 다시 폴더 밖으로 뺀다. 없거나 다른 프로젝트의 폴더는 404", async () => {
    const folder = must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "설계" }));
    expect(must(await moveProjectFile({ projectId: P1, fileId: 1, folderId: folder.id })).folderId).toBe(folder.id);
    expect(must(await fetchProjectFiles({ projectId: P1 })).items.map((file) => [file.id, file.folderId])).toEqual([[2, null], [1, folder.id]]);
    expect(must(await moveProjectFile({ projectId: P1, fileId: 1, folderId: null })).folderId).toBeNull();
    expect(failureOf(await moveProjectFile({ projectId: P1, fileId: 1, folderId: 99 }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await moveProjectFile({ projectId: P1, fileId: 99, folderId: null }))).toEqual([404, DEMO_TEXT.fileNotFound]);
  });

  it("멤버가 아니면 폴더도 403이고, 폴더가 생기기 전에 저장한 목록도 그대로 읽는다", async () => {
    as("u9");
    expect(failureOf(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "x" }))[0]).toBe(403);
    expect(failureOf(await fetchFileFolders({ projectId: P1 }))[0]).toBe(403);
    as("u1");
    const old = { nextId: 3, files: [{ id: 1, projectId: "p1", originalName: "옛 파일.txt", contentType: "text/plain", sizeBytes: 3, uploaderId: 1, createdAt: "2026-11-05T01:30:00Z" }] };
    storage.data.set(DEMO_FILES_STORAGE_KEY, JSON.stringify(old));
    expect(must(await fetchProjectFiles({ projectId: P1 })).items).toMatchObject([{ id: 1, name: "옛 파일.txt", folderId: null }]);
    expect(must(await createFileFolder({ requestId: "test-request-id", projectId: P1, name: "새 폴더" })).id).toBe(1);
  });
});

describe("데모 프로젝트 파일 폴더 이름 바꾸기·삭제 (SCRUM-208)", () => {
  it("이름 바꾸기는 만들기와 같은 규칙이다. 빈 이름·101자·경로 문자 400, 정확히 100자는 받고 새로고침 뒤에도 남는다", async () => {
    const folder = must(await createFileFolder({ requestId: "r1", projectId: P1, name: "설계" }));
    for (const name of ["", "   ", "가".repeat(101), "a/b", "a\\b"]) {
      expect(failureOf(await renameFileFolder({ projectId: P1, folderId: folder.id, name })), JSON.stringify(name)).toEqual([400, DEMO_TEXT.folderNameInvalid]);
    }
    expect(must(await renameFileFolder({ projectId: P1, folderId: folder.id, name: "가".repeat(100) })).name).toHaveLength(100);
    expect(must(await renameFileFolder({ projectId: P1, folderId: folder.id, name: "  회의록 " }))).toEqual({ id: folder.id, name: "회의록", parentId: null });
    install();
    expect(must(await fetchFileFolders({ projectId: P1 }))).toEqual([{ id: folder.id, name: "회의록", parentId: null }]);
  });

  it("폴더를 지우면 안의 파일은 지우지 않고 폴더 없음으로 옮긴다. 다른 폴더의 파일은 그대로다", async () => {
    const design = must(await createFileFolder({ requestId: "r1", projectId: P1, name: "설계" }));
    const notes = must(await createFileFolder({ requestId: "r2", projectId: P1, name: "회의록" }));
    must(await moveProjectFile({ projectId: P1, fileId: 1, folderId: design.id }));
    must(await moveProjectFile({ projectId: P1, fileId: 2, folderId: notes.id }));
    expect(must(await deleteFileFolder({ projectId: P1, folderId: design.id }))).toBeNull();
    expect(must(await fetchFileFolders({ projectId: P1 })).map((folder) => folder.id)).toEqual([notes.id]);
    expect(must(await fetchProjectFiles({ projectId: P1 })).items.map((file) => [file.id, file.folderId])).toEqual([[2, notes.id], [1, null]]);
    // 지운 폴더로는 옮길 수 없고, 다시 지우거나 이름을 바꿔도 404
    expect(failureOf(await moveProjectFile({ projectId: P1, fileId: 1, folderId: design.id }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: design.id }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await renameFileFolder({ projectId: P1, folderId: design.id, name: "x" }))).toEqual([404, DEMO_TEXT.folderNotFound]);
  });

  it("없는 폴더·다른 프로젝트의 폴더는 404이고, 폴더 번호가 숫자가 아니면 400", async () => {
    const other = must(await createFileFolder({ requestId: "r1", projectId: 3, name: "다른 프로젝트" }));
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: other.id }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await renameFileFolder({ projectId: P1, folderId: other.id, name: "x" }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: 99 }))).toEqual([404, DEMO_TEXT.folderNotFound]);
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: 0 }))[0]).toBe(400);
    expect(must(await fetchFileFolders({ projectId: 3 }))).toHaveLength(1);
  });

  it("파일 업로드 권한이 없는 멤버는 403, 멤버가 아니면 403이고 폴더는 그대로다", async () => {
    const folder = must(await createFileFolder({ requestId: "r1", projectId: P1, name: "설계" }));
    state = {
      ...state,
      projects: state.projects.map((p) => (p.id === "p1" ? { ...p, initialActionScopes: { "DEVELOPER:FILE_UPLOAD": "NONE" } } : p)),
    };
    as("u2");
    expect(failureOf(await renameFileFolder({ projectId: P1, folderId: folder.id, name: "x" }))[0]).toBe(403);
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: folder.id }))[0]).toBe(403);
    as("u9");
    expect(failureOf(await deleteFileFolder({ projectId: P1, folderId: folder.id }))[0]).toBe(403);
    as("u1");
    expect(must(await fetchFileFolders({ projectId: P1 }))).toEqual([{ id: folder.id, name: "설계", parentId: null }]);
  });
});

describe("데모 프로젝트 파일 검색·정렬·종류·즐겨찾기 (SCRUM-207)", () => {
  const listOf = async (query: Partial<FileQuery>) => must(await fetchProjectFiles({ projectId: P1, query: { ...DEFAULT_FILE_QUERY, ...query } })).items.map((file) => file.name);
  const raw = (query: string) => transport<{ items: { id: number }[]; nextCursor: string | null }>({ path: `/projects/1/files${query}` });
  const seedNames = async (...names: string[]) => {
    for (const name of names) must(await uploadProjectFile({ projectId: P1, file: textFile(name) }));
  };

  it("검색어는 앞뒤 공백을 걷고 대소문자 없이 이름 일부를 찾는다. %·_는 그 글자 그대로다", async () => {
    await seedNames("Report_2026.PDF", "100%완료.docx", "report-final.pdf");
    expect(await listOf({ q: "  report " })).toEqual(["report-final.pdf", "Report_2026.PDF"]);
    expect(await listOf({ q: "_" })).toEqual(["Report_2026.PDF", "업무_분담표.csv", "통합검색_요구사항_초안.txt"]);
    expect(await listOf({ q: "%" })).toEqual(["100%완료.docx"]);
    expect(await listOf({ q: "없는이름" })).toEqual([]);
    // 공백만 있으면 거르지 않는다
    expect(await listOf({ q: "   " })).toHaveLength(5);
  });

  it("검색어 100자는 받고 101자는 400, 알 수 없는 sort·type·favorite도 400", async () => {
    expect(must(await raw(`?q=${"가".repeat(100)}`)).items).toEqual([]);
    expect(failureOf(await raw(`?q=${"가".repeat(101)}`))).toEqual([400, DEMO_TEXT.invalidRequest]);
    for (const query of ["?sort=name", "?type=exe", "?type=", "?favorite=yes"]) expect(failureOf(await raw(query))[0], query).toBe(400);
    expect(must(await raw("?favorite=false")).items).toHaveLength(2);
  });

  it("오래된순은 id 오름차순으로 커서를 이어 받는다", async () => {
    await seedNames("c.txt");
    const first = must(await raw("?sort=oldest&size=2"));
    expect(first.items.map((file) => file.id)).toEqual([1, 2]);
    const second = must(await raw(`?sort=oldest&size=2&cursor=${first.nextCursor}`));
    expect(second).toMatchObject({ items: [{ id: 3 }], nextCursor: null });
  });

  it("종류는 마지막 확장자로 대소문자 없이 거르고, 확장자가 없으면 기타다", async () => {
    await seedNames("도면.DWG", "사진.JPEG", "README", "압축.tar.gz", "보고.hwpx");
    expect(await listOf({ type: "excel" })).toEqual(["업무_분담표.csv"]);
    expect(await listOf({ type: "image" })).toEqual(["사진.JPEG"]);
    expect(await listOf({ type: "archive" })).toEqual(["압축.tar.gz"]);
    expect(await listOf({ type: "hwp" })).toEqual(["보고.hwpx"]);
    expect(await listOf({ type: "other" })).toEqual(["README", "도면.DWG", "통합검색_요구사항_초안.txt"]);
    expect(await listOf({ type: "pdf", q: "도면" })).toEqual([]);
  });

  it("커서는 같은 조건에서만 쓸 수 있다. 조건이 다르면 400 INVALID_CURSOR", async () => {
    await seedNames("a1.txt", "a2.txt", "a3.txt");
    const searched = must(await raw("?q=a&size=1"));
    expect(searched.nextCursor).toMatch(/^\d+\./);
    expect(must(await raw(`?q=a&size=1&cursor=${searched.nextCursor}`)).items).toHaveLength(1);
    expect(failureOf(await raw(`?q=b&size=1&cursor=${searched.nextCursor}`))).toEqual([400, DEMO_TEXT.invalidCursor]);
    expect(failureOf(await raw(`?size=1&cursor=${searched.nextCursor}`))).toEqual([400, DEMO_TEXT.invalidCursor]);
    // 기본 조건의 커서(id만)를 검색에 쓰면 거절한다
    expect(failureOf(await raw("?q=a&cursor=5"))).toEqual([400, DEMO_TEXT.invalidCursor]);
    expect(failureOf(await raw("?cursor=5."))).toEqual([400, DEMO_TEXT.invalidCursor]);
  });

  it("즐겨찾기는 사용자마다 따로이고, 넣기·빼기를 다시 보내도 같은 결과(멱등)다", async () => {
    expect(must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: true }))).toBeNull();
    must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: true }));
    const mine = must(await fetchProjectFiles({ projectId: P1 })).items;
    expect(mine.map((file) => [file.id, file.favorite])).toEqual([[2, false], [1, true]]);
    expect(await listOf({ favorite: true })).toEqual(["통합검색_요구사항_초안.txt"]);
    as("u2");
    expect(await listOf({ favorite: true })).toEqual([]);
    as("u1");
    must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: false }));
    must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: false }));
    expect(await listOf({ favorite: true })).toEqual([]);
  });

  it("즐겨찾기는 파일 업로드 권한 없이 멤버면 된다. 멤버 아님 403, 없는 파일 404, 지운 파일의 즐겨찾기는 같이 지운다", async () => {
    state = {
      ...state,
      projects: state.projects.map((p) => (p.id === "p1" ? { ...p, initialActionScopes: { "DEVELOPER:FILE_UPLOAD": "NONE" } } : p)),
    };
    as("u2");
    expect(failureOf(await uploadProjectFile({ projectId: P1, file: textFile("x") }))[0]).toBe(403);
    expect(must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: true }))).toBeNull();
    as("u9");
    expect(failureOf(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: true }))[0]).toBe(403);
    as("u1");
    expect(failureOf(await setProjectFileFavorite({ projectId: P1, fileId: 99, favorite: true }))).toEqual([404, DEMO_TEXT.fileNotFound]);
    expect(failureOf(await setProjectFileFavorite({ projectId: 3, fileId: 1, favorite: true }))[0]).toBe(404);
    must(await deleteProjectFile({ projectId: P1, fileId: 1 }));
    expect(JSON.parse(storage.data.get(DEMO_FILES_STORAGE_KEY) ?? "{}").favorites).toEqual([]);
  });

  it("즐겨찾기가 생기기 전에 저장한 목록도 읽고, 옮긴 파일 응답에도 내 즐겨찾기가 있다", async () => {
    const old = { nextId: 3, files: [{ id: 1, projectId: "p1", originalName: "옛 파일.txt", contentType: "text/plain", sizeBytes: 3, uploaderId: 1, createdAt: "2026-11-05T01:30:00Z" }] };
    storage.data.set(DEMO_FILES_STORAGE_KEY, JSON.stringify(old));
    expect(must(await fetchProjectFiles({ projectId: P1 })).items).toMatchObject([{ id: 1, favorite: false }]);
    must(await setProjectFileFavorite({ projectId: P1, fileId: 1, favorite: true }));
    expect(must(await moveProjectFile({ projectId: P1, fileId: 1, folderId: null })).favorite).toBe(true);
  });
});
