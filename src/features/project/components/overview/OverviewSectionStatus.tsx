import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";

interface Props {
  phase: "loading" | "error";
  message?: string;
  onRetry?: () => void;
}

/** 개요 영역 하나의 불러오는 중·오류 표시. 영역마다 따로 보여 하나가 실패해도 나머지는 보인다 */
export default function OverviewSectionStatus({ phase, message, onRetry }: Props) {
  if (phase === "loading") {
    return (
      <p role="status" className="px-4 py-6 text-center text-[12px] text-foreground-500">
        {T.loading}
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-2 px-4 py-6 text-[12px] text-rose-700">
      <i className="ri-error-warning-line" aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn-outline" onClick={onRetry}>
          {T.retry}
        </button>
      )}
    </div>
  );
}
