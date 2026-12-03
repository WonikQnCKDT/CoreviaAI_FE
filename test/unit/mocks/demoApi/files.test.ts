import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteProjectFile, downloadProjectFile, fetchProjectFiles, uploadProjectFile } from "@/features/file/api/projectFileApi";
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
