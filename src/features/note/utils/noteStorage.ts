import { noteSeed } from "@/mocks/notes";
import type { NotesState } from "@/features/note/types";
import { parseNotesState } from "@/features/note/utils/noteRules";

/**
 * 데모 노트 저장소. 서버 노트 API가 아직 없어 이 브라우저(localStorage)에만 둔다.
 * 실제 서비스에서는 사내 서버에 저장한다(FR-PSN-05). 저장값이 없거나 깨졌으면 시드로 시작한다.
 */
/** v2: 순서·노트 링크·새 데모 데이터(이전 v1 저장값은 쓰지 않고 새 시드로 시작한다) */
export const NOTES_STORAGE_KEY = "coreviaai-demo-notes-v2";

const seed = (): NotesState => structuredClone(noteSeed);

export const readNotesState = function (): NotesState {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (raw) return parseNotesState(JSON.parse(raw)) ?? seed();
  } catch {
    // 읽지 못하면(JSON이 깨졌거나 저장소를 쓸 수 없으면) 시드로 시작한다.
  }
  return seed();
};

/** 저장에 성공하면 true. 저장 공간이 부족하거나 막혀 있으면 false(화면이 사용자에게 알린다) */
export const writeNotesState = function (state: NotesState): boolean {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
};
