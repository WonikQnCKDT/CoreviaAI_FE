import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import type { NoteLink } from "@/features/note/types";
import { formatLabel } from "@/shared/i18n/store";

/** 연결할 수 있는 업무·일정(화면이 데모 저장소에서 골라 넘긴다) */
export interface LinkCandidate {
  kind: NoteLink["kind"];
  id: string;
  name: string;
  /** 업무 마감일 또는 일정 날짜 */
  date: string;
}

interface NoteLinkBarProps {
  links: NoteLink[];
  /** 연결된 항목의 이름·날짜. 없으면(삭제됨) undefined */
  resolve: (link: NoteLink) => LinkCandidate | undefined;
  candidates: LinkCandidate[];
  onToggle: (link: NoteLink) => void;
  onOpen: (link: LinkCandidate) => void;
}

const ICON = { task: "ri-checkbox-multiple-line", schedule: "ri-calendar-line" } as const;

/** 노트 ↔ 업무 ↔ 캘린더 연결(FR-PSN-05 인수 기준). 항목을 누르면 그 업무·일정 화면으로 간다 */
export default function NoteLinkBar({ links, resolve, candidates, onToggle, onOpen }: NoteLinkBarProps) {
  const [open, setOpen] = useState(false);
  const linked = (candidate: LinkCandidate) => links.some((link) => link.kind === candidate.kind && link.id === candidate.id);

  const renderGroup = (kind: NoteLink["kind"], title: string, empty: string) => {
    const items = candidates.filter((candidate) => candidate.kind === kind);
    return (
      <fieldset className="space-y-1">
        <legend className="mb-1 text-[11.5px] font-semibold text-fg-muted">{title}</legend>
        {items.length === 0 && <p className="text-[11.5px] text-fg-subtle">{empty}</p>}
        {items.map((candidate) => (
          <label key={`${candidate.kind}-${candidate.id}`} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[12.5px] text-fg hover:bg-surface-hover">
            <input type="checkbox" checked={linked(candidate)} onChange={() => onToggle({ kind: candidate.kind, id: candidate.id })} className="h-4 w-4 accent-[var(--color-action-primary)]" />
            <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-fg-subtle">{candidate.date}</span>
          </label>
        ))}
      </fieldset>
    );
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
                    aria-label={formatLabel(link.kind === "task" ? NOTE_TEXT.openTask : NOTE_TEXT.openSchedule, { name })}
                    className="flex h-7 cursor-pointer items-center gap-1.5 rounded-l-md pl-2 pr-1.5 text-fg hover:bg-surface-hover"
                  >
                    <i className={`${ICON[link.kind]} text-fg-subtle`} aria-hidden="true" />
                    <span className="max-w-[220px] truncate">{name}</span>
                    <span className="tabular-nums text-fg-subtle">{target.date}</span>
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
        onClose={() => setOpen(false)}
        width="max-w-md"
        footer={
          <button type="button" className="btn-primary" onClick={() => setOpen(false)}>
            {NOTE_TEXT.linkDone}
          </button>
        }
      >
        <div className="max-h-[50vh] space-y-4 overflow-y-auto">
          {renderGroup("task", NOTE_TEXT.linkTasks, NOTE_TEXT.linkTasksEmpty)}
          {renderGroup("schedule", NOTE_TEXT.linkSchedules, NOTE_TEXT.linkSchedulesEmpty)}
        </div>
      </Modal>
    </section>
  );
}
