import type { ReactNode } from "react";
import { MYWORK_DASHBOARD_TEXT as T } from "@/features/dashboard/i18n/ko";
import type { MyWorkSummary } from "@/features/dashboard/utils/myWorkDashboard";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  name: string;
  summary: MyWorkSummary;
  /** 설명 아래 한 줄(내 업무의 AI 리스크 문장). 없으면 두지 않는다 */
  extra?: ReactNode;
  /** 오른쪽 버튼(AI 위험 업무 보기 등) */
  action?: ReactNode;
}

/**
 * 내 업무 › 할 일 탭 맨 위 요약. 밀린 업무 → 오늘 마감 → 여유 순으로 문구를 고른다.
 * 아래에 AI 리스크 문장(extra)과 그 버튼(action)을 붙일 수 있다(2026-12-18 경고 줄과 합침).
 */
export default function MyWorkBanner({ name, summary, extra, action }: Props) {
  const oldest = summary.overdue[0];
  const firstToday = summary.dueToday[0];
  // 할 일이 하나도 없으면(신입·미배정) '밀린 업무 없음' 대신 비어 있는 까닭을 알린다
  const empty = summary.status.total === 0;
  const title = empty
    ? formatLabel(T.bannerEmpty, { name })
    : oldest
    ? formatLabel(T.bannerLate, { name, count: summary.overdue.length })
    : firstToday
      ? formatLabel(T.bannerToday, { name, count: summary.dueToday.length })
      : formatLabel(T.bannerCalm, { name });
  const detail = empty
    ? T.bannerEmptyDetail
    : oldest
    ? formatLabel(T.bannerLateDetail, { today: summary.dueToday.length, title: oldest.title })
    : firstToday
      ? formatLabel(T.bannerTodayDetail, { title: firstToday.title })
      : formatLabel(T.bannerCalmDetail, { count: summary.weekRemaining });

  return (
    <section aria-label={T.bannerLabel} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-surface-emphasis px-6 py-5 text-fg-on-action">
      <div className="min-w-0 flex-1">
        <h2 className="text-[19px] font-bold leading-7">{title}</h2>
        <p className="mt-1 text-[13px] text-fg-on-action opacity-90">{detail}</p>
        {extra}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </section>
  );
}
