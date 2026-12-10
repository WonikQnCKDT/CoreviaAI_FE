import { noteSeed } from "@/mocks/notes";
import type { NotesState } from "@/features/note/types";
import { parseNotesState } from "@/features/note/utils/noteRules";

/**
 * 데모 노트 저장값(이 브라우저 localStorage). 데모 노트 API(src/mocks/demoApi/notes.ts)가 같은 키에 읽고 쓰고,
 * 업무 상세의 연결 노트(데모 전용)가 여기서 읽는다. 저장값이 없거나 깨졌으면 시드로 시작한다.
 */
/** v3: 서비스 기획 PM 업무 노트로 바꾼 데모 데이터(이전 저장값은 쓰지 않고 새 시드로 시작한다) */
export const NOTES_STORAGE_KEY = "coreviaai-demo-notes-v3";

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
