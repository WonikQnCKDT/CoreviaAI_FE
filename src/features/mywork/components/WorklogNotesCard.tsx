import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAllNotes } from "@/features/note/api/noteApi";
import type { Note } from "@/features/note/types";
import { notesTagSearchPath } from "@/features/note/utils/noteRules";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { interpretScheduleFailure, kstDateOf } from "@/features/mywork/utils/scheduleRules";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate, weekdayOf } from "@/utils/date";

/** 카드에 보이는 최근 노트 수. 나머지는 노트 화면에서 본다 */
export const WORKLOG_NOTES_SHOWN = 10;

type NotesState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; notes: Note[] };

/**
 * 업무일지 탭 오른쪽: 업무일지 태그가 붙은 내 노트를 최근 수정순으로 보이고, 누르면 그 노트를 연다.
 * 업무일지는 노트에서 쓴다(12-07 노트로 옮김). 전체는 노트 화면의 #업무일지 검색으로 본다.
 */
export default function WorklogNotesCard() {
  const [state, setState] = useState<NotesState>({ phase: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: "loading" });
    void fetchAllNotes({ signal: controller.signal, tag: "WORKLOG" }).then((result) => {
      if (controller.signal.aborted) return;
      setState(
        result.ok === true
          ? {
              phase: "ready",
              // 서버가 tag=WORKLOG로 걸러 주지만, 태그가 없는 노트가 섞여 와도 보이지 않게 한 번 더 거른다
              notes: result.data.notes.filter((note) => note.tags.includes("WORKLOG")).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
            }
          : { phase: "error", message: interpretScheduleFailure("load", result.failure).message },
      );
    });
  }, []);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const notes = state.phase === "ready" ? state.notes : [];
  const shown = notes.slice(0, WORKLOG_NOTES_SHOWN);

  return (
    <section className="card p-4" aria-labelledby="worklog-notes-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="worklog-notes-title" className="text-[14px] font-semibold text-foreground-950">
          {WORKLOG_TEXT.notesTitle}
        </h2>
        {notes.length > WORKLOG_NOTES_SHOWN && (
          <span className="text-[12px] text-foreground-500">{formatLabel(WORKLOG_TEXT.notesCount, { shown: shown.length, total: notes.length })}</span>
        )}
      </div>

      {state.phase === "loading" && (
        <p role="status" className="py-6 text-center text-[13px] text-foreground-500">
          {WORKLOG_TEXT.notesLoading}
        </p>
      )}
      {state.phase === "error" && (
        <EmptyState
          tone="danger"
          icon="ri-error-warning-line"
          title={WORKLOG_TEXT.notesLoadFailed}
          description={state.message}
          action={
            <button type="button" className="btn-outline" onClick={load}>
              {WORKLOG_TEXT.retry}
            </button>
          }
        />
      )}
      {state.phase === "ready" && notes.length === 0 && (
        <EmptyState icon="ri-sticky-note-line" title={WORKLOG_TEXT.notesEmpty} description={WORKLOG_TEXT.notesEmptyHint} />
      )}
      {shown.length > 0 && (
        <ul className="mt-2 divide-y divide-background-200">
          {shown.map((note) => {
            const day = kstDateOf(note.updatedAt);
            return (
              <li key={note.id}>
                <Link
                  className="block rounded-md px-1 py-2.5 transition hover:bg-background-100"
                  to={`/notes?note=${encodeURIComponent(note.id)}`}
                >
                  <span className="block truncate text-[13.5px] font-medium text-foreground-900">{note.title.trim() || WORKLOG_TEXT.untitled}</span>
                  <span className="mt-0.5 block text-[12px] text-foreground-500">
                    {formatLabel(WORKLOG_TEXT.notesUpdated, { date: formatDate(day), weekday: weekdayOf(day) })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Link
        to={notesTagSearchPath("WORKLOG")}
        className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary-700 hover:underline"
      >
        {WORKLOG_TEXT.notesAll}
        <i className="ri-arrow-right-line" aria-hidden="true" />
      </Link>
    </section>
  );
}
