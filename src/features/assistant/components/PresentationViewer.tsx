import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { PRESENTATION_SLIDE_COUNT, PRESENTATION_VIDEO_SLIDE, PRESENTATION_VIDEO_URL, slideImageUrl } from "@/features/assistant/utils/presentation";
import { formatLabel } from "@/shared/i18n/store";

interface PresentationViewerProps {
  open: boolean;
  onClose: () => void;
}

const FOCUSABLE = "button, video[controls]";

/**
 * 팀 발표자료를 쪽 단위로 넘겨 보는 전체 화면 창. 시연 영상 쪽은 그 쪽 이미지를 표지로 한 영상을 보인다.
 * 이 창은 AI 패널 안에서 열리므로(React 트리상 패널의 자식) 처리한 키는 패널까지 올라가지 않게 막는다.
 */
export default function PresentationViewer({ open, onClose }: PresentationViewerProps) {
  const [page, setPage] = useState(1);
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // 열 때마다 첫 쪽부터 보이고, 키보드로 바로 넘길 수 있게 창에 초점을 둔다
  useEffect(() => {
    if (!open) return;
    setPage(1);
    setFailedPage(null);
    dialogRef.current?.focus();
  }, [open]);

  // 쪽이 바뀌며 초점을 가진 요소(영상 등)가 사라지면 초점이 창 밖으로 빠져 키가 듣지 않으므로 창으로 되돌린다
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, [open, page, failedPage]);

  // 다음 쪽 이미지를 미리 받아 넘길 때 비어 보이지 않게 한다
  useEffect(() => {
    if (!open || page >= PRESENTATION_SLIDE_COUNT) return;
    const next = new Image();
    next.src = slideImageUrl(page + 1);
  }, [open, page]);

  if (!open) return null;

  const go = (next: number) => setPage(Math.min(PRESENTATION_SLIDE_COUNT, Math.max(1, next)));

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = { ArrowRight: page + 1, PageDown: page + 1, ArrowLeft: page - 1, PageUp: page - 1, Home: 1, End: PRESENTATION_SLIDE_COUNT }[event.key];
    // 영상 위에서는 화살표·Home·End가 영상 탐색이므로 PageUp·PageDown으로만 쪽을 넘긴다
    const onVideo = event.target instanceof HTMLVideoElement;
    if (target !== undefined && (!onVideo || event.key.startsWith("Page"))) {
      event.preventDefault();
      event.stopPropagation();
      go(target);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Tab") {
      // 창 밖으로 초점이 나가지 않게 처음과 끝을 잇는다
      const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const isVideo = page === PRESENTATION_VIDEO_SLIDE;
  const pageLabel = formatLabel(T.presentationPage, { page: String(page), total: String(PRESENTATION_SLIDE_COUNT) });

  return createPortal(
    // 어두운 바깥을 눌러도 초점이 창 안에 남도록 화면 전체를 창으로 둔다
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={T.presentationTitle}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground-950/90 p-3 outline-none sm:p-6"
    >
      <div className="flex max-h-full w-full max-w-6xl flex-col gap-3">
        <header className="flex items-center gap-3 text-white">
          <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold">{T.presentationTitle}</h2>
          <span aria-live="polite" className="text-[12.5px] tabular-nums text-white/80">
            {pageLabel}
          </span>
          <button type="button" onClick={onClose} aria-label={T.presentationClose} title={T.presentationClose} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <i className="ri-close-line text-[20px]" aria-hidden="true" />
          </button>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-black">
          {failedPage === page ? (
            <p role="alert" className="px-6 py-24 text-[13px] text-white/80">{T.presentationLoadFailed}</p>
          ) : isVideo ? (
            <video key="video" controls preload="metadata" poster={slideImageUrl(page)} src={PRESENTATION_VIDEO_URL} aria-label={T.presentationVideo} onError={() => setFailedPage(page)} className="max-h-[78vh] w-full object-contain" />
          ) : (
            <img key={page} src={slideImageUrl(page)} alt={formatLabel(T.presentationSlide, { page: String(page) })} onError={() => setFailedPage(page)} className="max-h-[78vh] w-full object-contain" />
          )}
        </div>

        {/* 끝 쪽에서도 버튼을 끄지(disabled) 않는다. 꺼지면 눌러 둔 버튼의 초점이 창 밖으로 빠져 키보드로 넘길 수 없다 */}
        <footer className="flex items-center justify-center gap-3 text-white">
          <button type="button" onClick={() => go(page - 1)} aria-disabled={page === 1} aria-label={T.presentationPrev} title={T.presentationPrev} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white aria-disabled:cursor-default aria-disabled:opacity-30">
            <i className="ri-arrow-left-s-line text-[22px]" aria-hidden="true" />
          </button>
          <span className="hidden text-[11.5px] text-white/60 sm:inline">{T.presentationHint}</span>
          <button type="button" onClick={() => go(page + 1)} aria-disabled={page === PRESENTATION_SLIDE_COUNT} aria-label={T.presentationNext} title={T.presentationNext} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white aria-disabled:cursor-default aria-disabled:opacity-30">
            <i className="ri-arrow-right-s-line text-[22px]" aria-hidden="true" />
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
