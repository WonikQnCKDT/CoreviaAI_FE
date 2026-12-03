import type { UploadItem } from "@/features/file/hooks/useFileUploads";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";

const STATUS: Record<UploadItem["status"], { icon: string; tone: string; text: () => string }> = {
  waiting: { icon: "ri-time-line", tone: "text-foreground-500", text: () => PROJECT_FILE_TEXT.waiting },
  uploading: { icon: "ri-loader-4-line animate-spin motion-reduce:animate-none", tone: "text-foreground-700", text: () => PROJECT_FILE_TEXT.uploading },
  done: { icon: "ri-check-line", tone: "text-foreground-700", text: () => PROJECT_FILE_TEXT.uploaded },
  failed: { icon: "ri-error-warning-line", tone: "text-rose-700", text: () => "" },
};

interface UploadListProps {
  items: UploadItem[];
  running: boolean;
  onCancel: () => void;
  onClose: () => void;
}

/** 이번에 고른 파일들의 올리기 결과. 끝난 뒤에도 실패 이유를 볼 수 있게 닫을 때까지 남긴다 */
export default function UploadList({ items, running, onCancel, onClose }: UploadListProps) {
  if (items.length === 0) return null;
  return (
    <section className="rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5" aria-label={PROJECT_FILE_TEXT.uploadsAria}>
      <div aria-live="polite">
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {items.map(({ key, name, status, message }) => {
            const { icon, tone, text } = STATUS[status];
            return (
              <li key={key} className="flex flex-wrap items-start justify-between gap-x-3 text-xs leading-5">
                <span className="min-w-0 break-all text-foreground-900">{name}</span>
                <span className={`flex items-center gap-1 ${tone}`}>
                  <i className={icon} aria-hidden="true" />
                  {message ?? text()}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-xs text-foreground-500">{running && PROJECT_FILE_TEXT.uploadsNote}</p>
        <button type="button" className="btn-outline shrink-0 px-2 py-1 text-xs" onClick={running ? onCancel : onClose}>
          {running ? PROJECT_FILE_TEXT.cancelUpload : PROJECT_FILE_TEXT.close}
        </button>
      </div>
    </section>
  );
}
