import { useEffect, useRef } from "react";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

interface RowEditActionsProps {
  editing: boolean;
  saving: boolean;
  /** 다른 줄을 저장하는 중이면 수정을 시작하지 않는다 */
  editDisabled: boolean;
  editAria: string;
  historyAria: string;
  historyText: string;
  historyDisabled?: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onHistory: () => void;
}

/**
 * 다국어 라벨·메뉴 표의 관리 칸. 평소에는 [수정][변경 이력], 그 줄을 고치는 중에는 [저장][취소].
 * 저장·취소로 편집을 닫으면 포커스가 사라진 자리(입력칸)를 대신해 이 줄의 수정 버튼으로 돌려준다.
 */
const RowEditActions = function ({ editing, saving, editDisabled, editAria, historyAria, historyText, historyDisabled = false, onEdit, onSave, onCancel, onHistory }: RowEditActionsProps) {
  const editRef = useRef<HTMLButtonElement | null>(null);
  const wasEditing = useRef(editing);

  useEffect(() => {
    if (wasEditing.current && !editing) {
      const active = document.activeElement;
      if (!active || active === document.body) editRef.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);

  if (editing) {
    return (
      <div className="flex items-center gap-1 whitespace-nowrap">
        <button type="button" className="btn-primary min-h-8 px-2 py-1 text-xs" disabled={saving} onClick={onSave}>
          {saving ? ADMIN_TEXT.saving : ADMIN_TEXT.save}
        </button>
        <button type="button" className="btn-ghost min-h-8 px-2 py-1 text-xs" disabled={saving} onClick={onCancel}>
          {ADMIN_TEXT.cancel}
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <button ref={editRef} type="button" className="btn-ghost min-h-8 px-2 py-1 text-xs" aria-label={editAria} disabled={editDisabled} onClick={onEdit}>
        {BUTTON_TEXT.edit}
      </button>
      <button type="button" className="btn-ghost min-h-8 px-2 py-1 text-xs" aria-label={historyAria} disabled={historyDisabled} onClick={onHistory}>
        {historyText}
      </button>
    </div>
  );
};

export default RowEditActions;
