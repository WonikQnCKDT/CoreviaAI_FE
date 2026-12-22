import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";

/** 요청 상태를 표현하는 공용 UI. 실제 진행률을 추정하거나 완료를 앞당기지 않는다. */
export function ProcessingSpinner({ className = "" }: { className?: string }) {
  return <i className={`ri-loader-4-line inline-block shrink-0 animate-spin motion-reduce:animate-none ${className}`} aria-hidden="true" />;
}

interface Props {
  title: string;
  description?: string;
  compact?: boolean;
}

export function ProcessingStatus({ title, description, compact = false }: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex gap-2 rounded-lg border border-info-line bg-info-soft text-fg-strong ${compact ? "items-center px-3 py-2" : "flex-col items-center justify-center px-4 py-8 text-center"}`}
    >
      <ProcessingSpinner className={compact ? "text-heading text-fg-link" : "text-[28px] text-fg-link"} />
      <div className="min-w-0">
        <p className="text-label font-semibold">{title}</p>
        {description && <p className="mt-1 text-caption text-fg-muted">{description}</p>}
      </div>
    </div>
  );
}

interface StepsProps {
  title: string;
  description?: string;
  steps: readonly string[];
  /** 실제 요청 중인 단계. 앞 단계만 완료하고 뒤 단계는 대기한다. */
  activeIndex: number;
  compact?: boolean;
  ai?: boolean;
}

/** 서버 응답 또는 실제 FE 요청 상태로만 전환한다. 타이머로 단계를 앞당기지 않는다. */
export function ProcessingSteps({ title, description, steps, activeIndex, compact = false, ai = true }: StepsProps) {
  return (
    <div role="status" aria-live="polite" className={compact ? "py-3 text-center" : "py-8 text-center"}>
      {ai ? <i className="ri-sparkling-2-line text-[28px] text-primary-600" aria-hidden="true" /> : <ProcessingSpinner className="text-[28px] text-primary-600" />}
      <p className="mt-2 text-[14px] font-semibold text-foreground-950">{title}</p>
      {description && <p className="mt-1 text-[12px] text-foreground-500">{description}</p>}
      <ol className="mx-auto mt-5 max-w-sm space-y-2 text-left">
        {steps.map((label, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
          const state = done ? P.done : active ? P.active : P.waiting;
          return (
            <li key={index} aria-current={active ? "step" : undefined}
              className={"flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] " + (active ? "border-info-line bg-info-soft" : "border-background-200")}>
              {done ? <i className="ri-checkbox-circle-fill text-success" aria-hidden="true" /> : active ? <ProcessingSpinner className="text-primary-600" /> : <i className="ri-checkbox-blank-circle-line text-foreground-400" aria-hidden="true" />}
              <span className={"min-w-0 flex-1 " + (active ? "font-medium text-fg-link" : "text-foreground-800")}>{label}</span>
              <span className={"shrink-0 text-[11px] " + (done ? "text-success" : active ? "text-fg-link" : "text-foreground-500")}>{state}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
