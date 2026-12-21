import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ToolbarMenuProps {
  /** 접근 가능한 이름(아이콘만 있는 버튼도 읽히게) */
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  panelClassName?: string;
  triggerClassName?: string;
}

const PANEL_GAP = 4;

/**
 * 툴바·트리의 펼침 메뉴. 툴바가 가로 스크롤 영역이라 패널은 화면(body) 기준 좌표로 띄운다.
 * Esc나 바깥 클릭으로 닫히고, 닫히면 펼친 버튼으로 focus를 돌려준다.
 */
export default function ToolbarMenu({ label, trigger, children, panelClassName = "w-52", triggerClassName }: ToolbarMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const top = rect.bottom + PANEL_GAP;
    setPos({ top, left: Math.max(8, Math.min(rect.left, window.innerWidth - 240)), maxHeight: Math.max(160, window.innerHeight - top - 12) });
  }, []);

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, close, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        title={label}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((prev) => !prev)}
        className={
          triggerClassName ??
          `flex h-7 min-w-7 shrink-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[12px] text-fg hover:bg-surface-strong ${open ? "bg-surface-strong" : ""}`
        }
      >
        {trigger}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            role="group"
            aria-label={label}
            style={{ position: "fixed", top: pos.top, left: pos.left, maxHeight: pos.maxHeight }}
            className={`z-[90] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-panel ${panelClassName}`}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}

/** selected: 지금 적용된 항목(목록 종류 등). 오른쪽에 체크 표시를 하고 눌림 상태로 읽힌다 */
export function MenuItem({ icon, label, hint, danger, selected, disabled = false, onClick }: { disabled?: boolean; icon?: string; label: string; hint?: string; danger?: boolean; selected?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected === undefined ? undefined : selected}
      className={`flex min-h-8 w-full disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] ${
        danger ? "text-danger hover:bg-danger-soft" : "text-fg hover:bg-surface-hover"
      }`}
    >
      {icon && <i className={`${icon} w-4 shrink-0 text-center text-[14px] ${danger ? "" : "text-fg-subtle"}`} aria-hidden="true" />}
      <span className="flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 text-[10.5px] text-fg-placeholder">{hint}</span>}
      {selected && <i className="ri-check-line shrink-0 text-[14px] text-fg-selected" aria-hidden="true" />}
    </button>
  );
}

export function MenuDivider() {
  return <span className="my-1 block h-px bg-surface-strong" aria-hidden="true" />;
}
