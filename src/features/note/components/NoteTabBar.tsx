import type { ReactNode } from "react";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

interface NoteTab {
  id: string;
  title: string;
}

interface NoteTabBarProps {
  tabs: NoteTab[];
  activeId: string | null;
  savingId: string | null;
  panelOpen: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
  onOpenPanel: () => void;
  /** 탭 줄 오른쪽 버튼(AI 질문·요약) */
  actions?: ReactNode;
}

/** 열린 노트 탭(Figma). 폴더 패널을 접으면 여는 버튼이 왼쪽에 나온다 */
export default function NoteTabBar({ tabs, activeId, savingId, panelOpen, onSelect, onClose, onNew, onOpenPanel, actions }: NoteTabBarProps) {
  return (
    <div className="flex items-center gap-1 border-b border-line bg-surface-subtle px-2 py-1.5">
      {!panelOpen && (
        <button
          type="button"
          onClick={onOpenPanel}
          aria-label={NOTE_TEXT.openPanel}
          title={NOTE_TEXT.openPanel}
          className="mr-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-surface text-fg-tertiary hover:border-line-strong hover:text-fg-strong"
        >
          <i className="ri-layout-left-line text-[14px]" aria-hidden="true" />
        </button>
      )}
      <div role="tablist" aria-label={NOTE_TEXT.tabsLabel} className="flex min-w-0 flex-1 items-center overflow-x-auto">
        {tabs.length === 0 && <span className="px-2 text-[11.5px] text-fg-subtle">{NOTE_TEXT.noOpenTabs}</span>}
        {tabs.map((tab, index) => {
          const active = tab.id === activeId;
          return (
            <div key={tab.id} className="flex shrink-0 items-center">
              {index > 0 && <span className="mx-1 h-3.5 w-px bg-line" aria-hidden="true" />}
              <div className={`flex h-7 max-w-[200px] items-center gap-1 rounded-md pl-2 pr-1 text-[12px] ${active ? "bg-surface text-fg-strong shadow-sm" : "text-fg-tertiary hover:bg-surface-strong"}`}>
                <button type="button" role="tab" aria-selected={active} onClick={() => onSelect(tab.id)} title={tab.title} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 whitespace-nowrap text-left">
                  {savingId === tab.id && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-action" title={NOTE_TEXT.unsavedDot} aria-hidden="true" />}
                  <span className="truncate">{tab.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onClose(tab.id)}
                  aria-label={formatLabel(NOTE_TEXT.closeTab, { name: tab.title })}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-placeholder hover:bg-surface-strong hover:text-fg"
                >
                  <i className="ri-close-line text-[12px]" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
        <button type="button" onClick={onNew} aria-label={NOTE_TEXT.newNote} title={NOTE_TEXT.newNote} className="ml-1 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong hover:text-fg">
          <i className="ri-add-line text-[14px]" aria-hidden="true" />
        </button>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1 pl-1">{actions}</div>}
    </div>
  );
}
