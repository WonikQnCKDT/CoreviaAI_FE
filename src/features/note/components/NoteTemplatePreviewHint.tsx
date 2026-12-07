import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import NoteTemplatePreview from "@/features/note/components/NoteTemplatePreview";
import { NOTE_TEMPLATE_TEXT as T } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

interface NoteTemplatePreviewHintProps {
  name: string;
  /** 자리표시자를 채운 미리보기 Markdown */
  markdown: string;
}

const WIDTH = 380;
const GAP = 8;
/** 버튼에서 미리보기 상자로 마우스를 옮기는 동안 닫히지 않게 기다리는 시간 */
const CLOSE_DELAY_MS = 150;

/**
 * 템플릿 이름 옆 물음표 아이콘. 마우스를 올리거나 키보드로 포커스하면 미리보기 상자를 띄운다.
 * 상자 위로 마우스를 옮겨도 닫히지 않고(긴 양식을 스크롤해 읽을 수 있다), Esc·바깥 누르기로 닫는다. 터치는 눌러서 열고 닫는다.
 * 창(Modal) 안 목록의 스크롤 영역에 잘리지 않도록 body에 띄운다.
 */
export default function NoteTemplatePreviewHint({ name, markdown }: NoteTemplatePreviewHintProps) {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const label = formatLabel(T.previewOf, { name });

  const cancelClose = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  const show = () => {
    cancelClose();
    setOpen(true);
  };
  const hideSoon = () => {
    cancelClose();
    timerRef.current = window.setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  const place = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    // 오른쪽에 자리가 없으면 왼쪽에 띄운다. 높이는 최대 60vh라 위쪽을 화면 40% 안으로 둔다
    const right = rect.right + GAP;
    const left = right + WIDTH <= window.innerWidth - GAP ? right : Math.max(GAP, rect.left - GAP - WIDTH);
    const top = Math.max(GAP, Math.min(rect.top - GAP, window.innerHeight * 0.4 - GAP));
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    place();
    const inside = (target: EventTarget | null) => target instanceof Node && Boolean(buttonRef.current?.contains(target) || panelRef.current?.contains(target));
    const onScroll = (event: Event) => {
      if (!inside(event.target)) setOpen(false);
    };
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!inside(event.target)) setOpen(false);
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open, place]);

  useEffect(() => cancelClose, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-full text-fg-subtle hover:bg-surface-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onFocus={show}
        onBlur={hideSoon}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <i className="ri-question-line text-[14px]" aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="region"
            aria-label={label}
            style={{ top: coords.top, left: coords.left, width: WIDTH }}
            className="fixed z-[70] max-h-[60vh] overflow-y-auto rounded-lg border border-line bg-surface px-4 py-3 shadow-panel"
            onMouseEnter={cancelClose}
            onMouseLeave={hideSoon}
          >
            <p className="mb-2 text-[11px] font-semibold text-fg-muted">{label}</p>
            {markdown.trim() ? <NoteTemplatePreview markdown={markdown} /> : <p className="text-[12px] text-fg-subtle">{T.previewEmpty}</p>}
          </div>,
          document.body,
        )}
    </>
  );
}
