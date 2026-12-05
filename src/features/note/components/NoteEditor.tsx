import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import NoteTableControls from "@/features/note/components/NoteTableControls";
import { noteExtensions } from "@/features/note/editor/noteExtensions";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { NOTE_TITLE_MAX } from "@/features/note/utils/noteRules";
import type { Note } from "@/features/note/types";

interface NoteEditorProps {
  note: Note;
  /** 노트 제목과 날짜·업무 필드가 별도인 문서 안에서 본문 편집기만 재사용한다. */
  hideTitle?: boolean;
  /** 독립된 업무일지·회의록 편집기에서 문서명을 본문 접근성 이름으로 쓴다. */
  bodyLabel?: string;
  onTitleChange: (value: string) => void;
  /** 입력이 멈춘 뒤 Markdown 본문을 넘긴다 */
  onMarkdownChange: (markdown: string) => void;
  /** 입력하자마자(저장 전) 알린다. '저장 중' 표시용 */
  onDirty: () => void;
  onEditorReady: (editor: Editor | null) => void;
}

/** 입력을 멈춘 뒤 저장까지 기다리는 시간 */
const SAVE_DELAY_MS = 400;

type SlashKey = "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "table" | "quote" | "code" | "divider";

/** '/' 메뉴 항목(Figma '/ 작성시 화면'). hint는 오른쪽의 짧은 설명 */
const SLASH_ITEMS: { key: SlashKey; icon: string; label: () => string; hint: () => string }[] = [
  { key: "h1", icon: "ri-h-1", label: () => NOTE_TEXT.heading1, hint: () => NOTE_TEXT.slashHintH1 },
  { key: "h2", icon: "ri-h-2", label: () => NOTE_TEXT.heading2, hint: () => NOTE_TEXT.slashHintH2 },
  { key: "h3", icon: "ri-h-3", label: () => NOTE_TEXT.heading3, hint: () => NOTE_TEXT.slashHintH3 },
  { key: "bullet", icon: "ri-list-unordered", label: () => NOTE_TEXT.bulletList, hint: () => NOTE_TEXT.slashHintBullet },
  { key: "ordered", icon: "ri-list-ordered", label: () => NOTE_TEXT.orderedList, hint: () => NOTE_TEXT.slashHintOrdered },
  { key: "task", icon: "ri-checkbox-circle-line", label: () => NOTE_TEXT.checklist, hint: () => NOTE_TEXT.slashHintTask },
  { key: "table", icon: "ri-table-line", label: () => NOTE_TEXT.slashTable, hint: () => NOTE_TEXT.slashHintTable },
  { key: "quote", icon: "ri-double-quotes-l", label: () => NOTE_TEXT.quote, hint: () => NOTE_TEXT.slashHintQuote },
  { key: "code", icon: "ri-code-box-line", label: () => NOTE_TEXT.codeBlock, hint: () => NOTE_TEXT.slashHintCode },
  { key: "divider", icon: "ri-separator", label: () => NOTE_TEXT.divider, hint: () => NOTE_TEXT.slashHintDivider },
];

const runBlock = function (editor: Editor, key: SlashKey) {
  const chain = editor.chain().focus();
  if (key === "h1") chain.toggleHeading({ level: 1 }).run();
  else if (key === "h2") chain.toggleHeading({ level: 2 }).run();
  else if (key === "h3") chain.toggleHeading({ level: 3 }).run();
  else if (key === "bullet") chain.toggleBulletList().run();
  else if (key === "ordered") chain.toggleOrderedList().run();
  else if (key === "task") chain.toggleTaskList().run();
  else if (key === "table") chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  else if (key === "quote") chain.toggleBlockquote().run();
  else if (key === "code") chain.toggleCodeBlock().run();
  else chain.setHorizontalRule().run();
};

/**
 * 노트 제목과 본문 편집기. 노트를 바꾸면(key) 새로 만든다.
 * 본문은 입력이 멈춘 뒤 Markdown으로 넘기고, 화면을 떠날 때 남은 변경을 바로 넘긴다.
 * 빈 줄에서 '/'를 입력하면 블록 메뉴가 열린다. 위·아래 방향키로 고르고 Enter로 넣으며, Esc로 닫는다
 * (편집기에 focus가 있는 채로 메뉴를 다룬다). 표 안에 커서가 있으면 행·열 편집 도구가 보인다.
 */
