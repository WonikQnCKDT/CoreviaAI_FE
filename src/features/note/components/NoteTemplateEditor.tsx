import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import type { NoteTemplate, TemplateScope } from "@/features/note/api/noteTemplateApi";
import NoteEditor from "@/features/note/components/NoteEditor";
import NoteToolbar from "@/features/note/components/NoteToolbar";
import { NOTE_TEMPLATE_TEXT as T } from "@/features/note/i18n/ko";
import type { Note } from "@/features/note/types";
import type { ApiFailure } from "@/shared/api/client";
import { useRequestKey } from "@/hooks/useRequestKey";

/** 고칠 템플릿, 또는 새로 만들 템플릿의 범위 */
export type TemplateEditTarget = { kind: "edit"; template: NoteTemplate } | { kind: "new"; scope: TemplateScope; projectId: number | null };

interface NoteTemplateEditorProps {
  target: TemplateEditTarget;
  onCancel: () => void;
  onSaved: (template: NoteTemplate, created: boolean) => void;
  /** 이름이나 본문을 고치면 알린다(다른 템플릿을 열 때 버릴지 묻는다) */
  onChanged: () => void;
  notifyFailure: (failure: ApiFailure) => void;
}

/**
 * 템플릿 수정·새로 만들기를 노트 자리에서 노트와 같은 편집기로 한다(SCRUM-194).
 * 자리표시자({{date}} 등)는 글자 그대로 둔다. 본문을 건드리지 않았으면 원래 Markdown을 그대로 보낸다.
 * 내 템플릿은 본인, 프로젝트 템플릿은 PM, 기본 템플릿은 시스템 관리자만 이 화면을 연다. 권한은 서버가 다시 판정한다.
 */
export default function NoteTemplateEditor({ target, onCancel, onSaved, onChanged, notifyFailure }: NoteTemplateEditorProps) {
  const original = target.kind === "edit" ? target.template : null;
  const scope = target.kind === "edit" ? target.template.scope : target.scope;
  const projectId = target.kind === "new" ? target.projectId : null;
  const [name, setName] = useState(original?.name ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const busyRef = useRef(false);
  const touched = useRef(false);
  const editorRef = useRef<Editor | null>(null);

  const createKey = useRequestKey();
  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > templateApi.TEMPLATE_NAME_MAX) return setError(T.nameInvalid);
    const content = touched.current ? (editorRef.current?.getMarkdown() ?? original?.content ?? "") : (original?.content ?? "");
    if (content.length > templateApi.TEMPLATE_CONTENT_MAX) return setError(T.contentTooLong);
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const input = { name: trimmed, content };
      const requestId = createKey.keyFor(JSON.stringify({ action: "template", scope, projectId: projectId ?? null, name: trimmed, content }));
      const result = original
        ? scope === "SYSTEM"
          ? await templateApi.updateSystemTemplate({ ...input, templateId: original.id })
          : await templateApi.updateTemplate({ ...input, templateId: original.id })
        : scope === "SYSTEM"
          ? await templateApi.createSystemTemplate({ ...input, requestId })
          : await templateApi.createTemplate({ ...input, requestId, scope: scope === "PROJECT" ? "PROJECT" : "PERSONAL", projectId: projectId ?? undefined });
      if (result.ok === false) return notifyFailure(result.failure);
      createKey.done();
      onSaved(result.data, original === null);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const draft: Note = { id: `template-${original?.id ?? "new"}`, ownerId: "", title: name, markdown: original?.content ?? "", folderId: null, order: 0, tags: [], links: [], createdAt: "", updatedAt: "" };

  return (
    <>
      <div className="min-w-0 max-w-full overflow-hidden border-b border-line-subtle px-3 py-2">
        <NoteToolbar editor={editor} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[880px] px-4 py-5 md:px-5">
          <label htmlFor="note-template-name" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
            {T.name}
          </label>
          <input
            id="note-template-name"
            className="mb-4 w-full border-0 border-b border-line-subtle bg-transparent pb-2 text-[22px] font-bold text-fg-strong outline-none focus:border-line-focus"
            value={name}
            maxLength={templateApi.TEMPLATE_NAME_MAX + 1}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "note-template-error" : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
              onChanged();
            }}
          />
          <NoteEditor
            note={draft}
            hideTitle
            bodyLabel={T.content}
            onTitleChange={() => undefined}
            onMarkdownChange={() => undefined}
            onDirty={() => {
              touched.current = true;
              setError("");
              onChanged();
            }}
            onEditorReady={(instance) => {
              editorRef.current = instance;
              setEditor(instance);
            }}
          />
          <p className="mt-3 text-[11px] text-fg-subtle">{T.placeholderHint}</p>
          {error && (
            <p id="note-template-error" role="alert" className="mt-2 text-[11.5px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2 border-t border-line-subtle pt-3">
            <button type="button" className="btn-outline" onClick={onCancel}>
              {T.cancel}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
              {T.save}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
