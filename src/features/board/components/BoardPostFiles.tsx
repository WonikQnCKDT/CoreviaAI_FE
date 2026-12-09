import { useEffect, useState } from "react";
import { findProjectFiles } from "@/features/board/utils/boardAttachments";
import { downloadProjectFile } from "@/features/file/api/projectFileApi";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage, formatFileSize } from "@/features/file/utils/projectFileRules";
import { saveBlob } from "@/features/file/utils/saveBlob";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { formatLabel } from "@/shared/i18n/store";

interface NamedFile {
  name: string;
  sizeBytes: number;
}

/** 게시글에 붙은 파일을 이름·크기로 보여주고 내려받는다. id만 나열하지 않는다. */
export default function BoardPostFiles({ projectId, fileIds }: { projectId: number; fileIds: readonly number[] }) {
  const [known, setKnown] = useState<Record<number, NamedFile | null>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const key = fileIds.join(",");

  useEffect(() => {
    if (key === "") return undefined;
    const ids = key.split(",").map(Number);
    const controller = new AbortController();
    findProjectFiles(projectId, ids, controller.signal).then((found) => {
      if (!found || controller.signal.aborted) return;
      setKnown((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          const file = found.get(id);
          next[id] = file ? { name: file.name, sizeBytes: file.sizeBytes } : null;
        }
        return next;
      });
    });
    return () => controller.abort();
  }, [key, projectId]);

  const download = async (fileId: number, name: string) => {
    setNotice(null);
    const result = await downloadProjectFile({ projectId, fileId });
    if (result.ok === true) {
      saveBlob(result.data, name);
      return;
    }
    const status = result.failure.kind === "http" ? result.failure.status : null;
    setNotice(status === 404 ? formatLabel(PROJECT_FILE_TEXT.notFound, { name }) : fileFailureMessage(result.failure));
  };

  return (
    <div>
      <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-foreground-800">
        <i className="ri-attachment-2" aria-hidden="true" />
        {TEXT.cheombuPail}{fileIds.length}{TEXT.gae}
      </p>
      {fileIds.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {fileIds.map((fileId) => {
            const info = known[fileId];
            const name = info === undefined ? PROJECT_FILE_TEXT.loadingMore : info === null ? formatLabel(PROJECT_FILE_TEXT.notFound, { name: String(fileId) }) : info.name;
            return (
              <li key={fileId} className="flex items-center gap-2 rounded-md border border-background-200 px-2.5 py-1.5 text-[11.5px]">
                <i className="ri-file-line text-foreground-500" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-foreground-800">{name}</span>
                {info && <span className="shrink-0 text-[10.5px] text-foreground-500">{formatFileSize(info.sizeBytes)}</span>}
                {info && (
                  <button type="button" className="btn-outline px-2 py-0.5 text-[11px]" aria-label={formatLabel(PROJECT_FILE_TEXT.downloadAria, { name })} onClick={() => void download(fileId, name)}>
                    {PROJECT_FILE_TEXT.download}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1.5 text-[11px] text-foreground-500">{TEXT.cheombudoenPailiEopsseupnida}</p>
      )}
      {notice && <p role="alert" className="mt-1.5 text-[11px] text-rose-600">{notice}</p>}
    </div>
  );
}