export default function NoteEditor({ note, hideTitle = false, bodyLabel = NOTE_TEXT.bodyLabel, onTitleChange, onMarkdownChange, onDirty, onEditorReady }: NoteEditorProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | null>(null);
  const pending = useRef<Editor | null>(null);
  const handlers = useRef({ onMarkdownChange, onDirty, onEditorReady });
  const [empty, setEmpty] = useState(!note.markdown.trim());
  const [slash, setSlash] = useState<{ top: number; left: number; from: number } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  /** 편집기 키 입력 처리(useEditor 설정은 처음 한 번만 읽혀서 최신 메뉴 상태는 ref로 넘긴다) */
  const slashKeys = useRef<(event: KeyboardEvent) => boolean>(() => false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    handlers.current = { onMarkdownChange, onDirty, onEditorReady };
  });

  const flush = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const instance = pending.current;
    pending.current = null;
    if (instance && !instance.isDestroyed) handlers.current.onMarkdownChange(instance.getMarkdown());
  }, []);

  const editor = useEditor({
    extensions: noteExtensions,
    content: note.markdown,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "note-prose", spellcheck: "false", "aria-label": bodyLabel, "aria-multiline": "true" },
      handleKeyDown: (_view, event) => slashKeys.current(event),
    },
    onUpdate: ({ editor: instance }) => {
      setEmpty(instance.isEmpty);
      handlers.current.onDirty();
      pending.current = instance;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_DELAY_MS);

      const { $from } = instance.state.selection;
      const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
      if (before === "/") {
        const wrap = wrapRef.current?.getBoundingClientRect();
        const coords = instance.view.coordsAtPos($from.pos);
        setSlash({ top: coords.bottom - (wrap?.top ?? 0) + 6, left: Math.max(8, coords.left - (wrap?.left ?? 0) - 24), from: $from.pos - 1 });
        setSlashIndex(0);
      } else {
        setSlash(null);
      }
    },
  });

  // 편집기가 만들어지거나 바뀔 때마다 툴바에 넘긴다(개발 모드에서 다시 만들어져도 툴바가 지난 편집기를 잡지 않게)
  useEffect(() => {
    handlers.current.onEditorReady(editor);
  }, [editor]);

  useEffect(
    () => () => {
      flush();
      handlers.current.onEditorReady(null);
    },
    [flush],
  );

  const pickBlock = useCallback(
    (key: SlashKey) => {
      if (!editor || !slash) return;
      editor.chain().focus().deleteRange({ from: slash.from, to: slash.from + 1 }).run();
      setSlash(null);
      runBlock(editor, key);
    },
    [editor, slash],
  );

  // 메뉴가 열려 있으면 방향키·Enter·Esc를 메뉴가 받는다(편집기에는 전달하지 않는다)
  useEffect(() => {
    slashKeys.current = (event) => {
      if (!slash) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSlashIndex((prev) => (prev + step + SLASH_ITEMS.length) % SLASH_ITEMS.length);
        return true;
      }
      if (event.key === "Enter") {
        pickBlock(SLASH_ITEMS[slashIndex].key);
        return true;
      }
      if (event.key === "Escape") {
        setSlash(null);
        return true;
      }
      return false;
    };
  }, [slash, slashIndex, pickBlock]);

  // 고른 항목이 보이도록 목록을 스크롤한다
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${slashIndex}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [slashIndex]);

  return (
    <div ref={wrapRef} className="relative">
      {!hideTitle && (
        <>
          <input
            value={note.title}
            maxLength={NOTE_TITLE_MAX}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder={NOTE_TEXT.titlePlaceholder}
            aria-label={NOTE_TEXT.titleLabel}
            className="w-full border-0 bg-transparent p-0 text-[26px] font-bold leading-snug tracking-tight text-fg-strong outline-none placeholder:text-fg-placeholder"
          />
          <div className="mt-3 h-px w-full bg-surface-strong" />
        </>
      )}
      <div className={`note-editor-shell ${hideTitle ? "" : "mt-3"} ${empty ? "is-empty" : ""}`} data-placeholder={NOTE_TEXT.bodyPlaceholder}>
        <EditorContent editor={editor} />
      </div>

      <NoteTableControls editor={editor} containerRef={wrapRef} />

      {slash && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={NOTE_TEXT.slashMenu}
          style={{ top: slash.top, left: slash.left }}
          className="absolute z-30 max-h-[320px] w-60 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-panel"
        >
          {SLASH_ITEMS.map((item, index) => (
            <button
              key={item.key}
              type="button"
              role="option"
              aria-selected={index === slashIndex}
              data-index={index}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setSlashIndex(index)}
              onClick={() => pickBlock(item.key)}
              className={`flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] text-fg ${index === slashIndex ? "bg-surface-hover" : ""}`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-line text-[13px] text-fg-selected">
                <i className={item.icon} aria-hidden="true" />
              </span>
              <span className="flex-1 truncate">{item.label()}</span>
              <span className="shrink-0 text-[10.5px] text-fg-placeholder">{item.hint()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
