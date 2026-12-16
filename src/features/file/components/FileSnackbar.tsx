import { useState } from "react";
import { useAutoClose } from "@/features/file/hooks/useAutoClose";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";

export { SNACKBAR_MS } from "@/features/file/hooks/useAutoClose";

export interface Snack {
  /** 같은 문구가 다시 떠도 시간을 처음부터 세도록 매번 새 값을 준다 */
  id: number;
  text: string;
  /** 되돌릴 수 있는 일만 준다. 끝나면 스낵바를 닫는다 */
  undo?: () => Promise<void>;
}

/**
 * 화면 아래 가운데에 잠깐 뜨는 성공 알림(SCRUM-207). 자리는 부모(FileBrowser)의 아래쪽 알림 묶음이 정한다. 오류는 놓치지 않게 화면 위쪽 안내에 남기고 여기에는 넣지 않는다.
 * 되돌리기가 있어 시간이 다 되기 전에 누를 수 있도록, 마우스나 키보드 포커스가 머무는 동안은 사라지지 않는다.
 */
export default function FileSnackbar({ snack, onClose }: { snack: Snack | null; onClose: () => void }) {
  const [undoing, setUndoing] = useState(false);
  const pause = useAutoClose(snack !== null && !undoing, onClose);

  if (!snack) return null;
  const { undo } = snack;

  const runUndo = async () => {
    if (!undo || undoing) return;
    setUndoing(true);
    await undo();
    setUndoing(false);
  };

  return (
    <div
      role="status"
      className="pointer-events-auto flex max-w-full items-center gap-3 rounded-lg bg-fg-strong py-2 pl-3.5 pr-2 text-[12px] font-medium text-fg-on-action shadow-panel"
      {...pause}
    >
      <span className="min-w-0 break-all">{snack.text}</span>
      {undo && (
        <button
          type="button"
          className="min-h-[24px] shrink-0 rounded px-2 font-semibold underline underline-offset-2 hover:bg-white/10"
          disabled={undoing}
          aria-busy={undoing}
          onClick={() => void runUndo()}
        >
          {PROJECT_FILE_TEXT.undo}
        </button>
      )}
      <button
        type="button"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-white/10"
        aria-label={PROJECT_FILE_TEXT.close}
        onClick={onClose}
      >
        <i className="ri-close-line text-[14px]" aria-hidden="true" />
      </button>
    </div>
  );
}
