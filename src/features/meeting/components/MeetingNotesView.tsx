import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import MeetingCreateDialog from "@/features/meeting/components/MeetingCreateDialog";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import { meetingNotesOf } from "@/features/meeting/utils/meetingNoteRules";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { kstDateOf } from "@/features/mywork/utils/scheduleRules";
import { fetchNote } from "@/features/note/api/noteApi";
import { fetchProjectNotes, type ProjectNoteSummary } from "@/features/note/api/projectNoteApi";
import type { Note } from "@/features/note/types";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate, weekdayOf } from "@/utils/date";

/** 검색어 최대 길이. 제목(노트 제목 최대 길이)보다 길면 맞는 것이 없다 */
const SEARCH_MAX = 200;

type ListState = { phase: "loading" } | { phase: "failed" } | { phase: "unavailable" } | { phase: "ready"; notes: ProjectNoteSummary[] };
type DetailState = { phase: "loading" } | { phase: "failed" } | { phase: "ready"; note: Note };

/** 수정 시각을 KST 날짜와 요일로 보인다. 잘못된 값이면 빈 문자열 */
const updatedLabel = (iso: string) => {
  if (Number.isNaN(Date.parse(iso))) return "";
  const date = kstDateOf(iso);
  return formatLabel(MEETING_TEXT.updated, { date: formatDate(date), weekday: weekdayOf(date) });
};

/**
 * 프로젝트 상세 회의록 탭(SCRUM-191: 회의록은 노트 문서로 작성한다).
 * 이 프로젝트에 공유된 노트(GET /projects/{id}/project-notes) 중 '회의록' 태그 노트를 왼쪽에 보이고,
 * 고른 노트의 본문을 오른쪽에 읽기 전용으로 보인다. [새 회의록]은 회의록 태그 노트를 만들어 노트 편집기로 보내고, 수정도 노트 화면에서 한다.
 * 서버가 태그 조건을 받지 않아 FE에서 거른다. 다른 멤버가 쓴 노트는 노트 화면 목록에 없어 이 탭에서만 읽는다.
 */
