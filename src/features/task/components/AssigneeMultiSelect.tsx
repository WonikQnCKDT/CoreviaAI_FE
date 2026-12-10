import { useEffect, useMemo, useRef, useState } from "react";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { TASK_ASSIGNEEMULTISELECT_TEXT } from "@/features/task/i18n/literal/assigneeMultiSelect";
import { formatLabel } from "@/shared/i18n/store";
import { matchesAssignee } from "@/features/task/utils/assigneeSearch";


export interface AssigneeOption {
  id: string;
  name: string;
  roleLabel?: string;
  dept?: string;
}

interface AssigneeMultiSelectProps {
  members: AssigneeOption[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  /** 목록이 좁은 공간에 들어갈 때 사용합니다. */
  compact?: boolean;
  disabled?: boolean;
  /** 펼침 버튼의 접근 가능한 이름. 뒤에 고른 사람 이름을 붙여 읽는다 */
  ariaLabel?: string;
  /** 목록 아래 안내. 생략하면 공동 담당 안내, null이면 숨긴다 */
  hint?: string | null;
}


/**
 * 업무 담당자를 여러 명 선택하는 다중 선택 컴포넌트입니다.
 * 선택된 사람은 이름 칩으로 표시되고, 칩의 X로 개별 해제할 수 있습니다.
 * 참여 인원이 많아도 찾기 쉽도록 펼치면 검색칸에 초점이 가고, 이름·부서·역할로 거릅니다(12/08 멘토링 3.2).
 */
export default function AssigneeMultiSelect({
  members,
  value,
  onChange,
  placeholder = TASK_ASSIGNEEMULTISELECT_TEXT.damdangjareulSeontaekhaseyoBoksuSeontaek,
  compact = false,
  disabled = false,
  ariaLabel,
  hint = TASK_ASSIGNEEMULTISELECT_TEXT.hanEopmureulYeoreoMyeongiHamkkeDamdangha,
}: AssigneeMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const visible = useMemo(() => members.filter((member) => matchesAssignee(member, query)), [members, query]);

  const selectedMembers = useMemo(
    () => value.map((id) => members.find((m) => m.id === id)).filter((m): m is AssigneeOption => Boolean(m)),
    [value, members],
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    searchRef.current?.focus();
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const toggle = (memberId: string) => {
    if (disabled) return;
    if (value.includes(memberId)) onChange(value.filter((id) => id !== memberId));
    else onChange([...value, memberId]);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery("");
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel ? `${ariaLabel}: ${selectedMembers.map((m) => m.name).join(", ") || placeholder}` : undefined}
        className={`flex w-full cursor-pointer flex-wrap items-center gap-1 rounded-md border border-background-300 bg-background-50 text-left transition enabled:hover:border-primary-300 disabled:cursor-default disabled:bg-background-100 focus:outline-none focus:ring-2 focus:ring-primary-200 ${
          compact ? "px-2 py-1.5" : "min-h-[34px] px-2 py-1.5"
        }`}
      >
        {selectedMembers.length === 0 ? (
          <span className="text-[12px] text-foreground-400">{placeholder}</span>
        ) : (
          selectedMembers.map((member) => (
            <span
              key={member.id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-800"
            >
              <span className="truncate">{member.name}</span>
              {!disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={formatLabel(TASK_ASSIGNEEMULTISELECT_TEXT.p1DamdangjaHaeje, { p1: member.name })}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(member.id);
                  }}
                  className="flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-primary-600 hover:bg-primary-200/70 hover:text-primary-900"
                >
                  <i className="ri-close-line text-[11px]" aria-hidden="true" />
                </span>
              )}
            </span>
          ))
        )}
        <span className="ml-auto flex h-4 w-4 shrink-0 items-center justify-center text-foreground-400">
          <i className={open ? "ri-arrow-up-s-line text-[13px]" : "ri-arrow-down-s-line text-[13px]"} aria-hidden="true" />
        </span>
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-lg border border-background-300 bg-background-50 shadow-panel">
          <div className="border-b border-background-200 p-1.5">
            <div className="relative">
              <i className="ri-search-line pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-foreground-400" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                className="field py-1 pl-7 text-[12px]"
                aria-label={TASK_ASSIGNEEMULTISELECT_TEXT.search}
                placeholder={TASK_ASSIGNEEMULTISELECT_TEXT.search}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  // 폼 안에서 Enter가 저장으로 이어지지 않게 하고, 결과가 하나면 그 사람을 고른다
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  if (visible.length === 1) toggle(visible[0].id);
                }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-background-200 px-2.5 py-1.5">
            <span className="text-[10.5px] font-medium text-foreground-500">
              {TASK_ASSIGNEEMULTISELECT_TEXT.seontaek}{selectedMembers.length}{TASK_ASSIGNEEMULTISELECT_TEXT.myeongJeonche}{members.length}{TASK_ASSIGNEEMULTISELECT_TEXT.myeong}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                // 검색 중이면 보이는 사람만 더한다. 이미 고른 순서(대표 담당자)는 그대로 둔다
                onClick={() => onChange([...value, ...visible.map((m) => m.id).filter((id) => !value.includes(id))])}
                className="cursor-pointer whitespace-nowrap rounded px-1.5 py-0.5 text-[10.5px] font-medium text-primary-600 hover:bg-primary-50"
              >
                {BUTTON_TEXT.selectAll}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="cursor-pointer whitespace-nowrap rounded px-1.5 py-0.5 text-[10.5px] text-foreground-500 hover:bg-background-100"
              >
                {BUTTON_TEXT.reset}
              </button>
            </div>
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-[220px] overflow-y-auto py-1">
            {members.length === 0 && (
              <li className="px-3 py-3 text-center text-[11.5px] text-foreground-500">{TASK_ASSIGNEEMULTISELECT_TEXT.seontaekhalSuIssneunMembeogaEopsseupnida}</li>
            )}
            {members.length > 0 && visible.length === 0 && (
              <li className="px-3 py-3 text-center text-[11.5px] text-foreground-500">{TASK_ASSIGNEEMULTISELECT_TEXT.noMatch}</li>
            )}
            {visible.map((member) => {
              const checked = value.includes(member.id);
              return (
                <li key={member.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggle(member.id)}
                    className={`flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left transition ${
                      checked ? "bg-primary-50/70" : "hover:bg-background-100"
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded ${
                        checked ? "bg-primary-500 text-background-50" : "border border-background-400 text-transparent"
                      }`}
                    >
                      <i className="ri-check-line text-[10px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-foreground-900">{member.name}</span>
                      <span className="block truncate text-[10.5px] text-foreground-500">
                        {[member.dept, member.roleLabel].filter(Boolean).join(" · ") || "-"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hint && (
            <div className="border-t border-background-200 px-2.5 py-1.5">
              <p className="text-[10.5px] leading-4 text-foreground-500">{hint}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}