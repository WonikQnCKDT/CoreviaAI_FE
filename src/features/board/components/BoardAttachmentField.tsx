import { useEffect, useRef } from "react";
import { findProjectFiles, type BoardDraftFile } from "@/features/board/utils/boardAttachments";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { formatFileSize } from "@/features/file/utils/projectFileRules";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { formatLabel } from "@/shared/i18n/store";

/** 데모 게시판과 같은 파일 선택. 고른 파일 이름·크기를 보여주고 빼는 버튼만 둔다. */
export default function BoardAttachmentField({
  projectId,
  files,
  error,
  disabled,
  onAdd,
  onRemove,
  onIdentify,
}: {
  projectId: number;
  files: readonly BoardDraftFile[];
  error?: string;
  disabled: boolean;
  onAdd: (list: FileList | null) => void;
  onRemove: (key: string) => void;
  /** 수정 창에서 파일 id만 알 때 이름과 크기를 채운다. 못 찾으면 sizeBytes는 null이다. */
  onIdentify: (id: number, name: string, sizeBytes: number | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const identifyRef = useRef(onIdentify);
  identifyRef.current = onIdentify;
  const missingKey = files.flatMap((file) => (file.id !== null && file.name === "" ? [file.id] : [])).join(",");

  useEffect(() => {
    if (missingKey === "") return undefined;
    const ids = missingKey.split(",").map(Number);
    const controller = new AbortController();
    findProjectFiles(projectId, ids, controller.signal).then((found) => {
      if (!found || controller.signal.aborted) return;
      for (const id of ids) {
        const file = found.get(id);
        identifyRef.current(id, file ? file.name : formatLabel(PROJECT_FILE_TEXT.notFound, { name: String(id) }), file ? file.sizeBytes : null);
      }
    });
    return () => controller.abort();
  }, [missingKey, projectId]);
  const pick = (list: FileList | null) => {
    onAdd(list);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div>
      <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.cheombuPail}</span>
      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-background-300 bg-background-100 px-3 py-3 text-[11.5px] text-foreground-600 hover:border-primary-300">
        <i className="ri-upload-2-line" aria-hidden="true" />
        {PROJECT_FILE_TEXT.uploadInput}
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          aria-label={PROJECT_FILE_TEXT.uploadInput}
          disabled={disabled}
          onChange={(event) => pick(event.target.files)}
        />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((file) => {
            const name = file.name || PROJECT_FILE_TEXT.loadingMore;
            return (
              <li key={file.key} className="flex items-center gap-2 rounded-md border border-background-200 px-2.5 py-1.5 text-[11px]">
                <i className="ri-file-line text-foreground-500" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-foreground-800">{name}</span>
                {file.sizeBytes !== null && <span className="text-foreground-400">{formatFileSize(file.sizeBytes)}</span>}
                <button
                  type="button"
                  className="cursor-pointer text-foreground-400 hover:text-rose-600 disabled:cursor-not-allowed"
                  aria-label={formatLabel(PROJECT_FILE_TEXT.deleteAria, { name })}
                  disabled={disabled}
                  onClick={() => onRemove(file.key)}
                >
                  <i className="ri-close-line" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <span className="mt-1 block text-[11px] text-rose-600">{error}</span>}
    </div>
  );
}
