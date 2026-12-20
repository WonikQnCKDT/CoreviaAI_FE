import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { NOTE_TAGS, noteTagLabel } from "@/features/note/utils/noteRules";

interface NoteTagBarProps {
  tags: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}

/**
 * 노트 맨 아래 태그 영역. 태그는 업무일지·회의록·주간보고서·진행보고서 네 가지로 고정하고(데모·api 같음), 한 노트에 하나만 붙인다
 * (명세 11: PATCH tags는 한 종류만). 다른 태그를 누르면 바뀌고, 켜진 태그를 다시 누르면 뺀다.
 * 진행보고서는 프로젝트 보고서의 참조 자료를 고르는 태그다(SCRUM-154).
 * 넣지 않아도 저장된다.
 */
export default function NoteTagBar({ tags, onAdd, onRemove }: NoteTagBarProps) {
  return (
    <section aria-labelledby="note-tags-title" className="mt-10 border-t border-line-subtle pt-4">
      <h3 id="note-tags-title" className="mb-2 flex items-center gap-1 text-[12px] font-semibold text-fg">
        <i className="ri-price-tag-3-line text-fg-subtle" aria-hidden="true" /> {NOTE_TEXT.tagsLabel}
      </h3>
      <div role="group" aria-label={NOTE_TEXT.tagsLabel} className="flex flex-wrap items-center gap-1.5">
        {NOTE_TAGS.map((code) => {
          const selected = tags.includes(code);
          return (
            <button
              key={code}
              type="button"
              aria-pressed={selected}
              onClick={() => (selected ? onRemove(code) : onAdd(code))}
              className={`h-7 cursor-pointer rounded-md border px-2 text-[11.5px] ${selected ? "border-action-primary bg-action-soft font-semibold text-fg-selected" : "border-line bg-surface text-fg-muted hover:bg-surface-hover"}`}
            >
              {noteTagLabel(code)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
