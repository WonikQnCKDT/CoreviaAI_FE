import { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { noteExtensions } from "@/features/note/editor/noteExtensions";
import { NOTE_TEMPLATE_TEXT } from "@/features/note/i18n/ko";

/**
 * 템플릿 미리보기(읽기 전용). 노트 편집기와 같은 구성으로 Markdown을 읽어, 노트에 들어갈 모양 그대로 보여 준다.
 * 다른 사람(프로젝트 PM 등)이 쓴 본문이라 HTML을 직접 넣지 않고 편집기 스키마를 거친다(허용한 서식·안전한 링크만 남는다).
 */
export default function NoteTemplatePreview({ markdown }: { markdown: string }) {
  const editor = useEditor({
    extensions: noteExtensions,
    content: markdown,
    contentType: "markdown",
    editable: false,
    editorProps: {
      attributes: {
        class: "note-prose note-preview",
        "aria-label": NOTE_TEMPLATE_TEXT.preview,
        "aria-readonly": "true",
      },
    },
  });

  useEffect(() => {
    if (editor && !editor.isDestroyed)
      editor.commands.setContent(markdown, {
        contentType: "markdown",
        emitUpdate: false,
      });
  }, [editor, markdown]);

  return <EditorContent editor={editor} />;
}
