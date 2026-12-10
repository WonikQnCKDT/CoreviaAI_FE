import { useCallback, useEffect, useRef, useState } from "react";
import { updateNote, type NotePatchInput } from "@/features/note/api/noteApi";
import type { SaveStatus } from "@/features/note/components/NoteToolbar";
import type { Note } from "@/features/note/types";
import type { ApiFailure } from "@/shared/api/client";

interface NoteSaverOptions {
  /** 저장이 끝난 노트(서버 응답). 수정 시각 등을 반영한다 */
  onSaved: (note: Note) => void;
  onFailed: (failure: ApiFailure) => void;
}

/**
 * 노트 제목·본문 자동 저장 대기열. 노트마다 요청을 하나씩만 보내 순서를 지킨다
 * (앞 요청이 끝나기 전에 바뀐 내용은 모아 두었다가 이어서 보낸다).
 * 빈 제목은 서버가 받지 않아 보내지 않는다(서버 제목은 그대로 남는다).
 * 화면을 떠날 때 기다리던 변경은 바로 보낸다.
 */
export const useNoteSaver = function ({ onSaved, onFailed }: NoteSaverOptions) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const pending = useRef(new Map<string, NotePatchInput>());
  const running = useRef(new Set<string>());
  const timers = useRef(new Map<string, number>());
  const dirty = useRef(false);
  const failed = useRef(false);
  const mounted = useRef(true);
  const handlers = useRef({ onSaved, onFailed });

  useEffect(() => {
    handlers.current = { onSaved, onFailed };
  });

  const refresh = useCallback(() => {
    if (!mounted.current) return;
    const busy = dirty.current || pending.current.size > 0 || running.current.size > 0;
    setStatus(busy ? "saving" : failed.current ? "failed" : "saved");
  }, []);

  const send = useCallback(
    async (noteId: string) => {
      const timer = timers.current.get(noteId);
      if (timer !== undefined) window.clearTimeout(timer);
      timers.current.delete(noteId);
      if (running.current.has(noteId)) return;
      const patch = pending.current.get(noteId);
      pending.current.delete(noteId);
      if (!patch || Object.keys(patch).length === 0) {
        refresh();
        return;
      }
      running.current.add(noteId);
      refresh();
      const result = await updateNote({ noteId, patch });
      running.current.delete(noteId);
      if (mounted.current) {
        failed.current = !result.ok;
        if (result.ok === true) handlers.current.onSaved(result.data);
        if (result.ok === false) handlers.current.onFailed(result.failure);
      }
      if (pending.current.has(noteId)) void send(noteId);
      else refresh();
    },
    [refresh],
  );

  /** 바뀐 항목을 모아 delayMs 뒤에 보낸다(0이면 바로) */
  const queue = useCallback(
    (noteId: string, patch: NotePatchInput, delayMs = 0) => {
      dirty.current = false;
      const merged = { ...pending.current.get(noteId), ...patch };
      if (merged.title !== undefined && !merged.title.trim()) delete merged.title;
      pending.current.set(noteId, merged);
      const timer = timers.current.get(noteId);
      if (timer !== undefined) window.clearTimeout(timer);
      if (delayMs > 0) timers.current.set(noteId, window.setTimeout(() => void send(noteId), delayMs));
      else void send(noteId);
      refresh();
    },
    [send, refresh],
  );

  /** 입력했지만 아직 넘겨받지 않은 변경이 있음('저장 중' 표시) */
  const markDirty = useCallback(() => {
    dirty.current = true;
    refresh();
  }, [refresh]);

  /** 보내기 전에 막힌 변경(예: 본문 길이 초과)을 저장 실패로 표시한다 */
  const markFailed = useCallback(() => {
    dirty.current = false;
    failed.current = true;
    refresh();
  }, [refresh]);

  /** 지우는 노트의 기다리던 변경은 버린다 */
  const drop = useCallback(
    (noteId: string) => {
      const timer = timers.current.get(noteId);
      if (timer !== undefined) window.clearTimeout(timer);
      timers.current.delete(noteId);
      pending.current.delete(noteId);
      refresh();
    },
    [refresh],
  );

  useEffect(() => {
    mounted.current = true;
    const waiting = pending.current;
    return () => {
      mounted.current = false;
      Array.from(waiting.keys()).forEach((noteId) => void send(noteId));
    };
  }, [send]);

  return { status, queue, markDirty, markFailed, drop };
};
