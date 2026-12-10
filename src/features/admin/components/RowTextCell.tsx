import type { KeyboardEvent } from "react";
import { ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";
import { MAX_LABEL_TEXT_LENGTH } from "@/features/admin/utils/adminLabelRules";

interface RowTextCellProps {
  /** 지금 문구. null이면 번역 누락 */
  value: string | null;
  /** 표시·입력 문구의 언어(lang 속성) */
  lang: string;
  /** 칸 버튼에 덧붙일 설명(화면 읽기용) */
  cellName: string;
  /** 입력칸의 접근 가능한 이름 */
  inputName: string;
  /** 이 줄을 고치는 중인지 */
  editing: boolean;
  draft: string;
  autoFocus: boolean;
  invalid: boolean;
  /** 저장 중이면 입력을 잠근다 */
  readOnly: boolean;
  /** 다른 줄을 저장하는 중이면 새로 열지 않는다 */
  disabled: boolean;
  errorId?: string;
  onStart: () => void;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

/*
 * 읽기·편집 모두 같은 상자(높이 32px, 글자 크기·안쪽 여백 같음)를 써서 편집을 시작해도 표의 칸 크기가 바뀌지 않는다.
 * 테두리는 레이아웃에 영향이 없는 안쪽 ring으로 그린다.
 */
const BOX = "-mx-1 block min-h-8 w-[calc(100%+0.5rem)] rounded px-1 py-1.5 text-left text-xs leading-5";

/**
 * 다국어 라벨·메뉴 표의 문구 칸 하나. 칸을 누르면(키보드는 Enter·F2) 그 줄을 그 자리에서 고친다.
 * 편집 중에는 Enter로 저장·Esc로 취소한다. 문구는 글자 그대로 출력한다(HTML로 해석하지 않음).
 */
const RowTextCell = function ({ value, lang, cellName, inputName, editing, draft, autoFocus, invalid, readOnly, disabled, errorId, onStart, onChange, onSubmit, onCancel }: RowTextCellProps) {
  if (editing) {
    const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
      // 한글 등 조합 중인 Enter는 글자 확정이라 저장하지 않는다
      if (event.nativeEvent.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        onSubmit();
      } else if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };
    return (
      <input
        lang={lang}
        className={`${BOX} bg-background-50 text-foreground-900 outline-none ring-1 ring-inset focus:ring-2 ${invalid ? "ring-rose-400" : "ring-primary-300 focus:ring-primary-500"}`}
        value={draft}
        maxLength={MAX_LABEL_TEXT_LENGTH}
        autoFocus={autoFocus}
        readOnly={readOnly}
        aria-label={inputName}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKey}
      />
    );
  }

  return (
    <button
      type="button"
      aria-disabled={disabled}
      onClick={() => !disabled && onStart()}
      onKeyDown={(event) => {
        if (event.key === "F2" && !disabled) {
          event.preventDefault();
          onStart();
        }
      }}
      className={`${BOX} flex cursor-text items-start hover:bg-background-100 focus-visible:outline-2 focus-visible:outline-offset-1`}
    >
      {value === null ? (
        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 leading-4 text-amber-800">
          <i className="ri-error-warning-line" aria-hidden="true" />
          {ADMIN_LABEL_TEXT.missing}
        </span>
      ) : (
        <span lang={lang} className="min-w-0 flex-1 break-words text-foreground-800">
          {value}
        </span>
      )}
      <span className="sr-only">{cellName}</span>
    </button>
  );
};

export default RowTextCell;
