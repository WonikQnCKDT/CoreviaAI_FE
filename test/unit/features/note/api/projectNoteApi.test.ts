import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteProjectNoteFolder, renameProjectNoteFolder } from "@/features/note/api/projectNoteApi";
import { jsonOk, stubFetch } from "@test/support/appHarness";

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("프로젝트 노트 폴더 API", () => {
  it("폴더 이름을 trim해 PATCH 요청하고 서버 폴더를 반환한다", async () => {
    const folder = { id: 9, parentId: 2, name: "회의", sortOrder: 1, defaultFolder: true };
    const { calls } = stubFetch({ "PATCH /api/projects/4/note-folders/9": () => jsonOk(folder) });

    const result = await renameProjectNoteFolder(4, 9, "  회의  ");

    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/api/projects/4/note-folders/9", body: { name: "회의" } });
    expect(result).toEqual({ ok: true, data: folder });
  });

  it("폴더 삭제는 204 응답을 null 성공으로 반환한다", async () => {
    const { calls } = stubFetch({ "DELETE /api/projects/4/note-folders/9": () => jsonOk(null) });

    const result = await deleteProjectNoteFolder(4, 9);

    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/api/projects/4/note-folders/9" });
    expect(result).toEqual({ ok: true, data: null });
  });

  it("서버의 비어 있지 않은 폴더 오류를 호출자에게 보존한다", async () => {
    stubFetch({
      "DELETE /api/projects/4/note-folders/9": () => new Response(
        JSON.stringify({ success: false, error: { code: "NOTE_FOLDER_NOT_EMPTY", message: "폴더가 비어 있지 않습니다" } }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    });

    expect(await deleteProjectNoteFolder(4, 9)).toMatchObject({
      ok: false,
      failure: { kind: "http", status: 409, code: "NOTE_FOLDER_NOT_EMPTY" },
    });
  });
});
