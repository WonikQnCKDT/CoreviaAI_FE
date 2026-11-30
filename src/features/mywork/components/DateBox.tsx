import { formatDate } from "@/utils/date";

interface DateBoxProps {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}

/** 날짜를 크게 보여 주고 칸 전체를 눌러 고르는 입력. 실제 입력은 투명한 date input이 받는다 */
export default function DateBox({ label, value, min, max, onChange }: DateBoxProps) {
  return (
    <label className="relative block min-w-0 flex-1 cursor-pointer rounded-xl border border-background-200 bg-background-50 px-3.5 py-3 transition hover:border-primary-300 focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100">
      <i className="ri-calendar-line text-[15px] text-foreground-400" aria-hidden="true" />
      <span className="mt-1.5 block text-[14px] font-medium tabular-nums text-foreground-950" aria-hidden="true">
        {formatDate(value)}
      </span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}