export default function MeetingNotesView({ projectId }: { projectId: number }) {
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailState>({ phase: "loading" });
  const [detailRevision, setDetailRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const listController = useRef<AbortController | null>(null);

  const loadList = useCallback(() => {
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    setList({ phase: "loading" });
    void fetchProjectNotes(projectId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        if (result.failure.kind === "aborted") return;
        // BE: 볼 수 없는 프로젝트·노트 기능 꺼짐은 404 PROJECT_NOT_FOUND
        setList(result.failure.kind === "http" && result.failure.status === 404 ? { phase: "unavailable" } : { phase: "failed" });
        return;
      }
      const notes = meetingNotesOf(result.data);
      setList({ phase: "ready", notes });
      setSelectedId((prev) => (prev && notes.some((note) => note.id === prev) ? prev : (notes[0]?.id ?? null)));
    });
  }, [projectId]);

  useEffect(() => {
    loadList();
    return () => listController.current?.abort();
  }, [loadList]);

  const notes = useMemo(() => (list.phase === "ready" ? list.notes : []), [list]);
  const keyword = query.trim().toLowerCase();
  const shown = useMemo(() => (keyword ? notes.filter((note) => note.title.toLowerCase().includes(keyword)) : notes), [notes, keyword]);
  // 검색으로 고른 회의록이 목록에서 빠지면 오른쪽을 비운다
  const activeId = selectedId && shown.some((note) => note.id === selectedId) ? selectedId : null;

  useEffect(() => {
    if (!activeId) return;
    const controller = new AbortController();
    setDetail({ phase: "loading" });
    void fetchNote({ noteId: activeId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        if (result.failure.kind !== "aborted") setDetail({ phase: "failed" });
        return;
      }
      setDetail({ phase: "ready", note: result.data });
    });
    return () => controller.abort();
  }, [activeId, detailRevision]);

  const newButton = (
    <>
      <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
        <i className="ri-add-line" aria-hidden="true" /> {MEETING_TEXT.newMeeting}
      </button>
      <MeetingCreateDialog projectId={projectId} open={creating} onClose={() => setCreating(false)} />
    </>
  );

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h3 className="text-[14px] font-semibold text-foreground-950">{MEETING_TEXT.title}</h3>
        <p className="mt-0.5 text-[11.5px] text-foreground-500">{MEETING_TEXT.description}</p>
      </div>
      {list.phase !== "unavailable" && newButton}
    </div>
  );

  if (list.phase !== "ready") {
    return (
      <div className="space-y-3">
        {header}
        <div className="card p-4">
          {list.phase === "loading" && (
            <p role="status" className="py-8 text-center text-[12.5px] text-foreground-500">
              {MEETING_TEXT.loading}
            </p>
          )}
          {list.phase === "unavailable" && <EmptyState icon="ri-lock-line" title={MEETING_TEXT.unavailable} />}
          {list.phase === "failed" && (
            <EmptyState
              tone="danger"
              icon="ri-error-warning-line"
              title={MEETING_TEXT.loadFailed}
              action={
                <button type="button" className="btn-outline" onClick={loadList}>
                  {MEETING_TEXT.retry}
                </button>
              }
            />
          )}
        </div>
      </div>
    );
  }

  if (notes.length === 0) {
    return (
      <div className="space-y-3">
        {header}
        <div className="card p-4">
          <EmptyState icon="ri-file-text-line" title={MEETING_TEXT.empty} description={MEETING_TEXT.emptyHint} />
        </div>
      </div>
    );
  }

  const detailBody = () => {
    if (!activeId) return <p className="py-10 text-center text-[12.5px] text-foreground-500">{MEETING_TEXT.select}</p>;
    if (detail.phase === "loading") {
      return (
        <p role="status" className="py-10 text-center text-[12.5px] text-foreground-500">
          {MEETING_TEXT.detailLoading}
        </p>
      );
    }
    if (detail.phase === "failed") {
      return (
        <EmptyState
          tone="danger"
          icon="ri-error-warning-line"
          title={MEETING_TEXT.detailFailed}
          action={
            <button type="button" className="btn-outline" onClick={() => setDetailRevision((value) => value + 1)}>
              {MEETING_TEXT.retry}
            </button>
          }
        />
      );
    }
    const { note } = detail;
    const title = note.title.trim() || MEETING_TEXT.untitled;
    return (
      <article aria-label={title} className="space-y-3">
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-background-200 pb-3">
          <div className="min-w-0">
            <h4 className="break-words text-[15px] font-semibold text-foreground-950">{title}</h4>
            <p className="mt-0.5 text-[11.5px] text-foreground-500">{updatedLabel(note.updatedAt)}</p>
          </div>
          {note.readOnly ? (
            <span className="text-[11.5px] text-foreground-500">{MEETING_TEXT.readOnlyNote}</span>
          ) : (
            <Link to={`${PROJECT_NOTES_PATH}?${new URLSearchParams({ note: note.id })}`} className="btn-outline">
              {MEETING_TEXT.openInNotes} <i className="ri-arrow-right-up-line" aria-hidden="true" />
            </Link>
          )}
        </header>
        {note.markdown.trim() ? (
          <div className="text-[13px] leading-relaxed text-foreground-800">
            <MarkdownPreview source={note.markdown} />
          </div>
        ) : (
          <p className="text-[12.5px] text-foreground-500">{MEETING_TEXT.emptyBody}</p>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-3">
      {header}
      <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
        <aside className="card space-y-2 self-start p-3">
          <input
            type="search"
            className="field w-full text-[12.5px]"
            maxLength={SEARCH_MAX}
            aria-label={MEETING_TEXT.searchLabel}
            placeholder={MEETING_TEXT.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <p className="px-1 text-[11.5px] text-foreground-500">{formatLabel(MEETING_TEXT.count, { count: shown.length })}</p>
          {shown.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-foreground-500">{MEETING_TEXT.emptySearch}</p>
          ) : (
            <ul className="space-y-1">
              {shown.map((note) => {
                const selected = note.id === activeId;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedId(note.id)}
                      className={`w-full rounded-md border-l-2 px-2.5 py-2 text-left ${selected ? "border-primary-500 bg-primary-50 text-primary-800" : "border-transparent hover:bg-background-100"}`}
                    >
                      <span className="block truncate text-[12.5px] font-medium">{note.title.trim() || MEETING_TEXT.untitled}</span>
                      <span className="block text-[11px] text-foreground-500">{updatedLabel(note.updatedAt)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
        <section className="card min-w-0 p-4">
          {detailBody()}
        </section>
      </div>
    </div>
  );
}
