import type { UploadItem } from "@/features/file/hooks/useFileUploads";
import { useAutoClose } from "@/features/file/hooks/useAutoClose";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";

/** 어두운 아래쪽 알림 위에 읽히는 색 */
const STATUS: Record<UploadItem["status"], { icon: string; tone: string; text: () => string }> = {
  waiting: { icon: "ri-time-line", tone: "text-white/70", text: () => PROJECT_FILE_TEXT.waiting },
  uploading: { icon: "ri-loader-4-line animate-spin motion-reduce:animate-none", tone: "text-white/90", text: () => PROJECT_FILE_TEXT.uploading },
  done: { icon: "ri-check-line", tone: "text-white/90", text: () => PROJECT_FILE_TEXT.uploaded },
  failed: { icon: "ri-error-warning-line", tone: "text-rose-300", text: () => "" },
};

interface UploadListProps {
  items: UploadItem[];
  running: boolean;
  onCancel: () => void;
  onClose: () => void;
}

/**
 * 이번에 고른 파일들의 올리기 결과. 화면 아래 가운데에 스낵바처럼 뜬다(자리는 FileBrowser의 아래쪽 알림 묶음).
 * 모두 올라가면 스낵바처럼 잠시 뒤 닫히고, 실패가 하나라도 있으면 이유를 놓치지 않게 닫을 때까지 남긴다.
 */
export default function UploadList({ items, running, onCancel, onClose }: UploadListProps) {
  const allDone = items.length > 0 && items.every((item) => item.status === "done");
  const pause = useAutoClose(!running && allDone, onClose);
  if (items.length === 0) return null;
  return (
    <section
      className="pointer-events-auto w-[26rem] max-w-full rounded-lg bg-fg-strong py-2 pl-3.5 pr-2 text-fg-on-action shadow-panel"
      aria-label={PROJECT_FILE_TEXT.uploadsAria}
      {...pause}
    >
      {/* 끝나면 닫기를 목록 옆에 두어 한 줄짜리 스낵바처럼 보이게 하고, 올리는 중에만 안내와 취소 줄을 더한다 */}
      <div className="flex items-start gap-2">
        <div aria-live="polite" className="min-w-0 flex-1 py-0.5">
          <ul className="max-h-48 space-y-1 overflow-y-auto pr-1.5">
            {items.map(({ key, name, status, message }) => {
              const { icon, tone, text } = STATUS[status];
              return (
                <li key={key} className="flex flex-wrap items-start justify-between gap-x-3 text-[12px] leading-5">
                  <span className="min-w-0 break-all font-medium">{name}</span>
                  <span className={`flex items-center gap-1 ${tone}`}>
                    <i className={icon} aria-hidden="true" />
                    {message ?? text()}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        {!running && (
          <button
            type="button"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-white/10"
            aria-label={PROJECT_FILE_TEXT.close}
            onClick={onClose}
          >
            <i className="ri-close-line text-[14px]" aria-hidden="true" />
          </button>
        )}
      </div>
      {running && (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] text-white/70">{PROJECT_FILE_TEXT.uploadsNote}</p>
          <button type="button" className="min-h-[24px] shrink-0 rounded px-2 text-[12px] font-semibold underline underline-offset-2 hover:bg-white/10" onClick={onCancel}>
            {PROJECT_FILE_TEXT.cancelUpload}
          </button>
        </div>
      )}
    </section>
  );
}
