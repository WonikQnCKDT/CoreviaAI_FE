import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ADMIN_LABEL_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { MAX_LABEL_TEXT_LENGTH } from "@/features/admin/utils/adminLabelRules";

/** 저장 결과. 실패면 칸 아래에 보일 문구(목록이 낡은 경우는 부모가 처리하고 닫는다) */
export type InlineSaveResult = { ok: true } | { ok: false; message: string };

interface InlineTextCellProps {
  /** 지금 문구. null이면 번역 누락 */
  value: string | null;
  /** 표시·입력 문구의 언어(lang 속성) */
  lang: string;
  /** 칸 버튼에 덧붙일 설명(화면 읽기용). 버튼 이름은 문구 + 이 설명 */
  cellName: string;
  /** 입력칸의 접근 가능한 이름 */
  inputName: string;
  editing: boolean;
  /** 다른 칸을 저장하는 중이면 새로 열지 않는다 */
  disabled?: boolean;
  onStart: () => void;
  onCancel: () => void;
  /** 고친 문구를 저장한다. 값이 그대로면 부르지 않고 닫는다 */
  onSave: (draft: string) => Promise<InlineSaveResult>;
}

/**
 * 표의 문구 칸 하나. 칸을 누르면(키보드는 Enter·F2) 그 자리에서 고치고, Enter로 저장·Esc로 취소한다.
 * 다국어 라벨·메뉴 문구에서 쓴다. 문구는 글자 그대로 출력한다(HTML로 해석하지 않음).
 */
const InlineTextCell = function ({ value, lang, cellName, inputName, editing, disabled = false, onStart, onCancel, onSave }: InlineTextCellProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const mountedRef = useRef(true);
  // 저장·취소로 닫았을 때만 칸으로 포커스를 돌려준다(다른 칸을 눌러 닫힌 경우는 그 칸이 포커스를 가진다)
  const restoreFocusRef = useRef(false);
  const errorId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (editing) return;
    setSaving(false);
    if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      buttonRef.current?.focus();
    }
  }, [editing]);

  const start = () => {
    if (disabled) return;
    setDraft(value ?? "");
    setError("");
    onStart();
  };

  const cancel = () => {
    restoreFocusRef.current = true;
    onCancel();
  };

  const save = async () => {
    if (saving) return;
    if (draft.trim() === (value ?? "")) {
      cancel();
      return;
    }
    setSaving(true);
    setError("");
    const result = await onSave(draft);
    if (!mountedRef.current) return;
    setSaving(false);
    if (result.ok === true) restoreFocusRef.current = true;
    else setError(result.message);
  };

  const handleInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글 등 조합 중인 Enter는 글자 확정이라 저장하지 않는다
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      void save();
    } else if (event.key === "Escape" && !saving) {
      event.preventDefault();
      cancel();
    }
  };

  const handleCellKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      start();
    }
  };

  if (editing) {
    return (
      <div className="space-y-1" aria-busy={saving}>
        <div className="relative">
          <input
            lang={lang}
            className={`field pr-7 text-xs ${error ? "border-rose-300" : ""}`}
            value={draft}
            maxLength={MAX_LABEL_TEXT_LENGTH}
            autoFocus
            readOnly={saving}
            aria-label={inputName}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError("");
            }}
            onKeyDown={handleInputKey}
          />
          {saving && (
            <span role="status" className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-foreground-500">
              <i className="ri-loader-4-line animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span className="sr-only">{ADMIN_TEXT.saving}</span>
            </span>
          )}
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-xs leading-5 text-rose-600">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-disabled={disabled}
      onClick={start}
      onKeyDown={handleCellKey}
      className="-mx-1 flex min-h-8 w-full cursor-text items-start rounded px-1 py-1 text-left hover:bg-background-100 focus-visible:outline-2 focus-visible:outline-offset-1"
    >
      {value === null ? (
        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 text-xs text-amber-800">
          <i className="ri-error-warning-line" aria-hidden="true" />
          {ADMIN_LABEL_TEXT.missing}
        </span>
      ) : (
        <span lang={lang} className="min-w-0 flex-1 break-words text-xs text-foreground-800">
          {value}
        </span>
      )}
      <span className="sr-only">{cellName}</span>
    </button>
  );
};

export default InlineTextCell;
