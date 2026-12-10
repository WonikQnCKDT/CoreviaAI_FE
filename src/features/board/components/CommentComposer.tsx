import { useId, useRef, useState, type KeyboardEvent } from "react";
import { MAX_COMMENT_LENGTH } from "@/features/board/api/taskCommentApi";
import { TASK_COMMENT_TEXT } from "@/features/board/i18n/ko";
import { activeMentionQuery, commentLength, insertMention, suggestMentions, type MentionCandidate } from "@/features/board/utils/commentRules";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  label: string;
  value: string;
  /** '@이름'을 넣을 때 고른 멤버 ID(본문에서 지워진 사람은 보낼 때 뺀다) */
  picked: number[];
  onChange: (value: string, picked: number[]) => void;
  members: readonly MentionCandidate[];
  selfId: number | null;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  onSubmit: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}

/**
 * 코멘트 입력창. '@'를 치면 멤버 목록(combobox 패턴)이 열리고, 방향키·Enter·Tab으로 고르거나 Esc로 닫는다.
 * Ctrl(⌘)+Enter로 보낸다.
 */
export default function CommentComposer({ label, value, picked, onChange, members, selfId, busy, submitLabel, busyLabel, onSubmit, onCancel, autoFocus }: Props) {
  const listId = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);

  const query = dismissed ? null : activeMentionQuery(value, caret);
  const options = query ? suggestMentions(members, query.query, selfId) : [];
  const open = query !== null;
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0));

  const pick = (member: MentionCandidate) => {
    if (!query) return;
    const next = insertMention(value, query.start, caret, member.name);
    onChange(next.value, picked.includes(member.userId) ? picked : [...picked, member.userId]);
    setCaret(next.caret);
    setActive(0);
    // 넣은 이름 뒤로 커서를 옮긴다(값이 바뀐 다음 프레임)
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중의 Enter는 글자를 확정하는 키라 고르기·보내기로 쓰지 않는다
    if (event.nativeEvent.isComposing) return;
    if (open && options.length > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((activeIndex + step + options.length) % options.length);
        return;
      }
      if ((event.key === "Enter" && !event.ctrlKey && !event.metaKey) || event.key === "Tab") {
        event.preventDefault();
        pick(options[activeIndex]);
        return;
      }
    }
    if (open && event.key === "Escape") {
      // 모달까지 닫히지 않게 목록만 닫는다
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
      return;
    }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!busy) onSubmit();
    }
  };

  const length = commentLength(value);
  const over = length > MAX_COMMENT_LENGTH;

  return (
    <div className="space-y-1.5">
      {/* 목록은 입력창 바로 위에 띄운다(입력창이 창 아래쪽에 있어 아래로 열면 가려지고 레이아웃이 밀린다) */}
      <div className="relative">
      <textarea
        ref={ref}
        className="field w-full text-[13px]"
        rows={3}
        aria-label={label}
        placeholder={TASK_COMMENT_TEXT.placeholder}
        value={value}
        disabled={busy}
        autoFocus={autoFocus}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && options.length > 0 ? `${listId}-${options[activeIndex].userId}` : undefined}
        onChange={(event) => {
          setDismissed(false);
          setCaret(event.target.selectionStart ?? event.target.value.length);
          onChange(event.target.value, picked);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
        onKeyDown={onKeyDown}
        onBlur={() => setDismissed(true)}
        onFocus={() => setDismissed(false)}
      />
      {open && (
        <ul id={listId} role="listbox" aria-label={TASK_COMMENT_TEXT.mentionList} className="absolute bottom-full left-0 z-10 mb-1 max-h-48 w-64 overflow-auto rounded-md border border-background-300 bg-surface py-1 shadow-lg">
          {options.length === 0 && <li className="px-3 py-1.5 text-[12px] text-foreground-500">{TASK_COMMENT_TEXT.mentionNone}</li>}
          {options.map((member, index) => (
            <li
              key={member.userId}
              id={`${listId}-${member.userId}`}
              role="option"
              aria-selected={index === activeIndex}
              className={`cursor-pointer px-3 py-1.5 text-[12.5px] ${index === activeIndex ? "bg-primary-50 text-primary-800" : "text-foreground-800 hover:bg-background-100"}`}
              // 입력창에서 포커스가 빠져 목록이 닫히기 전에 고른다
              onMouseDown={(event) => {
                event.preventDefault();
                pick(member);
              }}
            >
              {member.name}
            </li>
          ))}
        </ul>
      )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] tabular-nums ${over ? "text-rose-700" : "text-foreground-500"}`}>
          {formatLabel(TASK_COMMENT_TEXT.count, { count: length.toLocaleString(), max: MAX_COMMENT_LENGTH.toLocaleString() })}
        </span>
        <div className="flex gap-1.5">
          {onCancel && (
            <button type="button" className="btn-ghost py-1 text-[12px]" onClick={onCancel} disabled={busy}>
              {TASK_COMMENT_TEXT.cancel}
            </button>
          )}
          <button type="button" className="btn-primary py-1 text-[12px]" onClick={onSubmit} disabled={busy}>
            {busy ? busyLabel : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
