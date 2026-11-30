import type { JournalSummaryData, SummaryCategoryKey } from "@/features/mywork/utils/journalSummary";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

const SECTION_META: Record<SummaryCategoryKey, { readonly title: string; icon: string; iconClass: string }> = {
  done: { get title() { return JOURNAL_SUMMARY_TEXT.done; }, icon: "ri-checkbox-circle-line", iconClass: "text-emerald-600" },
  progress: { get title() { return JOURNAL_SUMMARY_TEXT.progress; }, icon: "ri-sparkling-2-line", iconClass: "text-primary-500" },
  issue: { get title() { return JOURNAL_SUMMARY_TEXT.issue; }, icon: "ri-error-warning-line", iconClass: "text-amber-500" },
};

interface JournalSummaryCardsProps {
  data: JournalSummaryData;
  onClose: () => void;
  /** 근거 일지(원본) 열기. 주면 항목 아래에 근거 날짜 링크를 보인다 */
  onOpenSource?: (date: string) => void;
}

/**
 * 업무일지 요약 결과를 완료·진행·이슈 세 카드로 보여 준다(표시만 한다).
 * 내용은 데모 규칙이나 AI 요약 응답(SCRUM-126)이 채운다. 본문은 텍스트로만 그린다.
 * AI 요약은 항목마다 근거 일지 날짜를 원본 링크로 보인다(SCRUM-126 인수 기준).
 */
export default function JournalSummaryCards({ data, onClose, onOpenSource }: JournalSummaryCardsProps) {
  return (
    <div className="space-y-3">
      {data.sections.map((section) => {
        const meta = SECTION_META[section.key];
        return (
          <section key={section.key} className="card px-5 py-5" aria-label={meta.title}>
            <span className="flex h-6 w-6 items-center justify-center">
              <i className={`${meta.icon} ${meta.iconClass} text-[22px]`} aria-hidden="true" />
            </span>
            <h3 className="mt-1.5 text-[17px] font-bold text-foreground-950">{meta.title}</h3>
            {section.items.length === 0 ? (
              <p className="mt-2 text-[12.5px] leading-6 text-foreground-500">{JOURNAL_SUMMARY_TEXT.sectionEmpty}</p>
            ) : (
              <ul className="mt-3 divide-y divide-background-200">
                {section.items.map((item) => (
                  <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                    <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-foreground-800">{item.text}</p>
                    {onOpenSource && item.sourceDates && item.sourceDates.length > 0 && (
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-foreground-500">
                        <i className="ri-links-line" aria-hidden="true" />
                        <span>{JOURNAL_SUMMARY_TEXT.sources}</span>
                        {item.sourceDates.map((date) => (
                          <button
                            key={date}
                            type="button"
                            className="cursor-pointer rounded px-1 font-medium tabular-nums text-primary-700 underline-offset-2 hover:underline"
                            aria-label={formatLabel(JOURNAL_SUMMARY_TEXT.openSource, { date })}
                            onClick={() => onOpenSource(date)}
                          >
                            {date}
                          </button>
                        ))}
                      </p>
                    )}
                  </li>
                ))}
                {section.moreCount > 0 && (
                  <li className="py-3.5 last:pb-0">
                    <p className="text-[12.5px] text-foreground-500">{formatLabel(JOURNAL_SUMMARY_TEXT.more, { count: section.moreCount })}</p>
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}

      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] leading-4 text-foreground-500">{JOURNAL_SUMMARY_TEXT.aiNotice}</p>
        <button type="button" className="btn-ghost shrink-0 whitespace-nowrap" onClick={onClose}>
          <i className="ri-close-line" aria-hidden="true" />
          {JOURNAL_SUMMARY_TEXT.close}
        </button>
      </div>
    </div>
  );
}
