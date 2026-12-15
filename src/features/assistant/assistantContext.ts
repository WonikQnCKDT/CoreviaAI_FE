import { createContext, useCallback, useContext, useEffect } from "react";

/** 지금 화면이 AI 도우미에 알려 주는 맥락. 노트 화면은 열린 노트를 알려 "이 노트 요약해 줘"를 쓸 수 있게 한다 */
export interface AssistantNoteContext {
  noteId: number;
  title: string;
}

/** 패널 폭(px). 사용자가 끌어서 바꾸며, 화면이 좁으면 그 화면에 맞춰 줄인다 */
export const ASSISTANT_WIDTH_MIN = 360;
export const ASSISTANT_WIDTH_MAX = 800;
export const ASSISTANT_WIDTH_DEFAULT = 420;
/** 패널을 넓혀도 본문이 이만큼은 남게 한다 */
const CONTENT_MIN = 480;
/**
 * 이 폭(Tailwind sm)보다 좁으면 패널이 본문 옆에 놓이지 못하고 화면을 덮는다.
 * 그래서 창을 이 폭 아래로 줄이면 패널을 닫아 보던 화면만 남기고, 카드로 다른 화면에 갈 때도 닫는다.
 */
export const ASSISTANT_SIDE_BY_SIDE_MIN = 640;

/** 폭을 허용 범위로 맞춘다. 창이 좁으면 본문 최소 폭을 남기는 데까지만 넓힌다(그래도 최솟값 아래로는 줄이지 않는다) */
export const clampAssistantWidth = function (width: number, viewport: number): number {
  const max = Math.max(ASSISTANT_WIDTH_MIN, Math.min(ASSISTANT_WIDTH_MAX, viewport - CONTENT_MIN));
  if (!Number.isFinite(width)) return Math.min(ASSISTANT_WIDTH_DEFAULT, max);
  return Math.round(Math.min(Math.max(width, ASSISTANT_WIDTH_MIN), max));
};

export interface AssistantContextValue {
  open: boolean;
  width: number;
  setWidth: (width: number) => void;
  setOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  note: AssistantNoteContext | null;
  setNote: (note: AssistantNoteContext | null) => void;
}

const noop = () => undefined;
// 공급자(AssistantProvider) 밖(단독 화면 테스트 등)에서는 아무 일도 하지 않는다
export const AssistantContext = createContext<AssistantContextValue>({ open: false, width: ASSISTANT_WIDTH_DEFAULT, setWidth: noop, setOpen: noop, note: null, setNote: noop });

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
