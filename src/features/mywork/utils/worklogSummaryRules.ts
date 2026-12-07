import type { ApiFailure } from "@/shared/api/client";
import { WORKLOG_SUMMARY_MAX_DAYS, type WorklogSummary, type WorklogSummaryItem } from "@/features/mywork/api/worklogSummaryApi";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import type { JournalSummaryData, JournalSummaryItem } from "@/features/mywork/utils/journalSummary";
import { interpretScheduleFailure } from "@/features/mywork/utils/scheduleRules";
import { formatLabel } from "@/shared/i18n/store";
import { diffDays } from "@/utils/date";

/** 조회·요약 기간 확인(양끝 포함 366일 이내, 시작 < 종료). 문제가 없으면 null */
export const validateSummaryRange = function (from: string, to: string): string | null {
  // 시작일은 종료일보다 앞서야 한다(같은 날도 막는다). 양끝 날짜는 조회에 포함한다
  if (from >= to) return JOURNAL_SUMMARY_TEXT.rangeOrder;
  if (diffDays(from, to) >= WORKLOG_SUMMARY_MAX_DAYS) return formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: WORKLOG_SUMMARY_MAX_DAYS });
  return null;
};

/** 요약 실패 문구(status 기준, 공통 규약 6절의 AI 오류) */
export const interpretSummaryFailure = function (failure: ApiFailure): string {
  if (failure.kind === "timeout") return JOURNAL_SUMMARY_TEXT.aiTimeout;
  if (failure.kind !== "http") return interpretScheduleFailure("load", failure).message;
  switch (failure.status) {
    case 400:
      // 서버 400은 기간 검증 위반(시작 > 종료 또는 366일 초과)뿐이다
      return failure.message || formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: WORKLOG_SUMMARY_MAX_DAYS });
    case 422:
      return JOURNAL_SUMMARY_TEXT.sourceBlocked;
    case 502:
      return JOURNAL_SUMMARY_TEXT.aiFailed;
    case 503:
      return JOURNAL_SUMMARY_TEXT.aiUnavailable;
    case 504:
      return JOURNAL_SUMMARY_TEXT.aiTimeout;
    default:
      return interpretScheduleFailure("load", failure).message;
  }
};

const toItems = (items: WorklogSummaryItem[], prefix: string): JournalSummaryItem[] =>
  items.map((item, index) => ({ id: `${prefix}-${index}`, text: item.text, sourceDates: item.sourceDates }));

/** 요약 응답을 요약 카드(완료·진행·이슈) 모델로 바꾼다. AI 초안이라 모든 항목을 그대로 보인다 */
export const toSummaryCards = function (summary: WorklogSummary, journalCount: number): JournalSummaryData {
  return {
    journalCount,
    sections: [
      { key: "done", items: toItems(summary.completed, "done"), moreCount: 0 },
      { key: "progress", items: toItems(summary.inProgress, "progress"), moreCount: 0 },
      { key: "issue", items: toItems(summary.issues, "issue"), moreCount: 0 },
    ],
  };
};

/** AI가 호출되지 않았다(요약할 본문 없음): 초안 ID가 없고 항목도 없다 */
export const isEmptySummary = (summary: WorklogSummary) =>
  summary.aiDraftId === null && summary.completed.length + summary.inProgress.length + summary.issues.length === 0;
