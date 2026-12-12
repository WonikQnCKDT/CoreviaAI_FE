import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 캘린더 제목("2026년 11월")을 누르면 여는 연·월 선택(2026-12-12 결정).
 * 같은 해 안에서 옮기는 일이 많아 월 그리드를 먼저 보이고, 연도 글자를 누르면 12년 단위 연도 그리드로 바꾼다.
 * 방향키로 칸을 옮기고(좌우 1칸, 위아래 4칸) Esc·바깥 클릭으로 닫으며, 닫히면 포커스를 제목 버튼으로 돌린다.
 */
interface Props {
  year: number;
  /** 0~11 */
  month: number;
  /** 오늘(YYYY-MM-DD). [이번 달] 버튼이 쓴다 */
  today: string;
  onChange: (year: number, month: number) => void;
}

const COLUMNS = 4;
const CELLS = 12;

export default function MonthYearPicker({ year, month, today, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"month" | "year">("month");
  const [viewYear, setViewYear] = useState(year);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** 열 때와 월↔연도 보기를 바꿀 때만 칸으로 포커스를 옮긴다(이전·다음 버튼을 누를 때는 그 버튼에 둔다) */
  const focusCellRef = useRef(false);
  const panelId = useId();

  const decadeStart = Math.floor(viewYear / CELLS) * CELLS;
  const selectedIndex = view === "month" ? (viewYear === year ? month : 0) : viewYear - decadeStart;

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open || !focusCellRef.current) return;
    focusCellRef.current = false;
    cellRefs.current[selectedIndex]?.focus();
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = () => {
    if (open) return close(false);
    setViewYear(year);
    setView("month");
    focusCellRef.current = true;
    setOpen(true);
  };

  const showView = (next: "month" | "year") => {
    focusCellRef.current = true;
    setView(next);
  };

  /** Tab 등으로 포커스가 패널과 제목 버튼 밖으로 나가면 닫는다 */
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && !panelRef.current?.contains(next) && !triggerRef.current?.contains(next)) setOpen(false);
  };

  const pick = (index: number) => {
    if (view === "year") {
      setViewYear(decadeStart + index);
      showView("month");
      return;
    }
    onChange(viewYear, index);
    close(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS }[event.key];
    const current = cellRefs.current.findIndex((cell) => cell === document.activeElement);
    if (delta === undefined || current < 0) return;
    event.preventDefault();
    const next = current + delta;
    if (next >= 0 && next < CELLS) cellRefs.current[next]?.focus();
  };

  const step = view === "month" ? 1 : CELLS;
  const heading = view === "month" ? formatLabel(SCHEDULE_TEXT.pickerYear, { year: viewYear }) : formatLabel(SCHEDULE_TEXT.pickerYearRange, { from: decadeStart, to: decadeStart + CELLS - 1 });
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7)) - 1;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex min-w-[120px] items-center justify-center gap-1 rounded-md px-2 py-1 text-[14px] font-semibold text-foreground-950 hover:bg-background-100"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        {formatLabel(SCHEDULE_TEXT.monthTitle, { year, month: month + 1 })}
        <i className={open ? "ri-arrow-up-s-line" : "ri-arrow-down-s-line"} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={SCHEDULE_TEXT.pickerLabel}
          className="absolute left-1/2 top-full z-30 mt-1 w-[248px] -translate-x-1/2 rounded-lg border border-line bg-surface p-3 shadow-panel"
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              className="btn-ghost px-2 py-1"
              aria-label={view === "month" ? SCHEDULE_TEXT.pickerPrevYear : SCHEDULE_TEXT.pickerPrevYears}
              onClick={() => setViewYear((value) => value - step)}
            >
              <i className="ri-arrow-left-s-line" aria-hidden="true" />
            </button>
            {view === "month" ? (
              <button type="button" className="rounded-md px-2 py-1 text-[13px] font-semibold text-foreground-950 hover:bg-background-100" aria-label={formatLabel(SCHEDULE_TEXT.pickerChooseYear, { year: viewYear })} onClick={() => showView("year")}>
                {heading}
              </button>
            ) : (
              <span className="text-[13px] font-semibold text-foreground-950" aria-live="polite">
                {heading}
              </span>
            )}
            <button
              type="button"
              className="btn-ghost px-2 py-1"
              aria-label={view === "month" ? SCHEDULE_TEXT.pickerNextYear : SCHEDULE_TEXT.pickerNextYears}
              onClick={() => setViewYear((value) => value + step)}
            >
              <i className="ri-arrow-right-s-line" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: CELLS }, (_, index) => {
              const value = view === "month" ? index : decadeStart + index;
              const selected = view === "month" ? viewYear === year && index === month : value === viewYear;
              return (
                <button
                  key={`${view}-${value}`}
                  ref={(element) => {
                    cellRefs.current[index] = element;
                  }}
                  type="button"
                  tabIndex={index === selectedIndex ? 0 : -1}
                  aria-pressed={selected}
                  className={`min-h-[32px] rounded-md px-1 py-1.5 text-[12.5px] ${selected ? "bg-primary-600 font-semibold text-white" : "text-foreground-800 hover:bg-background-100"}`}
                  onClick={() => pick(index)}
                >
                  {view === "month" ? formatLabel(SCHEDULE_TEXT.pickerMonth, { month: index + 1 }) : formatLabel(SCHEDULE_TEXT.pickerYear, { year: value })}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className="btn-ghost px-2 py-1 text-[12px]"
              onClick={() => {
                onChange(thisYear, thisMonth);
                close(true);
              }}
            >
              {SCHEDULE_TEXT.thisMonth}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
