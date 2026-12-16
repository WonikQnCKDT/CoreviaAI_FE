// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectFileSpace, uploadProjectFile } from "@/features/file/api/projectFileApi";
import { personalFileSpace } from "@/features/file/api/personalFileApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

/** 멱등 키(request_id): 프로젝트 파일(08)은 보내고, 개인 파일(06-4, 멱등 키 없음)은 보내지 않는다 */

const fileDto = { id: 7, originalName: "a.txt", contentType: "text/plain", sizeBytes: 1, uploaderId: 5, createdAt: "2026-12-01T00:00:00Z", folderId: null };
const requestIdOf = (body: unknown) => (body instanceof FormData ? body.get("requestId") : undefined);

afterEach(() => vi.unstubAllGlobals());

describe("프로젝트 파일 올리기 requestId", () => {
  it("실패 뒤 같은 파일을 다시 올리면 같은 requestId를 보내고, 성공한 뒤 다시 올리면 새 값을 보낸다", async () => {
    let fail = true;
    const { calls } = stubFetch({ "POST /api/projects/1/files": () => (fail ? jsonFail(500, "저장소 오류") : jsonOk(fileDto)) });
    const file = new File(["x"], "a.txt");

    expect((await uploadProjectFile({ projectId: 1, file })).ok).toBe(false);
    fail = false;
    expect((await uploadProjectFile({ projectId: 1, file })).ok).toBe(true);
    expect((await uploadProjectFile({ projectId: 1, file })).ok).toBe(true);

    const [first, retry, next] = calls.map((call) => requestIdOf(call.body));
    expect(typeof first).toBe("string");
    expect(retry).toBe(first);
    expect(next).not.toBe(first);
  });

  it("다른 파일 객체나 다른 프로젝트면 새 requestId를 쓴다", async () => {
    const { calls } = stubFetch({
      "POST /api/projects/1/files": () => jsonFail(500, "저장소 오류"),
      "POST /api/projects/2/files": () => jsonFail(500, "저장소 오류"),
    });
    const file = new File(["x"], "a.txt");
    await uploadProjectFile({ projectId: 1, file });
    await uploadProjectFile({ projectId: 1, file: new File(["x"], "a.txt") });
    await uploadProjectFile({ projectId: 2, file });
    const ids = calls.map((call) => requestIdOf(call.body));
    expect(new Set(ids).size).toBe(3);
  });

  it("폴더 만들기는 넘긴 requestId를 본문에 넣는다", async () => {
    const { calls } = stubFetch({ "POST /api/projects/1/files/folders": () => jsonOk({ id: 3, name: "설계", parentId: null }) });
    await projectFileSpace(1).createFolder("설계", "rid-1");
    expect(calls[0].body).toEqual({ requestId: "rid-1", name: "설계" });
  });
});

describe("개인 파일은 requestId를 보내지 않는다", () => {
  it("올리기 multipart에 requestId 파트가 없고, 폴더 만들기 본문은 이름만 보낸다", async () => {
    const { calls } = stubFetch({
      "POST /api/me/files": () => jsonOk(fileDto),
      "POST /api/me/files/folders": () => jsonOk({ id: 3, name: "설계", parentId: null }),
    });
    await personalFileSpace.upload(new File(["x"], "a.txt"), new AbortController().signal);
    await personalFileSpace.createFolder("설계", "rid-1");
    expect(requestIdOf(calls[0].body)).toBeNull();
    expect(calls[1].body).toEqual({ name: "설계" });
  });
});
