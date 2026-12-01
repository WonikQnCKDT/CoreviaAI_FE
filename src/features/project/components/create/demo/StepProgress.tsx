import { TOTAL_STEPS } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface StepProgressProps {
  current: number;
  /** 이전 단계로 되돌아갈 때 사용합니다. (진행 막대 클릭) */
  onSelect?: (step: number) => void;
}

export default function StepProgress({ current, onSelect }: StepProgressProps) {
  const safeStep = Math.min(Math.max(current, 1), TOTAL_STEPS);
  const percent = Math.round((safeStep / TOTAL_STEPS) * 100);

  const handleJump = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onSelect) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const target = Math.min(Math.max(Math.ceil(ratio * TOTAL_STEPS), 1), safeStep);
    if (target !== safeStep) onSelect(target);
  };

  return (
    <div className="w-full">
      <p className="whitespace-nowrap text-[11.5px] leading-4 text-foreground-500">
        <span className="font-semibold tabular-nums text-foreground-900">{safeStep}</span>
        <span> {formatLabel(T.progressOf, { total: TOTAL_STEPS })}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={safeStep}
        aria-label={formatLabel(T.progressAria, { current: safeStep, total: TOTAL_STEPS })}
        onClick={handleJump}
        className={`mt-1.5 h-1 w-full overflow-hidden rounded-full bg-background-200 ${
          onSelect ? "cursor-pointer" : ""
        }`}
      >
        <div
          className="h-full rounded-full bg-primary-500 transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}