import { createContext, useCallback, useContext, useEffect } from "react";

/** 지금 화면이 AI 도우미에 알려 주는 맥락. 노트 화면은 열린 노트를 알려 "이 노트 요약해 줘"를 쓸 수 있게 한다 */
export interface AssistantNoteContext {
  noteId: number;
  title: string;
}

export interface AssistantContextValue {
  open: boolean;
  setOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  note: AssistantNoteContext | null;
  setNote: (note: AssistantNoteContext | null) => void;
}

const noop = () => undefined;
// 공급자(AssistantProvider) 밖(단독 화면 테스트 등)에서는 아무 일도 하지 않는다
export const AssistantContext = createContext<AssistantContextValue>({ open: false, setOpen: noop, note: null, setNote: noop });

export const useAssistant = () => useContext(AssistantContext);

/** 화면이 열린 노트를 AI 도우미에 알린다. 화면을 떠나거나 노트를 닫으면 지운다 */
export const useAssistantNote = function (noteId: number | null, title: string) {
  const { setNote } = useAssistant();
  const clear = useCallback(() => setNote(null), [setNote]);
  useEffect(() => {
    if (noteId === null) return clear();
    setNote({ noteId, title });
    return clear;
  }, [noteId, title, setNote, clear]);
};
