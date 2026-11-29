import { useMemo } from "react";
import { useAuth } from "@/features/auth/authContext";
import { NOTE_TEXT, TASK_NOTE_TEXT } from "@/features/note/i18n/ko";
import { noteDisplayTitle, notesLinkedTo, ownedBy } from "@/features/note/utils/noteRules";
import { readNotesState } from "@/features/note/utils/noteStorage";
import { formatLabel } from "@/shared/i18n/store";

interface LinkedNotesSectionProps {
  taskId: string;
  userId: string;
  onOpen: (noteId: string) => void;
}

/**
 * 업무 상세의 '연결 노트'(FR-PSN-05 인수 기준: 업무 화면에 연결 노트 표시). 지금 사용자의 노트만 보인다.
 * 노트는 데모 저장소에만 있어 데모 모드에서만 보이고, 연결된 노트가 없으면 아무것도 그리지 않는다.
 */
export default function LinkedNotesSection({ taskId, userId, onOpen }: LinkedNotesSectionProps) {
  const { mode } = useAuth();
  const notes = useMemo(() => {
    if (mode !== "demo") return [];
    const mine = ownedBy(readNotesState(), userId);
    return notesLinkedTo(mine, userId, { kind: "task", id: taskId }).map((note) => ({
      id: note.id,
      title: noteDisplayTitle(note, mine.notes, (index) => formatLabel(NOTE_TEXT.untitled, { index })),
    }));
  }, [mode, taskId, userId]);

  if (notes.length === 0) return null;
  return (
    <section className="mt-5">
      <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
        {TASK_NOTE_TEXT.title}
        <span className="text-[11px] font-normal text-fg-subtle">{notes.length}</span>
      </h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {notes.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => onOpen(note.id)}
              aria-label={formatLabel(TASK_NOTE_TEXT.open, { name: note.title })}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] text-fg hover:bg-surface-hover"
            >
              <i className="ri-sticky-note-line text-fg-subtle" aria-hidden="true" />
              <span className="max-w-[220px] truncate">{note.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
