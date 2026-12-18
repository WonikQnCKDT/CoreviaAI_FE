import { COMMON_UI_TEXT } from "@/shared/i18n/catalog/common";

interface KpiCardProps {
  icon: string;
  label: string;
  value: number;
  unit?: string;
  hint: string;
  tone: "neutral" | "primary" | "warning" | "danger" | "success";
  active?: boolean;
  onClick: () => void;
}

/**
 * 카드는 목록 필터 버튼이다. 고른 카드는 진하게 채우지 않고 연한 바탕과 같은 계열 테두리로만 알린다(2026-12-18).
 * 테두리를 굵게 바꾸면 크기가 흔들려 ring으로 한 겹 더한다. 고른 카드의 아이콘 상자는 흰 바탕으로 바꿔 바탕과 구분한다.
 * 마우스를 올리면 고른 카드와 같은 색으로 미리 보여 누를 수 있음을 알린다(그림자·떠오름은 쓰지 않는다).
 */
const TONE_STYLE: Record<KpiCardProps["tone"], { icon: string; box: string; text: string; active: string; hover: string }> = {
  neutral: { icon: "text-foreground-600", box: "bg-background-100", text: "text-foreground-950", active: "border-background-400 bg-background-100 ring-1 ring-background-400", hover: "hover:border-background-400 hover:bg-background-100 hover:ring-1 hover:ring-background-400" },
  primary: { icon: "text-primary-600", box: "bg-primary-50", text: "text-primary-600", active: "border-primary-300 bg-primary-50 ring-1 ring-primary-300", hover: "hover:border-primary-300 hover:bg-primary-50 hover:ring-1 hover:ring-primary-300" },
  warning: { icon: "text-amber-600", box: "bg-amber-50", text: "text-amber-600", active: "border-amber-300 bg-amber-50 ring-1 ring-amber-300", hover: "hover:border-amber-300 hover:bg-amber-50 hover:ring-1 hover:ring-amber-300" },
  danger: { icon: "text-rose-600", box: "bg-rose-50", text: "text-rose-600", active: "border-rose-300 bg-rose-50 ring-1 ring-rose-300", hover: "hover:border-rose-300 hover:bg-rose-50 hover:ring-1 hover:ring-rose-300" },
  success: { icon: "text-emerald-600", box: "bg-emerald-50", text: "text-emerald-600", active: "border-emerald-300 bg-emerald-50 ring-1 ring-emerald-300", hover: "hover:border-emerald-300 hover:bg-emerald-50 hover:ring-1 hover:ring-emerald-300" },
};

export default function KpiCard({ icon, label, value, unit, hint, tone, active = false, onClick }: KpiCardProps) {
  const style = TONE_STYLE[tone];
  const displayUnit = unit ?? COMMON_UI_TEXT.countUnit;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={hint}
      className={`card group flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors motion-reduce:transition-none ${
        active ? style.active : style.hover
      }`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.icon} ${active ? "bg-background-50" : `${style.box} group-hover:bg-background-50`}`}>
        <i className={`${icon} text-[16px]`} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[11.5px] font-medium text-foreground-600">{label}</span>
        <span className={`mt-1 flex items-baseline gap-1 ${style.text}`}>
          <span className="text-[20px] font-semibold leading-none tabular-nums">{value}</span>
          <span className="text-[11px] font-medium text-foreground-500">{displayUnit}</span>
        </span>
      </span>
    </button>
  );
}