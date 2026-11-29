// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noteSeed } from "@/mocks/notes";
import { NOTES_STORAGE_KEY, readNotesState, writeNotesState } from "@/features/note/utils/noteStorage";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("데모 노트 저장소", () => {
  it("저장값이 없거나 JSON·형식이 깨졌으면 시드로 시작한다(시드 원본은 바뀌지 않는다)", () => {
    expect(readNotesState()).toEqual(noteSeed);
    localStorage.setItem(NOTES_STORAGE_KEY, "{broken");
    expect(readNotesState()).toEqual(noteSeed);
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify({ folders: "x" }));
    expect(readNotesState()).toEqual(noteSeed);
    readNotesState().notes.pop();
    expect(readNotesState().notes).toHaveLength(noteSeed.notes.length);
  });

  it("저장한 값을 다시 읽는다(새로고침 후 구조 유지)", () => {
    const state = { folders: [{ id: "f", ownerId: "u1", name: "폴더", parentId: null, order: 1 }], notes: [] };
    expect(writeNotesState(state)).toBe(true);
    expect(readNotesState()).toEqual(state);
  });

  it("저장 공간이 부족하면 false", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(writeNotesState({ folders: [], notes: [] })).toBe(false);
  });
});

describe("시드", () => {
  it("u1·u2 노트가 있고, 모든 노트는 같은 사람의 폴더나 최상위에 있다", () => {
    const owners = new Set(noteSeed.notes.map((note) => note.ownerId));
    expect(owners).toEqual(new Set(["u1", "u2"]));
    noteSeed.notes.forEach((note) => {
      if (note.folderId === null) return;
      expect(noteSeed.folders.find((folder) => folder.id === note.folderId)?.ownerId).toBe(note.ownerId);
    });
  });
});
