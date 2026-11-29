import { useEffect, type ReactNode } from "react";
import { DEMO_LABELS_TEXT } from "@/features/admin/i18n/demoLocale";

interface SidePanelProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

/** 등록·이력·순서 수정을 오른쪽에서 열어 처리하는 데모 관리 패널(Figma). Esc로 닫는다 */
export default function SidePanel({ open, title, description, onClose, footer, children }: SidePanelProps) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <button type="button" aria-label={DEMO_LABELS_TEXT.close} onClick={onClose} className="fade-enter absolute inset-0 cursor-pointer bg-foreground-950/30" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="dialog-enter relative flex h-full w-full max-w-[440px] flex-col border-l border-background-300 bg-background-50 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-background-200 px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-foreground-950">{title}</h3>
            {description && <p className="mt-0.5 text-[11px] leading-4 text-foreground-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={DEMO_LABELS_TEXT.close}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 hover:text-foreground-900"
          >
            <i className="ri-close-line text-[16px]" aria-hidden="true" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <footer className="border-t border-background-200 px-4 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}
