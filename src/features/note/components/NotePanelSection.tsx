import type { ReactNode } from "react";

interface NotePanelSectionProps {
  id: string;
  icon: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  /** 제목 줄 오른쪽 버튼(새로 만들기 등) */
  action?: ReactNode;
  children: ReactNode;
}

/** 노트 왼쪽 패널의 접고 펴는 구역(템플릿 목록·지식 허브·프로젝트·개인) */
export default function NotePanelSection({ id, icon, title, open, onToggle, action, children }: NotePanelSectionProps) {
  return (
    <section aria-labelledby={`${id}-title`} className="mb-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          id={`${id}-title`}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={onToggle}
          className="flex min-h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-left text-[11.5px] font-semibold text-fg-muted hover:bg-surface-hover"
        >
          <i className={`${open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[13px] text-fg-subtle`} aria-hidden="true" />
          <i className={`${icon} text-[13px] text-fg-subtle`} aria-hidden="true" />
          <span className="truncate">{title}</span>
        </button>
        {action}
      </div>
      {open && (
        <div id={`${id}-body`} className="pl-3">
          {children}
        </div>
      )}
    </section>
  );
}
