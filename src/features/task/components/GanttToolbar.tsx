import { PROJECT_PROJECTDETAILGANTT_TEXT as T } from "@/features/project/i18n/literal/projectDetailGantt";
import { VIEW_MODE_TEXT } from "@/shared/i18n/catalog/menu";

export type GanttViewMode = "day" | "week" | "month";

const VIEW_OPTIONS: { key: GanttViewMode; label: () => string }[] = [
  { key: "day", label: () => VIEW_MODE_TEXT.day },
  { key: "week", label: () => VIEW_MODE_TEXT.week },
  { key: "month", label: () => VIEW_MODE_TEXT.month },
];

/** 지연 꼬리 빗금. 범례와 차트가 같은 모양을 쓴다 */
export const LATE_HATCH = "bg-[repeating-linear-gradient(135deg,var(--color-danger-text)_0_3px,transparent_3px_6px)]";

interface Props {
  view: GanttViewMode;
  onChangeView: (view: GanttViewMode) => void;
  onScrollToday: () => void;
}

/** 차트 바로 위 한 줄: 보기 단위(일·주·월), 오늘로, 범례 */
export default function GanttToolbar({ view, onChangeView, onScrollToday }: Props) {
  return (
    <div role="toolbar" aria-label={T.toolbar} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="group" aria-label={T.viewMode} className="inline-flex rounded-md border border-background-300 bg-background-50 p-0.5">
        {VIEW_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={view === option.key}
            onClick={() => onChangeView(option.key)}
            className={`min-h-[28px] min-w-[36px] rounded px-2.5 text-[12px] font-medium ${
              view === option.key ? "bg-primary-500 text-background-50" : "text-foreground-600 hover:bg-background-100"
            }`}
          >
            {option.label()}
          </button>
        ))}
      </div>
      <button type="button" className="btn-outline min-h-[28px] px-2.5 text-[12px]" onClick={onScrollToday}>
        <i className="ri-focus-3-line" aria-hidden="true" /> {T.scrollToday}
      </button>

      <ul aria-label={T.legend} className="ml-auto flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-foreground-600">
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm border border-primary-300 bg-primary-100" aria-hidden="true" />
          {T.legendPlan}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm bg-primary-500" aria-hidden="true" />
          {T.legendProgress}
        </li>
        <li className="flex items-center gap-1.5">
          <span className={`h-2.5 w-5 rounded-sm ${LATE_HATCH}`} aria-hidden="true" />
          {T.legendLate}
        </li>
        <li className="flex items-center gap-1.5">
          <i className="ri-checkbox-circle-fill text-[12px] text-success" aria-hidden="true" />
          {T.legendDone}
        </li>
        <li className="flex items-center gap-1.5">
          <i className="ri-flag-2-fill text-[12px] text-amber-500" aria-hidden="true" />
          {T.legendMilestone}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-danger" aria-hidden="true" />
          {T.legendToday}
        </li>
        <li className="flex items-center gap-1.5">
          <i className="ri-arrow-right-line text-[12px] text-foreground-400" aria-hidden="true" />
          {T.legendDependency}
        </li>
      </ul>
    </div>
  );
}
