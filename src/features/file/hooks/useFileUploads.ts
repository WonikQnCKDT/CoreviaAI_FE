import { useCallback, useEffect, useRef, useState } from "react";
import type { FileEntry } from "@/features/file/api/fileSpace";
import type { ApiResult } from "@/shared/api/client";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { interpretUploadFailure, uploadBlockReason } from "@/features/file/utils/projectFileRules";

export interface UploadItem {
  key: number;
  name: string;
  status: "waiting" | "uploading" | "done" | "failed";
  /** 실패·취소 이유 */
  message: string | null;
}

/**
 * 고른 파일을 한 개씩 차례로 올린다(서버는 요청마다 한 파일을 받는다). 파일마다 결과를 남기고, 하나가 실패해도 다음 파일을 이어서 올린다.
 * 화면을 떠나면 진행 중인 요청을 취소하고 남은 파일은 보내지 않는다.
 */
export const useFileUploads = function <F extends FileEntry>({
  upload,
  onUploaded,
  onStale,
}: {
  /** 파일 하나를 올리는 요청(프로젝트 파일·개인 파일) */
  upload: (file: File, signal: AbortSignal) => Promise<ApiResult<F>>;
  onUploaded: (file: F) => void;
  /** 서버에 저장됐는지 모르는 파일이 있었거나 내 권한이 바뀌었다. 목록과 권한을 다시 받는다 */
  onStale: () => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [running, setRunning] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, []);

  const start = async (files: File[]) => {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    const patch = (key: number, change: Partial<UploadItem>) => setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...change } : item)));
    setItems(files.map((file, key) => ({ key, name: file.name, status: "waiting", message: null })));
    setRunning(true);

    let stale = false;
    let stopMessage: string | null = null;
    for (const [key, file] of files.entries()) {
      const blocked = stopMessage ?? uploadBlockReason(file);
      if (blocked !== null) {
        patch(key, { status: "failed", message: blocked });
        continue;
      }
      patch(key, { status: "uploading" });
      const result = await upload(file, controller.signal);
      if (!mountedRef.current) return;
      if (result.ok === true) {
        patch(key, { status: "done" });
        onUploaded(result.data);
        // 취소와 동시에 끝난 파일은 올라간 것으로 두고, 남은 파일만 멈춘다
        if (controller.signal.aborted) stopMessage = PROJECT_FILE_TEXT.cancelled;
        continue;
      }
      const view = interpretUploadFailure(result.failure);
      patch(key, { status: "failed", message: view.message });
      stale ||= view.uncertain || (result.failure.kind === "http" && result.failure.status === 403);
      if (view.stop) stopMessage = view.message;
    }
    controllerRef.current = null;
    setRunning(false);
    if (stale) onStale();
  };

  const cancel = useCallback(() => controllerRef.current?.abort(), []);
  const clear = useCallback(() => setItems([]), []);

  return { items, running, start, cancel, clear };
};
