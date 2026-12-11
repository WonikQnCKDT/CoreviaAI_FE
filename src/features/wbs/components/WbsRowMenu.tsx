import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { WBS_TEXT } from "@/features/wbs/i18n/ko";

export interface WbsRowMenuItem {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
  /** 삭제처럼 되돌릴 수 없는 동작. 구분선 아래에 붉게 둔다 */
  danger?: boolean;
}

interface Props {
  /** 버튼 이름에 붙여 어느 작업의 메뉴인지 알린다 */
  name: string;
  items: WbsRowMenuItem[];
  disabled?: boolean;
}

/** 메뉴 한 칸 높이 추정값. 아래 공간이 모자라면 위로 연다 */
const ITEM_HEIGHT = 32;
const MENU_WIDTH = 176;
const VIEWPORT_GAP = 8;

/**
 * WBS 작업 행의 관리 메뉴(⋯). 행마다 아이콘 여러 개를 늘어놓지 않고 한 버튼에 모은다.
 * 표가 가로 스크롤 영역 안에 있어 메뉴가 잘리지 않도록 body에 띄운다.
 * 키보드: 열면 첫 항목에 초점, ↑↓·Home·End로 이동, Esc로 닫고 버튼으로 돌아간다.
 */
export default function WbsRowMenu({ name, items, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const height = items.length * ITEM_HEIGHT + 16;
    const below = window.innerHeight - rect.bottom;
    const top = below < height && rect.top > height ? rect.top - height - 4 : rect.bottom + 4;
    const left = Math.max(VIEWPORT_GAP, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - VIEWPORT_GAP));
    setPosition({ top, left });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    // 스크롤하면 메뉴 위치가 버튼과 어긋나므로 닫는다
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  // 작업 중(busy)으로 바뀌면 열린 메뉴를 닫아 같은 요청을 두 번 보내지 않게 한다
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    if (enabled.length === 0) return;
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const focusAt = (next: number) => enabled[(next + enabled.length) % enabled.length].focus();
    if (event.key === "ArrowDown") focusAt(index + 1);
    else if (event.key === "ArrowUp") focusAt(index - 1);
    else if (event.key === "Home") focusAt(0);
    else if (event.key === "End") focusAt(enabled.length - 1);
    else if (event.key === "Escape") close(true);
    else if (event.key === "Tab") close(false);
    else return;
    if (event.key !== "Tab") event.preventDefault();
  };

  const firstDanger = items.findIndex((item) => item.danger);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn-ghost h-7 w-7 justify-center px-0 py-0 text-[15px]"
        aria-label={`${WBS_TEXT.moreActions}: ${name}`}
        title={WBS_TEXT.moreActions}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <i className="ri-more-2-fill" aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`${WBS_TEXT.moreActions}: ${name}`}
            onKeyDown={onMenuKeyDown}
            className="fixed z-50 rounded-lg border border-background-300 bg-background-50 p-1 shadow-panel"
            style={{ top: position?.top ?? 0, left: position?.left ?? 0, width: MENU_WIDTH, visibility: position ? "visible" : "hidden" }}
          >
            {items.map((item, index) => (
              <Fragment key={item.key}>
                {index === firstDanger && index > 0 && <div role="separator" className="my-1 border-t border-background-200" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className={`flex min-h-8 w-full items-center gap-2 rounded px-2 text-left text-[12.5px] focus:outline-none disabled:cursor-default disabled:opacity-40 ${
                    item.danger ? "text-rose-700 enabled:hover:bg-rose-50 focus-visible:bg-rose-50" : "text-foreground-800 enabled:hover:bg-background-100 focus-visible:bg-background-100"
                  }`}
                  onClick={() => {
                    // 초점을 버튼으로 돌린 뒤 실행한다. 대화상자를 여는 항목은 대화상자가 초점을 가져간다
                    close(true);
                    item.onClick();
                  }}
                >
                  <i className={`${item.icon} w-4 text-center`} aria-hidden="true" />
                  {item.label}
                </button>
              </Fragment>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
