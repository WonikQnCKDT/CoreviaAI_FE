import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { FILE_SEARCH_MAX, type FileEntry } from "@/features/file/api/fileSpace";
import FileKindIcon from "@/features/file/components/FileKindIcon";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileKindOf } from "@/features/file/utils/fileKinds";
import type { ApiResult } from "@/shared/api/client";

/** 입력을 멈추고 이만큼 지나면 추천을 받는다. 글자마다 요청하지 않게 한다 */
export const SUGGEST_DELAY_MS = 250;
/** 추천으로 보일 파일 수 */
export const SUGGEST_SIZE = 5;

type Suggestions = { phase: "closed" } | { phase: "ready"; items: FileEntry[] };

interface FileSearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  /** 검색어로 목록을 거른다. 추천을 고르면 그 파일 이름으로 부른다 */
  onSearch: (q: string) => void;
  /** 검색어에 맞는 파일 몇 개. 지금 보는 공간의 목록 API를 그대로 쓴다 */
  suggest: (q: string, signal: AbortSignal) => Promise<ApiResult<FileEntry[]>>;
}

/** 이름에서 검색어와 맞는 첫 부분을 굵게. 대소문자는 서버처럼 무시한다 */
const Highlighted = ({ name, q }: { name: string; q: string }) => {
  const at = name.toLowerCase().indexOf(q.toLowerCase());
  if (q === "" || at < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, at)}
      <strong className="font-semibold text-foreground-950">{name.slice(at, at + q.length)}</strong>
      {name.slice(at + q.length)}
    </>
  );
};

/**
 * 파일 이름 검색창과 입력 중 추천(SCRUM-210). 추천은 검색어로 목록 API를 몇 개만 불러 보이고, 고르면 그 이름으로 검색한다.
 * 빠르게 계속 치면 앞 요청을 취소해 마지막 결과만 보인다. 추천을 못 받으면 조용히 닫고 검색 버튼은 그대로 쓴다.
 * 키보드: ↑↓로 고르고 Enter, Esc로 닫는다(WAI-ARIA combobox).
 */
export default function FileSearchBox({ value, onChange, onSearch, suggest }: FileSearchBoxProps) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<Suggestions>({ phase: "closed" });
  const [active, setActive] = useState(-1);
  /** 사용자가 입력해서 바뀐 값만 추천한다. 고르거나 검색하거나 초기화로 바뀐 값은 추천하지 않는다 */
  const [typed, setTyped] = useState(false);
  const suggestRef = useRef(suggest);
  suggestRef.current = suggest;
  const q = value.trim();

  useEffect(() => {
    if (!typed || q === "") {
      setSuggestions({ phase: "closed" });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void suggestRef.current(q, controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        setActive(-1);
        setSuggestions(result.ok === true ? { phase: "ready", items: result.data } : { phase: "closed" });
      });
    }, SUGGEST_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, typed]);

  const close = () => {
    setTyped(false);
    setActive(-1);
    setSuggestions({ phase: "closed" });
  };

  const choose = (file: FileEntry) => {
    // 검색어 길이 한도를 넘는 긴 이름은 앞부분으로 찾는다
    const name = file.name.slice(0, FILE_SEARCH_MAX);
    close();
    onChange(name);
    onSearch(name.trim());
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    close();
    onSearch(q);
  };

  const open = suggestions.phase === "ready";
  const items = open ? suggestions.items : [];
  const optionId = (index: number) => `${listId}-${index}`;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글 입력을 조합하는 중의 Enter·방향키는 글자를 확정하는 키라 추천을 고르지 않는다
    if (!open || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" && items.length > 0) {
      event.preventDefault();
      setActive((prev) => (prev + 1) % items.length);
    } else if (event.key === "ArrowUp" && items.length > 0) {
      event.preventDefault();
      setActive((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === "Enter" && active >= 0 && items[active]) {
      event.preventDefault();
      choose(items[active]);
    }
  };

  return (
    <form className="relative flex min-w-0 flex-1 basis-60 items-center gap-1.5 sm:max-w-sm" onSubmit={submit}>
      <input
        type="search"
        role="combobox"
        className="field min-w-0 flex-1"
        aria-label={PROJECT_FILE_TEXT.searchLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        placeholder={PROJECT_FILE_TEXT.searchPlaceholder}
        value={value}
        maxLength={FILE_SEARCH_MAX}
        autoComplete="off"
        onChange={(event) => {
          setTyped(true);
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      <button type="submit" className="btn-outline shrink-0">
        <i className="ri-search-line" aria-hidden="true" /> {PROJECT_FILE_TEXT.searchSubmit}
      </button>
      {open && (
        <ul id={listId} role="listbox" aria-label={PROJECT_FILE_TEXT.suggestAria} className="card absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto py-1">
          {items.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-xs text-foreground-500">
              {PROJECT_FILE_TEXT.suggestEmpty}
            </li>
          ) : (
            items.map((file, index) => (
              <li
                key={file.id}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-foreground-700 ${index === active ? "bg-primary-50" : "hover:bg-background-100"}`}
                // 누르는 순간 입력창의 blur가 먼저 닫지 않게 막는다
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(file)}
              >
                <FileKindIcon kind={fileKindOf(file.name)} />
                <span className="min-w-0 truncate">
                  <Highlighted name={file.name} q={q} />
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </form>
  );
}
