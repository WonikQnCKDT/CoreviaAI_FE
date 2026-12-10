import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { saveCompanyNote, type HubCompanyNote } from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT as T } from "@/features/knowledge/i18n/serverHub";
import NoteEditor from "@/features/note/components/NoteEditor";
import NoteToolbar from "@/features/note/components/NoteToolbar";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { Note } from "@/features/note/types";
import type { ApiFailure } from "@/shared/api/client";
import { NOTE_TITLE_MAX } from "@/features/note/utils/noteRules";

interface CompanyNoteEditorProps {
  original: Pick<HubCompanyNote, "id" | "title" | "content"> | null;
  onCancel: () => void;
  onChanged: () => void;
  onSavingChange: (saving: boolean) => void;
  onSaved: (note: HubCompanyNote) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

const COMPANY_CONTENT_MAX = 50_000;

export default function CompanyNoteEditor({ original, onCancel, onChanged, onSavingChange, onSaved, notifyFailure }: CompanyNoteEditorProps) {
  const [title, setTitle] = useState(original?.title ?? "");
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const bodyChanged = useRef(false);
  const draft: Note = {
    id: `company-${original?.id ?? "new"}`, ownerId: "", title, markdown: original?.content ?? "",
    folderId: null, order: 0, tags: [], links: [], createdAt: "", updatedAt: "",
  };

  const publish = async () => {
    if (savingRef.current || !editor) return;
    const normalizedTitle = title.trim();
    const content = bodyChanged.current ? editor.getMarkdown() : draft.markdown;
    if (!normalizedTitle || normalizedTitle.length > NOTE_TITLE_MAX) return setError(T.titleInvalid);
    if (content.length > COMPANY_CONTENT_MAX) return setError(T.contentTooLong);
    savingRef.current = true;
    onSavingChange(true);
    setSaving(true);
    setError("");
    editor.setEditable(false, false);
    try {
      const result = await saveCompanyNote({ id: original?.id, title: normalizedTitle, content });
      if (result.ok === false) {
        setError(T.failed);
        notifyFailure(result.failure);
        return;
      }
      onSaved(result.data);
    } finally {
      if (!editor.isDestroyed) editor.setEditable(true, false);
      savingRef.current = false;
      onSavingChange(false);
      setSaving(false);
    }
  };

  return (
    <>
      <div className="min-w-0 overflow-hidden border-b border-line-subtle px-3 py-2" inert={saving}>
        <NoteToolbar editor={editor} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={saving}>
        <div className="mx-auto w-full max-w-[880px] px-4 py-5 md:px-5">
          <p className="mb-3 text-[12px] text-fg-subtle">{T.companyNoteNotice}</p>
          <div inert={saving}>
            <NoteEditor
              note={draft}
              onTitleChange={(value) => { setTitle(value); setError(""); onChanged(); }}
              onMarkdownChange={() => undefined}
              onDirty={() => { bodyChanged.current = true; setError(""); onChanged(); }}
              onEditorReady={setEditor}
            />
          </div>
          {error && <p role="alert" className="mt-3 text-[12px] text-danger">{error}</p>}
          <div className="mt-4 flex justify-end gap-2 border-t border-line-subtle pt-3">
            <button type="button" className="btn-outline" disabled={saving} onClick={onCancel}>{T.cancel}</button>
            <button type="button" className="btn-primary" disabled={saving || !editor} onClick={() => void publish()}>
              {saving ? NOTE_TEXT.saving : original ? T.publishChanges : T.publishCompany}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
