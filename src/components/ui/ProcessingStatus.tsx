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
