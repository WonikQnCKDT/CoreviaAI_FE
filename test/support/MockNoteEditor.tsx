import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/react";
import type { Note } from "@/features/note/types";

/** Integration tests for the surrounding form use a textarea stand-in; NoteEditor itself has separate tests. */
export default function MockNoteEditor({
  note,
  bodyLabel,
  onMarkdownChange,
  onDirty,
  onEditorReady,
}: {
  note: Note;
  bodyLabel?: string;
  onMarkdownChange: (markdown: string) => void;
  onDirty: () => void;
  onEditorReady: (editor: Editor | null) => void;
}) {
  const textarea = useRef<HTMLTextAreaElement | null>(null);
  const handlers = useRef({ onEditorReady, note });
  handlers.current = { onEditorReady, note };

  useEffect(() => {
    const editor = {
      isDestroyed: false,
      getMarkdown: () => textarea.current?.value ?? handlers.current.note.markdown,
      chain: () => ({ focus: () => ({ run: () => textarea.current?.focus() }) }),
    } as unknown as Editor;
    handlers.current.onEditorReady(editor);
    return () => handlers.current.onEditorReady(null);
  }, []);

  return (
    <textarea
      ref={textarea}
      aria-label={bodyLabel ?? "노트 본문"}
      value={note.markdown}
      onChange={(event) => {
        onDirty();
        onMarkdownChange(event.target.value);
      }}
    />
  );
}
