import { useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { NoteLink } from "@/features/note/types";
import { formatLabel } from "@/shared/i18n/store";

/** 연결할 수 있는 업무·일정·노트(화면이 내 항목만 골라 넘긴다) */
export interface LinkCandidate {
  kind: NoteLink["kind"];
  id: string;
  name: string;
  /** 업무 마감일, 일정 날짜, 노트가 있는 폴더 경로 */
  detail: string;
}

interface NoteLinkBarProps {
  links: NoteLink[];
  /** 연결된 항목의 이름. 없으면(삭제됨·내 항목 아님) undefined */
  resolve: (link: NoteLink) => LinkCandidate | undefined;
  candidates: LinkCandidate[];
  onToggle: (link: NoteLink) => void;
  onOpen: (link: LinkCandidate) => void;
}

type KindFilter = "all" | NoteLink["kind"];

const ICON = { task: "ri-checkbox-multiple-line", schedule: "ri-calendar-line", note: "ri-sticky-note-line" } as const;
const KIND_LABEL = { task: () => NOTE_TEXT.linkTasks, schedule: () => NOTE_TEXT.linkSchedules, note: () => NOTE_TEXT.linkNotes } as const;
const OPEN_LABEL = { task: () => NOTE_TEXT.openTask, schedule: () => NOTE_TEXT.openSchedule, note: () => NOTE_TEXT.openNote } as const;
const FILTERS: KindFilter[] = ["all", "task", "schedule", "note"];
/** 한 번에 보이는 검색 결과 수(나머지는 검색어로 좁힌다) */
const RESULT_LIMIT = 50;

/**
 * 노트 ↔ 업무·일정·다른 노트 연결(FR-PSN-05). 연결 창에서 이름으로 찾아 고르고,
 * 연결된 이름을 누르면 그 업무 상세·일정 상세·노트가 열린다.
 */
export default function NoteLinkBar({ links, resolve, candidates, onToggle, onOpen }: NoteLinkBarProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<KindFilter>("all");

  const linked = (candidate: LinkCandidate) => links.some((link) => link.kind === candidate.kind && link.id === candidate.id);
  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return candidates.filter((candidate) => (filter === "all" || candidate.kind === filter) && (!keyword || candidate.name.toLowerCase().includes(keyword)));
  }, [candidates, query, filter]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setFilter("all");
  };

  return (
    <section aria-label={NOTE_TEXT.linksTitle} className="mt-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold text-fg">{NOTE_TEXT.linksTitle}</h3>
        <button type="button" onClick={() => setOpen(true)} className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-fg-link hover:bg-action-soft">
          <i className="ri-link" aria-hidden="true" /> {NOTE_TEXT.addLink}
        </button>
      </div>
      {links.length === 0 ? (
        <p className="mt-1 text-[11.5px] text-fg-placeholder">{NOTE_TEXT.linksEmpty}</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {links.map((link) => {
            const target = resolve(link);
            const name = target?.name ?? NOTE_TEXT.linkMissing;
            return (
              <li key={`${link.kind}-${link.id}`} className="inline-flex items-center rounded-md border border-line bg-surface text-[11.5px]">
                {target ? (
                  <button
                    type="button"
                    onClick={() => onOpen(target)}
                    aria-label={formatLabel(OPEN_LABEL[link.kind](), { name })}
                    className="flex h-7 cursor-pointer items-center gap-1.5 rounded-l-md pl-2 pr-1.5 text-fg hover:bg-surface-hover"
                  >
                    <i className={`${ICON[link.kind]} text-fg-subtle`} aria-hidden="true" />
                    <span className="max-w-[220px] truncate">{name}</span>
                    <span className="max-w-[120px] truncate tabular-nums text-fg-subtle">{target.detail}</span>
                  </button>
                ) : (
                  <span className="flex h-7 items-center gap-1.5 pl-2 pr-1.5 text-fg-placeholder">
                    <i className={ICON[link.kind]} aria-hidden="true" /> {name}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onToggle(link)}
                  aria-label={formatLabel(NOTE_TEXT.removeLink, { name })}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-r-md border-l border-line text-fg-placeholder hover:bg-surface-hover hover:text-fg"
                >
                  <i className="ri-close-line text-[12px]" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={open}
        title={NOTE_TEXT.linkDialogTitle}
        description={NOTE_TEXT.linkDialogDescription}
        onClose={close}
        width="max-w-md"
        footer={
          <button type="button" className="btn-primary" onClick={close}>
            {NOTE_TEXT.linkDone}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <i className="ri-search-line pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-fg-placeholder" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={NOTE_TEXT.linkSearch}
              aria-label={NOTE_TEXT.linkSearch}
              className="field pl-8 text-[12.5px]"
            />
          </div>
          <div role="radiogroup" aria-label={NOTE_TEXT.linkKind} className="flex flex-wrap gap-1">
            {FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={filter === item}
                onClick={() => setFilter(item)}
                className={`h-7 cursor-pointer rounded-full px-3 text-[11.5px] ${filter === item ? "bg-action text-fg-on-action" : "border border-line text-fg-muted hover:bg-surface-hover"}`}
              >
                {item === "all" ? NOTE_TEXT.linkAll : KIND_LABEL[item]()}
              </button>
            ))}
          </div>
          <ul aria-label={NOTE_TEXT.linkResults} className="max-h-[45vh] space-y-0.5 overflow-y-auto">
            {results.length === 0 && <li className="px-2 py-4 text-center text-[11.5px] text-fg-subtle">{NOTE_TEXT.linkSearchEmpty}</li>}
            {results.slice(0, RESULT_LIMIT).map((candidate) => (
              <li key={`${candidate.kind}-${candidate.id}`}>
                <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[12.5px] text-fg hover:bg-surface-hover">
                  <input type="checkbox" checked={linked(candidate)} onChange={() => onToggle({ kind: candidate.kind, id: candidate.id })} className="h-4 w-4 accent-[var(--color-action-primary)]" />
                  <i className={`${ICON[candidate.kind]} text-fg-subtle`} aria-hidden="true" />
                  <span className="sr-only">{KIND_LABEL[candidate.kind]()}</span>
                  <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
                  <span className="max-w-[120px] shrink-0 truncate text-[11px] tabular-nums text-fg-subtle">{candidate.detail}</span>
                </label>
              </li>
            ))}
          </ul>
          {results.length > RESULT_LIMIT && <p className="text-[11px] text-fg-subtle">{formatLabel(NOTE_TEXT.linkMore, { count: results.length - RESULT_LIMIT })}</p>}
        </div>
      </Modal>
    </section>
  );
}
