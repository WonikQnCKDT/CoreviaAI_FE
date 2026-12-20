import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";
import { diffDays } from "@/utils/date";

/** 업무일지 목록 조회 기간은 양끝 포함 366일 이내(BE GET /api/me/worklogs) */
export const WORKLOG_RANGE_MAX_DAYS = 366;

/** 조회 기간 확인(양끝 포함 366일 이내, 시작 < 종료). 문제가 없으면 null */
export const validateWorklogRange = function (from: string, to: string): string | null {
  // 시작일은 종료일보다 앞서야 한다(같은 날도 막는다). 양끝 날짜는 조회에 포함한다
  if (from >= to) return JOURNAL_SUMMARY_TEXT.rangeOrder;
  if (diffDays(from, to) >= WORKLOG_RANGE_MAX_DAYS) return formatLabel(JOURNAL_SUMMARY_TEXT.rangeTooLong, { max: WORKLOG_RANGE_MAX_DAYS });
  return null;
};
