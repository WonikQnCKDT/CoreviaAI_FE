import { useRef } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import ToolbarMenu, { MenuDivider, MenuItem } from "@/features/note/components/ToolbarMenu";
import { NOTE_TEMPLATE_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";

export type SaveStatus = "saved" | "saving" | "failed";

/** 노트에서만 쓰는 부분(공개 범위·저장 상태·파일·새 창·템플릿으로 저장). 템플릿 편집에서는 넘기지 않아 서식 도구만 보인다 */
interface NoteActions {
  saveStatus: SaveStatus;
  onExport: () => void;
  onImport: (file: File) => void;
  onOpenNewWindow: () => void;
  /** 지금 노트 본문을 내 템플릿으로 저장한다 */
  onSaveAsTemplate: () => void;
}

type NoteToolbarProps = { editor: Editor | null } & (NoteActions | { [K in keyof NoteActions]?: undefined });

const ICON_BTN = "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[15px] text-fg hover:bg-surface-strong disabled:cursor-not-allowed disabled:opacity-40";
const Separator = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-line" aria-hidden="true" />;
/** 마우스로 누를 때 버튼이 focus를 가져가지 않게 해 편집기의 선택 영역·커서를 그대로 둔다(키보드 조작은 그대로) */
const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault();

/**
 * 노트 서식 도구(Figma '노트' 툴바). Markdown으로 저장할 수 있는 서식만 둔다.
 * 블록 넣기(표·체크리스트·인용·구분선·코드 블록)는 한 묶음으로 밖에 두고, 목록은 버튼 하나에서 글머리·번호를 고른다.
 * 공개 범위는 MVP에서 '나만 보기' 하나라 바꾸는 메뉴 없이 표시만 한다.
 */
export default function NoteToolbar({ editor, saveStatus, onExport, onImport, onOpenNewWindow, onSaveAsTemplate }: NoteToolbarProps) {
  const noteMode = saveStatus !== undefined;
  const fileRef = useRef<HTMLInputElement | null>(null);
  // 커서가 움직이면 굵게·목록 같은 버튼의 눌림 상태를 다시 그린다
  const active = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      taskList: Boolean(instance?.isActive("taskList")),
      blockquote: Boolean(instance?.isActive("blockquote")),
      codeBlock: Boolean(instance?.isActive("codeBlock")),
      bold: Boolean(instance?.isActive("bold")),
      italic: Boolean(instance?.isActive("italic")),
      underline: Boolean(instance?.isActive("underline")),
      strike: Boolean(instance?.isActive("strike")),
      bulletList: Boolean(instance?.isActive("bulletList")),
      orderedList: Boolean(instance?.isActive("orderedList")),
    }),
  });

  const toggleButton = (label: string, icon: string, pressed: boolean, run: () => void) => (
    <button type="button" onMouseDown={keepSelection} className={`${ICON_BTN} ${pressed ? "bg-surface-selected text-fg-selected" : ""}`} aria-label={label} aria-pressed={pressed} title={label} disabled={!editor} onClick={run}>
      <i className={icon} aria-hidden="true" />
    </button>
  );
  const actionButton = (label: string, icon: string, run: () => void) => (
    <button type="button" onMouseDown={keepSelection} className={ICON_BTN} aria-label={label} title={label} disabled={!editor} onClick={run}>
      <i className={icon} aria-hidden="true" />
    </button>
  );

  const listActive = Boolean(active?.bulletList || active?.orderedList);
  const listIcon = active?.orderedList ? "ri-list-ordered" : "ri-list-unordered";
  const statusText = saveStatus === "saving" ? NOTE_TEXT.saving : saveStatus === "failed" ? NOTE_TEXT.saveFailed : NOTE_TEXT.saved;

  return (
    <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-hidden">
      <div role="toolbar" aria-label={NOTE_TEXT.toolbarLabel} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overscroll-x-contain pb-0.5">
        {noteMode && (
          <>
            <span
              title={NOTE_TEXT.privateOnlyHint}
              className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-info-line bg-info-soft px-2 text-[11.5px] font-semibold text-info"
            >
              <i className="ri-lock-line text-[12px]" aria-hidden="true" /> {NOTE_TEXT.privateOnly}
            </span>
            {/* 문구 길이가 바뀌어도(저장 중… → 저장됨) 뒤 버튼이 움직이지 않게 가장 긴 문구 폭을 잡아 둔다 */}
            <span role="status" title={statusText} className={`ml-1 w-[5.5rem] shrink-0 truncate whitespace-nowrap text-[11px] ${saveStatus === "failed" ? "text-danger" : "text-fg-subtle"}`}>
              {statusText}
            </span>

            <Separator />
          </>
        )}
        {actionButton(NOTE_TEXT.insertTable, "ri-table-line", () => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
        {toggleButton(NOTE_TEXT.checklist, "ri-checkbox-circle-line", Boolean(active?.taskList), () => editor?.chain().focus().toggleTaskList().run())}
        {toggleButton(NOTE_TEXT.quote, "ri-double-quotes-l", Boolean(active?.blockquote), () => editor?.chain().focus().toggleBlockquote().run())}
        {actionButton(NOTE_TEXT.divider, "ri-separator", () => editor?.chain().focus().setHorizontalRule().run())}
        {toggleButton(NOTE_TEXT.codeBlock, "ri-code-box-line", Boolean(active?.codeBlock), () => editor?.chain().focus().toggleCodeBlock().run())}

        <Separator />
        {actionButton(NOTE_TEXT.undo, "ri-arrow-go-back-line", () => editor?.chain().focus().undo().run())}
        {actionButton(NOTE_TEXT.redo, "ri-arrow-go-forward-line", () => editor?.chain().focus().redo().run())}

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
        <ToolbarMenu
          label={NOTE_TEXT.listMenu}
          panelClassName="w-40"
          triggerClassName={`flex h-7 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-md px-1 text-[15px] hover:bg-surface-strong ${listActive ? "bg-surface-selected text-fg-selected" : "text-fg"}`}
          trigger={<><i className={listIcon} aria-hidden="true" /><i className="ri-arrow-down-s-line text-[12px]" aria-hidden="true" /></>}
        >
          {(close) => (
            <>
              <MenuItem icon="ri-list-unordered" label={NOTE_TEXT.bulletList} selected={Boolean(active?.bulletList)} onClick={() => { editor?.chain().focus().toggleBulletList().run(); close(); }} />
              <MenuItem icon="ri-list-ordered" label={NOTE_TEXT.orderedList} selected={Boolean(active?.orderedList)} onClick={() => { editor?.chain().focus().toggleOrderedList().run(); close(); }} />
            </>
          )}
        </ToolbarMenu>

        <ToolbarMenu label={NOTE_TEXT.more} panelClassName="w-56" trigger={<><span className="text-[12px]">{NOTE_TEXT.more}</span><i className="ri-arrow-down-s-line text-[12px]" aria-hidden="true" /></>}>
          {(close) => (
            <>
              <MenuItem icon="ri-link-unlink" label={NOTE_TEXT.linkRemove} onClick={() => { editor?.chain().focus().extendMarkRange("link").unsetLink().run(); close(); }} />
              {noteMode && (
                <>
                  <MenuDivider />
                  <MenuItem icon="ri-download-2-line" label={NOTE_TEXT.exportMd} onClick={() => { close(); onExport?.(); }} />
                  <MenuItem icon="ri-upload-2-line" label={NOTE_TEXT.importMd} onClick={() => { close(); fileRef.current?.click(); }} />
                  <p className="px-2 py-1 text-[10.5px] leading-4 text-fg-subtle">{NOTE_TEXT.importHint}</p>
                  <MenuDivider />
                  <MenuItem icon="ri-file-copy-2-line" label={NOTE_TEMPLATE_TEXT.saveAsTemplate} onClick={() => { close(); onSaveAsTemplate?.(); }} />
                </>
              )}
            </>
          )}
        </ToolbarMenu>
        {noteMode && (
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            className="hidden"
            aria-label={NOTE_TEXT.importMd}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImport?.(file);
              event.target.value = "";
            }}
          />
        )}
      </div>

      {onOpenNewWindow && (
        <button type="button" onClick={onOpenNewWindow} className="flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11.5px] text-fg-tertiary hover:bg-surface-strong">
          <i className="ri-external-link-line text-[13px]" aria-hidden="true" /> {NOTE_TEXT.openNewWindow}
        </button>
      )}
    </div>
  );
}
