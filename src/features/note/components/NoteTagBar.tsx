import { useState } from "react";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { checkTag, TAG_MAX } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

interface NoteTagBarProps {
  tags: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
  /** 서버 지원 전(api 모드): 보이되 쓸 수 없고 안내를 보인다 */
  disabled?: boolean;
  fixedTags?: boolean;
}

const TAG_ERROR = { tooLong: () => NOTE_TEXT.tagTooLong, duplicate: () => NOTE_TEXT.tagDuplicate, full: () => NOTE_TEXT.tagFull } as const;

/**
 * 노트 맨 아래 태그 영역(Figma). 넣지 않아도 저장되고, 왼쪽 검색에서 태그 이름(#태그)으로 찾는다.
 * 서버 노트 API에 태그가 없어 api 모드에서는 비활성으로 두고 안내한다(데모 API만 지원).
 */
const FIXED_TAGS = [{ code: "WORKLOG", label: "업무일지" }, { code: "MEETING", label: "회의록" }, { code: "WEEKLY_REPORT", label: "주간보고서" }] as const;

export default function NoteTagBar({ tags, onAdd, onRemove, disabled = false, fixedTags = false }: NoteTagBarProps) {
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
    <section aria-labelledby="note-tags-title" className="mt-10 border-t border-line-subtle pt-4">
      <h3 id="note-tags-title" className="mb-2 flex items-center gap-1 text-[12px] font-semibold text-fg">
        <i className="ri-price-tag-3-line text-fg-subtle" aria-hidden="true" /> {NOTE_TEXT.tagsLabel}
      </h3>
      <div role="group" aria-label={NOTE_TEXT.tagsLabel} className="flex flex-wrap items-center gap-1.5">
        {fixedTags ? FIXED_TAGS.map(({ code, label }) => {
          const selected = tags.includes(code);
          return <button key={code} type="button" disabled={disabled} aria-pressed={selected} onClick={() => selected ? onRemove(code) : onAdd(code)} className={`rounded-md border px-2 py-1 text-[11.5px] ${selected ? "border-action-primary bg-action-soft font-semibold text-fg-selected" : "border-line bg-surface text-fg-muted"}`}>{label}</button>;
        }) : adding ? (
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
          <button type="button" disabled={disabled} onClick={() => setAdding(true)} className="disabled:cursor-not-allowed disabled:opacity-50 flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-line bg-surface px-2 text-[11.5px] font-medium text-fg-muted hover:bg-surface-hover">
            <i className="ri-add-line text-[12px]" aria-hidden="true" /> {NOTE_TEXT.addTag}
          </button>
        )}
        {!fixedTags && tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-action-soft px-2 py-[3px] text-[11.5px] font-semibold text-fg-selected">
            #{tag}
            <button type="button" onClick={() => onRemove(tag)} aria-label={formatLabel(NOTE_TEXT.removeTag, { tag })} className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-surface-strong">
              <i className="ri-close-line text-[11px]" aria-hidden="true" />
            </button>
          </span>
        ))}
        {!fixedTags && tags.length === 0 && !adding && <span className="text-[11px] text-fg-placeholder">{disabled ? NOTE_TEXT.tagsServerPending : NOTE_TEXT.tagsEmpty}</span>}
      </div>
      {error && <p role="alert" className="mt-1 text-[11px] text-danger">{error}</p>}
    </section>
  );
}
