import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import type { MyWorkSummary } from "@/features/dashboard/utils/myWorkDashboard";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  name: string;
  summary: MyWorkSummary;
  /** 아래 목록을 지연·오늘 마감으로 거른다(같은 화면이라 이동하지 않는다) */
  onShowLate: () => void;
  onShowToday: () => void;
}

/** 내 업무 › 할 일 탭 맨 위 한 줄 요약. 밀린 업무 → 오늘 마감 → 여유 순으로 문구를 고른다 */
export default function MyWorkBanner({ name, summary, onShowLate, onShowToday }: Props) {
  const oldest = summary.overdue[0];
  const firstToday = summary.dueToday[0];
  const title = oldest
    ? formatLabel(T.bannerLate, { name, count: summary.overdue.length })
    : firstToday
      ? formatLabel(T.bannerToday, { name, count: summary.dueToday.length })
      : formatLabel(T.bannerCalm, { name });
  const detail = oldest
    ? formatLabel(T.bannerLateDetail, { today: summary.dueToday.length, title: oldest.title })
    : firstToday
      ? formatLabel(T.bannerTodayDetail, { title: firstToday.title })
      : formatLabel(T.bannerCalmDetail, { count: summary.weekRemaining });

  return (
    <section aria-label={T.bannerLabel} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface-emphasis px-6 py-5 text-fg-on-action">
      <div className="min-w-0">
        <h2 className="text-[19px] font-bold leading-7">{title}</h2>
        <p className="mt-1 text-[13px] text-fg-on-action opacity-90">{detail}</p>
      </div>
      {(oldest || firstToday) && (
        <button
          type="button"
          onClick={oldest ? onShowLate : onShowToday}
          className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-lg bg-surface px-5 text-[13px] font-semibold text-fg-strong hover:bg-surface-hover"
        >
          {oldest ? T.bannerAction : T.bannerActionToday}
        </button>
      )}
    </section>
  );
}
