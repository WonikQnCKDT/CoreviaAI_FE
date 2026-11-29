import { useState } from "react";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { checkTag, TAG_MAX } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

interface NoteTagBarProps {
  tags: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}

const TAG_ERROR = { tooLong: () => NOTE_TEXT.tagTooLong, duplicate: () => NOTE_TEXT.tagDuplicate, full: () => NOTE_TEXT.tagFull } as const;

/** 노트 태그(Figma). 태그는 검색에 함께 쓴다 */
export default function NoteTagBar({ tags, onAdd, onRemove }: NoteTagBarProps) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  const stop = () => {
    setValue("");
    setError("");
    setAdding(false);
  };

  const submit = () => {
    const { check, tag } = checkTag(tags, value);
    if (check === "empty") return stop();
    if (check !== "ok") {
      setError(TAG_ERROR[check]());
      return;
    }
    onAdd(tag);
    stop();
  };

  return (
    <div className="mt-10 border-t border-line-subtle pt-4">
      <div role="group" aria-label={NOTE_TEXT.tagsLabel} className="flex flex-wrap items-center gap-1.5">
        {adding ? (
          <div className="flex items-center gap-1.5">
            <input
              autoFocus
              value={value}
              maxLength={TAG_MAX + 1}
              onChange={(event) => { setValue(event.target.value); setError(""); }}
              onKeyDown={(event) => {
                if (event.key === "Enter") { event.preventDefault(); submit(); }
                if (event.key === "Escape") stop();
              }}
              placeholder={NOTE_TEXT.tagInputHint}
              aria-label={NOTE_TEXT.tagInput}
              aria-invalid={Boolean(error)}
              className="w-[160px] rounded-md border border-line-focus bg-surface px-2 py-[3px] text-[11.5px] outline-none placeholder:text-fg-placeholder"
            />
            <button type="button" onClick={submit} className="btn-primary h-7 px-2 py-0 text-[11.5px]">
              {NOTE_TEXT.addTag}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-fg-muted hover:bg-surface-hover">
            <i className="ri-add-line text-[12px]" aria-hidden="true" /> {NOTE_TEXT.addTag}
          </button>
        )}
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-action-soft px-2 py-[3px] text-[11.5px] font-semibold text-fg-selected">
            #{tag}
            <button type="button" onClick={() => onRemove(tag)} aria-label={formatLabel(NOTE_TEXT.removeTag, { tag })} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-surface-strong">
              <i className="ri-close-line text-[11px]" aria-hidden="true" />
            </button>
          </span>
        ))}
        {tags.length === 0 && !adding && <span className="text-[11px] text-fg-placeholder">{NOTE_TEXT.tagsEmpty}</span>}
      </div>
      {error && <p role="alert" className="mt-1 text-[11px] text-danger">{error}</p>}
    </div>
  );
}
