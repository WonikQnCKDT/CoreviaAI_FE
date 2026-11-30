import { useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import ToolbarMenu, { MenuDivider, MenuItem } from "@/features/note/components/ToolbarMenu";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { isSafeLinkUrl } from "@/features/note/utils/noteRules";

export type SaveStatus = "saved" | "saving" | "failed";

interface NoteToolbarProps {
  editor: Editor | null;
  saveStatus: SaveStatus;
  onExport: () => void;
  onImport: (file: File) => void;
  onOpenNewWindow: () => void;
}

const ICON_BTN = "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[15px] text-fg hover:bg-surface-strong disabled:cursor-not-allowed disabled:opacity-40";
const Separator = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-line" aria-hidden="true" />;
/** 마우스로 누를 때 버튼이 focus를 가져가지 않게 해 편집기의 선택 영역·커서를 그대로 둔다(키보드 조작은 그대로) */
const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault();

/**
 * 노트 서식 도구(Figma '노트' 툴바). Markdown으로 저장할 수 있는 서식만 둔다.
 * 공개 범위는 MVP에서 '나만 보기' 하나라 바꾸는 메뉴 없이 표시만 한다.
 */
export default function NoteToolbar({ editor, saveStatus, onExport, onImport, onOpenNewWindow }: NoteToolbarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState("");
  // 커서가 움직이면 굵게·목록 같은 버튼의 눌림 상태를 다시 그린다
  const active = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      taskList: Boolean(instance?.isActive("taskList")),
      bold: Boolean(instance?.isActive("bold")),
      italic: Boolean(instance?.isActive("italic")),
      underline: Boolean(instance?.isActive("underline")),
      strike: Boolean(instance?.isActive("strike")),
      bulletList: Boolean(instance?.isActive("bulletList")),
      orderedList: Boolean(instance?.isActive("orderedList")),
    }),
  });

  const toggleButton = (label: string, icon: string, active: boolean, run: () => void) => (
    <button type="button" onMouseDown={keepSelection} className={`${ICON_BTN} ${active ? "bg-surface-selected text-fg-selected" : ""}`} aria-label={label} aria-pressed={active} title={label} disabled={!editor} onClick={run}>
      <i className={icon} aria-hidden="true" />
    </button>
  );

  const applyLink = (close: () => void) => {
    if (!editor) return;
    const url = linkValue.trim();
    if (!isSafeLinkUrl(url)) {
      setLinkError(NOTE_TEXT.linkInvalid);
      return;
    }
    // 고른 글자가 있으면 그 글자를 링크로, 없으면 주소를 글자로 넣어 링크로 만든다
    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinkValue("");
    setLinkError("");
    close();
  };

  const statusText = saveStatus === "saving" ? NOTE_TEXT.saving : saveStatus === "failed" ? NOTE_TEXT.saveFailed : NOTE_TEXT.saved;

  return (
    <div className="flex items-center gap-1.5">
      <div role="toolbar" aria-label={NOTE_TEXT.toolbarLabel} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto pb-0.5">
        <span
          title={NOTE_TEXT.privateOnlyHint}
          className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-info-line bg-info-soft px-2 text-[11.5px] font-semibold text-info"
        >
          <i className="ri-lock-line text-[12px]" aria-hidden="true" /> {NOTE_TEXT.privateOnly}
        </span>
        <span role="status" className={`ml-1 shrink-0 whitespace-nowrap text-[11px] ${saveStatus === "failed" ? "text-danger" : "text-fg-subtle"}`}>
          {statusText}
        </span>

        <Separator />
        <button type="button" onMouseDown={keepSelection} className={ICON_BTN} aria-label={NOTE_TEXT.insertTable} title={NOTE_TEXT.insertTable} disabled={!editor} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
          <i className="ri-table-line" aria-hidden="true" />
        </button>
        {toggleButton(NOTE_TEXT.checklist, "ri-checkbox-circle-line", Boolean(active?.taskList), () => editor?.chain().focus().toggleTaskList().run())}

        <Separator />
        <button type="button" onMouseDown={keepSelection} className={ICON_BTN} aria-label={NOTE_TEXT.undo} title={NOTE_TEXT.undo} disabled={!editor} onClick={() => editor?.chain().focus().undo().run()}>
          <i className="ri-arrow-go-back-line" aria-hidden="true" />
        </button>
        <button type="button" onMouseDown={keepSelection} className={ICON_BTN} aria-label={NOTE_TEXT.redo} title={NOTE_TEXT.redo} disabled={!editor} onClick={() => editor?.chain().focus().redo().run()}>
          <i className="ri-arrow-go-forward-line" aria-hidden="true" />
        </button>

        <Separator />
        <ToolbarMenu label={NOTE_TEXT.blockStyle} panelClassName="w-40" trigger={<><span className="text-[12px]">Aa</span><i className="ri-arrow-down-s-line text-[12px]" aria-hidden="true" /></>}>
          {(close) => (
            <>
              <MenuItem icon="ri-paragraph" label={NOTE_TEXT.paragraph} onClick={() => { editor?.chain().focus().setParagraph().run(); close(); }} />
              <MenuItem icon="ri-h-1" label={NOTE_TEXT.heading1} onClick={() => { editor?.chain().focus().toggleHeading({ level: 1 }).run(); close(); }} />
              <MenuItem icon="ri-h-2" label={NOTE_TEXT.heading2} onClick={() => { editor?.chain().focus().toggleHeading({ level: 2 }).run(); close(); }} />
              <MenuItem icon="ri-h-3" label={NOTE_TEXT.heading3} onClick={() => { editor?.chain().focus().toggleHeading({ level: 3 }).run(); close(); }} />
            </>
          )}
        </ToolbarMenu>
        {toggleButton(NOTE_TEXT.bold, "ri-bold", Boolean(active?.bold), () => editor?.chain().focus().toggleBold().run())}
        {toggleButton(NOTE_TEXT.italic, "ri-italic", Boolean(active?.italic), () => editor?.chain().focus().toggleItalic().run())}
        {toggleButton(NOTE_TEXT.underline, "ri-underline", Boolean(active?.underline), () => editor?.chain().focus().toggleUnderline().run())}
        {toggleButton(NOTE_TEXT.strike, "ri-strikethrough", Boolean(active?.strike), () => editor?.chain().focus().toggleStrike().run())}

        <Separator />
        {toggleButton(NOTE_TEXT.bulletList, "ri-list-unordered", Boolean(active?.bulletList), () => editor?.chain().focus().toggleBulletList().run())}
        {toggleButton(NOTE_TEXT.orderedList, "ri-list-ordered", Boolean(active?.orderedList), () => editor?.chain().focus().toggleOrderedList().run())}

        <ToolbarMenu label={NOTE_TEXT.more} panelClassName="w-60" trigger={<><span className="text-[12px]">{NOTE_TEXT.more}</span><i className="ri-arrow-down-s-line text-[12px]" aria-hidden="true" /></>}>
          {(close) => (
            <>
              <MenuItem icon="ri-double-quotes-l" label={NOTE_TEXT.quote} onClick={() => { editor?.chain().focus().toggleBlockquote().run(); close(); }} />
              <MenuItem icon="ri-code-box-line" label={NOTE_TEXT.codeBlock} onClick={() => { editor?.chain().focus().toggleCodeBlock().run(); close(); }} />
              <MenuItem icon="ri-separator" label={NOTE_TEXT.divider} onClick={() => { editor?.chain().focus().setHorizontalRule().run(); close(); }} />
              <MenuDivider />
              <div className="px-1 pb-1 pt-0.5">
                <label htmlFor="note-link-url" className="mb-1 block px-1 text-[10.5px] font-medium text-fg-tertiary">
                  {NOTE_TEXT.linkLabel}
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="note-link-url"
                    value={linkValue}
                    onChange={(event) => { setLinkValue(event.target.value); setLinkError(""); }}
                    onKeyDown={(event) => { if (event.key === "Enter") applyLink(close); }}
                    placeholder="https://"
                    aria-invalid={Boolean(linkError)}
                    aria-describedby={linkError ? "note-link-error" : undefined}
                    className="field h-7 min-w-0 flex-1 py-0 text-[11.5px]"
                  />
                  <button type="button" className="btn-primary h-7 shrink-0 px-2 py-0 text-[11px]" onClick={() => applyLink(close)}>
                    {NOTE_TEXT.linkApply}
                  </button>
                </div>
                {linkError && <p id="note-link-error" role="alert" className="mt-1 px-1 text-[10.5px] text-danger">{linkError}</p>}
              </div>
              <MenuItem icon="ri-link-unlink" label={NOTE_TEXT.linkRemove} onClick={() => { editor?.chain().focus().unsetLink().run(); close(); }} />
              <MenuDivider />
              <MenuItem icon="ri-download-2-line" label={NOTE_TEXT.exportMd} onClick={() => { close(); onExport(); }} />
              <MenuItem icon="ri-upload-2-line" label={NOTE_TEXT.importMd} onClick={() => { close(); fileRef.current?.click(); }} />
              <p className="px-2 py-1 text-[10.5px] leading-4 text-fg-subtle">{NOTE_TEXT.importHint}</p>
            </>
          )}
        </ToolbarMenu>
        <input
          ref={fileRef}
          type="file"
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          className="hidden"
          aria-label={NOTE_TEXT.importMd}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImport(file);
            event.target.value = "";
          }}
        />
      </div>

      <button type="button" onClick={onOpenNewWindow} className="flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11.5px] text-fg-tertiary hover:bg-surface-strong">
        <i className="ri-external-link-line text-[13px]" aria-hidden="true" /> {NOTE_TEXT.openNewWindow}
      </button>
    </div>
  );
}
