import { ADMIN_LABEL_TEXT } from "@/features/admin/i18n/ko";
import { pageButtons } from "@/features/admin/utils/labelGroups";
import { formatLabel } from "@/shared/i18n/store";

interface LabelPagerProps {
  /** 쪽 이동 묶음의 이름(화면 낭독기) */
  label: string;
  /** 1부터 센 지금 쪽 */
  page: number;
  total: number;
  /** 묶음의 라벨 수 */
  count: number;
  onChange: (page: number) => void;
}

const BUTTON = "flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md px-2 text-xs disabled:cursor-not-allowed disabled:opacity-40";

/** 다국어 라벨 목록의 쪽 이동(이전·번호·다음). 쪽이 하나여도 위치와 개수는 보인다 */
export default function LabelPager({ label, page, total, count, onChange }: LabelPagerProps) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-background-200 px-4 py-2.5">
      <p className="text-xs tabular-nums text-foreground-500">{formatLabel(ADMIN_LABEL_TEXT.pageStatus, { page, total, count })}</p>
      {total > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" className={`${BUTTON} text-foreground-700 hover:bg-background-100`} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label={ADMIN_LABEL_TEXT.prevPage}>
            <i className="ri-arrow-left-s-line text-sm" aria-hidden="true" />
          </button>
          {pageButtons(page, total).map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} className="px-1 text-xs text-foreground-400" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`${BUTTON} tabular-nums ${item === page ? "bg-primary-600 font-semibold text-white" : "text-foreground-700 hover:bg-background-100"}`}
                aria-label={formatLabel(ADMIN_LABEL_TEXT.pageButton, { page: item })}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onChange(item)}
              >
                {item}
              </button>
            ),
          )}
          <button type="button" className={`${BUTTON} text-foreground-700 hover:bg-background-100`} disabled={page >= total} onClick={() => onChange(page + 1)} aria-label={ADMIN_LABEL_TEXT.nextPage}>
            <i className="ri-arrow-right-s-line text-sm" aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
